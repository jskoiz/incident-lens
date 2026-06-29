import { IncidentPacket } from "./types";

export const SAMPLE_DASHBOARD_PATH = "/sample/dashboard.png";
export const SAMPLE_DASHBOARD_MIME_TYPE = "image/png";

const sampleLog = [
  "14:30:54 INFO  deploy abc123 rolled out to payment-service (3/3 pods ready)",
  "14:31:58 WARN  redis: pool getConnection waited 812ms (pool size 50)",
  "14:32:01 WARN  retrying charge tx=8841f attempt 2/3",
  "14:32:03 WARN  queue depth 4,210 (threshold 1,000)",
  "14:32:07 ERROR redis: connection pool exhausted (ECONNREFUSED) host=redis-primary:6379",
  "14:32:07 WARN  retrying charge tx=8841f attempt 3/3",
  "14:32:08 ERROR gateway /checkout -> 503 upstream payment-service timeout (5000ms)",
  "14:32:09 WARN  queue depth 8,912 (threshold 1,000)",
  "14:32:09 ERROR 1,284 payment timeouts in last 5m window",
  "14:32:11 INFO  deploy abc123 active since 14:30:54 (prev: 7e91c2)",
  "14:32:14 ERROR redis: connection pool exhausted (ECONNREFUSED) host=redis-primary:6379",
  "14:33:02 ERROR checkout success rate 61% (baseline 98%)",
].join("\n");

const sampleRunbook = [
  "RB-204: Checkout latency escalation.",
  "If checkout p95 > 2s, check queue depth and payment gateway health.",
  "Common cause: connection-pool saturation after deploys.",
  "Remediation order:",
  "  1. Roll back the most recent payment-service deploy if it correlates.",
  "  2. Raise Redis connection pool cap (default 50) and restart workers.",
  "  3. Drain the stuck payment retry queue.",
  "  4. Notify #support and post a status-page update.",
  "Checks: redis-cli INFO clients | grep connected_clients ; kubectl get deploy payment-service.",
].join("\n");

const sampleNote =
  "Support is seeing a spike of 'payment failed, please try again' tickets across US, EU and APAC since ~14:32 UTC. " +
  "Several enterprise customers report carts not completing. No reports of double charges. Estimated ~12,400 active carts affected.";

// Deterministic, fake-but-realistic sample incident. No real customer data.
export function createSampleIncident(dashboardDataUrl: string): IncidentPacket {
  return {
    incident_id: "INC-4471",
    title: "Checkout failures across all regions",
    started_at: "2026-06-28T14:32:00Z",
    severity: "SEV-1",
    services: ["checkout-api", "payment-service", "redis", "payment-gateway"],
    screenshots: [
      {
        id: "latency-dashboard",
        label: "Checkout latency dashboard",
        mime_type: SAMPLE_DASHBOARD_MIME_TYPE,
        data_url: dashboardDataUrl,
      },
    ],
    logs: [
      {
        id: "payment-errors",
        label: "payment-service",
        content: sampleLog,
      },
    ],
    runbooks: [
      {
        id: "checkout-runbook",
        label: "RB-204 - Checkout latency escalation",
        content: sampleRunbook,
      },
    ],
    notes: [
      {
        id: "support-notes",
        label: "Support report",
        content: sampleNote,
      },
    ],
  };
}
