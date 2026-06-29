// Generates public/sample/dashboard.png — a fake-but-realistic Grafana-style
// checkout latency dashboard. Used both for UI display and as the multimodal
// image sent to the Vision agent. No real data.
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "..", "public", "sample");

// p95 latency series (ms): flat baseline ~380ms then a spike to 4.2s at 14:32.
const pts = [380, 360, 400, 390, 410, 370, 395, 420, 1100, 2600, 3600, 4200, 4050, 3900];
const W = 920, H = 480, padL = 70, padR = 30, padT = 70, padB = 60;
const plotW = W - padL - padR, plotH = H - padT - padB;
const maxY = 4500;
const x = (i) => padL + (i / (pts.length - 1)) * plotW;
const y = (v) => padT + plotH - (v / maxY) * plotH;
const line = pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
const area = `M${padL},${padT + plotH} ` + pts.map((v, i) => `L${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ") + ` L${padL + plotW},${padT + plotH} Z`;

const gridY = [0, 1000, 2000, 3000, 4000];
const xLabels = ["14:24", "14:26", "14:28", "14:30", "14:32", "14:34"];

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#0f1218"/>
  <text x="24" y="34" fill="#e7eaf0" font-family="Arial, sans-serif" font-size="17" font-weight="700">checkout-api · p95 latency</text>
  <text x="24" y="54" fill="#8a92a2" font-family="Arial, sans-serif" font-size="12">prod · all regions · last 10m</text>
  <rect x="${W - 150}" y="22" width="120" height="26" rx="6" fill="#2a1410" stroke="#fb5a3c"/>
  <text x="${W - 90}" y="39" fill="#fb6a5a" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="middle">ALERTING</text>
  ${gridY.map((g) => `<line x1="${padL}" y1="${y(g).toFixed(1)}" x2="${padL + plotW}" y2="${y(g).toFixed(1)}" stroke="#1c2230" stroke-width="1"/>
  <text x="${padL - 10}" y="${(y(g) + 4).toFixed(1)}" fill="#5c6473" font-family="Arial, sans-serif" font-size="11" text-anchor="end">${g === 0 ? "0" : g / 1000 + "s"}</text>`).join("")}
  ${xLabels.map((lb, i) => `<text x="${(padL + (i / (xLabels.length - 1)) * plotW).toFixed(1)}" y="${H - 32}" fill="#5c6473" font-family="Arial, sans-serif" font-size="11" text-anchor="middle">${lb}</text>`).join("")}
  <line x1="${padL}" y1="${y(2000).toFixed(1)}" x2="${padL + plotW}" y2="${y(2000).toFixed(1)}" stroke="#f5b454" stroke-width="1" stroke-dasharray="5 4" opacity="0.7"/>
  <text x="${padL + plotW - 4}" y="${(y(2000) - 6).toFixed(1)}" fill="#f5b454" font-family="Arial, sans-serif" font-size="10" text-anchor="end">SLO 2s</text>
  <path d="${area}" fill="#fb5a3c" opacity="0.14"/>
  <path d="${line}" fill="none" stroke="#fb6a5a" stroke-width="2.5" stroke-linejoin="round"/>
  <circle cx="${x(11).toFixed(1)}" cy="${y(4200).toFixed(1)}" r="5" fill="#fb6a5a"/>
  <text x="${x(11).toFixed(1)}" y="${(y(4200) - 14).toFixed(1)}" fill="#ff8a6a" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="middle">4.2s</text>
  <!-- success rate stat panel -->
  <rect x="${padL}" y="${padT}" width="150" height="58" rx="7" fill="#11141b" stroke="#1e232e"/>
  <text x="${padL + 12}" y="${padT + 22}" fill="#8a92a2" font-family="Arial, sans-serif" font-size="10">checkout success</text>
  <text x="${padL + 12}" y="${padT + 46}" fill="#fb6a5a" font-family="Arial, sans-serif" font-size="22" font-weight="700">61%</text>
  <text x="${padL + 96}" y="${padT + 46}" fill="#5c6473" font-family="Arial, sans-serif" font-size="11">↓ from 98%</text>
</svg>`;

await fs.mkdir(outDir, { recursive: true });
await sharp(Buffer.from(svg)).png().toFile(path.join(outDir, "dashboard.png"));
console.log("wrote public/sample/dashboard.png");
