"use client";
import Image from "next/image";
import { C, FONT } from "@/lib/theme";
import { IncidentPacket } from "@/lib/types";
import { INGEST_SUMMARY, INTAKE_LOG_LINES } from "@/lib/sampleIncident";

export function IntakeView({
  incident,
  onRun,
}: {
  incident: IncidentPacket;
  onRun: () => void;
}) {
  const started = new Date(incident.started_at);
  const hhmm = `${String(started.getUTCHours()).padStart(2, "0")}:${String(started.getUTCMinutes()).padStart(2, "0")}`;
  return (
    <main className="il-main il-main-intake">
      {/* incident banner */}
      <div
        className="il-intake-banner"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          background: "linear-gradient(90deg,rgba(251,90,60,.10),rgba(251,90,60,0))",
          border: "1px solid rgba(251,90,60,.25)",
          borderRadius: 12,
          padding: "15px 18px",
          marginBottom: 22,
        }}
      >
        <span
          style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            background: C.orangeDeep,
            boxShadow: `0 0 10px ${C.orangeDeep}`,
            animation: "ilPulse 1.4s infinite",
            flex: "none",
          }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: ".06em",
                fontFamily: FONT.mono,
                color: C.orangeDeep,
                border: "1px solid rgba(251,90,60,.4)",
                borderRadius: 5,
                padding: "2px 7px",
              }}
            >
              {incident.severity}
            </span>
            <span style={{ fontSize: 15, fontWeight: 600, overflowWrap: "anywhere" }}>{incident.title}</span>
          </div>
          <div className="il-wrap-anywhere" style={{ fontSize: 12, color: C.muted, marginTop: 4, fontFamily: FONT.mono }}>
            opened {hhmm} UTC · auto-paged from PagerDuty · {incident.services.length} services touched
          </div>
        </div>
        <div style={{ fontSize: 11, color: C.faint, fontFamily: FONT.mono, textAlign: "right" }}>
          incident
          <br />#{incident.incident_id}
        </div>
      </div>

      <SectionLabel>ATTACHED EVIDENCE</SectionLabel>

      <div className="il-intake-grid">
        {/* dashboard screenshot */}
        <Card>
          <Row>
            <CardTitle>Dashboard screenshot</CardTitle>
            <Tag color={C.blue}>image</Tag>
          </Row>
          <div style={{ position: "relative", width: "100%", height: 168 }}>
            <Image
              src="/sample/dashboard.png"
              alt="Checkout latency dashboard"
              fill
              priority
              sizes="(max-width: 768px) 100vw, 520px"
              style={{
                objectFit: "cover",
                objectPosition: "top",
                display: "block",
                borderRadius: 8,
                border: `1px solid ${C.border}`,
              }}
            />
          </div>
        </Card>

        {/* ingest summary */}
        <Card>
          <CardTitle>Ingested for this incident</CardTitle>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {INGEST_SUMMARY.map((it) => (
              <div
                key={it.label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  background: C.panelAlt,
                  border: `1px solid ${C.border}`,
                  borderRadius: 8,
                  padding: "9px 11px",
                }}
              >
                <span style={{ width: 7, height: 7, borderRadius: 2, background: it.color, flex: "none" }} />
                <span style={{ flex: 1, fontSize: 12, color: C.text2, fontFamily: FONT.mono }}>{it.label}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: C.text, fontFamily: FONT.mono }}>
                  {it.count}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* logs */}
        <Card>
          <Row>
            <CardTitle>payment-service logs</CardTitle>
            <Tag color={C.amber}>12.4k lines</Tag>
          </Row>
          <div
            style={{
              background: C.bg,
              border: `1px solid ${C.border}`,
              borderRadius: 8,
              padding: 11,
              fontFamily: FONT.mono,
              fontSize: 10.5,
              lineHeight: 1.7,
              overflow: "auto",
            }}
          >
            {INTAKE_LOG_LINES.map((ln, i) => (
              <div key={i} className="il-wrap-anywhere" style={{ whiteSpace: "pre-wrap" }}>
                <span style={{ color: "#454c5a" }}>{ln.ts}</span>{" "}
                <span style={{ color: ln.color }}>{ln.lvl}</span>{" "}
                <span style={{ color: C.muted }}>{ln.msg}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* runbook */}
        <Card>
          <Row>
            <CardTitle>Runbook snippet</CardTitle>
            <Tag color={C.purple}>RB-204</Tag>
          </Row>
          <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, padding: 13, flex: 1 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: C.purple,
                fontFamily: FONT.mono,
                marginBottom: 7,
              }}
            >
              Checkout latency · escalation
            </div>
            <div style={{ fontSize: 12.5, lineHeight: 1.6, color: C.muted2 }}>
              &quot;If checkout <span style={{ color: C.text }}>p95 &gt; 2s</span>, check{" "}
              <span style={{ color: C.text }}>queue depth</span> and{" "}
              <span style={{ color: C.text }}>payment gateway health</span>. Common cause: connection-pool saturation
              after deploys.&quot;
            </div>
          </div>
        </Card>
      </div>

      {/* CTA */}
      <div
        className="il-dispatch-panel"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 24,
          background: C.panelAlt,
          border: `1px solid ${C.border2}`,
          borderRadius: 12,
          padding: "16px 20px",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Dispatch the swarm</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>
            5 specialist agents analyze every input in parallel — typically resolved in seconds.
          </div>
        </div>
        <button
          onClick={onRun}
          className="il-btn-primary"
          style={{
            border: "none",
            cursor: "pointer",
            fontSize: 14,
            fontWeight: 600,
            color: C.ink,
            background: `linear-gradient(135deg,${C.orange},${C.orangeDeep})`,
            padding: "13px 22px",
            borderRadius: 9,
            boxShadow: "0 4px 18px rgba(251,90,60,.3)",
            display: "flex",
            alignItems: "center",
            gap: 9,
          }}
        >
          Run incident analysis <span style={{ fontSize: 16 }}>→</span>
        </button>
      </div>
    </main>
  );
}

// ---- small shared primitives ----
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: ".1em",
        color: C.faint,
        fontFamily: FONT.mono,
        marginBottom: 12,
      }}
    >
      {children}
    </div>
  );
}
function Card({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="il-card"
      style={{
        background: C.panel,
        border: `1px solid ${C.border2}`,
        borderRadius: 12,
        padding: 14,
        display: "flex",
        flexDirection: "column",
        gap: 11,
      }}
    >
      {children}
    </div>
  );
}
function Row({ children }: { children: React.ReactNode }) {
  return <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>{children}</div>;
}
function CardTitle({ children }: { children: React.ReactNode }) {
  return <span style={{ fontSize: 12, fontWeight: 600, color: C.text2 }}>{children}</span>;
}
function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span
      style={{
        fontSize: 10,
        fontFamily: FONT.mono,
        color,
        border: `1px solid ${color}55`,
        borderRadius: 4,
        padding: "2px 6px",
      }}
    >
      {children}
    </span>
  );
}
