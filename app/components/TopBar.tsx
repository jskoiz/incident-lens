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
  // Online dot stays on the single accent once a run has happened; faint while
  // idle so it never implies live inference before the swarm has run.
  const online = mode === "live" || mode === "demo";
  const dotColor = online ? C.accent : C.faint;
  const dotTitle = mode === "live" ? "Cerebras API stream measured" : mode === "demo" ? "demo playback fallback" : "idle, no run yet";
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
        background: C.headerBg,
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
            borderRadius: 0,
            background: "#16181d",
            border: `1px solid ${C.chipBorder}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ width: 10, height: 10, border: `1.5px solid ${C.accent}`, borderRadius: "50%" }} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14.5, fontWeight: 600, letterSpacing: "-.01em", lineHeight: 1 }}>Incident Lens</div>
          <div style={{ fontSize: 10, color: C.faint, fontFamily: FONT.mono, letterSpacing: ".02em", marginTop: 3 }}>
            multimodal incident-response swarm
          </div>
        </div>
      </div>

      <nav
        style={{
          display: "flex",
          gap: 2,
          marginLeft: 14,
          background: "#101116",
          border: `1px solid ${C.border2}`,
          borderRadius: 0,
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
            Telemetry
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
            background: "#101116",
            border: `1px solid ${C.border2}`,
            borderRadius: 0,
            padding: "6px 11px",
          }}
        >
          <span title={dotTitle} style={{ width: 6, height: 6, borderRadius: "50%", background: dotColor }} />
          <span style={{ color: C.ink2, fontWeight: 500 }}>{modelLabel}</span>
          <span style={{ color: C.faint2 }}>on</span>
          <span style={{ color: C.ink, fontWeight: 500 }}>Cerebras</span>
        </div>
        <div
          style={{
            background: "#101116",
            border: `1px solid ${C.border2}`,
            borderRadius: 0,
            padding: "6px 11px",
            minWidth: 100,
            textAlign: "right",
          }}
        >
          <span style={{ color: C.ink, fontWeight: 600, fontSize: 12.5 }}>{aggTokps}</span>
          <span style={{ color: C.faint }}> tok/s</span>
        </div>
        <div style={{ background: "#101116", border: `1px solid ${C.border2}`, borderRadius: 0, padding: "6px 11px" }}>
          <span style={{ color: C.faint }}>elapsed </span>
          <span style={{ color: C.ink2, fontWeight: 600 }}>{elapsed}s</span>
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
        fontWeight: 500,
        padding: "6px 13px",
        borderRadius: 0,
        background: on ? "#1e2027" : "transparent",
        color: on ? C.ink : "#7a808a",
        transition: "all .15s",
      }}
    >
      {children}
    </button>
  );
}
