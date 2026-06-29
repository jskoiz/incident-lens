// Generates fake-but-realistic dashboard and secondary-evidence PNGs under public/sample/.
// These images are used both for UI display and as multimodal Vision Agent
// inputs. They contain no real customer or production data.
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "..", "public", "sample");

const W = 920;
const H = 580;
const padL = 70;
const padR = 30;
const padT = 70;
const padB = 60;
const plotW = W - padL - padR;
const plotH = H - padT - padB;

const dashboards = [
  {
    filename: "checkout-dashboard.png",
    title: "checkout-api · p95 latency",
    subtitle: "prod · all regions · last 10m",
    alertLabel: "ALERTING",
    points: [380, 360, 400, 390, 410, 370, 395, 420, 1100, 2600, 3600, 4200, 4050, 3900],
    maxY: 4500,
    gridY: [0, 1000, 2000, 3000, 4000],
    threshold: 2000,
    thresholdLabel: "SLO 2s",
    peakIndex: 11,
    peakLabel: "4.2s",
    statTitle: "checkout success",
    statValue: "61%",
    statDelta: "down from 98%",
    xLabels: ["14:24", "14:26", "14:28", "14:30", "14:32", "14:34"],
    formatY: (v) => (v === 0 ? "0" : `${v / 1000}s`),
    stroke: "#fb6a5a",
    fill: "#fb5a3c",
  },
  {
    filename: "api-gateway-tls-dashboard.png",
    title: "api-gateway · TLS handshake failures",
    subtitle: "prod edge · public API · last 10m",
    alertLabel: "CERT EXPIRY",
    points: [0.2, 0.3, 0.4, 0.5, 0.9, 1.8, 3.2, 8.5, 14.4, 21.7, 28.2, 32.8, 31.2, 29.4],
    maxY: 36,
    gridY: [0, 10, 20, 30],
    threshold: 1,
    thresholdLabel: "SLO 1%",
    peakIndex: 11,
    peakLabel: "32.8%",
    statTitle: "API availability",
    statValue: "72%",
    statDelta: "down from 99.96%",
    xLabels: ["09:06", "09:08", "09:10", "09:12", "09:14", "09:16"],
    formatY: (v) => `${v}%`,
    stroke: "#7bc7ff",
    fill: "#4da3ff",
  },
  {
    filename: "auth-db-replica-lag-dashboard.png",
    title: "auth-service · login failures",
    subtitle: "prod identity · SSO + mobile · last 10m",
    alertLabel: "REPLICA LAG",
    points: [0.4, 0.6, 0.7, 1.1, 2.2, 4.6, 8.4, 14.8, 22.6, 29.4, 32.0, 31.2, 30.4, 28.7],
    maxY: 36,
    gridY: [0, 10, 20, 30],
    threshold: 5,
    thresholdLabel: "SLO 5%",
    peakIndex: 10,
    peakLabel: "32.0%",
    statTitle: "login success",
    statValue: "68%",
    statDelta: "replica lag 41.7s",
    xLabels: ["16:36", "16:38", "16:40", "16:42", "16:44", "16:46"],
    formatY: (v) => `${v}%`,
    stroke: "#b892ff",
    fill: "#8d5dff",
  },
  {
    filename: "search-index-backlog-dashboard.png",
    title: "search-indexer · catalog freshness",
    subtitle: "prod marketplace · catalog-updates · last 10m",
    alertLabel: "BACKLOG",
    points: [3, 4, 4, 5, 8, 12, 19, 28, 37, 46, 51, 50, 48, 47],
    maxY: 60,
    gridY: [0, 15, 30, 45, 60],
    threshold: 15,
    thresholdLabel: "SLO 15m",
    peakIndex: 10,
    peakLabel: "51m",
    statTitle: "indexer queue",
    statValue: "123.9k",
    statDelta: "dead-letter 18.4k",
    xLabels: ["11:02", "11:04", "11:06", "11:08", "11:10", "11:12"],
    formatY: (v) => `${v}m`,
    stroke: "#f5b454",
    fill: "#f5a623",
  },
  {
    filename: "warehouse-etl-freshness-dashboard.png",
    title: "revenue-dashboard · data freshness",
    subtitle: "analytics warehouse · executive reporting · last 2h",
    alertLabel: "FRESHNESS",
    points: [18, 22, 28, 34, 48, 63, 79, 94, 111, 126, 139, 147, 145, 142],
    maxY: 180,
    gridY: [0, 30, 60, 90, 120, 150],
    threshold: 30,
    thresholdLabel: "SLO 30m",
    peakIndex: 11,
    peakLabel: "147m",
    statTitle: "warehouse queue",
    statValue: "18m",
    statDelta: "backfill bf-2044",
    xLabels: ["02:00", "02:20", "02:40", "03:00", "03:20", "03:40"],
    formatY: (v) => `${v}m`,
    stroke: "#5bd69a",
    fill: "#3ccf82",
  },
];

const boards = [
  {
    filename: "checkout-dependency-map.png",
    title: "checkout dependency map",
    subtitle: "payment confirm path · 14:33 UTC",
    accent: "#fb6a5a",
    nodes: [
      { label: "checkout-api", sub: "503s to clients", x: 64, y: 112, w: 160, h: 66, tone: "bad" },
      { label: "payment-service", sub: "pool wait p95 1.42s", x: 300, y: 112, w: 184, h: 66, tone: "bad" },
      { label: "redis-primary", sub: "pool size 50 · rejected", x: 560, y: 112, w: 184, h: 66, tone: "bad" },
      { label: "fraud-service", sub: "p95 71ms healthy", x: 300, y: 248, w: 184, h: 66, tone: "ok" },
      { label: "card network", sub: "p95 138ms healthy", x: 560, y: 248, w: 184, h: 66, tone: "ok" },
      { label: "payment retry queue", sub: "8,912 depth · rising", x: 300, y: 376, w: 444, h: 66, tone: "warn" },
    ],
    links: [
      ["checkout-api", "payment-service", "timeout 5000ms"],
      ["payment-service", "redis-primary", "ECONNREFUSED"],
      ["payment-service", "fraud-service", "healthy"],
      ["payment-service", "card network", "healthy"],
      ["payment-service", "payment retry queue", "retry amplification"],
    ],
    facts: ["abc123 active since 14:30:54", "previous 7e91c2 used pool=200", "US/EU/APAC synthetics failing"],
  },
  {
    filename: "api-gateway-tls-edge-matrix.png",
    title: "edge POP TLS failure matrix",
    subtitle: "public API origin handshake · 09:17 UTC",
    accent: "#7bc7ff",
    nodes: [
      { label: "iad-3", sub: "525 31.8%", x: 66, y: 126, w: 132, h: 70, tone: "bad" },
      { label: "fra-1", sub: "525 33.4%", x: 230, y: 126, w: 132, h: 70, tone: "bad" },
      { label: "sin-2", sub: "525 29.6%", x: 394, y: 126, w: 132, h: 70, tone: "bad" },
      { label: "private mTLS", sub: "healthy", x: 66, y: 284, w: 132, h: 70, tone: "ok" },
      { label: "cert-manager", sub: "q3 cert issued", x: 230, y: 284, w: 132, h: 70, tone: "ok" },
      { label: "ingress secret", sub: "still q2", x: 394, y: 284, w: 132, h: 70, tone: "bad" },
      { label: "edge-proxy cache", sub: "age 92d", x: 558, y: 284, w: 132, h: 70, tone: "warn" },
    ],
    links: [
      ["cert-manager", "ingress secret", "secret mismatch"],
      ["ingress secret", "edge-proxy cache", "stale cert"],
      ["iad-3", "ingress secret", "expired q2"],
      ["fra-1", "ingress secret", "expired q2"],
      ["sin-2", "ingress secret", "expired q2"],
    ],
    facts: ["OAuth /token returns 525", "webhook retries preserved", "38 SSO tenants affected"],
  },
  {
    filename: "auth-replica-region-map.png",
    title: "auth replica lag by region",
    subtitle: "token exchange read routing · 16:45 UTC",
    accent: "#b892ff",
    nodes: [
      { label: "primary db", sub: "p95 22ms", x: 80, y: 160, w: 148, h: 70, tone: "ok" },
      { label: "auth-read-1", sub: "lag 4.7s", x: 332, y: 92, w: 160, h: 70, tone: "warn" },
      { label: "auth-read-2", sub: "lag 41.7s", x: 332, y: 228, w: 160, h: 70, tone: "bad" },
      { label: "/oauth/token", sub: "p95 2140ms", x: 612, y: 92, w: 170, h: 70, tone: "bad" },
      { label: "mobile refresh", sub: "cache OK", x: 612, y: 228, w: 170, h: 70, tone: "ok" },
      { label: "SSO callback queue", sub: "6,402 oldest 111s", x: 332, y: 372, w: 450, h: 70, tone: "warn" },
    ],
    links: [
      ["primary db", "auth-read-1", "replication"],
      ["primary db", "auth-read-2", "replication delayed"],
      ["auth-read-2", "/oauth/token", "71% reads"],
      ["auth-read-1", "/oauth/token", "29% reads"],
      ["/oauth/token", "SSO callback queue", "login loops"],
    ],
    facts: ["flag auth.readReplicaRouting at 100%", "stale role_version expected 219 actual 216", "no password-reset spike"],
  },
  {
    filename: "search-pipeline-flow.png",
    title: "search indexing pipeline flow",
    subtitle: "catalog-updates · schema v42 · 11:12 UTC",
    accent: "#f5b454",
    nodes: [
      { label: "catalog producers", sub: "mixed v41/v42", x: 58, y: 114, w: 168, h: 70, tone: "warn" },
      { label: "catalog-updates", sub: "lag 76.4k", x: 292, y: 114, w: 168, h: 70, tone: "bad" },
      { label: "transform v42", sub: "missing field", x: 526, y: 114, w: 168, h: 70, tone: "bad" },
      { label: "products-v42", sub: "9,842 rejects", x: 526, y: 260, w: 168, h: 70, tone: "bad" },
      { label: "DLQ", sub: "18,442 docs", x: 292, y: 260, w: 168, h: 70, tone: "bad" },
      { label: "storefront search", sub: "51m stale", x: 58, y: 260, w: 168, h: 70, tone: "warn" },
    ],
    links: [
      ["catalog producers", "catalog-updates", "events"],
      ["catalog-updates", "transform v42", "consumer lag"],
      ["transform v42", "products-v42", "mapping_exception"],
      ["products-v42", "DLQ", "dead-letter"],
      ["DLQ", "storefront search", "freshness impact"],
    ],
    facts: ["browse + checkout healthy", "conversion down 27%", "rollback checkpoint 11:04:57Z"],
  },
  {
    filename: "warehouse-dag-blockers.png",
    title: "warehouse DAG blocker map",
    subtitle: "executive reporting freshness · 03:42 UTC",
    accent: "#5bd69a",
    nodes: [
      { label: "bf-2044 backfill", sub: "3h12m remaining", x: 58, y: 126, w: 178, h: 70, tone: "warn" },
      { label: "ANALYTICS_XS", sub: "8/8 concurrency", x: 312, y: 126, w: 178, h: 70, tone: "bad" },
      { label: "fact_orders", sub: "lock timeout", x: 566, y: 126, w: 178, h: 70, tone: "bad" },
      { label: "ARR_by_segment", sub: "dependency failed", x: 566, y: 268, w: 178, h: 70, tone: "bad" },
      { label: "reverse ETL", sub: "snapshot age 129m", x: 312, y: 268, w: 178, h: 70, tone: "warn" },
      { label: "product app", sub: "unaffected", x: 58, y: 268, w: 178, h: 70, tone: "ok" },
    ],
    links: [
      ["bf-2044 backfill", "ANALYTICS_XS", "monopolizes"],
      ["ANALYTICS_XS", "fact_orders", "queued"],
      ["fact_orders", "ARR_by_segment", "blocks"],
      ["fact_orders", "reverse ETL", "stale exports"],
      ["product app", "ANALYTICS_XS", "no customer impact"],
    ],
    facts: ["dashboard freshness 147m", "finance board prep due 08:00 UTC", "pause backfill is safe"],
  },
];

const x = (i, count) => padL + (i / (count - 1)) * plotW;
const y = (value, maxY) => padT + plotH - (value / maxY) * plotH;
const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

function renderDashboard(spec) {
  const line = spec.points
    .map((value, index) => `${index ? "L" : "M"}${x(index, spec.points.length).toFixed(1)},${y(value, spec.maxY).toFixed(1)}`)
    .join(" ");
  const area =
    `M${padL},${padT + plotH} ` +
    spec.points
      .map((value, index) => `L${x(index, spec.points.length).toFixed(1)},${y(value, spec.maxY).toFixed(1)}`)
      .join(" ") +
    ` L${padL + plotW},${padT + plotH} Z`;
  const peakX = x(spec.peakIndex, spec.points.length).toFixed(1);
  const peakY = y(spec.points[spec.peakIndex], spec.maxY).toFixed(1);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#0f1218"/>
  <text x="24" y="34" fill="#e7eaf0" font-family="Arial, sans-serif" font-size="17" font-weight="700">${spec.title}</text>
  <text x="24" y="54" fill="#8a92a2" font-family="Arial, sans-serif" font-size="12">${spec.subtitle}</text>
  <rect x="${W - 150}" y="22" width="120" height="26" rx="6" fill="#2a1410" stroke="#fb5a3c"/>
  <text x="${W - 90}" y="39" fill="#fb6a5a" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="middle">${spec.alertLabel}</text>
  ${spec.gridY
    .map(
      (value) => `<line x1="${padL}" y1="${y(value, spec.maxY).toFixed(1)}" x2="${padL + plotW}" y2="${y(value, spec.maxY).toFixed(1)}" stroke="#1c2230" stroke-width="1"/>
  <text x="${padL - 10}" y="${(y(value, spec.maxY) + 4).toFixed(1)}" fill="#5c6473" font-family="Arial, sans-serif" font-size="11" text-anchor="end">${spec.formatY(value)}</text>`,
    )
    .join("")}
  ${spec.xLabels
    .map(
      (label, index) => `<text x="${(padL + (index / (spec.xLabels.length - 1)) * plotW).toFixed(1)}" y="${H - 32}" fill="#5c6473" font-family="Arial, sans-serif" font-size="11" text-anchor="middle">${label}</text>`,
    )
    .join("")}
  <line x1="${padL}" y1="${y(spec.threshold, spec.maxY).toFixed(1)}" x2="${padL + plotW}" y2="${y(spec.threshold, spec.maxY).toFixed(1)}" stroke="#f5b454" stroke-width="1" stroke-dasharray="5 4" opacity="0.7"/>
  <text x="${padL + plotW - 4}" y="${(y(spec.threshold, spec.maxY) - 6).toFixed(1)}" fill="#f5b454" font-family="Arial, sans-serif" font-size="10" text-anchor="end">${spec.thresholdLabel}</text>
  <path d="${area}" fill="${spec.fill}" opacity="0.14"/>
  <path d="${line}" fill="none" stroke="${spec.stroke}" stroke-width="2.5" stroke-linejoin="round"/>
  <circle cx="${peakX}" cy="${peakY}" r="5" fill="${spec.stroke}"/>
  <text x="${peakX}" y="${(Number(peakY) - 14).toFixed(1)}" fill="${spec.stroke}" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="middle">${spec.peakLabel}</text>
  <rect x="${padL}" y="${padT}" width="168" height="58" rx="7" fill="#11141b" stroke="#1e232e"/>
  <text x="${padL + 12}" y="${padT + 22}" fill="#8a92a2" font-family="Arial, sans-serif" font-size="10">${spec.statTitle}</text>
  <text x="${padL + 12}" y="${padT + 46}" fill="${spec.stroke}" font-family="Arial, sans-serif" font-size="22" font-weight="700">${spec.statValue}</text>
  <text x="${padL + 94}" y="${padT + 46}" fill="#5c6473" font-family="Arial, sans-serif" font-size="11">${spec.statDelta}</text>
</svg>`;
}

function toneColors(tone, accent) {
  if (tone === "bad") return { fill: "#201315", stroke: "#fb6a5a", text: "#fb7b6e" };
  if (tone === "warn") return { fill: "#1e1a12", stroke: "#f5b454", text: "#f6c77b" };
  if (tone === "ok") return { fill: "#111d18", stroke: "#5bd69a", text: "#8ee2b6" };
  return { fill: "#11141b", stroke: accent, text: "#e7eaf0" };
}

function renderBoard(spec) {
  const byLabel = new Map(spec.nodes.map((node) => [node.label, node]));
  const center = (node) => ({ x: node.x + node.w / 2, y: node.y + node.h / 2 });
  const links = spec.links
    .map(([from, to, label]) => {
      const a = byLabel.get(from);
      const b = byLabel.get(to);
      if (!a || !b) return "";
      const ca = center(a);
      const cb = center(b);
      const lx = (ca.x + cb.x) / 2;
      const ly = (ca.y + cb.y) / 2 - 8;
      return `<line x1="${ca.x}" y1="${ca.y}" x2="${cb.x}" y2="${cb.y}" stroke="#303746" stroke-width="2" marker-end="url(#arrow)"/>
  <rect x="${lx - 58}" y="${ly - 11}" width="116" height="18" rx="4" fill="#0f1218" stroke="#242b38"/>
  <text x="${lx}" y="${ly + 3}" fill="#8a92a2" font-family="Arial, sans-serif" font-size="9.5" text-anchor="middle">${esc(label)}</text>`;
    })
    .join("");
  const nodes = spec.nodes
    .map((node) => {
      const color = toneColors(node.tone, spec.accent);
      return `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="7" fill="${color.fill}" stroke="${color.stroke}" stroke-width="1.4"/>
  <text x="${node.x + 14}" y="${node.y + 29}" fill="#e7eaf0" font-family="Arial, sans-serif" font-size="14" font-weight="700">${esc(node.label)}</text>
  <text x="${node.x + 14}" y="${node.y + 50}" fill="${color.text}" font-family="Arial, sans-serif" font-size="11">${esc(node.sub)}</text>`;
    })
    .join("");
  const facts = spec.facts
    .map(
      (fact, index) => `<rect x="${70 + index * 260}" y="514" width="232" height="34" rx="6" fill="#11141b" stroke="#1e232e"/>
  <text x="${86 + index * 260}" y="536" fill="#a8afbd" font-family="Arial, sans-serif" font-size="11">${esc(fact)}</text>`,
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth">
      <path d="M0,0 L0,6 L8,3 z" fill="#303746"/>
    </marker>
  </defs>
  <rect width="${W}" height="${H}" fill="#0f1218"/>
  <text x="24" y="34" fill="#e7eaf0" font-family="Arial, sans-serif" font-size="17" font-weight="700">${esc(spec.title)}</text>
  <text x="24" y="54" fill="#8a92a2" font-family="Arial, sans-serif" font-size="12">${esc(spec.subtitle)}</text>
  <rect x="${W - 182}" y="22" width="152" height="26" rx="6" fill="#11141b" stroke="${spec.accent}"/>
  <text x="${W - 106}" y="39" fill="${spec.accent}" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="middle">SECONDARY EVIDENCE</text>
  ${links}
  ${nodes}
  <text x="70" y="492" fill="#5c6473" font-family="Arial, sans-serif" font-size="10" font-weight="700">OPERATOR NOTES VISIBLE IN IMAGE</text>
  ${facts}
</svg>`;
}

await fs.mkdir(outDir, { recursive: true });
await fs.rm(path.join(outDir, "dashboard.png"), { force: true });
for (const dashboard of dashboards) {
  await sharp(Buffer.from(renderDashboard(dashboard))).png().toFile(path.join(outDir, dashboard.filename));
  console.log(`wrote public/sample/${dashboard.filename}`);
}
for (const board of boards) {
  await sharp(Buffer.from(renderBoard(board))).png().toFile(path.join(outDir, board.filename));
  console.log(`wrote public/sample/${board.filename}`);
}
