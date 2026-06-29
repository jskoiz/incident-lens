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
  /** Measured from request start to the first streamed content token. */
  ttft_ms?: number;
  tokps: number;
  /** true when token count is a text-length estimate, not provider-reported usage. */
  tokens_estimated: boolean;
  usage?: CerebrasUsage;
  time_info?: CerebrasTimeInfo;
}

const DEFAULT_TIMEOUT_MS = Number(process.env.CEREBRAS_STREAM_TIMEOUT_MS || 60_000);
const RETRY_DELAY_MS = 350;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function readTelemetryObject<T extends Record<string, unknown>>(value: unknown): T | undefined {
  if (!isRecord(value)) return undefined;
  return { ...value } as T;
}

function isTransientStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status < 600);
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError";
}

function makeAttemptSignal(parent: AbortSignal | undefined, timeoutMs: number) {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromParent = () => controller.abort(parent?.reason);
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException(`Cerebras stream timed out after ${timeoutMs}ms`, "TimeoutError"));
  }, timeoutMs);

  if (parent?.aborted) abortFromParent();
  else parent?.addEventListener("abort", abortFromParent, { once: true });

  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timeout);
      parent?.removeEventListener("abort", abortFromParent);
    },
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
  return new Promise((resolve, reject) => {
    const cleanup = () => signal?.removeEventListener("abort", abort);
    const timeout = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const abort = () => {
      clearTimeout(timeout);
      cleanup();
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", abort, { once: true });
  });
}

/**
 * Stream a chat completion. Calls `onDelta` for each text chunk.
 * Throws on transport / API errors so callers can fall back to demo playback.
 */
export async function streamChat(
  messages: ChatMessage[],
  onDelta: (text: string) => void,
  opts: { signal?: AbortSignal; maxTokens?: number; timeoutMs?: number; onFirstToken?: (ttftMs: number) => void } = {},
): Promise<StreamStats> {
  if (!hasCredentials()) throw new Error("CEREBRAS_API_KEY not set");

  const started = Date.now();
  const body = JSON.stringify({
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
  });

  let res: Response | undefined;
  let cleanupSignal = () => {};

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const attemptSignal = makeAttemptSignal(opts.signal, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    try {
      const nextRes = await fetch(`${BASE_URL}/chat/completions`, {
        method: "POST",
        signal: attemptSignal.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.CEREBRAS_API_KEY}`,
        },
        body,
      });

      if (!nextRes.ok || !nextRes.body) {
        const errorBody = await nextRes.text().catch(() => "");
        const retryable = isTransientStatus(nextRes.status) && attempt === 0 && !opts.signal?.aborted;
        attemptSignal.cleanup();
        if (retryable) {
          await sleep(RETRY_DELAY_MS, opts.signal);
          continue;
        }
        throw new Error(`Cerebras ${nextRes.status}: ${errorBody.slice(0, 300)}`);
      }

      res = nextRes;
      cleanupSignal = attemptSignal.cleanup;
      break;
    } catch (err) {
      const timedOut = attemptSignal.timedOut();
      attemptSignal.cleanup();
      if (opts.signal?.aborted || (isAbortError(err) && !timedOut)) throw err;
      if (err instanceof Error && err.message.startsWith("Cerebras ")) throw err;
      if (attempt === 0) {
        await sleep(RETRY_DELAY_MS, opts.signal);
        continue;
      }
      throw err;
    }
  }

  if (!res?.body) throw new Error("Cerebras stream did not return a response body");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let text = "";
  let usageTokens = 0;
  let firstTokenAt = 0;
  let usage: CerebrasUsage | undefined;
  let time_info: CerebrasTimeInfo | undefined;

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
  } finally {
    cleanupSignal();
  }

  const latency_ms = Date.now() - started;
  const ttft_ms = firstTokenAt ? firstTokenAt - started : undefined;
  const tokens_estimated = !usageTokens;
  const tokens = usageTokens || Math.max(1, Math.round(text.length / 4));
  const genMs = firstTokenAt ? Math.max(1, Date.now() - firstTokenAt) : latency_ms;
  const tokps = Math.round((tokens / genMs) * 1000);
  return { text, tokens, latency_ms, ttft_ms, tokps, tokens_estimated, usage, time_info };
}
