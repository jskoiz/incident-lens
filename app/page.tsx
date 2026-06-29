"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { TopBar } from "./components/TopBar";
import { IntakeView } from "./components/IntakeView";
import { AnalysisView } from "./components/AnalysisView";
import { SpeedView } from "./components/SpeedView";
import { AgentVM, AgentStatus, BaselineAgentVM, BaselineRunVM } from "./components/vm";
import { C, FONT } from "@/lib/theme";
import { AGENT_META } from "@/lib/agents";
import {
  DEFAULT_SAMPLE_INCIDENT_ID,
  SAMPLE_INCIDENTS,
  SampleIncidentId,
  getSampleIncidentDefinition,
} from "@/lib/sampleIncident";
import {
  AgentId,
  AnalyzeEvent,
  BaselineProvider,
  CerebrasTimeInfo,
  CerebrasUsage,
  CommanderPlan,
  IncidentPacket,
  RunMode,
  TtftSource,
} from "@/lib/types";

type View = "intake" | "analysis" | "speed";

interface AgentRec {
  status: AgentStatus;
  text: string;
  finding?: string;
  error?: string;
  tokps?: number; // measured/reported
  latencyMs?: number;
  ttftMs?: number;
  ttftSource?: TtftSource;
  tokens: number;
  tokensEstimated?: boolean;
  usage?: CerebrasUsage;
  timeInfo?: CerebrasTimeInfo;
  startedAt?: number;
  doneAt?: number;
}

interface RunRec {
  runId?: string;
  mode: RunMode | null;
  model?: string;
  reason?: string;
  baselineSimulated: boolean;
  running: boolean;
  done: boolean;
  startedAt: number | null;
  totalMs?: number;
  totalTokens: number;
  tokensEstimated?: boolean;
  usage?: CerebrasUsage;
  commanderStarted: boolean;
  commanderDegraded?: boolean;
  commanderText: string;
  commanderDoneAt: number | null;
  plan?: CommanderPlan;
  baseline?: BaselineRunVM;
}

const ORDER: AgentId[] = ["vision", "log", "runbook", "risk", "commander"];

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Unable to read image"));
    reader.readAsDataURL(blob);
  });
}

function emptyAgents(): Record<AgentId, AgentRec> {
  return ORDER.reduce(
    (acc, id) => ({ ...acc, [id]: { status: "queued" as AgentStatus, text: "", tokens: 0 } }),
    {} as Record<AgentId, AgentRec>,
  );
}

function emptyBaselineAgents(): Record<AgentId, BaselineAgentVM> {
  return ORDER.reduce(
    (acc, id) => ({ ...acc, [id]: { agent: id, status: "queued" as const } }),
    {} as Record<AgentId, BaselineAgentVM>,
  );
}

function emptyRun(): RunRec {
  return {
    mode: null,
    baselineSimulated: true,
    running: false,
    done: false,
    startedAt: null,
    totalTokens: 0,
    commanderStarted: false,
    commanderText: "",
    commanderDoneAt: null,
  };
}

function ensureBaseline(run: RunRec, provider: BaselineProvider, model = "pending"): BaselineRunVM {
  if (!run.baseline) {
    run.baseline = {
      provider,
      model,
      status: "running",
      startedAt: Date.now(),
      agents: emptyBaselineAgents(),
    };
  }
  return run.baseline;
}

// Stream-line styling: dim `›` faint, signal `!` ink2, done `✓` ink. Once the
// agent card is done, every line settles to ink. No per-agent color.
function deriveLines(text: string, done: boolean): AgentVM["lines"] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^FINDING:/i.test(l))
    .map((l) => {
      let prefix = "› ";
      let color: string = C.faint;
      const head = l[0];
      let body = l;
      if (head === "✓") {
        prefix = "✓ ";
        color = C.ink;
        body = l.slice(1).trim();
      } else if (head === "!") {
        prefix = "! ";
        color = C.ink2;
        body = l.slice(1).trim();
      } else if (head === "›" || head === "-" || head === "•" || head === "*") {
        prefix = "› ";
        color = C.faint;
        body = l.slice(1).trim();
      }
      return { text: body, prefix, color: done ? C.ink : color };
    });
}

function deriveAgentVM(id: AgentId, rec: AgentRec, now: number): AgentVM {
  const meta = AGENT_META[id];
  const elapsed = rec.startedAt ? now - rec.startedAt : 0;
  const textLen = rec.text.length;

  let progressPct = 0;
  if (rec.status === "done") progressPct = 100;
  else if (rec.status === "running") {
    const timePct = Math.min(94, (elapsed / 2600) * 100);
    const textPct = Math.min(94, 18 + textLen / 2);
    progressPct = Math.max(12, Math.max(timePct, textPct));
  } else if (rec.status === "error") progressPct = 100;

  // Measured live token rate from streamed text; reported rate once done.
  let tokps = rec.tokps;
  if (rec.status === "running" && elapsed > 250) {
    tokps = Math.round((textLen / 4 / elapsed) * 1000);
  }

  let statusLabel = "QUEUED";
  let statusColor: string = C.faint;
  if (rec.status === "running") {
    statusLabel = progressPct < 50 ? "SCANNING" : "ANALYZING";
    statusColor = C.accent;
  } else if (rec.status === "done") {
    statusLabel = "DONE";
    statusColor = C.ink2;
  } else if (rec.status === "error") {
    statusLabel = "ERROR";
    statusColor = C.red;
  }

  return {
    id,
    name: meta.name,
    role: meta.role,
    accent: meta.accent,
    status: rec.status,
    statusLabel,
    statusColor,
    text: rec.text,
    lines: deriveLines(rec.text, rec.status === "done"),
    finding: rec.finding,
    error: rec.error,
    tokps,
    latencyMs: rec.latencyMs,
    ttftMs: rec.ttftMs,
    ttftSource: rec.ttftSource,
    tokens: rec.tokens,
    tokensEstimated: rec.tokensEstimated,
    usage: rec.usage,
    timeInfo: rec.timeInfo,
    progressPct,
  };
}

export default function Page() {
  const [view, setView] = useState<View>("intake");
  const [incident, setIncident] = useState<IncidentPacket | null>(null);
  const [selectedSampleId, setSelectedSampleId] = useState<SampleIncidentId>(DEFAULT_SAMPLE_INCIDENT_ID);
  const [sampleLoading, setSampleLoading] = useState(true);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [, setFrame] = useState(0);
  const agentsRef = useRef<Record<AgentId, AgentRec>>(emptyAgents());
  const runRef = useRef<RunRec>(emptyRun());
  const loopRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const bump = useCallback(() => setFrame((f) => (f + 1) % 1_000_000), []);

  const stopLoop = useCallback(() => {
    if (loopRef.current) {
      clearInterval(loopRef.current);
      loopRef.current = null;
    }
  }, []);

  const startLoop = useCallback(() => {
    stopLoop();
    loopRef.current = setInterval(() => {
      bump();
      const run = runRef.current;
      // Keep ticking through the reveal animation, then settle.
      const baselineRunning = run.baseline?.status === "running";
      if (!run.running && !baselineRunning && run.commanderDoneAt && Date.now() - run.commanderDoneAt > 3200) stopLoop();
      if (!run.running && !run.commanderDoneAt) stopLoop();
    }, 70);
  }, [bump, stopLoop]);

  const applyEvent = useCallback((e: AnalyzeEvent) => {
    const agents = agentsRef.current;
    const run = runRef.current;
    switch (e.type) {
      case "run_start":
        run.mode = e.mode;
        run.model = e.model;
        run.reason = e.reason;
        run.baselineSimulated = e.baseline_simulated;
        break;
      case "baseline_start": {
        run.baselineSimulated = false;
        run.baseline = {
          provider: e.provider,
          model: e.model,
          status: "running",
          startedAt: Date.now(),
          agents: emptyBaselineAgents(),
        };
        break;
      }
      case "baseline_agent_start": {
        run.baselineSimulated = false;
        const baseline = ensureBaseline(run, e.provider);
        baseline.status = "running";
        baseline.agents[e.agent].status = "running";
        baseline.agents[e.agent].startedAt = Date.now();
        break;
      }
      case "baseline_agent_done": {
        run.baselineSimulated = false;
        const baseline = ensureBaseline(run, e.provider);
        baseline.agents[e.agent] = {
          agent: e.agent,
          status: "done",
          startedAt: baseline.agents[e.agent].startedAt,
          doneAt: Date.now(),
          latencyMs: e.latency_ms,
          ttftMs: e.ttft_ms,
          tokps: e.tokps,
          tokens: e.tokens,
          tokensEstimated: e.tokens_estimated,
          usage: e.usage,
        };
        break;
      }
      case "baseline_agent_error": {
        run.baselineSimulated = false;
        const baseline = ensureBaseline(run, e.provider);
        baseline.agents[e.agent] = {
          ...baseline.agents[e.agent],
          agent: e.agent,
          status: "error",
          doneAt: Date.now(),
          error: e.message,
        };
        break;
      }
      case "baseline_done": {
        run.baselineSimulated = false;
        const baseline = ensureBaseline(run, e.provider, e.model);
        baseline.model = e.model;
        baseline.status = e.status;
        baseline.doneAt = Date.now();
        baseline.totalMs = e.total_ms;
        baseline.totalTokens = e.total_tokens;
        baseline.tokensEstimated = e.tokens_estimated;
        baseline.usage = e.usage;
        baseline.error = e.error;
        break;
      }
      case "agent_start": {
        const a = agents[e.agent];
        a.status = "running";
        a.startedAt = Date.now();
        if (e.agent === "commander") {
          run.commanderStarted = true;
          a.text = "merging agent findings"; // status line, not raw JSON
        }
        break;
      }
      case "agent_delta":
        agents[e.agent].text += e.text;
        break;
      case "agent_first_token": {
        const a = agents[e.agent];
        a.ttftMs = e.ttft_ms;
        a.ttftSource = e.ttft_source;
        break;
      }
      case "agent_done": {
        const a = agents[e.agent];
        a.status = "done";
        a.finding = e.finding;
        a.latencyMs = e.latency_ms;
        a.ttftMs = e.ttft_ms ?? a.ttftMs;
        a.ttftSource = e.ttft_source ?? a.ttftSource;
        a.tokps = e.tokps;
        a.tokens = e.tokens;
        a.tokensEstimated = e.tokens_estimated;
        a.usage = e.usage;
        a.timeInfo = e.time_info;
        a.doneAt = Date.now();
        break;
      }
      case "agent_error": {
        const a = agents[e.agent];
        a.status = "error";
        a.error = e.message;
        break;
      }
      case "commander_delta": {
        // Accumulate the raw JSON for parsing, but keep the swarm card showing a
        // clean status line rather than streaming JSON braces.
        run.commanderText += e.text;
        const a = agents.commander;
        if (run.commanderText.length > 60 && !a.text.includes("ranking")) {
          a.text = "merging agent findings\nranking remediation options";
        }
        break;
      }
      case "commander_first_token": {
        const a = agents.commander;
        a.ttftMs = e.ttft_ms;
        a.ttftSource = e.ttft_source;
        break;
      }
      case "commander_done": {
        const a = agents.commander;
        a.status = "done";
        a.latencyMs = e.latency_ms;
        a.ttftMs = e.ttft_ms ?? a.ttftMs;
        a.ttftSource = e.ttft_source ?? a.ttftSource;
        a.tokps = e.tokps;
        a.tokens = e.tokens;
        a.tokensEstimated = e.tokens_estimated;
        a.usage = e.usage;
        a.timeInfo = e.time_info;
        a.finding = "Consolidated 4 agent reports into a ranked action plan.";
        a.text = "merging agent findings\nranking remediation options\n✓ action plan ready";
        a.doneAt = Date.now();
        run.plan = e.plan;
        run.commanderDegraded = e.degraded;
        run.commanderDoneAt = Date.now();
        break;
      }
      case "run_done":
        run.running = false;
        run.done = true;
        run.totalMs = e.total_ms;
        run.totalTokens = e.total_tokens;
        run.baselineSimulated = e.baseline_simulated;
        run.tokensEstimated = e.tokens_estimated;
        run.usage = e.usage;
        break;
    }
  }, []);

  const loadSampleIncident = useCallback(async (sampleId: SampleIncidentId) => {
    setSampleLoading(true);
    setSampleError(null);
    setSelectedSampleId(sampleId);
    try {
      const sample = getSampleIncidentDefinition(sampleId);
      const screenshots = await Promise.all(
        sample.screenshots.map(async (shot) => {
          const res = await fetch(shot.path);
          if (!res.ok) throw new Error(`${shot.path} returned ${res.status}`);
          return {
            id: shot.id,
            label: shot.label,
            mime_type: shot.mime_type,
            data_url: await readBlobAsDataUrl(await res.blob()),
          };
        }),
      );
      setIncident(sample.createPacket(screenshots));
    } catch (err) {
      setSampleError(String(err instanceof Error ? err.message : err));
    } finally {
      setSampleLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSampleIncident(DEFAULT_SAMPLE_INCIDENT_ID);
  }, [loadSampleIncident]);

  const run = useCallback(async () => {
    if (!incident) return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const packet = incident;

    agentsRef.current = emptyAgents();
    const startedAt = Date.now();
    runRef.current = { ...emptyRun(), runId: `run-${startedAt.toString(36)}`, running: true, startedAt };
    setView("analysis");
    startLoop();
    bump();

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packet }),
        signal: ac.signal,
      });
      if (!res.body) throw new Error("no stream");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            applyEvent(JSON.parse(line) as AnalyzeEvent);
            bump();
          } catch {
            /* partial frame */
          }
        }
      }
    } catch {
      if (!ac.signal.aborted) {
        runRef.current.running = false;
        runRef.current.done = true;
      }
    } finally {
      runRef.current.running = false;
      bump();
    }
  }, [applyEvent, bump, incident, startLoop]);

  useEffect(() => {
    return () => {
      stopLoop();
      abortRef.current?.abort();
    };
  }, [stopLoop]);

  // ---- derive view models for this frame ----
  const now = Date.now();
  const r = runRef.current;
  const agentVMs = ORDER.map((id) => deriveAgentVM(id, agentsRef.current[id], now));

  let aggTokps = 0;
  for (const vm of agentVMs) if (vm.status === "running" && vm.tokps) aggTokps += vm.tokps;
  const aggLabel = r.running && aggTokps > 0 ? aggTokps.toLocaleString() : r.done ? "0" : "—";

  const elapsedMs = r.startedAt ? (r.done && r.totalMs ? r.totalMs : now - r.startedAt) : 0;
  const elapsed = (elapsedMs / 1000).toFixed(1);

  const revealStep = r.commanderDoneAt ? Math.min(6, Math.floor((now - r.commanderDoneAt) / 320) + 1) : 0;

  const footerNote =
    r.mode === "live"
      ? `live inference · ${r.model || "gemma-4-31b"} on Cerebras`
      : r.mode === "demo"
        ? "demo playback · canned run, not live inference"
        : "gemma-4-31b on Cerebras · idle";

  const runVM = {
    runId: r.runId,
    mode: r.mode,
    model: r.model,
    reason: r.reason,
    baselineSimulated: r.baselineSimulated,
    running: r.running,
    done: r.done,
    startedAt: r.startedAt,
    totalMs: r.totalMs,
    totalTokens: r.totalTokens,
    tokensEstimated: r.tokensEstimated,
    usage: r.usage,
    commanderText: r.commanderText,
    commanderStarted: r.commanderStarted,
    commanderDegraded: r.commanderDegraded,
    plan: r.plan,
    commanderDoneAt: r.commanderDoneAt,
    baseline: r.baseline,
  };

  return (
    <div
      className="il-app-shell"
      style={{
        minHeight: "100vh",
        background: C.bg,
        fontFamily: FONT.sans,
        color: C.ink,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <TopBar
        view={view}
        setView={setView}
        showSpeedTab
        aggTokps={aggLabel}
        elapsed={elapsed}
        mode={r.mode}
        model={r.model}
      />

      {view === "intake" &&
        (incident ? (
          <IntakeView
            incident={incident}
            onIncidentChange={setIncident}
            onRun={run}
            sampleIncidents={SAMPLE_INCIDENTS}
            selectedSampleId={selectedSampleId}
            onSampleSelect={(sampleId) => void loadSampleIncident(sampleId)}
            onResetSample={() => void loadSampleIncident(selectedSampleId)}
            sampleLoading={sampleLoading}
            sampleError={sampleError}
          />
        ) : (
          <main style={{ padding: "26px 28px 40px", maxWidth: 1180, width: "100%", margin: "0 auto" }}>
            <div
              style={{
                background: C.panel,
                border: `1px solid ${C.border2}`,
                borderRadius: 0,
                padding: 18,
                color: C.muted,
                fontFamily: FONT.mono,
                fontSize: 12,
              }}
            >
              {sampleError ? `Couldn't load this incident: ${sampleError}` : "Loading packet…"}
            </div>
          </main>
        ))}
      {view === "analysis" && incident && (
        <AnalysisView
          agents={agentVMs}
          run={runVM}
          revealStep={revealStep}
          incident={incident}
          elapsed={elapsed}
          onRerun={run}
        />
      )}
      {view === "speed" && (
        <SpeedView
          runId={r.runId}
          cerTotalMs={r.totalMs ?? 4200}
          mode={r.mode}
          model={r.model}
          totalTokens={r.totalTokens}
          tokensEstimated={r.tokensEstimated}
          agents={agentVMs}
          baselineSimulated={r.baselineSimulated}
          baseline={r.baseline}
        />
      )}

      <footer
        className="il-footer"
        style={{
          marginTop: "auto",
          padding: "14px 22px",
          borderTop: `1px solid ${C.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontFamily: FONT.mono,
          fontSize: 10.5,
          color: C.faint2,
        }}
      >
        <span>Incident Lens · 5-agent analysis</span>
        <span>{footerNote}</span>
      </footer>
    </div>
  );
}
