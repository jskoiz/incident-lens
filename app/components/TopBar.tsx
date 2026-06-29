"use client";
import { C, FONT } from "@/lib/theme";
import type { RunMode } from "@/lib/types";

type View = "intake" | "analysis" | "speed";

export function TopBar({
  view,
  setView,
  showSpeedTab,
  aggTokps,
  elapsed,
  mode,
  model,
}: {
  view: View;
  setView: (v: View) => void;
  showSpeedTab: boolean;
  aggTokps: string;
  elapsed: string;
  mode: RunMode | null;
  model?: string;
}) {
  // Status dot reflects the actual run state, not a permanent "connected" green.
  const dotColor = mode === "live" ? C.green : mode === "demo" ? C.amber : C.faint2;
  const dotTitle = mode === "live" ? "live inference" : mode === "demo" ? "demo playback" : "idle — no run yet";
  const modelLabel = model || "gemma-4-31b";
  return (
    <header
      className="il-topbar"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 20,
        padding: "13px 22px",
        borderBottom: `1px solid ${C.border}`,
        background: "rgba(10,12,16,.7)",
        backdropFilter: "blur(8px)",
        position: "sticky",
        top: 0,
        zIndex: 20,
      }}
    >
      <div className="il-brand" style={{ display: "flex", alignItems: "center", gap: 11 }}>
        <div
          style={{
            width: 26,
            height: 26,
            borderRadius: 7,
            background: `linear-gradient(135deg,${C.orange},${C.orangeDeep})`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 0 14px rgba(255,122,69,.35)",
          }}
        >
          <div style={{ width: 11, height: 11, border: `2px solid ${C.ink}`, borderRadius: "50%" }} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: "-.01em", lineHeight: 1 }}>Incident Lens</div>
          <div style={{ fontSize: 10, color: C.faint, fontFamily: FONT.mono, letterSpacing: ".02em", marginTop: 3 }}>
            multimodal incident-response swarm
          </div>
        </div>
      </div>

      <nav
        style={{
          display: "flex",
          gap: 2,
          background: C.panelAlt,
          border: `1px solid ${C.border}`,
          borderRadius: 9,
          padding: 3,
        }}
      >
        <Tab on={view === "intake"} onClick={() => setView("intake")}>
          Intake
        </Tab>
        <Tab on={view === "analysis"} onClick={() => setView("analysis")}>
          Live Analysis
        </Tab>
        {showSpeedTab && (
          <Tab on={view === "speed"} onClick={() => setView("speed")}>
            Speed
          </Tab>
        )}
      </nav>

      <div style={{ flex: 1 }} />

      <div className="il-metrics" style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: FONT.mono, fontSize: 11 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            background: C.panelAlt,
            border: `1px solid ${C.border}`,
            borderRadius: 7,
            padding: "6px 11px",
          }}
        >
          <span
            title={dotTitle}
            style={{ width: 7, height: 7, borderRadius: "50%", background: dotColor, boxShadow: `0 0 7px ${dotColor}` }}
          />
          <span style={{ color: C.text2, fontWeight: 500 }}>{modelLabel}</span>
          <span style={{ color: C.faint4 }}>on</span>
          <span style={{ color: C.orange, fontWeight: 600 }}>Cerebras</span>
        </div>
        <div
          style={{
            background: C.panelAlt,
            border: `1px solid ${C.border}`,
            borderRadius: 7,
            padding: "6px 11px",
            minWidth: 104,
            textAlign: "right",
          }}
        >
          <span style={{ color: C.green, fontWeight: 600, fontSize: 13 }}>{aggTokps}</span>
          <span style={{ color: C.faint }}> tok/s</span>
        </div>
        <div style={{ background: C.panelAlt, border: `1px solid ${C.border}`, borderRadius: 7, padding: "6px 11px" }}>
          <span style={{ color: C.faint }}>⏱ </span>
          <span style={{ color: C.text2, fontWeight: 600 }}>{elapsed}s</span>
        </div>
      </div>
    </header>
  );
}

function Tab({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      style={{
        border: "none",
        cursor: "pointer",
        fontSize: 12,
        fontWeight: 600,
        padding: "6px 13px",
        borderRadius: 6,
        background: on ? "#1c2230" : "transparent",
        color: on ? "#ffffff" : "#7a8294",
        transition: "all .15s",
      }}
    >
      {children}
    </button>
  );
}
