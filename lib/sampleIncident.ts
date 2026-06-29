import { IncidentPacket, Screenshot } from "./types";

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
  screenshots: readonly SampleScreenshotDefinition[];
  createPacket: (screenshots: Screenshot[]) => IncidentPacket;
}

export interface SampleScreenshotDefinition {
  id: string;
  label: string;
  path: string;
  mime_type: "image/png";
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

const checkoutRedisLog = [
  "14:29:50 INFO  redis-primary clients connected=183 maxclients=10000 blocked=0 mem_fragmentation=1.08",
  "14:30:55 INFO  kubernetes scaled payment-service replica=3 image=payment-service:abc123",
  "14:31:42 WARN  redis-primary instantaneous_ops_per_sec=41,820 baseline=12,400",
  "14:32:03 WARN  payment-worker pool wait histogram p50=188ms p95=1,420ms p99=2,910ms",
  "14:32:06 ERROR redis slowlog command=EVALSHA key=charge:lock:8841 duration=492ms client=payment-service-6bc9",
  "14:32:10 WARN  hpa payment-worker desired=12 current=6 reason=queue_depth",
  "14:32:16 ERROR redis-primary rejected_connections +2,804 in 60s despite maxclients headroom",
  "14:32:23 WARN  payment-service pods all report REDIS_POOL_SIZE=50 REDIS_CONNECT_TIMEOUT_MS=250",
  "14:32:36 ERROR gateway retries exhausted route=/checkout upstream=payment-service attempts=3",
  "14:32:51 INFO  fraud-service p95=71ms healthy; card-network p95=138ms healthy",
  "14:33:04 WARN  synthetic cart US checkout failed step=payment_confirm error=503",
  "14:33:18 WARN  synthetic cart EU checkout failed step=payment_confirm error=503",
  "14:33:27 INFO  rollback candidate previous=7e91c2 pool config REDIS_POOL_SIZE=200",
].join("\n");

const checkoutDeployRunbook = [
  "DEP-771: payment-service abc123 deploy notes.",
  "Change summary: switched Redis client from ioredis cluster mode to shared singleton pool.",
  "Expected config: REDIS_POOL_SIZE should remain 200 during checkout peak hours.",
  "Observed deploy manifest: REDIS_POOL_SIZE defaulted to 50 because helm value payment.redis.poolSize was omitted.",
  "Guardrail: if queue depth exceeds 5,000 within 10 minutes of deploy, rollback before scaling workers.",
  "Rollback command: kubectl rollout undo deploy/payment-service --to-revision=<previous>.",
  "Verification: synthetic carts must pass in us-east, eu-west, and apac within 3 minutes.",
  "Do not drain payment retry queue until idempotency check confirms no duplicate charge attempts.",
].join("\n");

const checkoutOpsAnecdote =
  "Incident channel note: the on-call saw three enterprise account managers asking whether failed carts will be auto-retried. " +
  "A payments engineer says the retry queue is idempotent by tx id, but support should avoid promising recovery until the queue drain is confirmed. " +
  "The VP Sales specifically called out two launch customers with paid media campaigns live right now.";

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

const tlsEdgeLog = [
  "09:10:58 INFO  cert-manager issued secret=gw-prod-2026q3 not_before=2026-06-28T09:10:23Z not_after=2026-09-26T09:10:23Z",
  "09:11:06 WARN  ingress/api-gateway still references secret=gw-prod-2026q2 generation=418",
  "09:12:51 ERROR cloud-edge iad-3 origin_tls_error=certificate_expired host=api.example.invalid",
  "09:13:04 ERROR cloud-edge fra-1 origin_tls_error=certificate_expired host=api.example.invalid",
  "09:13:17 ERROR cloud-edge sin-2 origin_tls_error=certificate_expired host=api.example.invalid",
  "09:13:31 WARN  oauth-token retries 7,822/5m retry_after=none partner=payroll-sync",
  "09:14:12 ERROR webhook-delivery tenant=acme-hr endpoint=/v2/events last_status=525 attempt=6",
  "09:14:44 WARN  status-page synthetic private-api healthy public-api failing",
  "09:15:03 INFO  cert-manager renewal succeeded; no ingress reload event observed",
  "09:15:51 WARN  edge-proxy pod=edge-proxy-77f has cert cache age=92d",
  "09:16:26 ERROR SSO ACS callback tenant=orbit-health region=eu-west failed handshake status=525",
  "09:17:02 INFO  manual patch prepared tls.secretName=gw-prod-2026q3",
].join("\n");

const tlsPartnerRunbook = [
  "KB-044: Partner API certificate rotation checks.",
  "Partner webhooks and OAuth callbacks are the highest-impact public API paths during gateway TLS incidents.",
  "If public API fails but private mTLS remains healthy, prioritize ingress secret mismatch over cert-manager outage.",
  "Before patching, compare cert-manager Certificate status, ingress tls.secretName, and edge-proxy loaded certificate fingerprint.",
  "After patching ingress, restart edge-proxy only if loaded fingerprint does not change within 90 seconds.",
  "Partner comms must include: OAuth/token affected, webhook retries preserved for 24h, no customer secrets exposed.",
  "Escalate to security only if certificate mismatch exposes another tenant certificate or private key material.",
].join("\n");

const tlsPartnerAnecdote =
  "Partner-success bridge note: a payroll integration partner is holding a customer go-live because OAuth token exchange returns 525. " +
  "Their engineer reports retries are backing off but not dropping events. A second healthcare tenant says SSO admins are locked out, " +
  "while already-authenticated users can continue in-app work.";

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

const authReplicaLog = [
  "16:40:58 INFO  feature flag auth.readReplicaRouting rollout changed 10% -> 100% by release-bot",
  "16:41:31 INFO  postgres primary p95=21ms replay_lsn=7/DEADBEEF",
  "16:42:05 WARN  auth-read-2 replay_lag=18.4s apply_lag=19.1s region=us-east",
  "16:42:29 WARN  auth-read-1 replay_lag=4.7s apply_lag=5.2s region=us-east",
  "16:42:57 ERROR token_exchange read stale role_version user=redacted expected=219 actual=216 replica=auth-read-2",
  "16:43:12 WARN  circuit-breaker auth-db-read opened=false failures=43 threshold=200",
  "16:43:33 ERROR tenant-admin login failed tenant=enterprise-eu-17 reason=stale_role_cache",
  "16:43:58 WARN  sso callback queue length=6,402 oldest=111s",
  "16:44:22 INFO  write path healthy primary commit p99=44ms",
  "16:44:47 WARN  read routing still selects auth-read-2 for 71% of /oauth/token reads",
  "16:45:15 ERROR synthetic SSO EU failed at role bootstrap, synthetic mobile refresh passed",
  "16:45:49 INFO  candidate mitigation flag auth.readReplicaRouting=false propagated in 45s",
].join("\n");

const authFlagRunbook = [
  "FF-129: auth.readReplicaRouting rollback notes.",
  "This flag changes token exchange, role lookup, and tenant admin reads from primary to nearest read replica.",
  "Safe rollback: disable the flag globally; do not restart auth-service until config propagation is observed.",
  "Expected recovery signal: /oauth/token p95 under 900ms and replay lag under 2s for both auth-read replicas.",
  "Known caveat: existing mobile sessions can keep refreshing from cache; new SSO and admin login are better canaries.",
  "If stale role_version errors continue after rollback, flush auth role cache keys for affected tenants only.",
  "Security note: stale reads do not imply credential compromise, but failed login spikes must be monitored for abuse alerts.",
].join("\n");

const authSecurityAnecdote =
  "Trust and safety note: fraud monitoring saw normal password-reset volume and no unusual IP concentration. " +
  "Support says customers describe loops after MFA, not rejected credentials. The CISO asked whether stale role reads could grant excess access; " +
  "identity engineering believes the failure mode is denial of login, not privilege escalation, but wants that explicitly verified.";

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

const searchKafkaLog = [
  "11:05:58 INFO  schema registry accepted product_document v42 fields=[sku,price,inventory_count,fulfillment_region]",
  "11:06:12 INFO  search-indexer deployment complete image=search-indexer:v42",
  "11:07:11 WARN  consumer lag topic=catalog-updates partition=7 lag=18,204",
  "11:07:46 ERROR transform failed sku=SKU-8844 missing field availability_zone source=catalog-v3",
  "11:08:15 ERROR elastic bulk reject index=products-v42 status=400 reason=mapper_parsing_exception field=fulfillment_region",
  "11:08:59 WARN  retry topic=catalog-updates.retry produced=44,102 consumed=7,220",
  "11:09:28 INFO  search-api cache hit rate dropped 91% -> 54% due to stale invalidation markers",
  "11:10:08 WARN  tenant=retail-44 query=laptop top_result inventory=0 last_seen=10:19Z",
  "11:10:51 ERROR dead-letter topic=catalog-updates.dlq count=18,442 schema=v42",
  "11:11:22 INFO  browse-api and checkout-api error rates normal; issue isolated to search freshness",
  "11:12:07 WARN  merchandising manual boost changes not visible in search admin preview",
  "11:12:39 INFO  rollback candidate schema=v41 checkpoint=11:04:57Z",
].join("\n");

const searchSchemaRunbook = [
  "ADR-407B: Product search schema v42 rollout.",
  "Schema v42 renames availability_zone to fulfillment_region for new catalog producers only.",
  "Compatibility requirement: indexer transform must accept both fields until all catalog producers ship v42.",
  "Abort condition: dead-lettered product_document count > 5,000 or freshness p95 > 15m for two checks.",
  "Recovery plan: pause schema rollout, restore v41 transform, replay DLQ after validating one tenant preview index.",
  "Business note: stale search is SEV-2 if checkout remains healthy, but promote to SEV-1 if top 20 marketplace tenants lose search.",
  "Verification: compare search-admin preview and storefront query for SKUs with recent inventory changes.",
].join("\n");

const searchMerchantAnecdote =
  "Merchant-support anecdote: one marketplace seller says paid ads are sending traffic to SKUs that search still marks out-of-stock. " +
  "Merchandising can manually pin products on landing pages, but that does not fix search result freshness. " +
  "A support lead asked for wording that avoids telling customers to clear cache because the stale results are server-side.";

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

const warehouseSnowflakeLog = [
  "03:16:48 INFO  backfill bf-2044 started model=historical_order_margin requested_by=data-platform",
  "03:18:17 INFO  hourly_revenue DAG queued behind bf-2044 warehouse=ANALYTICS_XS",
  "03:19:44 WARN  warehouse queue_depth=23 avg_wait=18m concurrency=8/8",
  "03:22:08 ERROR fact_orders_incremental lock wait timeout relation=stg_orders blocker=bf-2044",
  "03:25:33 WARN  ingestion watermark orders_topic partition=12 lag=94m latest_offset=8841201 committed=8830060",
  "03:29:27 ERROR model revenue_arr_snapshot skipped dependency=fact_orders_incremental state=failed",
  "03:31:18 WARN  reverse_etl salesforce_accounts skipped stale snapshot age=129m",
  "03:34:42 INFO  product events, checkout, and billing write paths normal",
  "03:37:12 WARN  finance workbook export using snapshot_date=2026-06-27 expected=2026-06-28",
  "03:40:01 INFO  bf-2044 cancellable=true rows_processed=84,000,000 estimate_remaining=3h12m",
  "03:42:33 WARN  dbt retry would requeue behind same backfill unless warehouse is scaled or backfill paused",
].join("\n");

const warehouseBoardRunbook = [
  "OPS-512B: Board-report freshness exception handling.",
  "For executive reporting incidents, do not page product engineering unless customer-facing reads or writes are affected.",
  "If a non-critical backfill is blocking hourly revenue, pause it before retrying dbt models.",
  "Approved temporary mitigation: scale ANALYTICS_XS to ANALYTICS_M for up to 2 hours during month-end or board-prep windows.",
  "Finance comms should state the data timestamp, impacted exports, and expected refresh window.",
  "After recovery, compare ARR_by_segment totals against billing ledger before sending updated board materials.",
  "Do not run full-refresh on fact_orders_incremental during business hours without data-platform lead approval.",
].join("\n");

const warehouseFinanceAnecdote =
  "Finance bridge anecdote: the CFO has a board prep packet due at 08:00 UTC and is asking whether the ARR slide can be manually refreshed. " +
  "Customer success needs renewal-risk exports for three enterprise calls, but support confirms no external customer dashboard is stale. " +
  "Data platform says pausing bf-2044 is safe because it only backfills historical margin analytics.";

function createCheckoutIncident(screenshots: Screenshot[]): IncidentPacket {
  return {
    incident_id: "INC-4471",
    title: "Checkout failures across all regions",
    started_at: "2026-06-28T14:32:00Z",
    severity: "SEV-1",
    services: ["checkout-api", "payment-service", "redis", "payment-gateway"],
    screenshots,
    logs: [
      {
        id: "payment-errors",
        label: "payment-service",
        content: checkoutLog,
      },
      {
        id: "redis-and-k8s-events",
        label: "redis-primary + kubernetes events",
        content: checkoutRedisLog,
      },
    ],
    runbooks: [
      {
        id: "checkout-runbook",
        label: "RB-204 - Checkout latency escalation",
        content: checkoutRunbook,
      },
      {
        id: "payment-deploy-notes",
        label: "DEP-771 - payment-service deploy notes",
        content: checkoutDeployRunbook,
      },
    ],
    notes: [
      {
        id: "support-notes",
        label: "Support report",
        content: checkoutNote,
      },
      {
        id: "incident-bridge-notes",
        label: "Incident bridge anecdotes",
        content: checkoutOpsAnecdote,
      },
    ],
  };
}

function createApiGatewayTlsIncident(screenshots: Screenshot[]): IncidentPacket {
  return {
    incident_id: "INC-4519",
    title: "API gateway TLS handshake failures",
    started_at: "2026-06-28T09:13:00Z",
    severity: "SEV-1",
    services: ["api-gateway", "edge-proxy", "cert-manager", "cdn", "partner-webhooks"],
    screenshots,
    logs: [
      {
        id: "gateway-tls-errors",
        label: "api-gateway",
        content: tlsLog,
      },
      {
        id: "edge-cert-cache",
        label: "edge-proxy certificate cache",
        content: tlsEdgeLog,
      },
    ],
    runbooks: [
      {
        id: "gateway-tls-runbook",
        label: "RB-118 - API gateway TLS certificate incident",
        content: tlsRunbook,
      },
      {
        id: "partner-api-cert-rotation",
        label: "KB-044 - partner API certificate rotation",
        content: tlsPartnerRunbook,
      },
    ],
    notes: [
      {
        id: "partner-impact",
        label: "Partner success report",
        content: tlsNote,
      },
      {
        id: "partner-bridge-notes",
        label: "Partner bridge anecdotes",
        content: tlsPartnerAnecdote,
      },
    ],
  };
}

function createAuthDbReplicaLagIncident(screenshots: Screenshot[]): IncidentPacket {
  return {
    incident_id: "INC-4560",
    title: "Authentication login failures from replica lag",
    started_at: "2026-06-28T16:43:00Z",
    severity: "SEV-1",
    services: ["auth-service", "postgres", "oauth-gateway", "mobile-auth", "sso"],
    screenshots,
    logs: [
      {
        id: "auth-errors",
        label: "auth-service",
        content: authLog,
      },
      {
        id: "auth-replica-routing",
        label: "postgres replica + feature flag",
        content: authReplicaLog,
      },
    ],
    runbooks: [
      {
        id: "auth-runbook",
        label: "RB-331 - Authentication replica-lag incident",
        content: authRunbook,
      },
      {
        id: "auth-read-replica-flag",
        label: "FF-129 - auth.readReplicaRouting rollback",
        content: authFlagRunbook,
      },
    ],
    notes: [
      {
        id: "identity-impact",
        label: "Identity support report",
        content: authNote,
      },
      {
        id: "trust-safety-note",
        label: "Trust and safety note",
        content: authSecurityAnecdote,
      },
    ],
  };
}

function createSearchIndexBacklogIncident(screenshots: Screenshot[]): IncidentPacket {
  return {
    incident_id: "INC-4594",
    title: "Product search stale after index schema deploy",
    started_at: "2026-06-28T11:08:00Z",
    severity: "SEV-2",
    services: ["search-api", "search-indexer", "catalog-updates", "products-index", "storefront"],
    screenshots,
    logs: [
      {
        id: "search-indexer-errors",
        label: "search-indexer",
        content: searchLog,
      },
      {
        id: "catalog-kafka-deadletter",
        label: "catalog Kafka + dead-letter",
        content: searchKafkaLog,
      },
    ],
    runbooks: [
      {
        id: "search-runbook",
        label: "RB-407 - Search freshness and indexing backlog",
        content: searchRunbook,
      },
      {
        id: "search-schema-v42",
        label: "ADR-407B - search schema v42 rollout",
        content: searchSchemaRunbook,
      },
    ],
    notes: [
      {
        id: "merchant-impact",
        label: "Merchant support report",
        content: searchNote,
      },
      {
        id: "merchant-anecdotes",
        label: "Merchant support anecdotes",
        content: searchMerchantAnecdote,
      },
    ],
  };
}

function createWarehouseEtlFreshnessIncident(screenshots: Screenshot[]): IncidentPacket {
  return {
    incident_id: "INC-4628",
    title: "Executive revenue dashboard freshness breach",
    started_at: "2026-06-28T03:30:00Z",
    severity: "SEV-3",
    services: ["analytics-warehouse", "dbt", "orders-ingestion", "revenue-dashboard", "reverse-etl"],
    screenshots,
    logs: [
      {
        id: "warehouse-etl-errors",
        label: "analytics-pipeline",
        content: warehouseLog,
      },
      {
        id: "warehouse-query-queue",
        label: "warehouse query queue",
        content: warehouseSnowflakeLog,
      },
    ],
    runbooks: [
      {
        id: "warehouse-runbook",
        label: "RB-512 - Analytics freshness and warehouse saturation",
        content: warehouseRunbook,
      },
      {
        id: "board-report-freshness",
        label: "OPS-512B - board-report freshness exception",
        content: warehouseBoardRunbook,
      },
    ],
    notes: [
      {
        id: "finance-impact",
        label: "Finance stakeholder report",
        content: warehouseNote,
      },
      {
        id: "finance-bridge-note",
        label: "Finance bridge anecdotes",
        content: warehouseFinanceAnecdote,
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
    screenshots: [
      {
        id: "latency-dashboard",
        label: "Checkout latency dashboard",
        path: "/sample/checkout-dashboard.png",
        mime_type: DASHBOARD_MIME_TYPE,
      },
      {
        id: "checkout-dependency-map",
        label: "Checkout dependency and queue map",
        path: "/sample/checkout-dependency-map.png",
        mime_type: DASHBOARD_MIME_TYPE,
      },
    ],
    createPacket: createCheckoutIncident,
  },
  {
    id: "api-gateway-tls",
    label: "Public API · TLS handshakes",
    summary:
      "Public API at 72%, 525s on /oauth/token. Renewed gateway cert exists but ingress still serves the old secret; SSO breaking for 38 EU/US tenants.",
    screenshots: [
      {
        id: "tls-dashboard",
        label: "API gateway TLS failure dashboard",
        path: "/sample/api-gateway-tls-dashboard.png",
        mime_type: DASHBOARD_MIME_TYPE,
      },
      {
        id: "tls-edge-matrix",
        label: "Edge POP TLS error matrix",
        path: "/sample/api-gateway-tls-edge-matrix.png",
        mime_type: DASHBOARD_MIME_TYPE,
      },
    ],
    createPacket: createApiGatewayTlsIncident,
  },
  {
    id: "auth-db-replica-lag",
    label: "Logins failing · replica lag",
    summary:
      "Login success 68% (was 99.2%), /login 504s. Postgres read-replica lag up to 41.7s after the readReplicaRouting rollout; new sign-ins and SSO fail, existing mobile sessions OK.",
    screenshots: [
      {
        id: "auth-dashboard",
        label: "Authentication login health dashboard",
        path: "/sample/auth-db-replica-lag-dashboard.png",
        mime_type: DASHBOARD_MIME_TYPE,
      },
      {
        id: "auth-replica-region-map",
        label: "Auth replica lag by region",
        path: "/sample/auth-replica-region-map.png",
        mime_type: DASHBOARD_MIME_TYPE,
      },
    ],
    createPacket: createAuthDbReplicaLagIncident,
  },
  {
    id: "search-index-backlog",
    label: "Stale search · index backlog",
    summary:
      "Search results 51m stale, conversion down 27%. Schema v42 dropped availability_zone, rejecting 9,842 docs (18,442 dead-lettered); browse and checkout healthy, only search degraded.",
    screenshots: [
      {
        id: "search-dashboard",
        label: "Search indexing freshness dashboard",
        path: "/sample/search-index-backlog-dashboard.png",
        mime_type: DASHBOARD_MIME_TYPE,
      },
      {
        id: "search-pipeline-flow",
        label: "Search indexing pipeline flow",
        path: "/sample/search-pipeline-flow.png",
        mime_type: DASHBOARD_MIME_TYPE,
      },
    ],
    createPacket: createSearchIndexBacklogIncident,
  },
  {
    id: "warehouse-etl-freshness",
    label: "Revenue dashboard stale",
    summary:
      "Revenue dashboard 147m stale (threshold 30m). Backfill bf-2044 is hogging ANALYTICS_XS and starving the hourly models; finance has stale ARR exports before a board meeting, product unaffected.",
    screenshots: [
      {
        id: "warehouse-dashboard",
        label: "Analytics freshness dashboard",
        path: "/sample/warehouse-etl-freshness-dashboard.png",
        mime_type: DASHBOARD_MIME_TYPE,
      },
      {
        id: "warehouse-dag-blockers",
        label: "Warehouse DAG blocker map",
        path: "/sample/warehouse-dag-blockers.png",
        mime_type: DASHBOARD_MIME_TYPE,
      },
    ],
    createPacket: createWarehouseEtlFreshnessIncident,
  },
] as const;

export const DEFAULT_SAMPLE_INCIDENT_ID: SampleIncidentId = "checkout-payments";

export function getSampleIncidentDefinition(id: SampleIncidentId): SampleIncidentDefinition {
  return SAMPLE_INCIDENTS.find((sample) => sample.id === id) ?? SAMPLE_INCIDENTS[0];
}
