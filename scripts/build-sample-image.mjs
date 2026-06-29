// Generates fake-but-realistic dashboard PNGs under public/sample/.
// These images are used both for UI display and as multimodal Vision Agent
// inputs. They contain no real customer or production data.
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "..", "public", "sample");

const W = 920;
const H = 480;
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

const x = (i, count) => padL + (i / (count - 1)) * plotW;
const y = (value, maxY) => padT + plotH - (value / maxY) * plotH;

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

await fs.mkdir(outDir, { recursive: true });
await fs.rm(path.join(outDir, "dashboard.png"), { force: true });
for (const dashboard of dashboards) {
  await sharp(Buffer.from(renderDashboard(dashboard))).png().toFile(path.join(outDir, dashboard.filename));
  console.log(`wrote public/sample/${dashboard.filename}`);
}
