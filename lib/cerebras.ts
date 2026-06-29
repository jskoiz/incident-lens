import "server-only";
import type { CerebrasTimeInfo, CerebrasUsage } from "@/lib/types";

// Small isolated provider module for Cerebras Inference (OpenAI-compatible).
// Credentials are read from the environment server-side only; never logged in full.

const BASE_URL = (process.env.CEREBRAS_BASE_URL || "https://api.cerebras.ai/v1").replace(/\/$/, "");
export const MODEL = process.env.CEREBRAS_MODEL || "gemma-4-31b";

export function hasCredentials(): boolean {
  return !!process.env.CEREBRAS_API_KEY;
}

export function redactKey(): string {
  const k = process.env.CEREBRAS_API_KEY || "";
  if (k.length < 8) return "csk-…";
  return `${k.slice(0, 6)}…${k.slice(-4)}`;
}

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string | ContentPart[];
}

export interface StreamResult {
  /** Tokens streamed back from the model, in order. */
  onDelta: (text: string) => void;
}

export interface StreamStats {
  text: string;
  tokens: number;
  latency_ms: number;
  tokps: number;
  /** true when token count is a text-length estimate, not provider-reported usage. */
  tokens_estimated: boolean;
  usage?: CerebrasUsage;
  time_info?: CerebrasTimeInfo;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function readTelemetryObject<T extends Record<string, unknown>>(value: unknown): T | undefined {
  if (!isRecord(value)) return undefined;
  return { ...value } as T;
}

/**
 * Stream a chat completion. Calls `onDelta` for each text chunk.
 * Throws on transport / API errors so callers can fall back to demo playback.
 */
export async function streamChat(
  messages: ChatMessage[],
  onDelta: (text: string) => void,
  opts: { signal?: AbortSignal; maxTokens?: number } = {},
): Promise<StreamStats> {
  if (!hasCredentials()) throw new Error("CEREBRAS_API_KEY not set");

  const started = Date.now();
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    signal: opts.signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.CEREBRAS_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      stream: true,
      // Ask the OpenAI-compatible stream for a final usage chunk so token
      // counts/throughput are provider-reported (measured), not estimated.
      stream_options: { include_usage: true },
      // Fast demo path per AGENTS.md: keep reasoning low.
      reasoning_effort: "none",
      temperature: 0.2,
      max_tokens: opts.maxTokens ?? 700,
      messages,
    }),
  });

  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => "");
    throw new Error(`Cerebras ${res.status}: ${body.slice(0, 300)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let text = "";
  let usageTokens = 0;
  let firstTokenAt = 0;
  let usage: CerebrasUsage | undefined;
  let time_info: CerebrasTimeInfo | undefined;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() || "";
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") continue;
      try {
        const json = JSON.parse(data);
        const delta: string | undefined = json.choices?.[0]?.delta?.content;
        if (delta) {
          if (!firstTokenAt) firstTokenAt = Date.now();
          text += delta;
          onDelta(delta);
        }
        const nextUsage = readTelemetryObject<CerebrasUsage>(json.usage);
        if (nextUsage) {
          usage = { ...usage, ...nextUsage };
          if (typeof nextUsage.completion_tokens === "number") usageTokens = nextUsage.completion_tokens;
        }
        const nextTimeInfo = readTelemetryObject<CerebrasTimeInfo>(json.time_info);
        if (nextTimeInfo) time_info = { ...time_info, ...nextTimeInfo };
      } catch {
        // ignore keep-alive / partial frames
      }
    }
  }

  const latency_ms = Date.now() - started;
  const tokens_estimated = !usageTokens;
  const tokens = usageTokens || Math.max(1, Math.round(text.length / 4));
  const genMs = firstTokenAt ? Math.max(1, Date.now() - firstTokenAt) : latency_ms;
  const tokps = Math.round((tokens / genMs) * 1000);
  return { text, tokens, latency_ms, tokps, tokens_estimated, usage, time_info };
}
