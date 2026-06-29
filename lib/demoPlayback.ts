import { AgentId, CommanderPlan, IncidentPacket } from "./types";
import { C } from "./theme";

// Deterministic fallback outputs used ONLY when live inference is unavailable.
// The UI labels this clearly as "DEMO PLAYBACK" — never presented as live.

export const DEMO_COMMANDER_PLAN: CommanderPlan = {
  confidence: "92%",
  triage:
    "SEV-1 · Checkout degraded · started 14:32 UTC · 4 services touched · 12.4k carts at risk",
  triage_sources: [
    { label: "VISION", color: C.muted },
    { label: "RISK", color: C.muted },
  ],
  root_cause:
    "Redis connection-pool exhaustion in payment-service, introduced by deploy abc123 (pool cap 50). Saturation triggered payment retries, which cascaded into p95 latency and 503s on /checkout.",
  root_sources: [
    { label: "LOG", color: C.muted },
    { label: "VISION", color: C.muted },
  ],
  open_questions: [
    {
      text: "Confirm whether deploy abc123 is still active before rollback; logs implicate it, but Commander should verify current rollout state.",
      src: "LOG",
      srcColor: C.muted,
    },
    {
      text: "Runbook mitigation raises the Redis pool cap, but live queue depth should be checked before draining retries.",
      src: "RUNBOOK",
      srcColor: C.muted,
    },
  ],
  blast: [
    { text: "Checkout & payments — all regions", color: C.red, src: "RISK", srcColor: C.muted },
    { text: "~12,400 active carts impacted", color: C.faint, src: "RISK", srcColor: C.muted },
    { text: "~$48k / hr revenue at risk", color: C.red, src: "RISK", srcColor: C.muted },
    { text: "No data loss · no security exposure", color: C.faint, src: "RISK", srcColor: C.muted },
  ],
  fix_steps: [
    { n: "1", text: "Roll back deploy abc123", src: "LOG", srcColor: C.muted },
    { n: "2", text: "Raise Redis pool cap 50 → 200", src: "LOG", srcColor: C.muted },
    { n: "3", text: "Drain stuck payment retry queue", src: "RUNBOOK", srcColor: C.muted },
    { n: "4", text: "Notify #support + post status-page update", src: "RISK", srcColor: C.muted },
  ],
  commands: [
    { cmd: "kubectl rollout undo deploy/payment-service", src: "LOG", srcColor: C.muted },
    { cmd: "redis-cli CONFIG SET maxclients 200", src: "RUNBOOK", srcColor: C.muted },
    { cmd: "redis-cli INFO clients | grep connected_clients", src: "RUNBOOK", srcColor: C.muted },
    { cmd: "kubectl exec queue-worker -- drain --queue payments", src: "RUNBOOK", srcColor: C.muted },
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

function allLines(entries: { content: string }[]): string[] {
  return entries.flatMap((entry) => nonEmptyLines(entry.content));
}

function joinedNotes(packet: IncidentPacket): string {
  return packet.notes.map((note) => `${note.label}: ${note.content.trim()}`).filter(Boolean).join(" ");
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
  if (hasService(packet, /auth|oauth|sso|postgres|mobile-auth/i)) {
    return [
      { cmd: "SELECT now()-pg_last_xact_replay_timestamp() AS replica_lag;", src: "RUNBOOK", srcColor: C.muted },
      { cmd: "kubectl get deploy auth-service -o wide", src: "RUNBOOK", srcColor: C.muted },
      { cmd: "featurectl disable auth.readReplicaRouting --scope all-tenants", src: "RUNBOOK", srcColor: C.muted },
      { cmd: "kubectl logs deploy/auth-service --since=20m | grep -E 'replica lag|token_exchange|504'", src: "LOG", srcColor: C.muted },
    ];
  }

  if (hasService(packet, /api-gateway|edge-proxy|cert-manager|cdn|webhook/i)) {
    return [
      { cmd: "openssl s_client -connect api.example.invalid:443 -servername api.example.invalid </dev/null | openssl x509 -noout -dates", src: "RUNBOOK", srcColor: C.muted},
      { cmd: "kubectl describe certificate api-gateway-prod", src: "RUNBOOK", srcColor: C.muted},
      { cmd: "kubectl get ingress api-gateway -o yaml | grep -A3 tls", src: "RUNBOOK", srcColor: C.muted},
      { cmd: "kubectl rollout restart deploy/edge-proxy", src: "RUNBOOK", srcColor: C.muted},
    ];
  }

  if (hasService(packet, /checkout|payment|redis|worker/i)) {
    return [
      { cmd: "kubectl rollout undo deploy/payment-service", src: "LOG", srcColor: C.muted},
      { cmd: "redis-cli CONFIG SET maxclients 200", src: "RUNBOOK", srcColor: C.muted},
      { cmd: "redis-cli INFO clients | grep connected_clients", src: "RUNBOOK", srcColor: C.muted},
      { cmd: "kubectl exec queue-worker -- drain --queue payments", src: "RUNBOOK", srcColor: C.muted},
    ];
  }

  if (hasService(packet, /search|indexer|catalog|products-index|storefront/i)) {
    return [
      { cmd: "kafka-consumer-groups --describe --group search-indexer --bootstrap-server kafka:9092", src: "RUNBOOK", srcColor: C.muted },
      { cmd: "curl -s search-admin/_cat/indices/products*?v", src: "RUNBOOK", srcColor: C.muted },
      { cmd: "kubectl logs deploy/search-indexer --since=20m | grep -E 'mapping_exception|dead-letter|schema=v42'", src: "LOG", srcColor: C.muted },
      { cmd: "featurectl pause search.schema.v42 --scope marketplace", src: "RUNBOOK", srcColor: C.muted },
    ];
  }

  if (hasService(packet, /analytics|warehouse|dbt|orders-ingestion|revenue-dashboard|reverse-etl/i)) {
    return [
      { cmd: "show queries in warehouse ANALYTICS_XS;", src: "RUNBOOK", srcColor: C.muted },
      { cmd: "warehousectl pause-backfill bf-2044", src: "RUNBOOK", srcColor: C.muted },
      { cmd: "warehousectl scale ANALYTICS_XS --size ANALYTICS_M --ttl 2h", src: "RUNBOOK", srcColor: C.muted },
      { cmd: "dbt run --select fact_orders_incremental+", src: "RUNBOOK", srcColor: C.muted },
    ];
  }

  return [
    { cmd: "kubectl get deploy -A | grep -E '<affected-service>'", src: "RUNBOOK", srcColor: C.muted},
    { cmd: "kubectl logs deploy/<affected-service> --since=30m | tail -80", src: "LOG", srcColor: C.muted},
    { cmd: "kubectl get events --sort-by=.lastTimestamp | tail -40", src: "LOG", srcColor: C.muted},
  ];
}

export function buildDemoAgentOutput(
  packet: IncidentPacket,
): Record<Exclude<AgentId, "commander">, { text: string; finding: string }> {
  const logLines = allLines(packet.logs);
  const runbookLines = allLines(packet.runbooks);
  const noteText = joinedNotes(packet) || "No support/customer note supplied.";
  const signal = firstSignalLine(logLines);
  const runbookSignal = runbookLines.find((line) => /roll back|rollback|raise|drain|notify|check/i.test(line)) ?? runbookLines[0] ?? "No runbook step supplied.";
  const started = utcTime(packet.started_at);
  const services = packet.services.join(", ") || "service list unavailable";
  const imageLabels = packet.screenshots.map((shot) => `${shot.label} (${shot.id})`).join(", ") || "no screenshots";

  return {
    vision: {
      text:
        `Read ${packet.screenshots.length} attached image(s): ${imageLabels}.\n` +
        `› image payloads received for ${packet.title}.\n` +
        "✓ preserving screenshot ids for source attribution.\n" +
        "! demo playback cannot inspect pixels live; live Cerebras mode will analyze every image.\n",
      finding: `${packet.screenshots.length} image(s) attached for ${packet.title}.`,
    },
    log: {
      text:
        `Tailing ${packet.logs.length} log stream(s) (${logLines.length} lines).\n` +
        `! primary signal: ${signal}\n` +
        `› impacted services in packet: ${services}.\n` +
        `✓ edited log text was included in this analysis request.\n`,
      finding: `Log evidence points to: ${signal}`,
    },
    runbook: {
      text:
        `Searching ${packet.runbooks.length} runbook/change doc(s) (${runbookLines.length} lines).\n` +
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
  const logLines = allLines(packet.logs);
  const runbookLines = allLines(packet.runbooks);
  const noteText = joinedNotes(packet) || "No customer/support note supplied.";
  const signal = firstSignalLine(logLines);
  const runbookSignal = runbookLines.find((line) => /roll back|rollback|raise|drain|notify|check/i.test(line)) ?? "Review the supplied runbook and run the matching first check.";
  const started = utcTime(packet.started_at);

  return {
    confidence: "demo",
    triage: `${packet.severity} · ${packet.title} · opened ${started} · ${packet.services.length} services in packet`,
    triage_sources: [
      { label: "LOG", color: C.muted },
      { label: "RISK", color: C.red },
    ],
    root_cause: `Demo playback used the edited packet. The strongest supplied log signal is: ${signal}`,
    root_sources: [
      { label: "LOG", color: C.muted },
      { label: "RUNBOOK", color: C.muted },
    ],
    open_questions: [
      {
        text: "Demo playback cannot inspect image pixels live; switch to live Cerebras mode before treating visual chart values as direct evidence.",
        src: "VISION",
        srcColor: C.muted,
      },
      {
        text: "Confirm the primary log signal and runbook mitigation refer to the same active service revision before executing rollback.",
        src: "LOG",
        srcColor: C.muted,
      },
    ],
    blast: [
      { text: `${packet.services.length} listed services: ${packet.services.join(", ") || "none"}`, color: C.faint, src: "RISK", srcColor: C.muted },
      { text: noteText.slice(0, 120) + (noteText.length > 120 ? "..." : ""), color: C.red, src: "RISK", srcColor: C.muted },
      { text: `${packet.screenshots.length} image(s) kept in-memory as data URLs for Vision Agent input`, color: C.faint, src: "VISION", srcColor: C.muted },
      { text: "Playback mode is deterministic; live mode performs model analysis", color: C.faint },
    ],
    fix_steps: [
      { n: "1", text: runbookSignal, src: "RUNBOOK", srcColor: C.muted},
      { n: "2", text: "Verify the primary log signal against the active deploy and affected service.", src: "LOG", srcColor: C.muted},
      { n: "3", text: "Send a customer/support update using the supplied note context.", src: "RISK", srcColor: C.muted },
      { n: "4", text: "Switch to live Cerebras inference for pixel-level image analysis.", src: "VISION", srcColor: C.muted },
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
      `Evidence reviewed: ${packet.screenshots.length} images, ${packet.logs.length} log streams, ${logLines.length} log lines, ${packet.runbooks.length} docs, ${runbookLines.length} doc lines`,
      `Primary log signal: ${signal}`,
      `Runbook match: ${runbookSignal}`,
      "Follow-up: replace playback with live Cerebras run for final evidence-backed plan",
    ],
  };
}
