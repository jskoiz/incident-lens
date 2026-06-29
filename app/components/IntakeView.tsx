"use client";
import { useState } from "react";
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

function totalLines(entries: { content: string }[]): number {
  return entries.reduce((sum, entry) => sum + countLines(entry.content), 0);
}

function evidenceKey(kind: "log" | "runbook" | "note", id: string, index: number): string {
  return `${kind}:${id || index}`;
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
  const screenshots = incident.screenshots;
  const screenshot = screenshots[0];
  const logs = incident.logs;
  const runbooks = incident.runbooks;
  const notes = incident.notes;
  const logLines = totalLines(logs);
  const runbookLines = totalLines(runbooks);
  const noteChars = notes.reduce((sum, note) => sum + note.content.length, 0);

  // Evidence is read-only styled by default; each card can flip to an editable
  // textarea so the packet stays tweakable before a run.
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const toggleEdit = (key: string) => setEditing((prev) => ({ ...prev, [key]: !prev[key] }));

  const updateLog = (index: number, content: string) => {
    onIncidentChange({
      ...incident,
      logs: logs.map((entry, i) => (i === index ? { ...entry, content } : entry)),
    });
  };

  const updateRunbook = (index: number, content: string) => {
    onIncidentChange({
      ...incident,
      runbooks: runbooks.map((entry, i) => (i === index ? { ...entry, content } : entry)),
    });
  };

  const updateNote = (index: number, content: string) => {
    onIncidentChange({
      ...incident,
      notes: notes.map((entry, i) => (i === index ? { ...entry, content } : entry)),
    });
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
        ...screenshots.slice(1),
      ],
    });
  };

  const canRun = Boolean(
    screenshots.some((entry) => entry.data_url) &&
      logs.some((entry) => entry.content.trim()) &&
      runbooks.some((entry) => entry.content.trim()) &&
      notes.some((entry) => entry.content.trim()),
  );
  const summary = sampleIncidents.find((sample) => sample.id === selectedSampleId)?.summary ?? "Pick a bundled incident above.";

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
            opened {hhmm} UTC · paged by PagerDuty · {incident.services.length} services affected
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
          flexDirection: "column",
          alignItems: "stretch",
          gap: 12,
          background: C.panelAlt,
          border: `1px solid ${C.border2}`,
          borderRadius: 0,
          padding: "13px 16px",
          marginBottom: 20,
        }}
      >
        <div style={{ minWidth: 0 }}>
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
          <div className="il-wrap-anywhere" style={{ fontSize: 12.5, color: C.ink2, marginTop: 6, lineHeight: 1.5 }}>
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
            width: "100%",
            flexWrap: "wrap",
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
                  flex: "1 1 auto",
                  textAlign: "center",
                  whiteSpace: "nowrap",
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

      <SectionLabel>EVIDENCE</SectionLabel>

      <div className="il-intake-grid">
        {/* incident images */}
        <Card style={{ gridColumn: "1 / -1" }}>
          <Row>
            <CardTitle>Images for Vision</CardTitle>
            <Tag>{screenshots.length} images</Tag>
          </Row>
          {screenshots.length ? (
            <div className="il-image-gallery" style={{ display: "grid", gap: 11 }}>
              {screenshots.map((shot, index) => (
                <div key={shot.id} style={{ minWidth: 0 }}>
                  <div style={{ position: "relative", width: "100%", height: 270, background: C.inset }}>
                    <Image
                      src={shot.data_url}
                      alt={shot.label}
                      fill
                      priority={index === 0}
                      unoptimized
                      sizes="(max-width: 768px) 100vw, 520px"
                      style={{
                        objectFit: "contain",
                        objectPosition: "center",
                        display: "block",
                        borderRadius: 0,
                        border: `1px solid ${C.border}`,
                      }}
                    />
                  </div>
                  <div className="il-wrap-anywhere" style={{ color: C.faint, fontSize: 10.5, fontFamily: FONT.mono, marginTop: 5 }}>
                    {shot.label} · {shot.id} · {formatBytesFromDataUrl(shot.data_url)}
                  </div>
                </div>
              ))}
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
              no dashboard image
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <label className="il-btn-ghost" style={ghostButtonStyle}>
              Replace primary image
              <input
                aria-label="Upload incident screenshot"
                type="file"
                accept="image/*"
                onChange={(event) => void updateImage(event.target.files?.[0])}
                style={{ display: "none" }}
              />
            </label>
            <span style={{ color: C.faint, fontSize: 10.5, fontFamily: FONT.mono }}>
              {screenshot ? "custom image keeps the remaining bundled images" : "required"}
            </span>
          </div>
        </Card>

        {/* ingest summary */}
        <Card>
          <CardTitle>Evidence queued for analysis</CardTitle>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <SummaryRow label="images" count={String(screenshots.length)} />
            <SummaryRow label="log streams / lines" count={`${logs.length} / ${logLines}`} />
            <SummaryRow label="docs / lines" count={`${runbooks.length} / ${runbookLines}`} />
            <SummaryRow label="notes / chars" count={`${notes.length} / ${noteChars}`} />
          </div>
          <button
            onClick={onResetSample}
            className="il-btn-ghost"
            disabled={sampleLoading}
            style={{ ...ghostButtonStyle, opacity: sampleLoading ? 0.7 : 1 }}
          >
            {sampleLoading ? "Resetting…" : "Reset to bundled sample"}
          </button>
          {sampleError && <div style={{ color: C.red, fontSize: 10.5, fontFamily: FONT.mono }}>{sampleError}</div>}
        </Card>

        {logs.map((entry, index) => {
          const key = evidenceKey("log", entry.id, index);
          return (
            <EvidenceCard
              key={key}
              title={entry.label}
              tag={<Tag>{countLines(entry.content)} lines</Tag>}
              value={entry.content}
              onChange={(value) => updateLog(index, value)}
              ariaLabel={`${entry.label} log evidence`}
              variant="log"
              editing={Boolean(editing[key])}
              onToggleEdit={() => toggleEdit(key)}
            />
          );
        })}

        {runbooks.map((entry, index) => {
          const key = evidenceKey("runbook", entry.id, index);
          return (
            <EvidenceCard
              key={key}
              title={entry.label}
              tag={<Tag>{countLines(entry.content)} lines</Tag>}
              value={entry.content}
              onChange={(value) => updateRunbook(index, value)}
              ariaLabel={`${entry.label} runbook evidence`}
              variant="mono"
              editing={Boolean(editing[key])}
              onToggleEdit={() => toggleEdit(key)}
            />
          );
        })}

        {notes.map((entry, index) => {
          const key = evidenceKey("note", entry.id, index);
          return (
            <EvidenceCard
              key={key}
              title={entry.label}
              tag={<Tag>{index === 0 ? "customer impact" : "anecdote"}</Tag>}
              value={entry.content}
              onChange={(value) => updateNote(index, value)}
              ariaLabel={`${entry.label} note evidence`}
              variant="sans"
              editing={Boolean(editing[key])}
              onToggleEdit={() => toggleEdit(key)}
              wide
            />
          );
        })}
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
          <div style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>Start provider triage</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>
            Four agents read this packet in parallel; the server streams configured provider output back into this workspace.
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
          Run live triage <span style={{ fontSize: 15 }}>→</span>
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
function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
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
        ...style,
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

// ---- evidence cards: read-only styled by default, editable on toggle --------

type EvidenceVariant = "log" | "mono" | "sans";

const editToggleStyle: React.CSSProperties = {
  border: `1px solid ${C.borderBtn}`,
  cursor: "pointer",
  fontSize: 9.5,
  fontWeight: 500,
  color: C.muted,
  background: "transparent",
  padding: "2px 9px",
  borderRadius: 0,
  fontFamily: FONT.mono,
  flex: "none",
  transition: "border-color .15s, color .15s",
};

const readoutBoxStyle: React.CSSProperties = {
  background: C.inset,
  border: `1px solid ${C.border}`,
  borderRadius: 0,
  padding: 11,
  overflow: "auto",
};

function EvidenceCard({
  title,
  tag,
  value,
  onChange,
  ariaLabel,
  variant,
  editing,
  onToggleEdit,
  wide,
}: {
  title: string;
  tag: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  variant: EvidenceVariant;
  editing: boolean;
  onToggleEdit: () => void;
  wide?: boolean;
}) {
  const textareaStyle: React.CSSProperties =
    variant === "log"
      ? { ...evidenceTextareaStyle, fontSize: 10.5, lineHeight: 1.75 }
      : variant === "mono"
        ? { ...evidenceTextareaStyle, fontSize: 11, lineHeight: 1.65 }
        : { ...evidenceTextareaStyle, minHeight: 104, fontFamily: FONT.sans, fontSize: 12.5, lineHeight: 1.6, color: C.ink2 };

  return (
    <Card style={wide ? { gridColumn: "1 / -1" } : undefined}>
      <Row>
        <CardTitle>{title}</CardTitle>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {tag}
          <button
            type="button"
            onClick={onToggleEdit}
            className="il-btn-ghost"
            aria-label={`${editing ? "Stop editing" : "Edit"} ${ariaLabel}`}
            style={editing ? { ...editToggleStyle, color: C.ink2, border: `1px solid ${C.chipBorder}` } : editToggleStyle}
          >
            {editing ? "Done" : "Edit"}
          </button>
        </div>
      </Row>
      {editing ? (
        <textarea
          aria-label={ariaLabel}
          className="il-wrap-anywhere"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          style={textareaStyle}
        />
      ) : variant === "log" ? (
        <LogReadout content={value} />
      ) : variant === "mono" ? (
        <MonoReadout content={value} />
      ) : (
        <NoteReadout content={value} />
      )}
    </Card>
  );
}

const LOG_HILITE_SPLIT =
  /(\b5\d{2}\b|ECONNREFUSED|timeout|exhausted|expired|mapping_exception|dead-letter|x509|lock wait)/gi;
const LOG_HILITE_TEST = /^(5\d{2}|ECONNREFUSED|timeout|exhausted|expired|mapping_exception|dead-letter|x509|lock wait)$/i;

function highlightLogRest(text: string) {
  return text.split(LOG_HILITE_SPLIT).map((part, i) =>
    LOG_HILITE_TEST.test(part) ? (
      <span key={i} style={{ color: C.red }}>
        {part}
      </span>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

function LogLine({ line }: { line: string }) {
  if (!line.trim()) return <div>&nbsp;</div>;
  const match = line.match(/^(\d{2}:\d{2}:\d{2})\s+(ERROR|WARN|INFO)\b\s*(.*)$/);
  if (!match) return <div style={{ color: C.muted, whiteSpace: "pre-wrap" }}>{line}</div>;
  const [, ts, level, rest] = match;
  const levelColor = level === "ERROR" ? C.red : level === "WARN" ? C.ink2 : C.faint;
  const restColor = level === "ERROR" ? C.ink2 : C.muted;
  return (
    <div style={{ whiteSpace: "pre-wrap" }}>
      <span style={{ color: C.faint }}>{ts} </span>
      <span style={{ color: levelColor, fontWeight: 600 }}>{level} </span>
      <span style={{ color: restColor }}>{highlightLogRest(rest)}</span>
    </div>
  );
}

function LogReadout({ content }: { content: string }) {
  return (
    <div
      className="il-wrap-anywhere"
      style={{ ...readoutBoxStyle, fontFamily: FONT.mono, fontSize: 10.5, lineHeight: 1.75, minHeight: 154, maxHeight: 230 }}
    >
      {content.split("\n").map((line, i) => (
        <LogLine key={i} line={line} />
      ))}
    </div>
  );
}

function MonoReadout({ content }: { content: string }) {
  return (
    <div
      className="il-wrap-anywhere"
      style={{ ...readoutBoxStyle, fontFamily: FONT.mono, fontSize: 11, lineHeight: 1.65, minHeight: 154, maxHeight: 230 }}
    >
      {content.split("\n").map((line, i) => {
        const strong = i === 0 || /^(Remediation order:|Checks:|Known failure mode:|Common cause:)/i.test(line.trim());
        return (
          <div key={i} style={{ color: strong ? C.ink2 : C.muted, fontWeight: strong ? 600 : 400, whiteSpace: "pre-wrap" }}>
            {line || " "}
          </div>
        );
      })}
    </div>
  );
}

function NoteReadout({ content }: { content: string }) {
  return (
    <div
      className="il-wrap-anywhere"
      style={{
        ...readoutBoxStyle,
        fontFamily: FONT.sans,
        fontSize: 12.5,
        lineHeight: 1.6,
        color: C.ink2,
        minHeight: 104,
        maxHeight: 230,
        whiteSpace: "pre-wrap",
      }}
    >
      {content.trim() || "No support note supplied."}
    </div>
  );
}
