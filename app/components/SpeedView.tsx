"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { C, FONT } from "@/lib/theme";

interface Stage {
  name: string;
  t: number;
}
interface RaceRow {
  name: string;
  done: boolean;
  active: boolean;
  pending: boolean;
  pct: string;
  barColor: string;
  nameColor: string;
}

const STAGES: Stage[] = [
  { name: "Vision", t: 1600 },
  { name: "Log", t: 2900 },
  { name: "Runbook", t: 2200 },
  { name: "Risk", t: 3600 },
  { name: "Commander", t: 4200 },
];
const FREEZE = 9000;

function buildRows(t: number, factor: number, doneColor: string, dimDone: boolean): RaceRow[] {
  let prev = 0;
  const rows: RaceRow[] = [];
  for (const a of STAGES) {
    const thr = a.t * factor;
    const span = thr - prev;
    const done = t >= thr;
    const active = !done && t > prev;
    const pct = done ? 100 : t <= prev ? 0 : Math.min(100, ((t - prev) / span) * 100);
    rows.push({
      name: a.name,
      done,
      active,
      pending: !done && !active,
      pct: pct.toFixed(0) + "%",
      barColor: done ? doneColor : "#39414f",
      nameColor: done ? (dimDone ? C.muted2 : C.text) : active ? C.text2 : C.faint2,
    });
    prev = thr;
  }
  return rows;
}

export function SpeedView({ cerTotalMs }: { cerTotalMs: number }) {
  const cerTotal = Math.max(1500, Math.round(cerTotalMs || 4200));
  const baseTotal = 38600;
  const [raceT, setRaceT] = useState(0);
  const startRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const start = useCallback(() => {
    startRef.current = Date.now();
    setRaceT(0);
    const tick = () => {
      const rt = Date.now() - startRef.current;
      if (rt > FREEZE) {
        setRaceT(FREEZE);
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
  }, [cerTotal, start]);

  const t = raceT;
  const cerScale = cerTotal / 4200; // stretch/compress stage thresholds to real total
  const cerRows = buildRows(t, cerScale, C.orange, false);
  const cerDone = t >= cerTotal;
  const cerDoneN = cerRows.filter((r) => r.done).length;
  const f = baseTotal / 4200;
  const baseRows = buildRows(t, f, C.green, true);
  const baseDoneN = baseRows.filter((r) => r.done).length;

  const cerStatus = cerDone ? "REPORT READY" : "GENERATING";
  const cerStatusColor = cerDone ? C.green : C.orange;
  const cerElapsed = (Math.min(t, cerTotal) / 1000).toFixed(1);
  const cerTokps = !cerDone ? (2100 + Math.round(Math.sin(t / 150) * 180)).toLocaleString() : "2,108";
  const multiple = (baseTotal / cerTotal).toFixed(1);

  return (
    <main className="il-main il-main-speed">
      <div className="il-speed-header" style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 20, gap: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: ".14em",
              color: C.faint,
              fontFamily: FONT.mono,
              marginBottom: 8,
            }}
          >
            DURING INCIDENTS, SECONDS MATTER
          </div>
          <div style={{ fontSize: 23, fontWeight: 700, letterSpacing: "-.02em" }}>
            Same swarm, same inputs — two backends, live
          </div>
        </div>
        <button
          onClick={start}
          className="il-btn-ghost"
          style={{
            border: "1px solid #2a3140",
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 600,
            color: C.text2,
            background: C.panel,
            padding: "9px 16px",
            borderRadius: 8,
            flex: "none",
          }}
        >
          ↻ Replay race
        </button>
      </div>

      <div className="il-speed-grid">
        {/* cerebras */}
        <div
          className="il-race-card"
          style={{
            background: "linear-gradient(180deg,rgba(255,122,69,.08),rgba(255,122,69,0))",
            border: "1px solid rgba(255,122,69,.30)",
            borderRadius: 14,
            padding: "18px 20px",
            display: "flex",
            flexDirection: "column",
            gap: 15,
          }}
        >
          <div className="il-race-card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <span style={{ fontSize: 14, fontWeight: 700 }}>
              Gemma 4 31B · <span style={{ color: C.orange }}>Cerebras</span>
            </span>
            <StatusPill color={cerStatusColor}>{cerStatus}</StatusPill>
          </div>
          <div className="il-race-metric" style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
            <span style={{ fontFamily: FONT.mono, fontSize: 40, fontWeight: 700, color: C.orange, lineHeight: 1 }}>
              {cerElapsed}
              <span style={{ fontSize: 18, color: "#8a5a44" }}>s</span>
            </span>
            <span style={{ fontFamily: FONT.mono, fontSize: 12, color: C.green }}>{cerTokps} tok/s</span>
          </div>
          <RaceRows rows={cerRows} spinnerColor={C.orange} spinSpeed={0.7} />
          <div
            style={{
              fontSize: 11.5,
              color: C.text2,
              fontFamily: FONT.mono,
              paddingTop: 6,
              borderTop: "1px solid rgba(255,122,69,.18)",
            }}
          >
            {cerDone
              ? `All 5 agents complete · full action plan in ${(cerTotal / 1000).toFixed(1)}s`
              : `${cerDoneN} of 5 agents complete`}
          </div>
        </div>

        {/* baseline */}
        <div
          className="il-race-card"
          style={{
            background: C.panel,
            border: `1px solid ${C.border2}`,
            borderRadius: 14,
            padding: "18px 20px",
            display: "flex",
            flexDirection: "column",
            gap: 15,
          }}
        >
          <div className="il-race-card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: C.muted2 }}>Baseline · GPU provider</span>
            <StatusPill color={C.muted}>GENERATING</StatusPill>
          </div>
          <div className="il-race-metric" style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
            <span style={{ fontFamily: FONT.mono, fontSize: 40, fontWeight: 700, color: C.muted, lineHeight: 1 }}>
              {(t / 1000).toFixed(1)}
              <span style={{ fontSize: 18, color: C.faint2 }}>s</span>
            </span>
            <span style={{ fontFamily: FONT.mono, fontSize: 12, color: C.faint2 }}>95 tok/s</span>
          </div>
          <RaceRows rows={baseRows} spinnerColor={C.muted} spinSpeed={1.1} />
          <div
            style={{
              fontSize: 11.5,
              color: C.muted,
              fontFamily: FONT.mono,
              paddingTop: 6,
              borderTop: `1px solid ${C.border}`,
            }}
          >
            {baseDoneN} of 5 complete · est ~38.6s to full report
          </div>
        </div>
      </div>

      <div className="il-speed-summary" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 13, marginTop: 24 }}>
        <div style={{ fontFamily: FONT.mono, fontSize: 32, fontWeight: 700, color: C.green }}>{multiple}×</div>
        <div style={{ fontSize: 13, color: C.muted2, lineHeight: 1.45 }}>
          faster to root cause + fix.
          <br />
          The whole Cerebras swarm finishes before the GPU baseline clears its first agent.
        </div>
      </div>
    </main>
  );
}

function RaceRows({ rows, spinnerColor, spinSpeed }: { rows: RaceRow[]; spinnerColor: string; spinSpeed: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
      {rows.map((row) => (
        <div key={row.name} style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <span style={{ width: 16, height: 16, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
            {row.done ? (
              <span style={{ color: C.green, fontSize: 13 }}>✓</span>
            ) : row.active ? (
              <span
                style={{
                  width: 11,
                  height: 11,
                  border: `2px solid ${spinnerColor}33`,
                  borderTopColor: spinnerColor,
                  borderRadius: "50%",
                  display: "block",
                  animation: `ilSpin ${spinSpeed}s linear infinite`,
                }}
              />
            ) : (
              <span style={{ width: 5, height: 5, borderRadius: "50%", background: "#2a3140" }} />
            )}
          </span>
          <span style={{ fontSize: 12, color: row.nameColor, fontFamily: FONT.mono, width: 84, flex: "none" }}>
            {row.name}
          </span>
          <span style={{ flex: 1, minWidth: 34, height: 4, background: C.panelAlt, borderRadius: 2, overflow: "hidden" }}>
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
        fontWeight: 700,
        letterSpacing: ".09em",
        fontFamily: FONT.mono,
        color,
        border: "1px solid currentColor",
        borderRadius: 5,
        padding: "3px 8px",
      }}
    >
      {children}
    </span>
  );
}
