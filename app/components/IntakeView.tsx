"use client";
import Image from "next/image";
import { C, FONT } from "@/lib/theme";
import { IncidentPacket } from "@/lib/types";
import { SampleIncidentDefinition, SampleIncidentId } from "@/lib/sampleIncident";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Unable to read image"));
    reader.readAsDataURL(file);
  });
}

function countLines(value: string): number {
  return value.split("\n").filter((line) => line.trim()).length;
}

function formatBytesFromDataUrl(value: string): string {
  const base64 = value.split(",")[1] ?? "";
  const bytes = Math.max(0, Math.round((base64.length * 3) / 4));
  if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function IntakeView({
  incident,
  onIncidentChange,
  onRun,
  sampleIncidents,
  selectedSampleId,
  onSampleSelect,
  onResetSample,
  sampleLoading,
  sampleError,
}: {
  incident: IncidentPacket;
  onIncidentChange: (incident: IncidentPacket) => void;
  onRun: () => void;
  sampleIncidents: readonly SampleIncidentDefinition[];
  selectedSampleId: SampleIncidentId;
  onSampleSelect: (sampleId: SampleIncidentId) => void;
  onResetSample: () => void;
  sampleLoading: boolean;
  sampleError: string | null;
}) {
  const started = new Date(incident.started_at);
  const hhmm = `${String(started.getUTCHours()).padStart(2, "0")}:${String(started.getUTCMinutes()).padStart(2, "0")}`;
  const screenshot = incident.screenshots[0];
  const log = incident.logs[0];
  const runbook = incident.runbooks[0];
  const note = incident.notes[0];
  const logLines = log ? countLines(log.content) : 0;
  const runbookLines = runbook ? countLines(runbook.content) : 0;
  const noteChars = note ? note.content.length : 0;

  const updateLog = (content: string) => {
    const current = log ?? { id: "primary-log", label: "Log evidence", content: "" };
    onIncidentChange({ ...incident, logs: [{ ...current, content }] });
  };

  const updateRunbook = (content: string) => {
    const current = runbook ?? { id: "primary-runbook", label: "Runbook evidence", content: "" };
    onIncidentChange({ ...incident, runbooks: [{ ...current, content }] });
  };

  const updateNote = (content: string) => {
    const current = note ?? { id: "support-notes", label: "Support report", content: "" };
    onIncidentChange({ ...incident, notes: [{ ...current, content }] });
  };

  const updateImage = async (file: File | undefined) => {
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    onIncidentChange({
      ...incident,
      screenshots: [
        {
          id: screenshot?.id ?? "uploaded-screenshot",
          label: file.name || screenshot?.label || "Uploaded incident screenshot",
          mime_type: file.type || screenshot?.mime_type || "image/png",
          data_url: dataUrl,
        },
      ],
    });
  };

  const canRun = Boolean(screenshot?.data_url && log?.content.trim() && runbook?.content.trim() && note?.content.trim());
  const summary = sampleIncidents.find((sample) => sample.id === selectedSampleId)?.summary ?? "Select a sample incident.";

  return (
    <main className="il-main il-main-intake">
      {/* incident banner */}
      <div
        className="il-intake-banner"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          background: C.panel,
          border: `1px solid ${C.border2}`,
          borderRadius: 0,
          padding: "15px 18px",
          marginBottom: 18,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: C.red,
            animation: "ilPulse 1.6s infinite",
            flex: "none",
          }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span
              style={{
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: ".05em",
                fontFamily: FONT.mono,
                color: C.red,
                border: "1px solid rgba(223,90,81,.35)",
                borderRadius: 0,
                padding: "2px 7px",
              }}
            >
              {incident.severity}
            </span>
            <span style={{ fontSize: 15, fontWeight: 600, color: C.ink, overflowWrap: "anywhere" }}>{incident.title}</span>
          </div>
          <div className="il-wrap-anywhere" style={{ fontSize: 11.5, color: C.muted, marginTop: 5, fontFamily: FONT.mono }}>
            opened {hhmm} UTC · auto-paged from PagerDuty · {incident.services.length} services touched
          </div>
        </div>
        <div style={{ fontSize: 11, color: C.faint, fontFamily: FONT.mono, textAlign: "right" }}>
          incident
          <br />#{incident.incident_id}
        </div>
      </div>

      {/* sample selector */}
      <div
        className="il-sample-selector"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          flexWrap: "wrap",
          background: C.panelAlt,
          border: `1px solid ${C.border2}`,
          borderRadius: 0,
          padding: "13px 16px",
          marginBottom: 20,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: ".12em",
              color: C.faint,
              fontFamily: FONT.mono,
            }}
          >
            BUNDLED INCIDENT PACKET
          </div>
          <div className="il-wrap-anywhere" style={{ fontSize: 12, color: C.muted, marginTop: 5 }}>
            {summary}
          </div>
        </div>
        <div
          role="group"
          aria-label="Select bundled incident packet"
          style={{
            display: "flex",
            gap: 2,
            background: "#101116",
            border: `1px solid ${C.border2}`,
            borderRadius: 0,
            padding: 3,
            flex: "none",
          }}
        >
          {sampleIncidents.map((sample) => {
            const on = sample.id === selectedSampleId;
            return (
              <button
                key={sample.id}
                onClick={() => onSampleSelect(sample.id)}
                disabled={sampleLoading}
                style={{
                  border: "none",
                  cursor: sampleLoading ? "wait" : "pointer",
                  fontFamily: FONT.mono,
                  fontSize: 11,
                  fontWeight: 500,
                  padding: "7px 12px",
                  borderRadius: 0,
                  background: on ? "#1e2027" : "transparent",
                  color: on ? C.ink : "#7a808a",
                  transition: "all .15s",
                }}
              >
                {sample.label}
              </button>
            );
          })}
        </div>
      </div>

      <SectionLabel>ATTACHED EVIDENCE</SectionLabel>

      <div className="il-intake-grid">
        {/* dashboard screenshot */}
        <Card>
          <Row>
            <CardTitle>Dashboard screenshot</CardTitle>
            <Tag>{screenshot?.mime_type ?? "image"}</Tag>
          </Row>
          {screenshot ? (
            <div style={{ position: "relative", width: "100%", height: 168 }}>
              <Image
                src={screenshot.data_url}
                alt={screenshot.label}
                fill
                priority
                unoptimized
                sizes="(max-width: 768px) 100vw, 520px"
                style={{
                  objectFit: "cover",
                  objectPosition: "top",
                  display: "block",
                  borderRadius: 0,
                  border: `1px solid ${C.border}`,
                }}
              />
            </div>
          ) : (
            <div
              style={{
                height: 168,
                display: "grid",
                placeItems: "center",
                borderRadius: 0,
                border: `1px dashed ${C.border2}`,
                color: C.faint,
                fontFamily: FONT.mono,
                fontSize: 11,
              }}
            >
              no screenshot loaded
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <label className="il-btn-ghost" style={ghostButtonStyle}>
              Upload image
              <input
                aria-label="Upload incident screenshot"
                type="file"
                accept="image/*"
                onChange={(event) => void updateImage(event.target.files?.[0])}
                style={{ display: "none" }}
              />
            </label>
            <span style={{ color: C.faint, fontSize: 10.5, fontFamily: FONT.mono }}>
              {screenshot ? `${screenshot.label} · ${formatBytesFromDataUrl(screenshot.data_url)} data URL` : "required"}
            </span>
          </div>
        </Card>

        {/* ingest summary */}
        <Card>
          <CardTitle>Ingested for this incident</CardTitle>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <SummaryRow label="screenshot / dashboard" count={screenshot ? "1" : "0"} />
            <SummaryRow label="log lines" count={String(logLines)} />
            <SummaryRow label="runbook lines" count={String(runbookLines)} />
            <SummaryRow label="support note chars" count={String(noteChars)} />
          </div>
          <button
            onClick={onResetSample}
            className="il-btn-ghost"
            disabled={sampleLoading}
            style={{ ...ghostButtonStyle, opacity: sampleLoading ? 0.7 : 1 }}
          >
            {sampleLoading ? "Loading bundled sample..." : "Reload bundled sample"}
          </button>
          {sampleError && <div style={{ color: C.red, fontSize: 10.5, fontFamily: FONT.mono }}>{sampleError}</div>}
        </Card>

        {/* logs */}
        <Card>
          <Row>
            <CardTitle>{log?.label ?? "Log evidence"}</CardTitle>
            <Tag>{logLines} lines</Tag>
          </Row>
          <textarea
            aria-label="Log evidence"
            className="il-wrap-anywhere"
            value={log?.content ?? ""}
            onChange={(event) => updateLog(event.target.value)}
            style={{ ...evidenceTextareaStyle, fontSize: 10.5, lineHeight: 1.75 }}
          />
        </Card>

        {/* runbook */}
        <Card>
          <Row>
            <CardTitle>{runbook?.label ?? "Runbook snippet"}</CardTitle>
            <Tag>{runbookLines} lines</Tag>
          </Row>
          <textarea
            aria-label="Runbook evidence"
            value={runbook?.content ?? ""}
            onChange={(event) => updateRunbook(event.target.value)}
            style={{ ...evidenceTextareaStyle, fontSize: 11, lineHeight: 1.65 }}
          />
        </Card>

        {/* support note */}
        <Card>
          <Row>
            <CardTitle>{note?.label ?? "Support report"}</CardTitle>
            <Tag>customer impact</Tag>
          </Row>
          <textarea
            aria-label="Support note evidence"
            value={note?.content ?? ""}
            onChange={(event) => updateNote(event.target.value)}
            style={{ ...evidenceTextareaStyle, fontFamily: FONT.sans, fontSize: 12.5, lineHeight: 1.6, color: C.ink2 }}
          />
        </Card>
      </div>

      {/* CTA */}
      <div
        className="il-dispatch-panel"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 22,
          background: C.panelAlt,
          border: `1px solid ${C.border2}`,
          borderRadius: 0,
          padding: "16px 20px",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>Dispatch the swarm</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>
            5 specialist agents analyze this edited packet in parallel — nothing leaves the browser before Run.
          </div>
        </div>
        <button
          onClick={onRun}
          disabled={!canRun}
          className="il-btn-primary"
          style={{
            border: "none",
            cursor: canRun ? "pointer" : "not-allowed",
            fontSize: 13.5,
            fontWeight: 600,
            color: C.bg,
            background: C.accent,
            padding: "12px 20px",
            borderRadius: 0,
            display: "flex",
            alignItems: "center",
            gap: 9,
            opacity: canRun ? 1 : 0.5,
            transition: "background .15s",
          }}
        >
          Run incident analysis <span style={{ fontSize: 15 }}>→</span>
        </button>
      </div>
    </main>
  );
}

// ---- small shared primitives ----
const ghostButtonStyle: React.CSSProperties = {
  border: `1px solid ${C.borderBtn}`,
  cursor: "pointer",
  fontSize: 11,
  fontWeight: 500,
  color: C.ink2,
  background: C.panelAlt,
  padding: "8px 12px",
  borderRadius: 0,
  fontFamily: FONT.mono,
  transition: "border-color .15s, color .15s",
};

const evidenceTextareaStyle: React.CSSProperties = {
  background: C.inset,
  border: `1px solid ${C.border}`,
  borderRadius: 0,
  padding: 11,
  fontFamily: FONT.mono,
  overflow: "auto",
  color: C.muted,
  resize: "vertical",
  minHeight: 154,
  outline: "none",
};

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 10,
        fontWeight: 600,
        letterSpacing: ".14em",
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
        borderRadius: 0,
        padding: 13,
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
  return <span style={{ fontSize: 12, fontWeight: 600, color: C.ink2 }}>{children}</span>;
}
function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        fontSize: 10,
        fontFamily: FONT.mono,
        color: C.muted,
        border: `1px solid ${C.chipBorder}`,
        borderRadius: 0,
        padding: "2px 6px",
      }}
    >
      {children}
    </span>
  );
}
function SummaryRow({ label, count }: { label: string; count: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        background: C.panelAlt,
        border: `1px solid ${C.border}`,
        borderRadius: 0,
        padding: "9px 11px",
      }}
    >
      <span style={{ width: 5, height: 5, borderRadius: "50%", background: C.faint, flex: "none" }} />
      <span style={{ flex: 1, fontSize: 12, color: C.ink2, fontFamily: FONT.mono }}>{label}</span>
      <span style={{ fontSize: 12, fontWeight: 600, color: C.ink, fontFamily: FONT.mono }}>{count}</span>
    </div>
  );
}
