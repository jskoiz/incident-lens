#!/usr/bin/env node
import { spawn } from "child_process";
import net from "net";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(__filename), "..");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const timeoutMs = Number(process.env.INCIDENT_LENS_SMOKE_TIMEOUT_MS || 60_000);

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

function trimLog(log) {
  return log.split("\n").slice(-80).join("\n").trim();
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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
  throw new Error(`Next dev server did not become ready: ${lastError}\n${trimLog(serverLog())}`);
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
    for (const line of lines) {
      if (!line.trim()) continue;
      events.push(JSON.parse(line));
    }
  }

  if (buffer.trim()) events.push(JSON.parse(buffer));
  return events;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function validateEvents(events) {
  const types = new Set(events.map((event) => event.type));
  const starts = new Set(events.filter((event) => event.type === "agent_start").map((event) => event.agent));
  const dones = new Set(events.filter((event) => event.type === "agent_done").map((event) => event.agent));
  const runStart = events.find((event) => event.type === "run_start");
  const commanderDone = events.find((event) => event.type === "commander_done");
  const runDone = events.find((event) => event.type === "run_done");

  assert(runStart, "missing run_start event");
  assert(runStart.mode === "demo", `expected demo mode, got ${runStart.mode}`);
  assert(types.has("agent_delta"), "missing streamed agent_delta events");
  assert(types.has("commander_delta"), "missing streamed commander_delta events");

  for (const agent of ["vision", "log", "runbook", "risk", "commander"]) {
    assert(starts.has(agent), `missing agent_start for ${agent}`);
  }
  for (const agent of ["vision", "log", "runbook", "risk"]) {
    assert(dones.has(agent), `missing agent_done for ${agent}`);
  }

  assert(commanderDone?.plan?.root_cause, "missing commander_done plan root_cause");
  assert(Array.isArray(commanderDone?.plan?.fix_steps), "missing commander fix_steps array");
  assert(runDone && Number.isFinite(runDone.total_ms), "missing run_done total_ms");
  assert(Number.isFinite(runDone.total_tokens), "missing run_done total_tokens");
}

async function main() {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env,
    CEREBRAS_API_KEY: "",
    OPENAI_API_KEY: "",
    NEXT_TELEMETRY_DISABLED: "1",
    PORT: String(port),
  };
  const child = spawn(process.execPath, [nextBin, "dev", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: root,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  });

  let serverLog = "";
  child.stdout.on("data", (chunk) => {
    serverLog += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    serverLog += chunk.toString();
  });

  const stop = () => {
    if (child.killed) return;
    if (process.platform === "win32") child.kill();
    else process.kill(-child.pid, "SIGTERM");
  };

  try {
    const deadline = Date.now() + timeoutMs;
    await waitForApp(baseUrl, deadline, () => serverLog);
    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });

    assert(res.ok, `expected HTTP 200, got ${res.status}`);
    assert(
      res.headers.get("content-type")?.includes("application/x-ndjson"),
      `expected application/x-ndjson, got ${res.headers.get("content-type")}`,
    );

    const events = await readNdjson(res);
    validateEvents(events);
    const runDone = events.find((event) => event.type === "run_done");
    console.log(
      `API smoke passed: mode=demo events=${events.length} total_ms=${runDone.total_ms} total_tokens=${runDone.total_tokens}`,
    );
  } catch (err) {
    console.error(`API smoke failed: ${err.message}`);
    if (serverLog.trim()) console.error(trimLog(serverLog));
    process.exitCode = 1;
  } finally {
    stop();
  }
}

main();
