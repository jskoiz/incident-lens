"use client";
import Image from "next/image";
import { C, FONT } from "@/lib/theme";
import { IncidentPacket } from "@/lib/types";
import { buildPlanMarkdownFilename, exportPlanMarkdown } from "@/lib/exportPlan";
import { AgentVM, RunVM } from "./vm";

export function AnalysisView({
  agents,
  run,
  revealStep,
  incident,
  elapsed,
  onRerun,
}: {
  agents: AgentVM[]; // all 5, in order vision/log/runbook/risk/commander
  run: RunVM;
  revealStep: number;
  incident: IncidentPacket;
  elapsed: string;
  onRerun: () => void;
}) {
  const vision = agents[0];
  const screenshot = incident.screenshots[0];
  const visionSeen = vision.status === "running" || vision.status === "done";
  const visionCaption =
    vision.status === "done"
      ? vision.finding ||
        "Read the dashboard screenshot — localized the visible incident anomaly."
      : vision.status === "running"
        ? "Reading dashboard screenshot — scanning latency panels and status tiles…"
        : "Awaiting run — drop a Grafana or status-page screenshot above.";

  const baselineRunning = run.baseline?.status === "running";
  const baselineComplete = run.baseline?.status === "complete";
  const runDotColor = baselineRunning ? C.accent : run.done ? C.ink2 : run.running ? C.accent : C.faint;
  const runLabel = baselineRunning
    ? "OpenAI comparison measuring..."
    : run.done
      ? "Provider requests complete"
      : run.running
        ? "Cerebras stream active..."
        : "Idle, start triage";
  const modeColor = run.mode === "live" ? C.accent : C.muted;
  const plan = run.plan;
  const openQuestions = plan?.open_questions ?? [];
  const exportPlan = () => {
    if (!plan) return;
    const generatedAt = new Date().toISOString();
    const markdown = exportPlanMarkdown({
      incident,
      plan,
      run: {
        generatedAt,
        mode: run.mode,
        model: run.model,
        totalMs: run.totalMs,
        totalTokens: run.totalTokens,
        tokensEstimated: run.tokensEstimated,
        baselineSimulated: run.baselineSimulated,
        usage: run.usage,
      },
    });
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = buildPlanMarkdownFilename(incident, generatedAt);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="il-main il-main-analysis">
      {/* run controls */}
      <div className="il-analysis-controls" style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: runDotColor,
              animation: run.running ? "ilPulse 1.2s infinite" : "none",
            }}
          />
          <span style={{ fontSize: 13, fontWeight: 500, color: C.ink2, fontFamily: FONT.mono }}>{runLabel}</span>
        </div>
        <span style={{ fontSize: 11, color: C.faint, fontFamily: FONT.mono }}>
          {incident.severity} · {incident.incident_id} · 5 agents
        </span>
        {run.runId && (
          <span style={{ fontSize: 10.5, color: C.faint, fontFamily: FONT.mono }}>
            {run.runId}
          </span>
        )}
        {run.mode && (
          <span
            style={{
              fontSize: 9,
              fontWeight: 600,
              letterSpacing: ".08em",
              fontFamily: FONT.mono,
              color: modeColor,
              border: "1px solid currentColor",
              borderRadius: 0,
              padding: "3px 8px",
            }}
            title={run.reason}
          >
            {run.mode === "live" ? "● LIVE INFERENCE" : "▶ DEMO PLAYBACK"}
          </span>
        )}
        {baselineComplete && (
          <span
            style={{
              fontSize: 9,
              fontWeight: 600,
              letterSpacing: ".08em",
              fontFamily: FONT.mono,
              color: C.ink2,
              border: `1px solid ${C.chipBorder}`,
              borderRadius: 0,
              padding: "3px 8px",
            }}
          >
            OPENAI MEASURED
          </span>
        )}
        <div style={{ flex: 1 }} />
        <button
          onClick={onRerun}
          className="il-btn-ghost"
          style={{
            border: `1px solid ${C.borderBtn}`,
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 500,
            color: C.ink2,
            background: C.panel,
            padding: "8px 15px",
            borderRadius: 0,
            transition: "border-color .15s, color .15s",
          }}
        >
          ↻ Re-run
        </button>
      </div>

      {(run.running || run.done || run.mode) && <RunProofPanel agents={agents} run={run} elapsed={elapsed} />}

      {/* vision multimodal input */}
      <div
        className="il-vision-panel"
        style={{
          display: "flex",
          gap: 18,
          alignItems: "center",
          background: C.panel,
          border: `1px solid ${C.border2}`,
          borderRadius: 0,
          padding: 14,
          marginBottom: 14,
        }}
      >
        <div className="il-vision-shot" style={{ position: "relative", width: 288, height: 152, flex: "none" }}>
          {screenshot ? (
            <Image
              src={screenshot.data_url}
              alt={screenshot.label}
              fill
              unoptimized
              sizes="288px"
              style={{
                objectFit: "cover",
                objectPosition: "top",
                borderRadius: 0,
                border: `1px solid ${C.border}`,
                display: "block",
              }}
            />
          ) : (
            <div
              style={{
                width: "100%",
                height: "100%",
                borderRadius: 0,
                border: `1px dashed ${C.border2}`,
                display: "grid",
                placeItems: "center",
                color: C.faint,
                fontFamily: FONT.mono,
                fontSize: 11,
              }}
            >
              no image attached
            </div>
          )}
          {visionSeen && (
            <div
              className="il-fade"
              style={{
                position: "absolute",
                top: "22%",
                left: "45%",
                width: "44%",
                height: "54%",
                border: `1.5px solid ${C.accent}`,
                borderRadius: 0,
                pointerEvents: "none",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: -20,
                  left: -1,
                  background: C.accent,
                  color: C.bg,
                  fontFamily: FONT.mono,
                  fontSize: 9,
                  fontWeight: 600,
                  padding: "2px 6px",
                  borderRadius: 0,
                  whiteSpace: "nowrap",
                }}
              >
                vision focus
              </span>
            </div>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 9,
              fontWeight: 600,
              letterSpacing: ".12em",
              fontFamily: FONT.mono,
              color: C.muted,
              marginBottom: 9,
            }}
          >
            VISION AGENT · MULTIMODAL INPUT
          </div>
          <div style={{ fontSize: 13.5, color: C.ink2, lineHeight: 1.55 }}>{visionCaption}</div>
          <div style={{ fontSize: 10.5, color: C.faint, fontFamily: FONT.mono, marginTop: 10 }}>
            image_url · base64 data URI · gemma-4-31b vision
          </div>
        </div>
      </div>

      {/* agent swarm */}
      <div className="il-agent-grid">
        {agents.map((a) => (
          <AgentCard key={a.id} a={a} />
        ))}
      </div>

      {/* commander report */}
      {run.commanderStarted && plan && (
        <div
          className="il-fade"
          style={{
            marginTop: 14,
            background: C.panel,
            border: `1px solid ${C.borderEmph}`,
            borderRadius: 0,
            padding: "20px 22px",
          }}
        >
          <div
            className="il-commander-header"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 11,
              marginBottom: 18,
              paddingBottom: 16,
              borderBottom: `1px solid ${C.border2}`,
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: C.accent, flex: "none" }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: ".03em", color: C.ink }}>
                COMMANDER · FINAL ACTION PLAN
              </div>
              <div style={{ fontSize: 10.5, color: C.faint, fontFamily: FONT.mono, marginTop: 4 }}>
                {run.done
                  ? `merged Vision · Log · Runbook · Risk → resolved in ${elapsed}s · ${run.totalTokens.toLocaleString()} tokens`
                  : "merging findings from 4 agents…"}
              </div>
              {run.commanderDegraded && (
                <div style={{ fontSize: 10, color: C.muted, fontFamily: FONT.mono, marginTop: 3 }}>
                  ⚠ commander call failed — showing deterministic fallback plan
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={exportPlan}
              className="il-btn-ghost"
              style={{
                border: `1px solid ${C.borderBtn}`,
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 500,
                color: C.ink2,
                background: C.panelAlt,
                padding: "8px 12px",
                borderRadius: 0,
                whiteSpace: "nowrap",
                transition: "border-color .15s, color .15s",
              }}
            >
              Export plan
            </button>
            <div className="il-commander-confidence" style={{ textAlign: "right" }}>
              <div style={{ fontSize: 9, color: C.faint, fontFamily: FONT.mono, letterSpacing: ".08em" }}>
                CONFIDENCE
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, color: C.ink, fontFamily: FONT.mono, lineHeight: 1.1 }}>
                {plan.confidence}
              </div>
            </div>
          </div>

          <div className="il-commander-grid">
            {/* triage */}
            {revealStep >= 1 && (
              <div
                className="il-fade"
                style={{
                  gridColumn: "1 / -1",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  background: C.panelAlt,
                  border: `1px solid ${C.border}`,
                  borderRadius: 0,
                  padding: "12px 15px",
                  flexWrap: "wrap",
                }}
              >
                <Label color={C.muted}>TRIAGE</Label>
                <span style={{ fontSize: 12.5, color: C.ink2, fontFamily: FONT.mono }}>{plan.triage}</span>
                <span style={{ flex: 1 }} />
                {plan.triage_sources.map((s) => (
                  <SrcChip key={s.label}>{s.label}</SrcChip>
                ))}
              </div>
            )}

            {/* root cause */}
            {revealStep >= 2 && (
              <div
                className="il-fade"
                style={{
                  gridColumn: "1 / -1",
                  background: C.panelAlt,
                  border: `1px solid ${C.border}`,
                  borderLeft: `2px solid ${C.red}`,
                  borderRadius: 0,
                  padding: "14px 16px",
                }}
              >
                <Label color={C.red}>MOST LIKELY ROOT CAUSE</Label>
                <div style={{ fontSize: 14, lineHeight: 1.55, color: C.ink, marginTop: 8 }}>{plan.root_cause}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 12, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 9, color: C.faint, fontFamily: FONT.mono }}>synthesized by Commander from</span>
                  {plan.root_sources.map((s) => (
                    <SrcChip key={s.label}>{s.label}</SrcChip>
                  ))}
                </div>
              </div>
            )}

            {/* disagreements / open questions */}
            {revealStep >= 3 && openQuestions.length > 0 && (
              <div
                className="il-fade"
                style={{
                  gridColumn: "1 / -1",
                  background: C.panelAlt,
                  border: `1px solid ${C.border}`,
                  borderRadius: 0,
                  padding: "13px 16px",
                }}
              >
                <div style={{ marginBottom: 10 }}>
                  <Label color={C.muted}>DISAGREEMENTS / OPEN QUESTIONS</Label>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {openQuestions.map((q, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 9 }}>
                      <span style={{ color: C.muted, fontFamily: FONT.mono, fontSize: 11, flex: "none" }}>?</span>
                      <span style={{ flex: 1, fontSize: 12.5, color: C.ink2, lineHeight: 1.45 }}>{q.text}</span>
                      {q.src && <SrcChip>{q.src}</SrcChip>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* blast radius */}
            {revealStep >= 3 && (
              <div
                className="il-fade"
                style={{ background: C.panelAlt, border: `1px solid ${C.border}`, borderRadius: 0, padding: "14px 16px" }}
              >
                <div style={{ marginBottom: 11 }}>
                  <Label color={C.muted}>BLAST RADIUS</Label>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
                  {plan.blast.map((b, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 9 }}>
                      <span style={{ width: 5, height: 5, borderRadius: "50%", background: b.color, flex: "none" }} />
                      <span style={{ flex: 1, fontSize: 12.5, color: C.ink2 }}>{b.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* fix */}
            {revealStep >= 4 && (
              <div
                className="il-fade"
                style={{ background: C.panelAlt, border: `1px solid ${C.border}`, borderRadius: 0, padding: "14px 16px" }}
              >
                <Label color={C.muted}>SUGGESTED FIX</Label>
                <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 11 }}>
                  {plan.fix_steps.map((s) => (
                    <div key={s.n} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 0,
                          background: "#16181d",
                          border: `1px solid ${C.chipBorder}`,
                          color: C.ink2,
                          fontFamily: FONT.mono,
                          fontSize: 10,
                          fontWeight: 600,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flex: "none",
                        }}
                      >
                        {s.n}
                      </span>
                      <span style={{ flex: 1, fontSize: 12.5, color: C.ink2, lineHeight: 1.4 }}>{s.text}</span>
                      <SrcChip>{s.src}</SrcChip>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* commands */}
            {revealStep >= 5 && (
              <div
                className="il-fade"
                style={{
                  gridColumn: "1 / -1",
                  background: C.inset,
                  border: `1px solid ${C.border}`,
                  borderRadius: 0,
                  padding: "14px 16px",
                }}
              >
                <div style={{ marginBottom: 11 }}>
                  <Label color={C.muted}>COMMANDS / CHECKS TO RUN NEXT</Label>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {plan.commands.map((c, i) => (
                    <div
                      key={i}
                      className="il-command-line"
                      style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: FONT.mono, fontSize: 12, color: C.ink2 }}
                    >
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ color: C.faint }}>$ </span>
                        {c.cmd}
                      </span>
                      {c.src && <SrcChip>{c.src}</SrcChip>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* support message */}
            {revealStep >= 6 && (
              <div
                className="il-fade"
                style={{ background: C.panelAlt, border: `1px solid ${C.border}`, borderRadius: 0, padding: "14px 16px" }}
              >
                <Label color={C.muted}>CUSTOMER STATUS MESSAGE</Label>
                <div style={{ fontSize: 12.5, color: C.ink2, lineHeight: 1.55, marginTop: 10 }}>{plan.support_message}</div>
              </div>
            )}

            {/* postmortem outline */}
            {revealStep >= 6 && (
              <div
                className="il-fade"
                style={{ background: C.panelAlt, border: `1px solid ${C.border}`, borderRadius: 0, padding: "14px 16px" }}
              >
                <Label color={C.muted}>POSTMORTEM OUTLINE</Label>
                <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 10 }}>
                  {plan.postmortem_outline.map((p, i) => (
                    <div key={i} style={{ display: "flex", gap: 8, fontSize: 12, color: C.muted, lineHeight: 1.4 }}>
                      <span style={{ color: C.faint, fontFamily: FONT.mono, flex: "none" }}>›</span>
                      <span>{p}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

function RunProofPanel({ agents, run, elapsed }: { agents: AgentVM[]; run: RunVM; elapsed: string }) {
  const modeText =
    run.mode === "live" ? "LIVE INFERENCE" : run.mode === "demo" ? "DEMO PLAYBACK" : "WAITING FOR FIRST TOKEN";
  const modeColor = run.mode === "live" ? C.accent : run.mode === "demo" ? C.muted : C.faint;
  // Per-agent throughput qualifier: demo numbers are playback; live numbers are
  // "est" until the provider returns a usage chunk.
  const telemetryNote = run.mode === "demo" ? "playback" : run.tokensEstimated ? "est" : "";
  const baselineCaption = run.baselineSimulated
    ? "simulated baseline"
    : run.baseline?.status === "complete"
      ? "live OpenAI comparison measured"
      : run.baseline?.status === "failed"
        ? "OpenAI comparison failed"
        : "OpenAI comparison measuring";
  const proofCaption =
    run.mode === "live"
      ? run.tokensEstimated
        ? `live Cerebras run · latency measured; token counts estimated · ${baselineCaption}`
        : `live Cerebras telemetry · measured per agent · ${baselineCaption}`
      : run.mode === "demo"
        ? `deterministic demo playback · Cerebras figures are playback · ${baselineCaption}`
        : "awaiting first token...";
  const runtime = run.done && run.totalMs ? formatMs(run.totalMs) : `${elapsed}s`;
  const totalTokens =
    typeof run.usage?.total_tokens === "number"
      ? `${run.usage.total_tokens.toLocaleString()} API total`
      : run.totalTokens
        ? `${run.totalTokens.toLocaleString()} output`
        : "pending";
  const firstToken = firstTokenAgent(agents);
  const firstTokenValue = firstToken
    ? `${formatMs(firstToken.ttftMs)} ${formatTtftSource(firstToken)}`
    : run.mode === "demo"
      ? "playback pending"
      : "pending";
  const baselineValue = run.baselineSimulated
    ? "SIMULATED FALLBACK"
    : run.baseline?.status === "complete"
      ? "OPENAI MEASURED"
      : run.baseline?.status === "running"
        ? "OPENAI RUNNING"
        : run.baseline?.status === "failed"
          ? "OPENAI FAILED"
          : "OPENAI PENDING";

  return (
    <section
      style={{
        background: C.panelAlt,
        border: `1px solid ${C.border2}`,
        borderRadius: 0,
        padding: "13px 14px",
        marginBottom: 14,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 11 }}>
        <Label color={C.muted}>PROVIDER ACTIVITY</Label>
        <span style={{ fontSize: 10.5, color: C.faint, fontFamily: FONT.mono }}>
          {run.runId ? `${run.runId} · ` : ""}
          {proofCaption}
        </span>
      </div>

      <div className="il-proof-grid" style={{ display: "grid", gridTemplateColumns: "repeat(6,minmax(0,1fr))", gap: 8, marginBottom: 8 }}>
        <ProofMetric label="MODEL" value={run.model || "pending"} color={C.ink2} />
        <ProofMetric label="RUN MODE" value={modeText} color={modeColor} />
        <ProofMetric label="FIRST TOKEN" value={firstTokenValue} color={C.ink2} />
        <ProofMetric label="TOTAL RUNTIME" value={runtime} color={C.ink2} />
        <ProofMetric label="TOTAL TOKENS" value={totalTokens} color={C.ink2} />
        <ProofMetric
          label="COMPARISON"
          value={baselineValue}
          color={run.baselineSimulated ? C.muted : run.baseline?.status === "failed" ? C.red : C.ink2}
        />
      </div>

      <ProviderCallStrip agents={agents} run={run} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 8 }}>
        {agents.map((a) => {
          const timeInfo = formatTimeInfo(a.timeInfo);
          const usage = formatUsage(a.usage, a.tokens);
          const ttft = formatTtft(a);
          return (
            <div
              key={a.id}
              title={[ttft ? `first token ${ttft}` : "", usage, timeInfo].filter(Boolean).join(" · ")}
              style={{
                minWidth: 0,
                border: `1px solid ${C.border}`,
                borderRadius: 0,
                padding: "9px 10px",
                background: C.inset,
              }}
            >
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 600,
                  color: C.ink2,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  marginBottom: 6,
                }}
              >
                {a.name}
              </div>
              <div style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.muted, lineHeight: 1.7 }}>
                <div>latency {formatMs(a.latencyMs)}</div>
                <div>first token {ttft || "pending"}</div>
                <div>
                  {a.tokps ? `${a.tokps.toLocaleString()} tok/s${telemetryNote ? ` ${telemetryNote}` : ""}` : "tok/s pending"}
                </div>
                <div style={{ color: C.faint, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {usage}
                </div>
                {timeInfo && (
                  <div style={{ color: C.faint2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {timeInfo}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ProviderCallStrip({ agents, run }: { agents: AgentVM[]; run: RunVM }) {
  const commander = agents.find((agent) => agent.id === "commander");
  const openAIStatus = run.baselineSimulated
    ? "not configured"
    : run.baseline?.status === "complete"
      ? "stream complete"
      : run.baseline?.status === "running"
        ? "request active"
        : run.baseline?.status === "failed"
          ? "request failed"
          : "pending";
  const openAIDetail = run.baseline?.status === "complete" && run.baseline.totalMs
    ? `${formatMs(run.baseline.totalMs)} · ${run.baseline.totalTokens?.toLocaleString() ?? "n/a"} tokens`
    : run.baselineSimulated
      ? "using labeled estimate"
      : "waiting for provider metrics";
  const rows = [
    {
      label: "Cerebras",
      title: run.mode === "live" ? "stream complete" : run.mode === "demo" ? "playback fallback" : "pending",
      detail: run.totalMs ? `${formatMs(run.totalMs)} · ${run.totalTokens.toLocaleString()} output tokens` : "waiting for first token",
      color: run.mode === "live" ? C.accent : run.mode === "demo" ? C.muted : C.faint,
    },
    {
      label: "OpenAI",
      title: openAIStatus,
      detail: openAIDetail,
      color: run.baseline?.status === "failed" ? C.red : run.baselineSimulated ? C.muted : C.ink2,
    },
    {
      label: "Commander",
      title: commander?.status === "done" ? "plan ready" : commander?.status === "running" ? "synthesizing" : "queued",
      detail: commander?.latencyMs ? `${formatMs(commander.latencyMs)} · evidence-backed plan` : "waiting on specialist outputs",
      color: commander?.status === "done" ? C.ink2 : commander?.status === "running" ? C.accent : C.faint,
    },
  ];
  return (
    <div
      className="il-provider-call-grid"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3,minmax(0,1fr))",
        gap: 8,
        marginBottom: 8,
      }}
    >
      {rows.map((row) => (
        <div
          key={row.label}
          style={{
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            gap: 10,
            border: `1px solid ${C.border}`,
            background: C.inset,
            padding: "9px 10px",
          }}
        >
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: row.color, flex: "none" }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10.5, color: C.ink2, fontFamily: FONT.mono, fontWeight: 600 }}>
              {row.label} · {row.title}
            </div>
            <div style={{ fontSize: 9.5, color: C.faint, fontFamily: FONT.mono, marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {row.detail}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ProofMetric({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ minWidth: 0, border: `1px solid ${C.border}`, borderRadius: 0, padding: "8px 10px", background: C.inset }}>
      <div style={{ fontSize: 8.5, color: C.faint, fontFamily: FONT.mono, letterSpacing: ".08em", marginBottom: 5 }}>
        {label}
      </div>
      <div
        style={{
          fontSize: 11.5,
          color,
          fontFamily: FONT.mono,
          fontWeight: 600,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}

function formatMs(ms?: number): string {
  if (typeof ms !== "number") return "pending";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

function firstTokenAgent(agents: AgentVM[]): AgentVM | undefined {
  return agents
    .filter((agent) => typeof agent.ttftMs === "number")
    .sort((a, b) => (a.ttftMs ?? Number.POSITIVE_INFINITY) - (b.ttftMs ?? Number.POSITIVE_INFINITY))[0];
}

function formatTtftSource(agent: AgentVM): string {
  return agent.ttftSource === "demo_playback" ? "playback" : "live measured";
}

function formatTtft(agent: AgentVM): string {
  if (typeof agent.ttftMs !== "number") return "";
  return `${formatMs(agent.ttftMs)} ${formatTtftSource(agent)}`;
}

function formatUsage(usage: AgentVM["usage"], fallbackTokens: number): string {
  if (usage) {
    const prompt = typeof usage.prompt_tokens === "number" ? usage.prompt_tokens.toLocaleString() : "n/a";
    const completion = typeof usage.completion_tokens === "number" ? usage.completion_tokens.toLocaleString() : "n/a";
    const total = typeof usage.total_tokens === "number" ? usage.total_tokens.toLocaleString() : "n/a";
    return `usage p${prompt} c${completion} t${total}`;
  }
  return fallbackTokens ? `${fallbackTokens.toLocaleString()} output tokens` : "tokens pending";
}

function formatTimeInfo(timeInfo: AgentVM["timeInfo"]): string {
  if (!timeInfo) return "";
  const keys = ["total_time", "queue_time", "prompt_time", "completion_time"];
  const parts = keys.flatMap((key) => {
    const value = timeInfo[key];
    if (typeof value !== "number") return [];
    return `${key.replace("_time", "")} ${formatSeconds(value)}`;
  });
  return parts.length ? `time_info ${parts.join(" ")}` : "";
}

function formatSeconds(value: number): string {
  return value >= 1000 ? `${Math.round(value)}ms` : `${value.toFixed(2)}s`;
}

function AgentCard({ a }: { a: AgentVM }) {
  const live = a.status === "running";
  const cardBorder = live ? C.accentBorder : a.status === "done" ? "#272a31" : "#1c1e23";
  const dotColor = live ? C.accent : a.status === "done" ? C.ink2 : a.status === "error" ? C.red : C.faint;
  return (
    <div
      className="il-agent-card"
      style={{
        background: C.panel,
        border: `1px solid ${cardBorder}`,
        borderRadius: 0,
        padding: 13,
        display: "flex",
        flexDirection: "column",
        gap: 11,
        minHeight: 236,
        transition: "border-color .2s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: dotColor, flex: "none" }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: ".04em", color: C.ink, whiteSpace: "nowrap" }}>
            {a.name}
          </div>
          <div
            style={{
              fontSize: 9.5,
              color: C.faint,
              fontFamily: FONT.mono,
              marginTop: 2,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {a.role}
          </div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 9, fontWeight: 600, letterSpacing: ".1em", fontFamily: FONT.mono, color: a.statusColor }}>
          {a.statusLabel}
        </span>
        <span style={{ fontSize: 9.5, fontFamily: FONT.mono, color: C.muted }}>
          {live && a.tokps ? `${a.tokps.toLocaleString()} tok/s` : ""}
        </span>
      </div>
      <div style={{ height: 2, background: C.border, borderRadius: 0, overflow: "hidden" }}>
        <div
          style={{
            height: "100%",
            width: `${a.progressPct}%`,
            background: C.accent,
            borderRadius: 0,
            transition: "width .14s linear",
          }}
        />
      </div>
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          gap: 5,
          fontFamily: FONT.mono,
          fontSize: 10,
          lineHeight: 1.45,
          overflow: "hidden",
        }}
      >
        {a.lines.map((l, i) => (
          <div key={i} className="il-fade" style={{ color: l.color }}>
            {l.prefix}
            {l.text}
          </div>
        ))}
      </div>
      {a.status === "done" && a.finding && (
        <div
          className="il-fade"
          style={{ fontSize: 11, color: C.ink2, borderLeft: `2px solid ${C.chipBorder}`, paddingLeft: 9, lineHeight: 1.45 }}
        >
          {a.finding}
        </div>
      )}
      {a.status === "error" && (
        <div style={{ fontSize: 10.5, color: C.red, fontFamily: FONT.mono, lineHeight: 1.45, overflowWrap: "anywhere" }}>
          {a.error ? `error: ${a.error}` : "agent error"}
        </div>
      )}
    </div>
  );
}

function Label({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span style={{ fontSize: 9, fontWeight: 600, letterSpacing: ".12em", fontFamily: FONT.mono, color, flex: "none" }}>
      {children}
    </span>
  );
}
function SrcChip({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        fontSize: 8.5,
        fontWeight: 600,
        letterSpacing: ".05em",
        fontFamily: FONT.mono,
        color: C.muted,
        border: `1px solid ${C.chipBorder}`,
        borderRadius: 0,
        padding: "1px 5px",
        flex: "none",
      }}
    >
      {children}
    </span>
  );
}
