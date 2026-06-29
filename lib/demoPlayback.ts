import { AgentId, CommanderPlan, IncidentPacket } from "./types";
import { C } from "./theme";

// Deterministic fallback outputs used ONLY when live inference is unavailable.
// The UI labels this clearly as "DEMO PLAYBACK" — never presented as live.

export const DEMO_COMMANDER_PLAN: CommanderPlan = {
  confidence: "92%",
  triage:
    "SEV-1 · Checkout degraded · started 14:32 UTC · 4 services touched · 12.4k carts at risk",
  triage_sources: [
    { label: "VISION", color: C.blue },
    { label: "RISK", color: C.red },
  ],
  root_cause:
    "Redis connection-pool exhaustion in payment-service, introduced by deploy abc123 (pool cap 50). Saturation triggered payment retries, which cascaded into p95 latency and 503s on /checkout.",
  root_sources: [
    { label: "LOG", color: C.amber },
    { label: "VISION", color: C.blue },
  ],
  open_questions: [
    {
      text: "Confirm whether deploy abc123 is still active before rollback; logs implicate it, but Commander should verify current rollout state.",
      src: "LOG",
      srcColor: C.amber,
    },
    {
      text: "Runbook mitigation raises the Redis pool cap, but live queue depth should be checked before draining retries.",
      src: "RUNBOOK",
      srcColor: C.purple,
    },
  ],
  blast: [
    { text: "Checkout & payments — all regions", color: C.red, src: "RISK", srcColor: C.red },
    { text: "~12,400 active carts impacted", color: C.amber, src: "RISK", srcColor: C.red },
    { text: "~$48k / hr revenue at risk", color: C.amber, src: "RISK", srcColor: C.red },
    { text: "No data loss · no security exposure", color: C.green, src: "RISK", srcColor: C.red },
  ],
  fix_steps: [
    { n: "1", text: "Roll back deploy abc123", src: "LOG", srcColor: C.amber },
    { n: "2", text: "Raise Redis pool cap 50 → 200", src: "LOG", srcColor: C.amber },
    { n: "3", text: "Drain stuck payment retry queue", src: "RUNBOOK", srcColor: C.purple },
    { n: "4", text: "Notify #support + post status-page update", src: "RISK", srcColor: C.red },
  ],
  commands: [
    { cmd: "kubectl rollout undo deploy/payment-service", src: "LOG", srcColor: C.amber },
    { cmd: "redis-cli CONFIG SET maxclients 200", src: "RUNBOOK", srcColor: C.purple },
    { cmd: "redis-cli INFO clients | grep connected_clients", src: "RUNBOOK", srcColor: C.purple },
    { cmd: "kubectl exec queue-worker -- drain --queue payments", src: "RUNBOOK", srcColor: C.purple },
  ],
  support_message:
    "We're aware some checkouts are failing and are actively rolling back a recent change. No payment data was lost and you have not been charged for failed attempts. We'll confirm here as soon as checkout is fully restored.",
  postmortem_outline: [
    "Timeline: deploy abc123 (14:30) → pool exhaustion (14:32) → 503s on /checkout",
    "Root cause: payment-service Redis pool cap of 50 too low for retry storm",
    "Detection: PagerDuty auto-page on checkout p95 > 2s",
    "Mitigation: rollback + pool cap raise + queue drain",
    "Action items: dynamic pool sizing, deploy canary on checkout path, retry budget caps",
  ],
};

function nonEmptyLines(value: string): string[] {
  return value.split("\n").map((line) => line.trim()).filter(Boolean);
}

function firstSignalLine(lines: string[]): string {
  return lines.find((line) => /ERROR|WARN|timeout|exhaust|fail|5xx|503/i.test(line)) ?? lines[0] ?? "No log line supplied.";
}

function utcTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return `${String(parsed.getUTCHours()).padStart(2, "0")}:${String(parsed.getUTCMinutes()).padStart(2, "0")} UTC`;
}

function hasService(packet: IncidentPacket, pattern: RegExp): boolean {
  return packet.services.some((service) => pattern.test(service));
}

function commandSuggestions(packet: IncidentPacket): CommanderPlan["commands"] {
  if (hasService(packet, /api-gateway|edge-proxy|cert-manager|cdn|webhook/i)) {
    return [
      { cmd: "openssl s_client -connect api.example.invalid:443 -servername api.example.invalid </dev/null | openssl x509 -noout -dates", src: "RUNBOOK", srcColor: C.purple },
      { cmd: "kubectl describe certificate api-gateway-prod", src: "RUNBOOK", srcColor: C.purple },
      { cmd: "kubectl get ingress api-gateway -o yaml | grep -A3 tls", src: "RUNBOOK", srcColor: C.purple },
      { cmd: "kubectl rollout restart deploy/edge-proxy", src: "RUNBOOK", srcColor: C.purple },
    ];
  }

  if (hasService(packet, /checkout|payment|redis|worker/i)) {
    return [
      { cmd: "kubectl rollout undo deploy/payment-service", src: "LOG", srcColor: C.amber },
      { cmd: "redis-cli CONFIG SET maxclients 200", src: "RUNBOOK", srcColor: C.purple },
      { cmd: "redis-cli INFO clients | grep connected_clients", src: "RUNBOOK", srcColor: C.purple },
      { cmd: "kubectl exec queue-worker -- drain --queue payments", src: "RUNBOOK", srcColor: C.purple },
    ];
  }

  return [
    { cmd: "kubectl get deploy -A | grep -E '<affected-service>'", src: "RUNBOOK", srcColor: C.purple },
    { cmd: "kubectl logs deploy/<affected-service> --since=30m | tail -80", src: "LOG", srcColor: C.amber },
    { cmd: "kubectl get events --sort-by=.lastTimestamp | tail -40", src: "LOG", srcColor: C.amber },
  ];
}

export function buildDemoAgentOutput(
  packet: IncidentPacket,
): Record<Exclude<AgentId, "commander">, { text: string; finding: string }> {
  const screenshot = packet.screenshots[0];
  const log = packet.logs[0];
  const runbook = packet.runbooks[0];
  const note = packet.notes[0];
  const logLines = log ? nonEmptyLines(log.content) : [];
  const runbookLines = runbook ? nonEmptyLines(runbook.content) : [];
  const noteText = note?.content.trim() || "No support/customer note supplied.";
  const signal = firstSignalLine(logLines);
  const runbookSignal = runbookLines.find((line) => /roll back|rollback|raise|drain|notify|check/i.test(line)) ?? runbookLines[0] ?? "No runbook step supplied.";
  const started = utcTime(packet.started_at);
  const services = packet.services.join(", ") || "service list unavailable";

  return {
    vision: {
      text:
        `Read ${screenshot?.label ?? "attached screenshot"}.\n` +
        `› image payload received as ${screenshot?.mime_type ?? "data URL"} for ${packet.title}.\n` +
        `✓ preserving screenshot id ${screenshot?.id ?? "none"} for source attribution.\n` +
        "! demo playback cannot inspect pixels live; live Cerebras mode will analyze the image.\n",
      finding: `Screenshot evidence attached for ${packet.title}.`,
    },
    log: {
      text:
        `Tailing ${log?.label ?? "log evidence"} (${logLines.length} lines).\n` +
        `! primary signal: ${signal}\n` +
        `› impacted services in packet: ${services}.\n` +
        `✓ edited log text was included in this analysis request.\n`,
      finding: `Log evidence points to: ${signal}`,
    },
    runbook: {
      text:
        `Searching ${runbook?.label ?? "runbook evidence"} (${runbookLines.length} lines).\n` +
        `✓ matched operator guidance: ${runbookSignal}\n` +
        "› grounding mitigation steps only in supplied runbook text.\n",
      finding: `Runbook guidance available: ${runbookSignal}`,
    },
    risk: {
      text:
        `Computing blast radius for ${packet.severity}.\n` +
        `! support signal: ${noteText.slice(0, 150)}${noteText.length > 150 ? "..." : ""}\n` +
        `› incident opened ${started}; ${packet.services.length} services listed.\n` +
        "✓ no extra customer data was loaded beyond packet notes.\n",
      finding: `${packet.severity} impact assessment grounded in support note and service list.`,
    },
  };
}

export function buildDemoCommanderPlan(packet: IncidentPacket): CommanderPlan {
  const logLines = packet.logs[0] ? nonEmptyLines(packet.logs[0].content) : [];
  const runbookLines = packet.runbooks[0] ? nonEmptyLines(packet.runbooks[0].content) : [];
  const noteText = packet.notes[0]?.content.trim() || "No customer/support note supplied.";
  const signal = firstSignalLine(logLines);
  const runbookSignal = runbookLines.find((line) => /roll back|rollback|raise|drain|notify|check/i.test(line)) ?? "Review the supplied runbook and run the matching first check.";
  const started = utcTime(packet.started_at);

  return {
    confidence: "demo",
    triage: `${packet.severity} · ${packet.title} · opened ${started} · ${packet.services.length} services in packet`,
    triage_sources: [
      { label: "LOG", color: C.amber },
      { label: "RISK", color: C.red },
    ],
    root_cause: `Demo playback used the edited packet. The strongest supplied log signal is: ${signal}`,
    root_sources: [
      { label: "LOG", color: C.amber },
      { label: "RUNBOOK", color: C.purple },
    ],
    open_questions: [
      {
        text: "Demo playback cannot inspect screenshot pixels live; switch to live Cerebras mode before treating visual chart values as direct evidence.",
        src: "VISION",
        srcColor: C.blue,
      },
      {
        text: "Confirm the primary log signal and runbook mitigation refer to the same active service revision before executing rollback.",
        src: "LOG",
        srcColor: C.amber,
      },
    ],
    blast: [
      { text: `${packet.services.length} listed services: ${packet.services.join(", ") || "none"}`, color: C.amber, src: "RISK", srcColor: C.red },
      { text: noteText.slice(0, 120) + (noteText.length > 120 ? "..." : ""), color: C.red, src: "RISK", srcColor: C.red },
      { text: "Image kept in-memory as a data URL for Vision Agent input", color: C.blue, src: "VISION", srcColor: C.blue },
      { text: "Playback mode is deterministic; live mode performs model analysis", color: C.green },
    ],
    fix_steps: [
      { n: "1", text: runbookSignal, src: "RUNBOOK", srcColor: C.purple },
      { n: "2", text: "Verify the primary log signal against the active deploy and affected service.", src: "LOG", srcColor: C.amber },
      { n: "3", text: "Send a customer/support update using the supplied note context.", src: "RISK", srcColor: C.red },
      { n: "4", text: "Switch to live Cerebras inference for pixel-level screenshot analysis.", src: "VISION", srcColor: C.blue },
    ],
    commands: [
      ...commandSuggestions(packet),
    ],
    support_message:
      noteText.length > 20
        ? `We are investigating ${packet.title.toLowerCase()}. Current support signal: ${noteText.slice(0, 160)}${noteText.length > 160 ? "..." : ""}`
        : DEMO_COMMANDER_PLAN.support_message,
    postmortem_outline: [
      `Timeline: incident opened ${started}`,
      `Evidence reviewed: ${packet.screenshots.length} screenshot, ${logLines.length} log lines, ${runbookLines.length} runbook lines`,
      `Primary log signal: ${signal}`,
      `Runbook match: ${runbookSignal}`,
      "Follow-up: replace playback with live Cerebras run for final evidence-backed plan",
    ],
  };
}
