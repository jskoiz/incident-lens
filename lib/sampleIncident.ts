import { IncidentPacket } from "./types";

export type SampleIncidentId = "checkout-payments" | "api-gateway-tls";

export interface SampleIncidentDefinition {
  id: SampleIncidentId;
  label: string;
  summary: string;
  dashboardPath: string;
  dashboardMimeType: "image/png";
  createPacket: (dashboardDataUrl: string) => IncidentPacket;
}

const DASHBOARD_MIME_TYPE = "image/png";

const checkoutLog = [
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

const checkoutRunbook = [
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

const checkoutNote =
  "Support is seeing a spike of 'payment failed, please try again' tickets across US, EU and APAC since ~14:32 UTC. " +
  "Several enterprise customers report carts not completing. No reports of double charges. Estimated ~12,400 active carts affected.";

const tlsLog = [
  "09:11:03 INFO  cert-manager renewed api-gateway-staging but prod secret unchanged",
  "09:12:44 WARN  edge-proxy: TLS handshake failure rate 3.2% service=api-gateway",
  "09:13:01 ERROR tls: failed handshake from 203.0.113.44: remote error: tls: certificate expired",
  "09:13:06 ERROR api-gateway /oauth/token -> 525 ssl handshake failed",
  "09:13:16 WARN  synthetic-check us-east /healthz failed: x509 certificate has expired or is not yet valid",
  "09:13:28 WARN  partner-webhook retries 2,184 in last 5m due to TLS handshake timeout",
  "09:14:02 ERROR mobile-api auth bootstrap failed issuer=https://api.example.invalid status=525",
  "09:14:19 INFO  active cert api-gateway-prod expires=2026-06-28T09:10:00Z secret=gw-prod-2026q2",
  "09:15:03 ERROR statuspage public API availability 72% over 5m",
  "09:15:40 WARN  CDN edge shield serving stale OpenAPI docs after origin TLS failure",
  "09:16:11 ERROR enterprise SSO callback failed for 38 tenants in eu-west and us-east",
  "09:16:44 INFO  pending cert api-gateway-prod-2026q3 exists but not attached to ingress",
].join("\n");

const tlsRunbook = [
  "RB-118: API gateway TLS certificate incident.",
  "If TLS handshake failures exceed 1%, verify the active gateway certificate and ingress secret.",
  "Known failure mode: renewed certificate exists but ingress continues serving the previous secret.",
  "Remediation order:",
  "  1. Confirm certificate expiry with openssl s_client against api.example.invalid:443.",
  "  2. Patch api-gateway ingress to reference the newest prod certificate secret.",
  "  3. Roll restart edge-proxy pods to flush stale certificate caches.",
  "  4. Purge CDN origin TLS cache after edge-proxy serves the new certificate.",
  "  5. Notify partner success and support if OAuth, webhooks, or SSO callbacks are affected.",
  "Checks: kubectl describe certificate api-gateway-prod ; kubectl get ingress api-gateway -o yaml.",
].join("\n");

const tlsNote =
  "Enterprise partners report webhook delivery failures and SSO login loops beginning around 09:13 UTC. " +
  "Customer support has 46 tickets from EU and US tenants. Internal APIs behind private mTLS are healthy; public API gateway traffic is affected.";

function createCheckoutIncident(dashboardDataUrl: string): IncidentPacket {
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
        mime_type: DASHBOARD_MIME_TYPE,
        data_url: dashboardDataUrl,
      },
    ],
    logs: [
      {
        id: "payment-errors",
        label: "payment-service",
        content: checkoutLog,
      },
    ],
    runbooks: [
      {
        id: "checkout-runbook",
        label: "RB-204 - Checkout latency escalation",
        content: checkoutRunbook,
      },
    ],
    notes: [
      {
        id: "support-notes",
        label: "Support report",
        content: checkoutNote,
      },
    ],
  };
}

function createApiGatewayTlsIncident(dashboardDataUrl: string): IncidentPacket {
  return {
    incident_id: "INC-4519",
    title: "API gateway TLS handshake failures",
    started_at: "2026-06-28T09:13:00Z",
    severity: "SEV-1",
    services: ["api-gateway", "edge-proxy", "cert-manager", "cdn", "partner-webhooks"],
    screenshots: [
      {
        id: "tls-dashboard",
        label: "API gateway TLS failure dashboard",
        mime_type: DASHBOARD_MIME_TYPE,
        data_url: dashboardDataUrl,
      },
    ],
    logs: [
      {
        id: "gateway-tls-errors",
        label: "api-gateway",
        content: tlsLog,
      },
    ],
    runbooks: [
      {
        id: "gateway-tls-runbook",
        label: "RB-118 - API gateway TLS certificate incident",
        content: tlsRunbook,
      },
    ],
    notes: [
      {
        id: "partner-impact",
        label: "Partner success report",
        content: tlsNote,
      },
    ],
  };
}

export const SAMPLE_INCIDENTS: readonly SampleIncidentDefinition[] = [
  {
    id: "checkout-payments",
    label: "Checkout payments outage",
    summary: "Redis pool saturation after payment-service deploy.",
    dashboardPath: "/sample/checkout-dashboard.png",
    dashboardMimeType: DASHBOARD_MIME_TYPE,
    createPacket: createCheckoutIncident,
  },
  {
    id: "api-gateway-tls",
    label: "API gateway TLS expiry",
    summary: "Expired gateway certificate breaks public API handshakes.",
    dashboardPath: "/sample/api-gateway-tls-dashboard.png",
    dashboardMimeType: DASHBOARD_MIME_TYPE,
    createPacket: createApiGatewayTlsIncident,
  },
] as const;

export const DEFAULT_SAMPLE_INCIDENT_ID: SampleIncidentId = "checkout-payments";

export function getSampleIncidentDefinition(id: SampleIncidentId): SampleIncidentDefinition {
  return SAMPLE_INCIDENTS.find((sample) => sample.id === id) ?? SAMPLE_INCIDENTS[0];
}
