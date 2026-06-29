#!/usr/bin/env node
// Capture a full /api/analyze run to exports/ as a reproducible proof artifact.
import { spawn } from "child_process";
import net from "net";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import nextEnv from "@next/env";

const __filename = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(__filename), "..");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const exportsDir = path.join(root, "exports");
const { loadEnvConfig } = nextEnv;

// Match Next dev's .env loading before reporting key availability. This keeps
// capture output aligned with the server without printing any secret values.
loadEnvConfig(root, true);

const timeoutMs = Number(process.env.INCIDENT_LENS_CAPTURE_TIMEOUT_MS || 120_000);

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const trimLog = (log) => log.split("\n").slice(-80).join("\n").trim();

async function waitForApp(url, deadline, serverLog) {
  let lastError = "";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) return;
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = err.message;
    }
    await delay(500);
  }
  throw new Error(`Next server did not become ready: ${lastError}\n${trimLog(serverLog())}`);
}

async function readNdjson(res) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const events = [];
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) if (line.trim()) events.push(JSON.parse(line));
  }
  if (buffer.trim()) events.push(JSON.parse(buffer));
  return events;
}

function summarize(events) {
  const runStart = events.find((e) => e.type === "run_start");
  const runDone = events.find((e) => e.type === "run_done");
  const baselineStart = events.find((e) => e.type === "baseline_start");
  const baselineDone = events.find((e) => e.type === "baseline_done");
  const doneByAgent = new Map(
    events.filter((e) => e.type === "agent_done").map((e) => [e.agent, e]),
  );
  const baselineDoneByAgent = new Map(
    events.filter((e) => e.type === "baseline_agent_done").map((e) => [e.agent, e]),
  );
  const commander = events.find((e) => e.type === "commander_done");
  const completionEvents = [...doneByAgent.values(), ...(commander ? [commander] : [])];
  const ttftValues = completionEvents
    .map((e) => e.ttft_ms)
    .filter((value) => Number.isFinite(value));
  const agents = [...doneByAgent.values()].map((e) => ({
    agent: e.agent,
    latency_ms: e.latency_ms,
    ttft_ms: e.ttft_ms ?? null,
    ttft_source: e.ttft_source ?? null,
    tokps: e.tokps,
    tokens: e.tokens,
    tokens_estimated: e.tokens_estimated ?? null,
    usage: e.usage ?? null,
    time_info: e.time_info ?? null,
  }));
  return {
    captured_at: new Date().toISOString(),
    mode: runStart?.mode ?? "unknown",
    model: runStart?.model ?? null,
    baseline_simulated: runDone?.baseline_simulated ?? null,
    baseline: baselineDone
      ? {
          provider: baselineDone.provider,
          model: baselineDone.model ?? baselineStart?.model ?? null,
          status: baselineDone.status,
          total_ms: baselineDone.total_ms ?? null,
          total_tokens: baselineDone.total_tokens ?? null,
          tokens_estimated: baselineDone.tokens_estimated ?? null,
          usage: baselineDone.usage ?? null,
          error: baselineDone.error ?? null,
          agents: [...baselineDoneByAgent.values()].map((e) => ({
            agent: e.agent,
            latency_ms: e.latency_ms,
            ttft_ms: e.ttft_ms ?? null,
            tokps: e.tokps,
            tokens: e.tokens,
            tokens_estimated: e.tokens_estimated ?? null,
            usage: e.usage ?? null,
          })),
        }
      : null,
    total_ms: runDone?.total_ms ?? null,
    first_token_ms: ttftValues.length ? Math.min(...ttftValues) : null,
    first_token_source: ttftValues.length ? completionEvents.find((e) => e.ttft_ms === Math.min(...ttftValues))?.ttft_source ?? null : null,
    total_tokens: runDone?.total_tokens ?? null,
    tokens_estimated: runDone?.tokens_estimated ?? null,
    usage: runDone?.usage ?? null,
    event_count: events.length,
    agents,
    commander: commander
      ? {
          latency_ms: commander.latency_ms,
          ttft_ms: commander.ttft_ms ?? null,
          ttft_source: commander.ttft_source ?? null,
          tokps: commander.tokps,
          tokens: commander.tokens,
          tokens_estimated: commander.tokens_estimated ?? null,
          degraded: commander.degraded ?? false,
          root_cause: commander.plan?.root_cause ?? null,
          confidence: commander.plan?.confidence ?? null,
        }
      : null,
  };
}

async function main() {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  // Pass the loaded environment through unchanged. The final mode is read from
  // the stream, since a configured key can still fall back to demo if live
  // inference is unavailable.
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", PORT: String(port) };
  const hasServerKey = !!process.env.CEREBRAS_API_KEY;
  const hasOpenAIKey = !!process.env.OPENAI_API_KEY;
  const child = spawn(process.execPath, [nextBin, "dev", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: root,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  });

  let serverLog = "";
  child.stdout.on("data", (c) => (serverLog += c.toString()));
  child.stderr.on("data", (c) => (serverLog += c.toString()));
  const stop = () => {
    if (child.killed) return;
    if (process.platform === "win32") child.kill();
    else process.kill(-child.pid, "SIGTERM");
  };

  try {
    console.log(
      `Capturing /api/analyze run (CEREBRAS_API_KEY available to server: ${
        hasServerKey ? "yes" : "no"
      }, OPENAI_API_KEY available to server: ${hasOpenAIKey ? "yes" : "no"}; final mode comes from stream)...`,
    );
    await waitForApp(baseUrl, Date.now() + timeoutMs, () => serverLog);
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}", // empty body -> server loads the bundled sample incident
    });
    if (!res.ok) throw new Error(`expected HTTP 200, got ${res.status}`);

    const events = await readNdjson(res);
    const summary = summarize(events);
    fs.mkdirSync(exportsDir, { recursive: true });
    const stamp = summary.mode;
    const ndjsonPath = path.join(exportsDir, `run-${stamp}.ndjson`);
    const summaryPath = path.join(exportsDir, `run-${stamp}.summary.json`);
    fs.writeFileSync(ndjsonPath, events.map((e) => JSON.stringify(e)).join("\n") + "\n");
    fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + "\n");

    console.log(
      `Captured mode=${summary.mode} model=${summary.model} total_ms=${summary.total_ms} ` +
        `total_tokens=${summary.total_tokens} tokens_estimated=${summary.tokens_estimated} ` +
        `baseline=${summary.baseline?.status ?? "none"}`,
    );
    console.log(`Wrote ${path.relative(root, ndjsonPath)} and ${path.relative(root, summaryPath)}`);
  } catch (err) {
    console.error(`Capture failed: ${err.message}`);
    if (serverLog.trim()) console.error(trimLog(serverLog));
    process.exitCode = 1;
  } finally {
    stop();
  }
}

main();
