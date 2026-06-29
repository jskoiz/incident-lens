import "server-only";
import type { CerebrasUsage } from "@/lib/types";
import type { ChatMessage, StreamStats } from "@/lib/cerebras";

const BASE_URL = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
export const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-5.4";

const DEFAULT_TIMEOUT_MS = Number(process.env.OPENAI_STREAM_TIMEOUT_MS || 90_000);

export function hasOpenAICredentials(): boolean {
  return !!process.env.OPENAI_API_KEY;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function readUsage(value: unknown): CerebrasUsage | undefined {
  if (!isRecord(value)) return undefined;
  const usage: CerebrasUsage = {};
  if (typeof value.prompt_tokens === "number") usage.prompt_tokens = value.prompt_tokens;
  if (typeof value.completion_tokens === "number") usage.completion_tokens = value.completion_tokens;
  if (typeof value.total_tokens === "number") usage.total_tokens = value.total_tokens;
  return Object.keys(usage).length ? usage : undefined;
}

function makeAttemptSignal(parent: AbortSignal | undefined, timeoutMs: number) {
  const controller = new AbortController();
  const abortFromParent = () => controller.abort(parent?.reason);
  const timeout = setTimeout(() => {
    controller.abort(new DOMException(`OpenAI stream timed out after ${timeoutMs}ms`, "TimeoutError"));
  }, timeoutMs);

  if (parent?.aborted) abortFromParent();
  else parent?.addEventListener("abort", abortFromParent, { once: true });

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timeout);
      parent?.removeEventListener("abort", abortFromParent);
    },
  };
}

export async function streamOpenAIChat(
  messages: ChatMessage[],
  onDelta: (text: string) => void,
  opts: { signal?: AbortSignal; maxTokens?: number; timeoutMs?: number; onFirstToken?: (ttftMs: number) => void } = {},
): Promise<StreamStats> {
  if (!hasOpenAICredentials()) throw new Error("OPENAI_API_KEY not set");

  const started = Date.now();
  const body = JSON.stringify({
    model: OPENAI_MODEL,
    stream: true,
    stream_options: { include_usage: true },
    temperature: 0.2,
    max_completion_tokens: opts.maxTokens ?? 700,
    messages,
  });
  const attemptSignal = makeAttemptSignal(opts.signal, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      signal: attemptSignal.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body,
    });

    if (!res.ok || !res.body) {
      const errorBody = await res.text().catch(() => "");
      throw new Error(`OpenAI ${res.status}: ${errorBody.slice(0, 300)}`);
    }
  } catch (err) {
    attemptSignal.cleanup();
    throw err;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let text = "";
  let usageTokens = 0;
  let firstTokenAt = 0;
  let usage: CerebrasUsage | undefined;

  try {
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
            if (!firstTokenAt) {
              firstTokenAt = Date.now();
              opts.onFirstToken?.(firstTokenAt - started);
            }
            text += delta;
            onDelta(delta);
          }
          const nextUsage = readUsage(json.usage);
          if (nextUsage) {
            usage = { ...usage, ...nextUsage };
            if (typeof nextUsage.completion_tokens === "number") usageTokens = nextUsage.completion_tokens;
          }
        } catch {
          // ignore keep-alive / partial frames
        }
      }
    }
  } finally {
    attemptSignal.cleanup();
  }

  const latency_ms = Date.now() - started;
  const ttft_ms = firstTokenAt ? firstTokenAt - started : undefined;
  const tokens_estimated = !usageTokens;
  const tokens = usageTokens || Math.max(1, Math.round(text.length / 4));
  const genMs = firstTokenAt ? Math.max(1, Date.now() - firstTokenAt) : latency_ms;
  const tokps = Math.round((tokens / genMs) * 1000);
  return { text, tokens, latency_ms, ttft_ms, tokps, tokens_estimated, usage };
}
