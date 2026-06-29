import { AgentId, CommanderPlan } from "./types";
import { C } from "./theme";

// Prerecorded specialist outputs used ONLY when live inference is unavailable.
// The UI labels this clearly as "DEMO PLAYBACK" — never presented as live.

export const DEMO_AGENT_OUTPUT: Record<Exclude<AgentId, "commander">, { text: string; finding: string }> = {
  vision: {
    text:
      "Read grafana-checkout-p95.png.\n" +
      "› p95 latency panel spikes to 4.2s at 14:32 UTC (baseline ~380ms).\n" +
      "! checkout success rate drops 98% → 61% on the same panel.\n" +
      "! 5xx cluster isolated to the /checkout route; other routes flat.\n",
    finding: "Dashboard confirms checkout degradation beginning 14:32 UTC.",
  },
  log: {
    text:
      "Tailing payment-service (12.4k lines).\n" +
      "! redis: connection pool exhausted (ECONNREFUSED) repeating from 14:32:07.\n" +
      "! 1,284 payment timeouts in a 5m window; queue depth 8,912 vs 1,000 threshold.\n" +
      "✓ correlated to deploy abc123 active since 14:30:54.\n",
    finding: "Redis pool exhaustion → cascading payment timeouts after deploy abc123.",
  },
  runbook: {
    text:
      "Searching runbooks + ADRs.\n" +
      "✓ matched RB-204 (checkout p95 escalation).\n" +
      "✓ play: check queue depth + payment gateway health; pool saturation common post-deploy.\n",
    finding: "RB-204 applies — inspect queue depth & gateway health, suspect pool saturation.",
  },
  risk: {
    text:
      "Computing blast radius.\n" +
      "! affected: all checkout flows, every region.\n" +
      "! ~12,400 active carts impacted; ≈ $48k/hr revenue at risk.\n" +
      "✓ no data loss and no security/privacy exposure detected.\n",
    finding: "SEV-1 revenue impact ≈ $48k/hr; no security exposure.",
  },
};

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
  blast: [
    { text: "Checkout & payments — all regions", color: C.red },
    { text: "~12,400 active carts impacted", color: C.amber },
    { text: "~$48k / hr revenue at risk", color: C.amber },
    { text: "No data loss · no security exposure", color: C.green },
  ],
  fix_steps: [
    { n: "1", text: "Roll back deploy abc123", src: "LOG", srcColor: C.amber },
    { n: "2", text: "Raise Redis pool cap 50 → 200", src: "LOG", srcColor: C.amber },
    { n: "3", text: "Drain stuck payment retry queue", src: "RUNBOOK", srcColor: C.purple },
    { n: "4", text: "Notify #support + post status-page update", src: "RISK", srcColor: C.red },
  ],
  commands: [
    { cmd: "kubectl rollout undo deploy/payment-service" },
    { cmd: "redis-cli CONFIG SET maxclients 200" },
    { cmd: "redis-cli INFO clients | grep connected_clients" },
    { cmd: "kubectl exec queue-worker -- drain --queue payments" },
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
