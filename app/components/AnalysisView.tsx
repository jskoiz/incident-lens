"use client";
import Image from "next/image";
import { C, FONT } from "@/lib/theme";
import { IncidentPacket } from "@/lib/types";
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
        "Read the dashboard screenshot — localized a p95 latency spike and a checkout success drop."
      : vision.status === "running"
        ? "Reading dashboard screenshot — scanning latency panels and status tiles…"
        : "Awaiting run — drop a Grafana or status-page screenshot above.";

  const runDotColor = run.done ? C.green : run.running ? C.blue : C.faint2;
  const runLabel = run.done ? "Analysis complete" : run.running ? "Swarm analyzing…" : "Idle — press Run";
  const plan = run.plan;

  return (
    <main style={{ padding: "22px 28px 44px", maxWidth: 1320, width: "100%", margin: "0 auto" }}>
      {/* run controls */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: "50%",
              background: runDotColor,
              boxShadow: `0 0 9px ${runDotColor}`,
              animation: run.running ? "ilPulse 1.2s infinite" : "none",
            }}
          />
          <span style={{ fontSize: 13, fontWeight: 600, color: C.text2, fontFamily: FONT.mono }}>{runLabel}</span>
        </div>
        <span style={{ fontSize: 11, color: C.faint, fontFamily: FONT.mono }}>
          {incident.severity} · {incident.incident_id} · 5 agents
        </span>
        {run.mode && (
          <span
            style={{
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: ".08em",
              fontFamily: FONT.mono,
              color: run.mode === "live" ? C.green : C.amber,
              border: `1px solid ${run.mode === "live" ? C.green : C.amber}`,
              borderRadius: 5,
              padding: "3px 8px",
            }}
            title={run.reason}
          >
            {run.mode === "live" ? "● LIVE INFERENCE" : "▶ DEMO PLAYBACK"}
          </span>
        )}
        <div style={{ flex: 1 }} />
        <button
          onClick={onRerun}
          className="il-btn-ghost"
          style={{
            border: `1px solid #2a3140`,
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 600,
            color: C.text2,
            background: C.panel,
            padding: "8px 15px",
            borderRadius: 8,
          }}
        >
          ↻ Re-run
        </button>
      </div>

      {/* vision multimodal input */}
      <div
        style={{
          display: "flex",
          gap: 18,
          alignItems: "center",
          background: C.panel,
          border: `1px solid ${C.border2}`,
          borderRadius: 11,
          padding: 14,
          marginBottom: 14,
        }}
      >
        <div style={{ position: "relative", width: 288, height: 152, flex: "none" }}>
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
                borderRadius: 8,
                border: `1px solid ${C.border}`,
                display: "block",
              }}
            />
          ) : (
            <div
              style={{
                width: "100%",
                height: "100%",
                borderRadius: 8,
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
                border: `2px solid ${C.blue}`,
                borderRadius: 5,
                boxShadow: `0 0 0 2px rgba(91,200,245,.16),0 0 18px rgba(91,200,245,.45)`,
                pointerEvents: "none",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: -21,
                  left: -2,
                  background: C.blue,
                  color: "#06121a",
                  fontFamily: FONT.mono,
                  fontSize: 9.5,
                  fontWeight: 700,
                  padding: "2px 6px",
                  borderRadius: 4,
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
              fontWeight: 700,
              letterSpacing: ".1em",
              fontFamily: FONT.mono,
              color: C.blue,
              marginBottom: 9,
            }}
          >
            VISION AGENT · MULTIMODAL INPUT
          </div>
          <div style={{ fontSize: 13.5, color: C.text2, lineHeight: 1.55 }}>{visionCaption}</div>
          <div style={{ fontSize: 10.5, color: C.faint, fontFamily: FONT.mono, marginTop: 10 }}>
            image_url · base64 data URI · gemma-4-31b vision
          </div>
        </div>
      </div>

      {/* agent swarm */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 12 }}>
        {agents.map((a) => (
          <AgentCard key={a.id} a={a} />
        ))}
      </div>

      {/* commander report */}
      {run.commanderStarted && plan && (
        <div
          className="il-fade"
          style={{
            marginTop: 16,
            background: "linear-gradient(180deg,#12161e,#0f131a)",
            border: `1px solid ${C.border3}`,
            borderRadius: 13,
            padding: "20px 22px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 11,
              marginBottom: 18,
              paddingBottom: 16,
              borderBottom: "1px solid #1c222d",
            }}
          >
            <span style={{ width: 9, height: 9, borderRadius: 2, background: C.green, boxShadow: `0 0 9px ${C.green}` }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, letterSpacing: ".02em" }}>
                COMMANDER · Final Action Plan
              </div>
              <div style={{ fontSize: 10.5, color: C.faint, fontFamily: FONT.mono, marginTop: 3 }}>
                {run.done
                  ? `merged Vision · Log · Runbook · Risk → resolved in ${elapsed}s · ${run.totalTokens.toLocaleString()} tokens`
                  : "merging findings from 4 agents…"}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 9, color: C.faint, fontFamily: FONT.mono, letterSpacing: ".08em" }}>
                CONFIDENCE
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, color: C.green, fontFamily: FONT.mono, lineHeight: 1.1 }}>
                {plan.confidence}
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 13 }}>
            {/* triage */}
            {revealStep >= 1 && (
              <div
                className="il-fade"
                style={{
                  gridColumn: "span 2",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  background: C.panelAlt,
                  border: `1px solid ${C.border}`,
                  borderRadius: 9,
                  padding: "12px 15px",
                  flexWrap: "wrap",
                }}
              >
                <Label color={C.muted}>TRIAGE</Label>
                <span style={{ fontSize: 12.5, color: C.text2, fontFamily: FONT.mono }}>{plan.triage}</span>
                <span style={{ flex: 1 }} />
                {plan.triage_sources.map((s) => (
                  <SrcChip key={s.label} color={s.color}>
                    {s.label}
                  </SrcChip>
                ))}
              </div>
            )}

            {/* root cause */}
            {revealStep >= 2 && (
              <div
                className="il-fade"
                style={{
                  gridColumn: "span 2",
                  background: "rgba(251,90,60,.06)",
                  border: "1px solid rgba(251,90,60,.22)",
                  borderLeft: `3px solid ${C.orangeDeep}`,
                  borderRadius: 9,
                  padding: "14px 16px",
                }}
              >
                <Label color={C.orangeDeep}>MOST LIKELY ROOT CAUSE</Label>
                <div style={{ fontSize: 14, lineHeight: 1.55, color: C.textHi, marginTop: 7 }}>{plan.root_cause}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 12, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 9, color: "#7a8294", fontFamily: FONT.mono }}>
                    synthesized by Commander from
                  </span>
                  {plan.root_sources.map((s) => (
                    <SrcChip key={s.label} color={s.color}>
                      {s.label}
                    </SrcChip>
                  ))}
                </div>
              </div>
            )}

            {/* blast radius */}
            {revealStep >= 3 && (
              <div
                className="il-fade"
                style={{ background: C.panelAlt, border: `1px solid ${C.border}`, borderRadius: 9, padding: "14px 16px" }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 11 }}>
                  <Label color={C.amber}>BLAST RADIUS</Label>
                  <SrcChip color={C.red}>RISK</SrcChip>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
                  {plan.blast.map((b, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 9 }}>
                      <span style={{ width: 6, height: 6, borderRadius: "50%", background: b.color, flex: "none" }} />
                      <span style={{ fontSize: 12.5, color: C.text2 }}>{b.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* fix */}
            {revealStep >= 4 && (
              <div
                className="il-fade"
                style={{ background: C.panelAlt, border: `1px solid ${C.border}`, borderRadius: 9, padding: "14px 16px" }}
              >
                <Label color={C.green}>SUGGESTED FIX</Label>
                <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 11 }}>
                  {plan.fix_steps.map((s) => (
                    <div key={s.n} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 5,
                          background: "rgba(94,217,154,.13)",
                          color: C.green,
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
                      <span style={{ flex: 1, fontSize: 12.5, color: C.text2, lineHeight: 1.4 }}>{s.text}</span>
                      <SrcChip color={s.srcColor}>{s.src}</SrcChip>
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
                  gridColumn: "span 2",
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  borderRadius: 9,
                  padding: "14px 16px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 11 }}>
                  <Label color={C.blue}>COMMANDS / CHECKS TO RUN NEXT</Label>
                  <SrcChip color={C.purple}>RUNBOOK</SrcChip>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                  {plan.commands.map((c, i) => (
                    <div key={i} style={{ fontFamily: FONT.mono, fontSize: 12, color: C.text2 }}>
                      <span style={{ color: C.green }}>$ </span>
                      {c.cmd}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* support message */}
            {revealStep >= 6 && (
              <div
                className="il-fade"
                style={{ background: C.panelAlt, border: `1px solid ${C.border}`, borderRadius: 9, padding: "14px 16px" }}
              >
                <Label color={C.blue}>CUSTOMER STATUS MESSAGE</Label>
                <div style={{ fontSize: 12.5, color: C.text2, lineHeight: 1.55, marginTop: 10 }}>
                  {plan.support_message}
                </div>
              </div>
            )}

            {/* postmortem outline */}
            {revealStep >= 6 && (
              <div
                className="il-fade"
                style={{ background: C.panelAlt, border: `1px solid ${C.border}`, borderRadius: 9, padding: "14px 16px" }}
              >
                <Label color={C.purple}>POSTMORTEM OUTLINE</Label>
                <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 10 }}>
                  {plan.postmortem_outline.map((p, i) => (
                    <div key={i} style={{ display: "flex", gap: 8, fontSize: 12, color: C.muted2, lineHeight: 1.4 }}>
                      <span style={{ color: C.purple, fontFamily: FONT.mono }}>›</span>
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

function AgentCard({ a }: { a: AgentVM }) {
  const live = a.status === "running";
  const cardBorder = live ? `${a.accent}55` : a.status === "done" ? "#26303a" : C.border2;
  return (
    <div
      style={{
        background: C.panel,
        border: `1px solid ${cardBorder}`,
        borderRadius: 11,
        padding: 14,
        display: "flex",
        flexDirection: "column",
        gap: 11,
        minHeight: 236,
        transition: "border-color .2s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span
          style={{ width: 8, height: 8, borderRadius: 2, background: a.accent, boxShadow: `0 0 8px ${a.accent}`, flex: "none" }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: ".03em", color: C.text, whiteSpace: "nowrap" }}>
            {a.name}
          </div>
          <div
            style={{
              fontSize: 9.5,
              color: C.faint2,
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
        <span
          style={{ fontSize: 9, fontWeight: 700, letterSpacing: ".09em", fontFamily: FONT.mono, color: a.statusColor }}
        >
          {a.statusLabel}
        </span>
        <span style={{ fontSize: 9.5, fontFamily: FONT.mono, color: C.green }}>
          {live && a.tokps ? `${a.tokps.toLocaleString()} tok/s` : ""}
        </span>
      </div>
      <div style={{ height: 3, background: "#1b1f29", borderRadius: 2, overflow: "hidden" }}>
        <div
          style={{
            height: "100%",
            width: `${a.progressPct}%`,
            background: a.accent,
            borderRadius: 2,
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
          style={{ fontSize: 11, color: C.text2, borderLeft: `2px solid ${a.accent}`, paddingLeft: 9, lineHeight: 1.45 }}
        >
          {a.finding}
        </div>
      )}
      {a.status === "error" && (
        <div style={{ fontSize: 10.5, color: C.red, fontFamily: FONT.mono }}>agent error — see console</div>
      )}
    </div>
  );
}

function Label({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: ".1em", fontFamily: FONT.mono, color, flex: "none" }}>
      {children}
    </span>
  );
}
function SrcChip({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span
      style={{
        fontSize: 8.5,
        fontWeight: 700,
        letterSpacing: ".05em",
        fontFamily: FONT.mono,
        color,
        border: `1px solid ${color}`,
        borderRadius: 4,
        padding: "1px 5px",
        flex: "none",
      }}
    >
      {children}
    </span>
  );
}
