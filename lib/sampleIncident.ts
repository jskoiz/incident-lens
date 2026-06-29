import { IncidentPacket } from "./types";

export type SampleIncidentId =
  | "checkout-payments"
  | "api-gateway-tls"
  | "auth-db-replica-lag"
  | "search-index-backlog"
  | "warehouse-etl-freshness";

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

const authLog = [
  "16:41:22 INFO  deploy auth-service 2026.06.28.7 rolled out canary=100%",
  "16:42:04 WARN  postgres read replica lag 18.4s region=us-east replica=auth-read-2",
  "16:42:31 WARN  login /oauth/token p95=2140ms threshold=800ms",
  "16:42:44 ERROR auth-service token_exchange timeout after 3000ms tenant=enterprise-eu-17",
  "16:43:02 WARN  postgres read replica lag 41.7s region=us-east replica=auth-read-2",
  "16:43:19 ERROR session bootstrap failed: stale user_role_version expected=219 actual=216",
  "16:43:41 ERROR /login -> 504 upstream auth-service timeout trace=7fa12a",
  "16:44:06 WARN  mobile-auth retry storm 18,402 attempts in last 5m",
  "16:44:18 INFO  primary db latency healthy p95=22ms; replica auth-read-2 p95=1830ms",
  "16:44:39 ERROR login success rate 68% (baseline 99.2%)",
  "16:45:10 WARN  feature flag auth.readReplicaRouting enabled for all tenants",
].join("\n");

const authRunbook = [
  "RB-331: Authentication replica-lag incident.",
  "If login success drops below 95% and primary DB is healthy, check read replica lag and auth read routing.",
  "Known failure mode: stale role/session reads after a deploy or feature flag rollout.",
  "Remediation order:",
  "  1. Disable auth.readReplicaRouting for affected tenants or all regions.",
  "  2. Route token exchange reads back to the primary DB until lag is under 2s.",
  "  3. Restart auth-service pods only after routing has changed.",
  "  4. Notify support if SSO, mobile auth, or tenant admin login is affected.",
  "Checks: SELECT now()-pg_last_xact_replay_timestamp(); kubectl get deploy auth-service.",
].join("\n");

const authNote =
  "Enterprise admins report login loops and failed SSO callbacks beginning around 16:43 UTC. " +
  "Mobile users can refresh existing sessions but new sign-ins fail intermittently. No password reset or account takeover signals observed.";

const searchLog = [
  "11:06:11 INFO  deploy search-indexer schema=v42 rollout=complete",
  "11:07:05 WARN  indexer queue depth 76,400 threshold=12,000 topic=catalog-updates",
  "11:07:36 WARN  transform product_document failed field=availability_zone missing in schema v42",
  "11:08:02 ERROR bulk index rejected 9,842 docs reason=mapping_exception index=products-v42",
  "11:08:41 WARN  catalog freshness p95=46m threshold=5m",
  "11:09:03 ERROR search-api /products?q=laptop returned stale_result_age=51m tenant=retail-44",
  "11:09:40 INFO  storefront browse traffic healthy; search conversion down 27%",
  "11:10:17 WARN  indexer workers saturated cpu=94% retry_queue=123,880",
  "11:11:08 ERROR dead-letter product_document count=18,442 since deploy schema=v42",
  "11:11:44 INFO  previous schema=v41 last healthy checkpoint=11:04:57Z",
].join("\n");

const searchRunbook = [
  "RB-407: Search freshness and indexing backlog.",
  "If catalog freshness exceeds 15m, inspect indexer queue depth, dead-letter volume, and recent schema deploys.",
  "Known failure mode: mapping mismatch causes bulk index rejections and retry queue amplification.",
  "Remediation order:",
  "  1. Pause schema v42 rollout and stop retry amplification.",
  "  2. Roll indexer mapping back to schema v41 or patch the missing field transform.",
  "  3. Replay dead-lettered catalog updates after the mapping is fixed.",
  "  4. Warn merchandising and support about stale search results.",
  "Checks: kafka-consumer-groups --describe catalog-updates ; curl search-admin/_cat/indices/products*.",
].join("\n");

const searchNote =
  "Retail customers report stale product availability and missing new SKUs in search. " +
  "Checkout and browse pages remain healthy, but search-driven conversion is down for marketplace tenants using frequent catalog updates.";

const warehouseLog = [
  "03:18:12 INFO  dbt job hourly_revenue started run_id=wh-8821",
  "03:19:04 WARN  snowflake warehouse ANALYTICS_XS queued 18m reason=concurrency_limit",
  "03:22:33 ERROR transform fact_orders_incremental failed: lock wait timeout on stg_orders",
  "03:24:19 WARN  ingestion watermark orders_topic lag=94m partition=12",
  "03:28:07 ERROR reverse_etl hubspot_accounts skipped stale source snapshot age=122m",
  "03:30:44 WARN  executive dashboard freshness 147m threshold=30m",
  "03:33:21 INFO  customer-facing app traffic unaffected; analytics exports delayed",
  "03:36:05 ERROR scheduled report ARR_by_segment failed dependency=fact_orders_incremental",
  "03:39:48 WARN  finance close workbook using yesterday's snapshot",
  "03:41:10 INFO  upstream Kafka healthy; warehouse concurrency saturated by backfill job bf-2044",
].join("\n");

const warehouseRunbook = [
  "RB-512: Analytics freshness and warehouse saturation.",
  "If dashboard freshness exceeds 60m, inspect warehouse queueing, active backfills, and ingestion watermarks.",
  "Known failure mode: large backfill monopolizes small warehouse and blocks hourly models.",
  "Remediation order:",
  "  1. Pause non-critical backfill bf-2044.",
  "  2. Scale ANALYTICS_XS to ANALYTICS_M for the incident window.",
  "  3. Re-run fact_orders_incremental and downstream revenue dashboards.",
  "  4. Notify finance and customer-success teams that operational product traffic is unaffected.",
  "Checks: show queries in warehouse ANALYTICS_XS; dbt run --select fact_orders_incremental+.",
].join("\n");

const warehouseNote =
  "Finance reports the executive revenue dashboard is over two hours stale before a board prep meeting. " +
  "Customer-facing systems are healthy, but account managers are missing updated ARR and renewal-risk exports.";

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

function createAuthDbReplicaLagIncident(dashboardDataUrl: string): IncidentPacket {
  return {
    incident_id: "INC-4560",
    title: "Authentication login failures from replica lag",
    started_at: "2026-06-28T16:43:00Z",
    severity: "SEV-1",
    services: ["auth-service", "postgres", "oauth-gateway", "mobile-auth", "sso"],
    screenshots: [
      {
        id: "auth-dashboard",
        label: "Authentication login health dashboard",
        mime_type: DASHBOARD_MIME_TYPE,
        data_url: dashboardDataUrl,
      },
    ],
    logs: [
      {
        id: "auth-errors",
        label: "auth-service",
        content: authLog,
      },
    ],
    runbooks: [
      {
        id: "auth-runbook",
        label: "RB-331 - Authentication replica-lag incident",
        content: authRunbook,
      },
    ],
    notes: [
      {
        id: "identity-impact",
        label: "Identity support report",
        content: authNote,
      },
    ],
  };
}

function createSearchIndexBacklogIncident(dashboardDataUrl: string): IncidentPacket {
  return {
    incident_id: "INC-4594",
    title: "Product search stale after index schema deploy",
    started_at: "2026-06-28T11:08:00Z",
    severity: "SEV-2",
    services: ["search-api", "search-indexer", "catalog-updates", "products-index", "storefront"],
    screenshots: [
      {
        id: "search-dashboard",
        label: "Search indexing freshness dashboard",
        mime_type: DASHBOARD_MIME_TYPE,
        data_url: dashboardDataUrl,
      },
    ],
    logs: [
      {
        id: "search-indexer-errors",
        label: "search-indexer",
        content: searchLog,
      },
    ],
    runbooks: [
      {
        id: "search-runbook",
        label: "RB-407 - Search freshness and indexing backlog",
        content: searchRunbook,
      },
    ],
    notes: [
      {
        id: "merchant-impact",
        label: "Merchant support report",
        content: searchNote,
      },
    ],
  };
}

function createWarehouseEtlFreshnessIncident(dashboardDataUrl: string): IncidentPacket {
  return {
    incident_id: "INC-4628",
    title: "Executive revenue dashboard freshness breach",
    started_at: "2026-06-28T03:30:00Z",
    severity: "SEV-3",
    services: ["analytics-warehouse", "dbt", "orders-ingestion", "revenue-dashboard", "reverse-etl"],
    screenshots: [
      {
        id: "warehouse-dashboard",
        label: "Analytics freshness dashboard",
        mime_type: DASHBOARD_MIME_TYPE,
        data_url: dashboardDataUrl,
      },
    ],
    logs: [
      {
        id: "warehouse-etl-errors",
        label: "analytics-pipeline",
        content: warehouseLog,
      },
    ],
    runbooks: [
      {
        id: "warehouse-runbook",
        label: "RB-512 - Analytics freshness and warehouse saturation",
        content: warehouseRunbook,
      },
    ],
    notes: [
      {
        id: "finance-impact",
        label: "Finance stakeholder report",
        content: warehouseNote,
      },
    ],
  };
}

export const SAMPLE_INCIDENTS: readonly SampleIncidentDefinition[] = [
  {
    id: "checkout-payments",
    label: "Checkout 503s · Redis pool",
    summary:
      "Checkout success 61% (was 98%). Redis pool exhausted in payment-service after deploy abc123; ~12,400 carts stuck across US/EU/APAC.",
    dashboardPath: "/sample/checkout-dashboard.png",
    dashboardMimeType: DASHBOARD_MIME_TYPE,
    createPacket: createCheckoutIncident,
  },
  {
    id: "api-gateway-tls",
    label: "Public API · TLS handshakes",
    summary:
      "Public API at 72%, 525s on /oauth/token. Renewed gateway cert exists but ingress still serves the old secret; SSO breaking for 38 EU/US tenants.",
    dashboardPath: "/sample/api-gateway-tls-dashboard.png",
    dashboardMimeType: DASHBOARD_MIME_TYPE,
    createPacket: createApiGatewayTlsIncident,
  },
  {
    id: "auth-db-replica-lag",
    label: "Logins failing · replica lag",
    summary:
      "Login success 68% (was 99.2%), /login 504s. Postgres read-replica lag up to 41.7s after the readReplicaRouting rollout; new sign-ins and SSO fail, existing mobile sessions OK.",
    dashboardPath: "/sample/auth-db-replica-lag-dashboard.png",
    dashboardMimeType: DASHBOARD_MIME_TYPE,
    createPacket: createAuthDbReplicaLagIncident,
  },
  {
    id: "search-index-backlog",
    label: "Stale search · index backlog",
    summary:
      "Search results 51m stale, conversion down 27%. Schema v42 dropped availability_zone, rejecting 9,842 docs (18,442 dead-lettered); browse and checkout healthy, only search degraded.",
    dashboardPath: "/sample/search-index-backlog-dashboard.png",
    dashboardMimeType: DASHBOARD_MIME_TYPE,
    createPacket: createSearchIndexBacklogIncident,
  },
  {
    id: "warehouse-etl-freshness",
    label: "Revenue dashboard stale",
    summary:
      "Revenue dashboard 147m stale (threshold 30m). Backfill bf-2044 is hogging ANALYTICS_XS and starving the hourly models; finance has stale ARR exports before a board meeting, product unaffected.",
    dashboardPath: "/sample/warehouse-etl-freshness-dashboard.png",
    dashboardMimeType: DASHBOARD_MIME_TYPE,
    createPacket: createWarehouseEtlFreshnessIncident,
  },
] as const;

export const DEFAULT_SAMPLE_INCIDENT_ID: SampleIncidentId = "checkout-payments";

export function getSampleIncidentDefinition(id: SampleIncidentId): SampleIncidentDefinition {
  return SAMPLE_INCIDENTS.find((sample) => sample.id === id) ?? SAMPLE_INCIDENTS[0];
}
