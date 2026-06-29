import { CommanderPlan, EvidenceRef, OpenQuestion } from "./types";
import { C } from "./theme";
import { DEMO_COMMANDER_PLAN } from "./demoPlayback";

// Source attribution is rendered with neutral chips now (no per-agent color),
// but the parser still tags which agents are valid sources.
const SRC_COLOR: Record<string, string> = {
  VISION: C.muted,
  LOG: C.muted,
  RUNBOOK: C.muted,
  RISK: C.muted,
};

// Blast dots are red only for risk rows ("bad" tone); everything else is faint.
const TONE_COLOR: Record<string, string> = {
  bad: C.red,
  warn: C.faint,
  ok: C.faint,
};

function refs(labels: unknown): EvidenceRef[] {
  if (!Array.isArray(labels)) return [];
  return labels
    .map((l) => String(l).toUpperCase())
    .filter((l) => SRC_COLOR[l])
    .map((label) => ({ label, color: SRC_COLOR[label] }));
}

function sourceFields(value: unknown): { src: string; srcColor: string } | Record<string, never> {
  const src = String(value ?? "").toUpperCase();
  return SRC_COLOR[src] ? { src, srcColor: SRC_COLOR[src] } : {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseOpenQuestions(value: unknown): OpenQuestion[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      const q = isRecord(entry) ? entry : {};
      const text = typeof q.text === "string" ? q.text.trim() : "";
      return {
        text,
        ...sourceFields(q.src),
      };
    })
    .filter((q) => q.text);
}

/** Best-effort parse of the Commander's JSON output into a typed plan.
 *  Falls back to a packet-aware demo plan if the model returned unusable JSON. */
export function parseCommanderPlan(
  raw: string,
  fallbackConfidence = "—",
  fallbackPlan: CommanderPlan = DEMO_COMMANDER_PLAN,
): CommanderPlan {
  let text = raw.trim();
  // strip accidental code fences
  text = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) return { ...fallbackPlan, confidence: fallbackConfidence };

  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(text.slice(start, end + 1));
  } catch {
    return { ...fallbackPlan, confidence: fallbackConfidence };
  }

  const blastRaw: unknown[] = Array.isArray(obj.blast) ? obj.blast : [];
  const fixRaw: unknown[] = Array.isArray(obj.fix_steps) ? obj.fix_steps : [];
  const cmdRaw: unknown[] = Array.isArray(obj.commands) ? obj.commands : [];

  const plan: CommanderPlan = {
    confidence: typeof obj.confidence === "string" ? obj.confidence : fallbackConfidence,
    triage: typeof obj.triage === "string" ? obj.triage : fallbackPlan.triage,
    triage_sources: refs(obj.triage_sources),
    root_cause: typeof obj.root_cause === "string" ? obj.root_cause : fallbackPlan.root_cause,
    root_sources: refs(obj.root_sources),
    open_questions: parseOpenQuestions(obj.open_questions),
    blast: blastRaw.map((entry) => {
      const b = isRecord(entry) ? entry : {};
      const src = String(b.src ?? "").toUpperCase();
      return {
        text: String(b.text ?? ""),
        color: TONE_COLOR[String(b.tone)] || C.faint,
        ...(SRC_COLOR[src] ? { src, srcColor: SRC_COLOR[src] } : {}),
      };
    }).filter((b) => b.text),
    fix_steps: fixRaw.map((entry, i: number) => {
      const s = isRecord(entry) ? entry : {};
      const src = String(s.src ?? "").toUpperCase();
      return {
        n: String(i + 1),
        text: String(s.text ?? ""),
        src: SRC_COLOR[src] ? src : "LOG",
        srcColor: SRC_COLOR[src] || C.muted,
      };
    }).filter((s) => s.text),
    commands: cmdRaw.map((entry) => {
      if (typeof entry === "string") return { cmd: entry };
      const c = isRecord(entry) ? entry : {};
      const src = String(c.src ?? "").toUpperCase();
      return {
        cmd: String(c.cmd ?? ""),
        ...(SRC_COLOR[src] ? { src, srcColor: SRC_COLOR[src] } : {}),
      };
    }).filter((c) => c.cmd),
    support_message:
      typeof obj.support_message === "string" ? obj.support_message : fallbackPlan.support_message,
    postmortem_outline: Array.isArray(obj.postmortem_outline)
      ? obj.postmortem_outline.map(String)
      : fallbackPlan.postmortem_outline,
  };

  // Guard against an empty model response.
  if (!plan.blast.length) plan.blast = fallbackPlan.blast;
  if (!plan.fix_steps.length) plan.fix_steps = fallbackPlan.fix_steps;
  if (!plan.commands.length) plan.commands = fallbackPlan.commands;
  return plan;
}
