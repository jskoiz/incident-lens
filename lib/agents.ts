import { AgentId, AgentMeta, IncidentPacket } from "./types";
import { C } from "./theme";

// Agents are differentiated by their mono label, not color: every agent uses the
// single indigo accent (kept on AgentMeta only to drive the shared progress bar).
export const AGENT_META: Record<AgentId, AgentMeta> = {
  vision: { id: "vision", name: "VISION", role: "dashboards · charts · status pages", accent: C.accent },
  log: { id: "log", name: "LOG", role: "logs · traces · error streams", accent: C.accent },
  runbook: { id: "runbook", name: "RUNBOOK", role: "runbooks · ADRs · internal docs", accent: C.accent },
  risk: { id: "risk", name: "RISK", role: "blast radius · security · impact", accent: C.accent },
  commander: { id: "commander", name: "COMMANDER", role: "merges findings · ranks fixes", accent: C.accent },
};

export const SPECIALISTS: AgentId[] = ["vision", "log", "runbook", "risk"];

// ---- Prompt construction -------------------------------------------------

function packetContext(p: IncidentPacket): string {
  const logs = p.logs
    .map((l) => `### LOG: ${l.label} (${l.content.split("\n").filter(Boolean).length} lines)\n${l.content}`)
    .join("\n\n");
  const runbooks = p.runbooks.map((r) => `### RUNBOOK: ${r.label}\n${r.content}`).join("\n\n");
  const notes = p.notes.map((n) => `### NOTE: ${n.label}\n${n.content}`).join("\n\n");
  const shots = p.screenshots.map((s) => `- ${s.label} (${s.id}, ${s.mime_type})`).join("\n");
  return [
    `INCIDENT ${p.incident_id} — ${p.title}`,
    `Severity: ${p.severity}  Started: ${p.started_at}`,
    `Services: ${p.services.join(", ")}`,
    shots ? `Screenshots attached:\n${shots}` : "",
    logs,
    runbooks,
    notes,
  ]
    .filter(Boolean)
    .join("\n\n");
}

const COMMON = `You are a specialist agent inside Incident Lens, an enterprise incident-response swarm.
Be terse, operational, and evidence-grounded. Never invent metrics, log lines, or values that are not present in the evidence.
Always cite the source you used (screenshot id, log label, or runbook id). Distinguish direct evidence from hypotheses.
Respond in compact prose plus short bullet lines — no markdown headers, no preamble. Keep it under 120 words.`;

export interface AgentPrompt {
  system: string;
  user: string;
  /** When true, the user content includes the screenshot image (multimodal). */
  multimodal: boolean;
}

export function buildSpecialistPrompt(agent: AgentId, p: IncidentPacket): AgentPrompt {
  const ctx = packetContext(p);
  switch (agent) {
    case "vision":
      return {
        multimodal: true,
        system: `${COMMON}
You are the VISION agent. Inspect attached dashboard / chart / status-page screenshots.
Compare the attached images. Extract only visible metrics, timestamps, service names, labels, graph direction and anomalies.
If screenshot ids are listed below, image_url payloads are attached after this text; do not claim no images were provided.
Do not invent chart values that are not visible. End with one line: "FINDING: <one-sentence takeaway>".`,
        user: `Analyze all attached incident images for this incident. Treat the listed screenshot ids as the source refs for the following image_url payloads.\n\n${ctx}`,
      };
    case "log":
      return {
        multimodal: false,
        system: `${COMMON}
You are the LOG agent. Parse logs, traces, exceptions and deploy messages.
Identify error signatures, repeated failures, temporal clustering, impacted services and suspected causes.
End with one line: "FINDING: <one-sentence takeaway>".`,
        user: `Analyze the logs for this incident.\n\n${ctx}`,
      };
    case "runbook":
      return {
        multimodal: false,
        system: `${COMMON}
You are the RUNBOOK agent. Match observed symptoms to the supplied runbook / ADR text.
Recommend checks and mitigations grounded ONLY in the provided runbook text. Flag gaps where the runbook is missing or stale.
End with one line: "FINDING: <one-sentence takeaway>".`,
        user: `Match this incident to the supplied runbooks.\n\n${ctx}`,
      };
    case "risk":
      return {
        multimodal: false,
        system: `${COMMON}
You are the RISK agent. Estimate business impact, customer impact, blast radius, operational and security/privacy risk.
Identify escalation requirements. Draft one short customer-facing status line.
End with one line: "FINDING: <one-sentence takeaway>".`,
        user: `Assess the risk and blast radius for this incident.\n\n${ctx}`,
      };
    default:
      throw new Error(`Not a specialist: ${agent}`);
  }
}

export function buildCommanderPrompt(
  p: IncidentPacket,
  specialistFindings: { agent: AgentId; text: string }[],
): AgentPrompt {
  const findings = specialistFindings
    .map((f) => `## ${AGENT_META[f.agent].name} agent report\n${f.text}`)
    .join("\n\n");
  return {
    multimodal: false,
    system: `You are the COMMANDER agent in Incident Lens. Synthesize the specialist reports into ONE final action plan.
Resolve conflicts; do not let a confident agent override direct contradictory evidence without flagging it.
Preserve source attribution: every conclusion references which agent(s)/evidence support it.
Flag contradictory evidence, uncertainty, and missing checks in open_questions. Use [] only when no disagreements or open questions remain.
Return STRICT JSON only (no markdown fences, no prose) matching this TypeScript type:
{
  "confidence": string,                // e.g. "92%"
  "triage": string,                    // one operational line
  "triage_sources": string[],          // subset of ["VISION","LOG","RUNBOOK","RISK"]
  "root_cause": string,                // most likely root cause, evidence-backed
  "root_sources": string[],
  "open_questions": { "text": string, "src": "VISION"|"LOG"|"RUNBOOK"|"RISK" }[], // contradictions, uncertainty, missing checks
  "blast": { "text": string, "tone": "bad"|"warn"|"ok", "src": "VISION"|"LOG"|"RUNBOOK"|"RISK" }[],
  "fix_steps": { "text": string, "src": "VISION"|"LOG"|"RUNBOOK"|"RISK" }[],
  "commands": { "cmd": string, "src": "VISION"|"LOG"|"RUNBOOK"|"RISK" }[], // checks to run next + which evidence motivates each
  "support_message": string,           // short customer-facing status
  "postmortem_outline": string[]       // 3-5 bullet outline
}
Keep it concise and concrete. Output ONLY the JSON object.`,
    user: `INCIDENT CONTEXT:\n${packetContext(p)}\n\nSPECIALIST REPORTS:\n${findings}\n\nProduce the final action plan JSON now.`,
  };
}
