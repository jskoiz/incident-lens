import type { CerebrasUsage, CommanderPlan, IncidentPacket, RunMode } from "./types";

export interface ExportPlanRunMetadata {
  generatedAt: string;
  mode: RunMode | null;
  model?: string;
  totalMs?: number;
  totalTokens: number;
  tokensEstimated?: boolean;
  baselineSimulated: boolean;
  usage?: CerebrasUsage;
}

export interface ExportPlanInput {
  incident: IncidentPacket;
  plan: CommanderPlan;
  run: ExportPlanRunMetadata;
}

const SOURCE_NAMES: Record<string, string> = {
  VISION: "Vision Agent",
  LOG: "Log Agent",
  RUNBOOK: "Runbook Agent",
  RISK: "Risk Agent",
};

export function exportPlanMarkdown({ incident, plan, run }: ExportPlanInput): string {
  const lines: string[] = [];
  lines.push(`# Incident Action Plan: ${singleLine(incident.title)}`);
  lines.push("");
  lines.push("## Incident");
  lines.push(`- Incident ID: ${singleLine(incident.incident_id)}`);
  lines.push(`- Severity: ${incident.severity}`);
  lines.push(`- Started: ${formatDateTime(incident.started_at)}`);
  lines.push(`- Services: ${formatList(incident.services)}`);
  lines.push(`- Exported: ${formatDateTime(run.generatedAt)}`);
  lines.push("");
  lines.push("## Run Metadata");
  lines.push(`- Run mode: ${formatRunMode(run.mode)}`);
  lines.push(`- Model: ${run.model || "not recorded"}`);
  lines.push(`- Total latency: ${formatMs(run.totalMs)}`);
  lines.push(`- Tokens: ${formatTokens(run.totalTokens, run.tokensEstimated)}`);
  lines.push(`- API usage: ${formatUsage(run.usage)}`);
  lines.push(
    `- Baseline comparison: ${
      run.baselineSimulated
        ? "GPU baseline simulated (not a live second-provider measurement)."
        : "Live provider baseline recorded by run metadata."
    }`,
  );
  lines.push("");
  lines.push("## Triage");
  lines.push(singleLine(plan.triage));
  appendSources(lines, plan.triage_sources.map((source) => source.label));
  lines.push("");
  lines.push("## Most Likely Root Cause");
  lines.push(singleLine(plan.root_cause));
  appendSources(lines, plan.root_sources.map((source) => source.label));
  lines.push("");
  lines.push("## Disagreements / Open Questions");
  appendBullets(
    lines,
    (plan.open_questions ?? []).map((question) => `${singleLine(question.text)}${sourceSuffix(question.src)}`),
  );
  lines.push("");
  lines.push("## Blast Radius");
  appendBullets(
    lines,
    plan.blast.map((item) => `${singleLine(item.text)}${sourceSuffix(item.src)}`),
  );
  lines.push("");
  lines.push("## Immediate Fix Steps");
  appendNumbered(
    lines,
    plan.fix_steps.map((step) => `${singleLine(step.text)}${sourceSuffix(step.src)}`),
  );
  lines.push("");
  lines.push("## Commands / Checks To Run Next");
  appendBullets(
    lines,
    plan.commands.map((command) => `${inlineCode(command.cmd)}${sourceSuffix(command.src)}`),
  );
  lines.push("");
  lines.push("## Customer / Support Message");
  appendQuote(lines, plan.support_message);
  lines.push("");
  lines.push("## Postmortem Outline");
  appendBullets(lines, plan.postmortem_outline.map(singleLine));
  lines.push("");
  lines.push("## Source Attribution");
  appendSourceAttribution(lines, incident, plan);
  lines.push("");
  return `${lines.join("\n").trimEnd()}\n`;
}

export function buildPlanMarkdownFilename(incident: IncidentPacket, generatedAt: string): string {
  const stamp = generatedAt
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[^\dTZ]/g, "");
  const slug = slugify(incident.incident_id || incident.title || "incident");
  return `${slug}-action-plan-${stamp || "export"}.md`;
}

function appendSourceAttribution(lines: string[], incident: IncidentPacket, plan: CommanderPlan): void {
  const agentSources = Array.from(
    new Set([
      ...plan.triage_sources.map((source) => source.label),
      ...plan.root_sources.map((source) => source.label),
      ...(plan.open_questions ?? []).flatMap((item) => (item.src ? [item.src] : [])),
      ...plan.blast.flatMap((item) => (item.src ? [item.src] : [])),
      ...plan.fix_steps.map((step) => step.src),
      ...plan.commands.flatMap((command) => (command.src ? [command.src] : [])),
    ]),
  );

  lines.push("### Agent Sources");
  appendBullets(lines, agentSources.map((source) => `${source}: ${SOURCE_NAMES[source] || "Specialist agent"}`));
  lines.push("");
  lines.push("### Incident Evidence");
  appendBullets(lines, [
    `Screenshots: ${formatEvidence(incident.screenshots.map((item) => `[${item.id}] ${item.label} (${item.mime_type})`))}`,
    `Logs: ${formatEvidence(incident.logs.map((item) => `[${item.id}] ${item.label}`))}`,
    `Runbooks: ${formatEvidence(incident.runbooks.map((item) => `[${item.id}] ${item.label}`))}`,
    `Notes: ${formatEvidence(incident.notes.map((item) => `[${item.id}] ${item.label}`))}`,
  ]);
}

function appendSources(lines: string[], sources: string[]): void {
  if (!sources.length) return;
  lines.push("");
  lines.push(`Sources: ${sources.join(", ")}`);
}

function appendBullets(lines: string[], items: string[]): void {
  const nonEmpty = items.map(singleLine).filter(Boolean);
  if (!nonEmpty.length) {
    lines.push("- Not recorded.");
    return;
  }
  for (const item of nonEmpty) lines.push(`- ${item}`);
}

function appendNumbered(lines: string[], items: string[]): void {
  const nonEmpty = items.map(singleLine).filter(Boolean);
  if (!nonEmpty.length) {
    lines.push("1. Not recorded.");
    return;
  }
  nonEmpty.forEach((item, index) => lines.push(`${index + 1}. ${item}`));
}

function appendQuote(lines: string[], value: string): void {
  const text = value.trim();
  if (!text) {
    lines.push("> Not recorded.");
    return;
  }
  for (const line of text.split("\n")) lines.push(`> ${line.trim()}`);
}

function formatRunMode(mode: RunMode | null): string {
  if (mode === "live") return "LIVE INFERENCE";
  if (mode === "demo") return "DEMO PLAYBACK";
  return "not recorded";
}

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return singleLine(value);
  return parsed.toISOString();
}

function formatMs(ms?: number): string {
  if (!ms) return "not recorded";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

function formatTokens(tokens: number, estimated?: boolean): string {
  if (!tokens) return "not recorded";
  return `${tokens.toLocaleString()}${estimated ? " estimated" : ""}`;
}

function formatUsage(usage?: CerebrasUsage): string {
  if (!usage) return "not recorded";
  const prompt = typeof usage.prompt_tokens === "number" ? usage.prompt_tokens.toLocaleString() : "n/a";
  const completion = typeof usage.completion_tokens === "number" ? usage.completion_tokens.toLocaleString() : "n/a";
  const total = typeof usage.total_tokens === "number" ? usage.total_tokens.toLocaleString() : "n/a";
  return `prompt ${prompt}, completion ${completion}, total ${total}`;
}

function formatList(items: string[]): string {
  return items.length ? items.map(singleLine).join(", ") : "not recorded";
}

function formatEvidence(items: string[]): string {
  return items.length ? items.map(singleLine).join("; ") : "none supplied";
}

function sourceSuffix(source?: string): string {
  return source ? ` (Source: ${source})` : "";
}

function inlineCode(value: string): string {
  const code = singleLine(value).replace(/`/g, "\\`");
  return code ? `\`${code}\`` : "`not recorded`";
}

function singleLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "incident"
  );
}
