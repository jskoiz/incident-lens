"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RunMode } from "@/lib/types";
import { C, FONT } from "@/lib/theme";
import type { AgentVM, BaselineRunVM } from "./vm";

interface RaceRow {
  name: string;
  done: boolean;
  active: boolean;
  pending: boolean;
  pct: string;
  barColor: string;
  nameColor: string;
}
interface Seg {
  name: string;
  start: number;
  end: number;
}

const AGENT_ORDER = ["vision", "log", "runbook", "risk", "commander"] as const;
const AGENT_LABEL: Record<string, string> = {
  vision: "Vision",
  log: "Log",
  runbook: "Runbook",
  risk: "Risk",
  commander: "Commander",
};
const BASELINE_TOTAL_MS = 38600; // simulated slow-GPU full-report time
const BASELINE_TOKPS = 95; // simulated baseline throughput
const ANIM_MS = 3800; // real-time duration of the race animation
const BASELINE_DONE = "#9aa0aa"; // neutral done-bar fill for the simulated baseline

function segRows(t: number, segs: Seg[], doneColor: string, dimDone: boolean): RaceRow[] {
  return segs.map((s) => {
    const done = t >= s.end;
    const active = !done && t >= s.start;
    const span = Math.max(1, s.end - s.start);
    const pct = done ? 100 : t <= s.start ? 0 : Math.min(100, ((t - s.start) / span) * 100);
    return {
      name: s.name,
      done,
      active,
      pending: !done && !active,
      pct: pct.toFixed(0) + "%",
      barColor: done ? doneColor : "#2a2d34",
      nameColor: done ? (dimDone ? C.muted : C.ink) : active ? C.ink2 : C.faint,
    };
  });
}

// Cerebras race driven by REAL per-agent latencies once a run completes. The
// timeline mirrors the orchestrator: Vision first, then Log/Runbook/Risk in
// parallel, then Commander, finishing at the real total runtime. Falls back to
// an even synthetic split only before any run (no measured latencies yet).
function cerebrasSegs(agents: AgentVM[], cerTotal: number): { segs: Seg[]; real: boolean } {
  const lat = (id: string) => {
    const a = agents.find((x) => x.id === id);
    return a && a.latencyMs ? a.latencyMs : 0;
  };
  const haveReal = AGENT_ORDER.every((id) => lat(id) > 0);
  if (!haveReal) {
    const u = cerTotal / AGENT_ORDER.length;
    return {
      real: false,
      segs: AGENT_ORDER.map((id, i) => ({ name: AGENT_LABEL[id], start: i * u, end: (i + 1) * u })),
    };
  }
  const lv = Math.min(lat("vision"), cerTotal);
  const specEnd = Math.min(lv + Math.max(lat("log"), lat("runbook"), lat("risk")), Math.max(lv, cerTotal - 1));
  const clampEnd = (e: number) => Math.min(e, cerTotal);
  return {
    real: true,
    segs: [
      { name: "Vision", start: 0, end: lv },
      { name: "Log", start: lv, end: clampEnd(lv + lat("log")) },
      { name: "Runbook", start: lv, end: clampEnd(lv + lat("runbook")) },
      { name: "Risk", start: lv, end: clampEnd(lv + lat("risk")) },
      { name: "Commander", start: specEnd, end: cerTotal },
    ],
  };
}

function baselineSegs(baseline: BaselineRunVM | undefined, baseTotal: number): { segs: Seg[]; real: boolean } {
  const lat = (id: string) => {
    const a = baseline?.agents[id as keyof BaselineRunVM["agents"]];
    return a && a.latencyMs ? a.latencyMs : 0;
  };
  const haveReal = baseline?.status === "complete" && AGENT_ORDER.every((id) => lat(id) > 0);
  if (haveReal) {
    const lv = Math.min(lat("vision"), baseTotal);
    const specEnd = Math.min(lv + Math.max(lat("log"), lat("runbook"), lat("risk")), Math.max(lv, baseTotal - 1));
    const clampEnd = (e: number) => Math.min(e, baseTotal);
    return {
      real: true,
      segs: [
        { name: "Vision", start: 0, end: lv },
        { name: "Log", start: lv, end: clampEnd(lv + lat("log")) },
        { name: "Runbook", start: lv, end: clampEnd(lv + lat("runbook")) },
        { name: "Risk", start: lv, end: clampEnd(lv + lat("risk")) },
        { name: "Commander", start: specEnd, end: baseTotal },
      ],
    };
  }
  const u = BASELINE_TOTAL_MS / AGENT_ORDER.length;
  return {
    real: false,
    segs: AGENT_ORDER.map((id, i) => ({ name: AGENT_LABEL[id], start: i * u, end: (i + 1) * u })),
  };
}

export function SpeedView({
  runId,
  cerTotalMs,
  mode,
  model,
  totalTokens,
  tokensEstimated,
  agents,
  baselineSimulated,
  baseline,
}: {
  runId?: string;
  cerTotalMs: number;
  mode: RunMode | null;
  model?: string;
  totalTokens: number;
  tokensEstimated?: boolean;
  agents: AgentVM[];
  baselineSimulated: boolean;
  baseline?: BaselineRunVM;
}) {
  const cerTotal = Math.max(1500, Math.round(cerTotalMs || 4200));
  const hasRun = mode === "live" || mode === "demo";
  const baselineComplete = baseline?.status === "complete";
  const baselineRunning = baseline?.status === "running";
  const baselineFailed = baseline?.status === "failed";
  const baselineLive = !!baseline && !baselineSimulated;
  const baseTotal = baselineComplete && baseline.totalMs ? Math.max(1000, Math.round(baseline.totalMs)) : BASELINE_TOTAL_MS;
  const raceTotal = Math.max(cerTotal, baseTotal);
  const [raceT, setRaceT] = useState(0);
  const startRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const start = useCallback(() => {
    startRef.current = Date.now();
    setRaceT(0);
    const tick = () => {
      const rt = Date.now() - startRef.current;
      if (rt >= ANIM_MS) {
        setRaceT(ANIM_MS);
        return;
      }
      setRaceT(rt);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    start();
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [baseTotal, cerTotal, start]);

  // One replay clock in comparison milliseconds. Each side freezes once its own
  // measured or simulated total is reached.
  const t = hasRun ? (raceT / ANIM_MS) * raceTotal : -1;
  const { segs: cerSegs, real: cerReal } = cerebrasSegs(agents, cerTotal);
  const cerRows = segRows(t, cerSegs, C.accent, false);
  const cerDone = hasRun && t >= cerTotal;
  const cerDoneN = cerRows.filter((r) => r.done).length;
  const { segs: baseSegs, real: baseReal } = baselineSegs(baseline, baseTotal);
  const baseRows = segRows(t, baseSegs, BASELINE_DONE, true);
  const baseDoneN = baseRows.filter((r) => r.done).length;

  const isLive = mode === "live";
  const isDemo = mode === "demo";
  const modeLabel = isLive ? "LIVE INFERENCE" : isDemo ? "DEMO PLAYBACK" : "NO RUN YET";
  const modeColor = isLive ? C.accent : isDemo ? C.muted : C.faint;
  const speedTitle = isLive
    ? baselineLive
      ? "Measured provider telemetry for this incident"
      : "Measured Cerebras telemetry with fallback comparison"
    : isDemo
      ? baselineLive
        ? "Playback packet with live OpenAI comparison"
        : "Playback packet with simulated comparison"
      : "Run triage to populate provider telemetry";
  const telemetrySource = isLive ? (tokensEstimated ? "estimated" : "measured") : isDemo ? "playback" : "pending";
  const speedNote = isDemo ? "playback" : tokensEstimated ? "est" : "";
  const cerStatus = !hasRun ? "WAITING" : cerDone ? (isDemo ? "PLAYBACK READY" : "REPORT READY") : "REPLAYING";
  const cerStatusColor = !hasRun ? C.faint : cerDone ? C.ink2 : C.accent;
  const cerElapsed = hasRun ? (Math.min(t, cerTotal) / 1000).toFixed(1) : "0.0";
  const baseElapsed = hasRun ? (Math.min(t, baseTotal) / 1000).toFixed(1) : "0.0";
  const measuredTokps = totalTokens > 0 ? Math.max(1, Math.round(totalTokens / (cerTotal / 1000))) : 0;
  const cerTokps = measuredTokps ? measuredTokps.toLocaleString() : "pending";
  // Always express the ratio as the slower side over the faster side so the
  // hero number never renders a confusing sub-1× value; the sentence below
  // names which provider actually won.
  const multiple = hasRun ? (Math.max(baseTotal, cerTotal) / Math.min(baseTotal, cerTotal)).toFixed(1) : "—";
  const baselineTokps =
    !hasRun
      ? "pending"
      : baselineComplete && baseline?.totalTokens && baseline.totalMs
      ? `${Math.max(1, Math.round(baseline.totalTokens / (baseline.totalMs / 1000))).toLocaleString()} tok/s measured`
      : baselineRunning
        ? "measuring..."
        : baselineFailed
          ? "failed"
          : `${BASELINE_TOKPS} tok/s estimated`;
  const baselineStatus = !hasRun
    ? "WAITING"
    : baselineComplete
      ? "STREAM COMPLETE"
      : baselineRunning
        ? "REQUEST ACTIVE"
        : baselineFailed
          ? "REQUEST FAILED"
          : "ESTIMATE";
  const baselineStatusColor = !hasRun ? C.faint : baselineComplete ? C.ink2 : baselineRunning ? C.accent : baselineFailed ? C.red : C.muted;
  const baselineName = !hasRun
    ? "Comparison provider"
    : baselineLive
      ? `OpenAI · ${baseline?.model ?? "model pending"} · comparison provider`
      : "Comparison provider · estimated";
  const baselineHeaderLabel = "Comparison provider";
  const baselineModeLabel = !hasRun
    ? "WAITING"
    : baselineComplete
      ? "LIVE MEASURED"
      : baselineRunning
        ? "LIVE RUNNING"
        : baselineFailed
          ? "LIVE FAILED"
          : "SIMULATED ESTIMATE";
  const comparisonText =
    !hasRun
      ? "Run live triage to capture provider event timings."
      : baselineLive && baselineComplete
      ? baseTotal >= cerTotal
        ? `Cerebras completed ${(baseTotal / cerTotal).toFixed(1)}× faster than OpenAI in this run.`
        : `OpenAI completed ${(cerTotal / baseTotal).toFixed(1)}× faster than Cerebras in this run.`
      : baselineLive && baselineRunning
        ? "OpenAI comparison is still measuring against the completed Cerebras run."
        : baselineLive && baselineFailed
          ? "OpenAI comparison failed, so the provider comparison is not complete."
          : "The measured Cerebras run is shown with an estimated comparison provider.";
  const firstToken = firstTokenAgent(agents);
  const firstTokenValue = firstToken
    ? `${formatMs(firstToken.ttftMs)} ${formatTtftSource(firstToken)}`
    : isDemo
      ? "playback pending"
      : "pending";

  return (
    <main className="il-main il-main-speed">
      <div className="il-speed-header" style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 20, gap: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: ".14em",
              color: C.faint,
              fontFamily: FONT.mono,
              marginBottom: 9,
            }}
          >
            PROVIDER TELEMETRY
          </div>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-.02em", color: C.ink }}>{speedTitle}</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 7, lineHeight: 1.45 }}>
            Primary provider: <b style={{ color: modeColor }}>{modeLabel}</b> · {baselineHeaderLabel}:{" "}
            <b style={{ color: baselineLive ? C.ink2 : C.muted }}>{baselineModeLabel}</b>
          </div>
        </div>
        <button
          onClick={start}
          className="il-btn-ghost"
          disabled={!hasRun}
          style={{
            border: `1px solid ${C.borderBtn}`,
            cursor: hasRun ? "pointer" : "not-allowed",
            fontSize: 12,
            fontWeight: 500,
            color: C.ink2,
            background: C.panel,
            padding: "9px 16px",
            borderRadius: 0,
            flex: "none",
            opacity: hasRun ? 1 : 0.55,
            transition: "border-color .15s, color .15s",
          }}
        >
          ↻ Replay timing
        </button>
      </div>

      <div
        className="il-proof-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(6,minmax(0,1fr))",
          gap: 8,
          marginBottom: 14,
          background: C.panelAlt,
          border: `1px solid ${C.border2}`,
          borderRadius: 0,
          padding: 11,
        }}
      >
        <ProofCell label="MODEL" value={model || "pending"} color={C.ink2} />
        <ProofCell label="RUN ID" value={runId || "pending"} color={C.ink2} />
        <ProofCell label="FIRST TOKEN" value={firstTokenValue} color={C.ink2} />
        <ProofCell label="RUNTIME" value={`${(cerTotal / 1000).toFixed(1)}s ${telemetrySource}`} color={C.ink2} />
        <ProofCell label="TOKENS" value={totalTokens ? `${totalTokens.toLocaleString()} completion` : "pending"} color={C.ink2} />
        <ProofCell
          label="COMPARISON"
          value={!hasRun ? "pending" : baselineLive ? `${baseline?.model ?? "OpenAI"} ${baselineModeLabel.toLowerCase()}` : "estimated fallback"}
          color={baselineLive ? C.ink2 : C.muted}
        />
      </div>

      <div className="il-speed-grid">
        {/* cerebras */}
        <div
          className="il-race-card"
          style={{
            background: C.panel,
            border: `1px solid ${C.borderEmph}`,
            borderLeft: `2px solid ${C.accent}`,
            borderRadius: 0,
            padding: "18px 20px",
            display: "flex",
            flexDirection: "column",
            gap: 15,
          }}
        >
          <div className="il-race-card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>
              Gemma 4 31B · <span style={{ color: C.accent }}>Cerebras</span>{" "}
              <span style={{ color: modeColor }}>({modeLabel.toLowerCase()})</span>
            </span>
            <StatusPill color={cerStatusColor}>{isDemo ? "PLAYBACK COMPLETE" : cerDone ? "STREAM COMPLETE" : cerStatus}</StatusPill>
          </div>
          <div className="il-race-metric" style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
            <span style={{ fontFamily: FONT.mono, fontSize: 40, fontWeight: 700, color: C.ink, lineHeight: 1 }}>
              {cerElapsed}
              <span style={{ fontSize: 18, color: C.faint }}>s</span>
            </span>
            <span style={{ fontFamily: FONT.mono, fontSize: 12, color: C.muted }}>
              {cerTokps} tok/s {telemetrySource}
            </span>
            <span style={{ fontFamily: FONT.mono, fontSize: 12, color: C.muted }}>first token {firstTokenValue}</span>
          </div>
          <RaceRows rows={cerRows} spinnerColor={C.accent} checkColor={C.accent} pendingColor="#33373f" spinSpeed={0.7} />
          <div
            style={{
              fontSize: 11.5,
              color: C.ink2,
              fontFamily: FONT.mono,
              paddingTop: 6,
              borderTop: `1px solid ${C.border2}`,
            }}
          >
            {cerDone
              ? `5 provider calls complete · action plan streamed in ${(cerTotal / 1000).toFixed(1)}s`
              : hasRun
                ? `${cerDoneN} of 5 agents complete`
                : "waiting for provider events"}
            {hasRun && cerReal ? " · timeline uses measured per-agent latency" : ""}
          </div>
        </div>

        {/* baseline */}
        <div
          className="il-race-card"
          style={{
            background: "#101116",
            border: `1px solid ${C.border2}`,
            borderRadius: 0,
            padding: "18px 20px",
            display: "flex",
            flexDirection: "column",
            gap: 15,
          }}
        >
          <div className="il-race-card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: C.muted }}>{baselineName}</span>
            <StatusPill color={baselineStatusColor}>{baselineStatus}</StatusPill>
          </div>
          <div className="il-race-metric" style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
            <span style={{ fontFamily: FONT.mono, fontSize: 40, fontWeight: 700, color: C.muted, lineHeight: 1 }}>
              {baseElapsed}
              <span style={{ fontSize: 18, color: C.faint2 }}>s</span>
            </span>
            <span style={{ fontFamily: FONT.mono, fontSize: 12, color: C.faint }}>{baselineTokps}</span>
          </div>
          <RaceRows rows={baseRows} spinnerColor={C.muted} checkColor={C.muted} pendingColor={C.borderBtn} spinSpeed={1.1} />
          <div
            style={{
              fontSize: 11.5,
              color: C.muted,
              fontFamily: FONT.mono,
              paddingTop: 6,
              borderTop: `1px solid ${C.border}`,
            }}
          >
            {hasRun
              ? `${baseDoneN} of 5 complete · ${baselineLive ? "measured" : "estimated"} ~${(baseTotal / 1000).toFixed(1)}s provider time`
              : "waiting for comparison provider events"}
            {hasRun && baseReal ? " · timeline uses measured OpenAI per-agent latency" : ""}
            {baselineFailed && baseline?.error ? ` · ${baseline.error}` : ""}
          </div>
        </div>
      </div>

      <div
        className="il-agent-proof-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5,minmax(0,1fr))",
          gap: 8,
          marginTop: 14,
        }}
      >
        {agents.map((agent) => (
          <div
            key={agent.id}
            style={{
              background: C.panelAlt,
              border: `1px solid ${C.border}`,
              borderRadius: 0,
              padding: "8px 10px",
              minWidth: 0,
              fontFamily: FONT.mono,
              fontSize: 10,
              color: C.muted,
              lineHeight: 1.5,
            }}
          >
            <div style={{ color: C.ink2, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {agent.name}
            </div>
            <div>{agent.latencyMs ? `${(agent.latencyMs / 1000).toFixed(1)}s` : "latency pending"}</div>
            <div>{formatTtft(agent) || "first token pending"}</div>
            <div>
              {agent.tokps ? `${agent.tokps.toLocaleString()} tok/s${speedNote ? ` ${speedNote}` : ""}` : "tok/s pending"}
            </div>
          </div>
        ))}
      </div>

      <div className="il-speed-summary" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 13, marginTop: 24 }}>
        <div style={{ fontFamily: FONT.mono, fontSize: 30, fontWeight: 700, color: C.ink }}>{multiple}×</div>
        <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.45 }}>
          Measured runtime ratio for this provider comparison.
          <br />
          {comparisonText}
        </div>
      </div>
      <div style={{ textAlign: "center", fontSize: 10, color: C.faint2, fontFamily: FONT.mono, marginTop: 14 }}>
        {hasRun
          ? `Timeline drawn from provider event timings for this run · ${baselineLive ? "OpenAI comparison uses live measured calls" : "comparison provider is estimated"}`
          : "Provider event timings appear here after a run"}
      </div>
    </main>
  );
}

function ProofCell({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ minWidth: 0, border: `1px solid ${C.border}`, borderRadius: 0, padding: "8px 10px", background: C.inset }}>
      <div style={{ fontSize: 8.5, color: C.faint, fontFamily: FONT.mono, letterSpacing: ".08em", marginBottom: 5 }}>
        {label}
      </div>
      <div
        title={value}
        style={{
          fontSize: 11.5,
          color,
          fontFamily: FONT.mono,
          fontWeight: 600,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {value}
      </div>
    </div>
  );
}

function firstTokenAgent(agents: AgentVM[]): AgentVM | undefined {
  return agents
    .filter((agent) => typeof agent.ttftMs === "number")
    .sort((a, b) => (a.ttftMs ?? Number.POSITIVE_INFINITY) - (b.ttftMs ?? Number.POSITIVE_INFINITY))[0];
}

function formatMs(ms?: number): string {
  if (typeof ms !== "number") return "pending";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

function formatTtftSource(agent: AgentVM): string {
  return agent.ttftSource === "demo_playback" ? "playback" : "live measured";
}

function formatTtft(agent: AgentVM): string {
  if (typeof agent.ttftMs !== "number") return "";
  return `first token ${formatMs(agent.ttftMs)} ${formatTtftSource(agent)}`;
}

function RaceRows({
  rows,
  spinnerColor,
  checkColor,
  pendingColor,
  spinSpeed,
}: {
  rows: RaceRow[];
  spinnerColor: string;
  checkColor: string;
  pendingColor: string;
  spinSpeed: number;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
      {rows.map((row) => (
        <div key={row.name} style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <span style={{ width: 16, height: 16, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
            {row.done ? (
              <span style={{ color: checkColor, fontSize: 12 }}>✓</span>
            ) : row.active ? (
              <span
                style={{
                  width: 11,
                  height: 11,
                  border: `1.5px solid ${C.chipBorder}`,
                  borderTopColor: spinnerColor,
                  borderRadius: "50%",
                  display: "block",
                  animation: `ilSpin ${spinSpeed}s linear infinite`,
                }}
              />
            ) : (
              <span style={{ width: 5, height: 5, borderRadius: "50%", background: pendingColor }} />
            )}
          </span>
          <span style={{ fontSize: 12, color: row.nameColor, fontFamily: FONT.mono, width: 84, flex: "none" }}>
            {row.name}
          </span>
          <span style={{ flex: 1, minWidth: 34, height: 4, background: C.inset, borderRadius: 0, overflow: "hidden" }}>
            <span
              style={{ display: "block", height: "100%", width: row.pct, background: row.barColor, transition: "width .12s linear" }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}

function StatusPill({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span
      style={{
        fontSize: 9,
        fontWeight: 600,
        letterSpacing: ".08em",
        fontFamily: FONT.mono,
        color,
        border: "1px solid currentColor",
        borderRadius: 0,
        padding: "3px 8px",
      }}
    >
      {children}
    </span>
  );
}
