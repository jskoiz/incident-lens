import { NextRequest } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { AgentId, AnalyzeEvent, CerebrasUsage, IncidentPacket, Screenshot } from "@/lib/types";
import { DEFAULT_SAMPLE_INCIDENT_ID, getSampleIncidentDefinition } from "@/lib/sampleIncident";
import { AGENT_META, SPECIALISTS, buildSpecialistPrompt, buildCommanderPrompt } from "@/lib/agents";
import { ChatMessage, MODEL, StreamStats, hasCredentials, streamChat } from "@/lib/cerebras";
import { OPENAI_MODEL, hasOpenAICredentials, streamOpenAIChat } from "@/lib/openai";
import { parseCommanderPlan } from "@/lib/commander";
import { buildDemoAgentOutput, buildDemoCommanderPlan } from "@/lib/demoPlayback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const enc = new TextEncoder();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const USAGE_TOKEN_FIELDS = ["prompt_tokens", "completion_tokens", "total_tokens"] as const;

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  return !!signal?.aborted || (err instanceof Error && err.name === "AbortError");
}

function extractFinding(text: string, fallback: string): string {
  const m = text.match(/FINDING:\s*(.+)\s*$/im);
  if (m) return m[1].trim();
  const lines = text.trim().split("\n").filter(Boolean);
  return lines.length ? lines[lines.length - 1].replace(/^[›!✓\s]+/, "").trim() : fallback;
}

async function loadServerSampleIncident(): Promise<IncidentPacket> {
  const sample = getSampleIncidentDefinition(DEFAULT_SAMPLE_INCIDENT_ID);
  const screenshots: Screenshot[] = await Promise.all(
    sample.screenshots.map(async (shot) => {
      const file = path.join(process.cwd(), "public", shot.path.replace(/^\//, ""));
      const buf = await fs.readFile(file);
      return {
        id: shot.id,
        label: shot.label,
        mime_type: shot.mime_type,
        data_url: `data:${shot.mime_type};base64,${buf.toString("base64")}`,
      };
    }),
  );
  return sample.createPacket(screenshots);
}

function addUsage(total: CerebrasUsage | undefined, usage?: CerebrasUsage): CerebrasUsage | undefined {
  if (!usage) return total;
  const next: CerebrasUsage = { ...(total ?? {}) };
  for (const field of USAGE_TOKEN_FIELDS) {
    const value = usage[field];
    if (typeof value === "number") next[field] = (typeof next[field] === "number" ? next[field] : 0) + value;
  }
  return Object.keys(next).length ? next : undefined;
}

function buildSpecialistMessages(agent: AgentId, packet: IncidentPacket): ChatMessage[] {
  const p = buildSpecialistPrompt(agent, packet);
  const userContent: ChatMessage["content"] =
    p.multimodal && packet.screenshots.some((shot) => shot.data_url)
      ? [
          { type: "text", text: p.user },
          ...packet.screenshots
            .filter((shot) => shot.data_url)
            .map((shot) => ({ type: "image_url" as const, image_url: { url: shot.data_url } })),
        ]
      : p.user;
  return [
    { role: "system", content: p.system },
    { role: "user", content: userContent },
  ];
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const packet: IncidentPacket = body?.packet ?? (await loadServerSampleIncident());
  const requestSignal = req.signal;

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        if (requestSignal.aborted) return;
        controller.close();
      };
      const send = (e: AnalyzeEvent) => {
        if (closed || requestSignal.aborted) return;
        controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      };
      const runStart = Date.now();

      try {
        const live = hasCredentials();
        const baselineSimulated = !hasOpenAICredentials();
        const baselinePromise = baselineSimulated
          ? Promise.resolve()
          : runOpenAIBaseline(packet, send, requestSignal);
        // Probe live availability with the first specialist; if it throws before
        // any token arrives, fall back to truthful demo playback.
        let mode: "live" | "demo" = live ? "live" : "demo";
        let totalTokens = 0;
        let totalUsage: CerebrasUsage | undefined;
        let tokensEstimated = false;
        const recordStats = (stats: StreamStats) => {
          totalTokens += stats.tokens;
          totalUsage = addUsage(totalUsage, stats.usage);
          if (stats.tokens_estimated) tokensEstimated = true;
        };

        if (mode === "live") {
          try {
            await runLive(packet, send, recordStats, requestSignal);
          } catch (err: unknown) {
            if (isAbortError(err, requestSignal)) return;
            mode = "demo";
            send({
              type: "run_start",
              mode: "demo",
              model: MODEL,
              baseline_simulated: baselineSimulated,
              reason: `Live inference unavailable (${errorMessage(err).slice(0, 120)}) — playing back packet-aware demo output.`,
            });
            totalUsage = undefined;
            totalTokens = await runDemo(send, packet);
          }
        } else {
          send({
            type: "run_start",
            mode: "demo",
            model: MODEL,
            baseline_simulated: baselineSimulated,
            reason: "No CEREBRAS_API_KEY configured — playing back packet-aware demo output.",
          });
          totalTokens = await runDemo(send, packet);
        }

        send({
          type: "run_done",
          total_ms: Date.now() - runStart,
          total_tokens: Math.round(totalTokens),
          baseline_simulated: baselineSimulated,
          tokens_estimated: mode === "live" ? tokensEstimated : undefined,
          usage: totalUsage,
        });
        await baselinePromise;
      } finally {
        close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

// ---- Live path -----------------------------------------------------------

async function runLive(
  packet: IncidentPacket,
  send: (e: AnalyzeEvent) => void,
  recordStats: (stats: StreamStats) => void,
  signal: AbortSignal,
) {
  let announced = false;
  const findings: { agent: AgentId; text: string }[] = [];

  const runSpecialist = async (agent: AgentId) => {
    const messages = buildSpecialistMessages(agent, packet);

    send({ type: "agent_start", agent });
    const stats = await streamChat(
      messages,
      (text) => send({ type: "agent_delta", agent, text }),
      {
        signal,
        onFirstToken: (ttftMs) => {
          if (!announced) {
            announced = true; // first token confirms live mode
            send({ type: "run_start", mode: "live", model: MODEL, baseline_simulated: !hasOpenAICredentials() });
          }
          send({ type: "agent_first_token", agent, ttft_ms: ttftMs, ttft_source: "live_stream" });
        },
      },
    );
    recordStats(stats);
    const finding = extractFinding(stats.text, `${AGENT_META[agent].name} analysis complete.`);
    findings.push({ agent, text: stats.text });
    send({
      type: "agent_done",
      agent,
      finding,
      latency_ms: stats.latency_ms,
      ttft_ms: stats.ttft_ms,
      ttft_source: "live_stream",
      tokps: stats.tokps,
      tokens: stats.tokens,
      tokens_estimated: stats.tokens_estimated,
      usage: stats.usage,
      time_info: stats.time_info,
    });
  };

  // The first specialist runs alone so a pre-token failure triggers demo
  // fallback before we've announced live. Once any token has streamed we're
  // committed to live and a later failure only marks that agent errored.
  try {
    await runSpecialist(SPECIALISTS[0]);
  } catch (err: unknown) {
    if (isAbortError(err, signal)) throw err;
    if (!announced) throw err; // -> outer catch -> demo playback
    send({ type: "agent_error", agent: SPECIALISTS[0], message: errorMessage(err).slice(0, 160) });
  }
  await Promise.all(SPECIALISTS.slice(1).map((a) => runSpecialistSafe(a, runSpecialist, send)));

  // Commander synthesizes once specialists are in. Already committed to live
  // here, so degrade gracefully rather than re-running the whole demo.
  const cp = buildCommanderPrompt(packet, findings);
  send({ type: "agent_start", agent: "commander" });
  const cStarted = Date.now();
  try {
    const stats = await streamChat(
      [
        { role: "system", content: cp.system },
        { role: "user", content: cp.user },
      ],
      (text) => send({ type: "commander_delta", text }),
      {
        maxTokens: 900,
        signal,
        onFirstToken: (ttftMs) =>
          send({ type: "commander_first_token", ttft_ms: ttftMs, ttft_source: "live_stream" }),
      },
    );
    recordStats(stats);
    send({
      type: "commander_done",
      plan: parseCommanderPlan(stats.text, "—", buildDemoCommanderPlan(packet)),
      latency_ms: stats.latency_ms,
      ttft_ms: stats.ttft_ms,
      ttft_source: "live_stream",
      tokps: stats.tokps,
      tokens: stats.tokens,
      tokens_estimated: stats.tokens_estimated,
      usage: stats.usage,
      time_info: stats.time_info,
    });
  } catch (err: unknown) {
    if (isAbortError(err, signal)) throw err;
    send({ type: "agent_error", agent: "commander", message: errorMessage(err).slice(0, 160) });
    // Live specialists succeeded but the Commander call failed: fall back to a
    // deterministic plan, and flag it as degraded so the UI never presents it as
    // a fully live synthesis.
    send({
      type: "commander_done",
      plan: buildDemoCommanderPlan(packet),
      latency_ms: Date.now() - cStarted,
      tokps: 0,
      tokens: 0,
      degraded: true,
    });
  }
}

async function runOpenAIBaseline(packet: IncidentPacket, send: (e: AnalyzeEvent) => void, signal: AbortSignal) {
  const started = Date.now();
  let totalTokens = 0;
  let totalUsage: CerebrasUsage | undefined;
  let tokensEstimated = false;
  const findings: { agent: AgentId; text: string }[] = [];
  const recordStats = (stats: StreamStats) => {
    totalTokens += stats.tokens;
    totalUsage = addUsage(totalUsage, stats.usage);
    if (stats.tokens_estimated) tokensEstimated = true;
  };

  const runSpecialist = async (agent: AgentId) => {
    send({ type: "baseline_agent_start", provider: "openai", agent });
    const stats = await streamOpenAIChat(buildSpecialistMessages(agent, packet), () => {}, { signal });
    recordStats(stats);
    findings.push({ agent, text: stats.text });
    send({
      type: "baseline_agent_done",
      provider: "openai",
      agent,
      latency_ms: stats.latency_ms,
      ttft_ms: stats.ttft_ms,
      tokps: stats.tokps,
      tokens: stats.tokens,
      tokens_estimated: stats.tokens_estimated,
      usage: stats.usage,
    });
  };

  send({ type: "baseline_start", provider: "openai", model: OPENAI_MODEL });
  try {
    try {
      await runSpecialist(SPECIALISTS[0]);
    } catch (err: unknown) {
      if (isAbortError(err, signal)) throw err;
      send({ type: "baseline_agent_error", provider: "openai", agent: SPECIALISTS[0], message: errorMessage(err).slice(0, 160) });
    }
    await Promise.all(
      SPECIALISTS.slice(1).map(async (agent) => {
        try {
          await runSpecialist(agent);
        } catch (err: unknown) {
          if (isAbortError(err, signal)) throw err;
          send({ type: "baseline_agent_error", provider: "openai", agent, message: errorMessage(err).slice(0, 160) });
        }
      }),
    );

    send({ type: "baseline_agent_start", provider: "openai", agent: "commander" });
    const cp = buildCommanderPrompt(packet, findings);
    const commanderStats = await streamOpenAIChat(
      [
        { role: "system", content: cp.system },
        { role: "user", content: cp.user },
      ],
      () => {},
      { maxTokens: 900, signal },
    );
    recordStats(commanderStats);
    send({
      type: "baseline_agent_done",
      provider: "openai",
      agent: "commander",
      latency_ms: commanderStats.latency_ms,
      ttft_ms: commanderStats.ttft_ms,
      tokps: commanderStats.tokps,
      tokens: commanderStats.tokens,
      tokens_estimated: commanderStats.tokens_estimated,
      usage: commanderStats.usage,
    });
    send({
      type: "baseline_done",
      provider: "openai",
      model: OPENAI_MODEL,
      status: "complete",
      total_ms: Date.now() - started,
      total_tokens: totalTokens,
      tokens_estimated: tokensEstimated,
      usage: totalUsage,
    });
  } catch (err: unknown) {
    if (isAbortError(err, signal)) return;
    send({
      type: "baseline_done",
      provider: "openai",
      model: OPENAI_MODEL,
      status: "failed",
      total_ms: Date.now() - started,
      total_tokens: totalTokens || undefined,
      tokens_estimated: tokensEstimated || undefined,
      usage: totalUsage,
      error: errorMessage(err).slice(0, 160),
    });
  }
}

async function runSpecialistSafe(
  agent: AgentId,
  run: (a: AgentId) => Promise<void>,
  send: (e: AnalyzeEvent) => void,
) {
  try {
    await run(agent);
  } catch (err: unknown) {
    if (isAbortError(err)) throw err;
    send({ type: "agent_error", agent, message: errorMessage(err).slice(0, 160) });
  }
}

// ---- Demo path -----------------------------------------------------------

async function runDemo(send: (e: AnalyzeEvent) => void, packet: IncidentPacket): Promise<number> {
  let totalTokens = 0;
  const specialists = SPECIALISTS;
  const demoAgentOutput = buildDemoAgentOutput(packet);

  await Promise.all(
    specialists.map(async (agent, idx) => {
      const out = demoAgentOutput[agent as keyof typeof demoAgentOutput];
      await sleep(idx * 120);
      send({ type: "agent_start", agent });
      const started = Date.now();
      let ttftMs = 0;
      const chunks = out.text.match(/.{1,28}/gs) || [out.text];
      for (const c of chunks) {
        if (!ttftMs) {
          ttftMs = Math.max(1, Date.now() - started);
          send({ type: "agent_first_token", agent, ttft_ms: ttftMs, ttft_source: "demo_playback" });
        }
        send({ type: "agent_delta", agent, text: c });
        await sleep(40);
      }
      const tokens = Math.round(out.text.length / 4);
      totalTokens += tokens;
      send({
        type: "agent_done",
        agent,
        finding: out.finding,
        latency_ms: Date.now() - started,
        ttft_ms: ttftMs,
        ttft_source: "demo_playback",
        tokps: 2100 + Math.round(Math.random() * 120),
        tokens,
      });
    }),
  );

  // Commander
  send({ type: "agent_start", agent: "commander" });
  const cStarted = Date.now();
  let cTtftMs = 0;
  const summary =
    "Merging Vision · Log · Runbook · Risk findings and ranking remediation options…";
  const cChunks = summary.match(/.{1,24}/gs) || [summary];
  for (const c of cChunks) {
    if (!cTtftMs) {
      cTtftMs = Math.max(1, Date.now() - cStarted);
      send({ type: "commander_first_token", ttft_ms: cTtftMs, ttft_source: "demo_playback" });
    }
    send({ type: "commander_delta", text: c });
    await sleep(45);
  }
  const ctokens = 320;
  totalTokens += ctokens;
  send({
    type: "commander_done",
    plan: buildDemoCommanderPlan(packet),
    latency_ms: Date.now() - cStarted,
    ttft_ms: cTtftMs,
    ttft_source: "demo_playback",
    tokps: 2108,
    tokens: ctokens,
  });

  return totalTokens;
}
