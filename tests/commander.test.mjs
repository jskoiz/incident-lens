import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const outDir = mkdtempSync(join(tmpdir(), "incident-lens-commander-"));
const tscPath = join(repoRoot, "node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");

execFileSync(
  tscPath,
  [
    "--target",
    "ES2022",
    "--module",
    "commonjs",
    "--moduleResolution",
    "node",
    "--outDir",
    outDir,
    "--rootDir",
    repoRoot,
    "--skipLibCheck",
    "true",
    "--esModuleInterop",
    "true",
    "--strict",
    "true",
    "--noEmitOnError",
    "true",
    "lib/commander.ts",
    "lib/demoPlayback.ts",
    "lib/theme.ts",
    "lib/types.ts",
  ],
  { cwd: repoRoot, stdio: "pipe" },
);

test.after(() => {
  rmSync(outDir, { recursive: true, force: true });
});

const require = createRequire(import.meta.url);
const { parseCommanderPlan } = require(join(outDir, "lib", "commander.js"));
const { DEMO_COMMANDER_PLAN } = require(join(outDir, "lib", "demoPlayback.js"));
const { C } = require(join(outDir, "lib", "theme.js"));

function commanderJson(overrides = {}) {
  return JSON.stringify({
    confidence: "88%",
    triage: "SEV-1 checkout failures after deploy",
    triage_sources: ["VISION", "RISK"],
    root_cause: "Redis pool exhaustion caused payment retries.",
    root_sources: ["LOG", "RUNBOOK"],
    open_questions: [],
    blast: [{ text: "Checkout and payment workers affected", tone: "bad", src: "RISK" }],
    fix_steps: [{ text: "Roll back payment-service deploy", src: "LOG" }],
    commands: [{ cmd: "kubectl rollout undo deploy/payment-service", src: "RUNBOOK" }],
    support_message: "We are investigating checkout failures.",
    postmortem_outline: ["Timeline", "Root cause", "Action items"],
    ...overrides,
  });
}

test("parseCommanderPlan parses valid commander JSON", () => {
  const plan = parseCommanderPlan(commanderJson());

  assert.equal(plan.confidence, "88%");
  assert.equal(plan.triage, "SEV-1 checkout failures after deploy");
  assert.equal(plan.root_cause, "Redis pool exhaustion caused payment retries.");
  assert.equal(plan.blast[0].text, "Checkout and payment workers affected");
  assert.equal(plan.fix_steps[0].n, "1");
  assert.equal(plan.commands[0].cmd, "kubectl rollout undo deploy/payment-service");
  assert.deepEqual(plan.postmortem_outline, ["Timeline", "Root cause", "Action items"]);
});

test("parseCommanderPlan accepts code-fenced JSON", () => {
  const plan = parseCommanderPlan(`\`\`\`json\n${commanderJson({ confidence: "91%" })}\n\`\`\``);

  assert.equal(plan.confidence, "91%");
  assert.equal(plan.triage_sources[0].label, "VISION");
});

test("parseCommanderPlan falls back on malformed and missing required fields", () => {
  const malformed = parseCommanderPlan("not-json", "fallback-confidence");

  assert.equal(malformed.confidence, "fallback-confidence");
  assert.equal(malformed.triage, DEMO_COMMANDER_PLAN.triage);
  assert.deepEqual(malformed.open_questions, DEMO_COMMANDER_PLAN.open_questions);

  const missing = parseCommanderPlan(JSON.stringify({ confidence: "51%" }), "fallback-confidence");

  assert.equal(missing.confidence, "51%");
  assert.equal(missing.triage, DEMO_COMMANDER_PLAN.triage);
  assert.deepEqual(missing.blast, DEMO_COMMANDER_PLAN.blast);
  assert.deepEqual(missing.fix_steps, DEMO_COMMANDER_PLAN.fix_steps);
  assert.deepEqual(missing.commands, DEMO_COMMANDER_PLAN.commands);
  assert.deepEqual(missing.open_questions, []);
});

test("parseCommanderPlan maps source labels (neutral source chips)", () => {
  const plan = parseCommanderPlan(
    commanderJson({
      triage_sources: ["vision", "log", "UNKNOWN"],
      root_sources: ["runbook"],
      blast: [{ text: "Latency spike visible", tone: "warn", src: "vision" }],
      fix_steps: [{ text: "Drain retry queue", src: "runbook" }],
      commands: [{ cmd: "redis-cli INFO clients", src: "risk" }],
    }),
  );

  assert.deepEqual(plan.triage_sources.map((s) => s.label), ["VISION", "LOG"]);
  assert.deepEqual(plan.root_sources.map((s) => s.label), ["RUNBOOK"]);
  // Source attribution is rendered with neutral chips now — all sources share C.muted.
  assert.equal(plan.blast[0].src, "VISION");
  assert.equal(plan.blast[0].srcColor, C.muted);
  // Blast dot color encodes risk: "warn" tone is not a risk row, so it is faint.
  assert.equal(plan.blast[0].color, C.faint);
  assert.equal(plan.fix_steps[0].src, "RUNBOOK");
  assert.equal(plan.fix_steps[0].srcColor, C.muted);
  assert.equal(plan.commands[0].src, "RISK");
  assert.equal(plan.commands[0].srcColor, C.muted);
});

test("parseCommanderPlan marks bad-tone blast rows as risk (red dot)", () => {
  const plan = parseCommanderPlan(commanderJson());
  assert.equal(plan.blast[0].color, C.red);
});

test("parseCommanderPlan preserves structured open_questions", () => {
  const plan = parseCommanderPlan(
    commanderJson({
      open_questions: [
        { text: "Vision shows the spike before the log window starts.", src: "vision" },
        { text: "Confirm queue depth before draining retries.", src: "runbook" },
        { text: "  " },
        "string entries are ignored",
      ],
    }),
  );

  assert.deepEqual(
    plan.open_questions?.map((q) => q.text),
    ["Vision shows the spike before the log window starts.", "Confirm queue depth before draining retries."],
  );
  assert.equal(plan.open_questions?.[0].src, "VISION");
  assert.equal(plan.open_questions?.[0].srcColor, C.muted);
  assert.equal(plan.open_questions?.[1].src, "RUNBOOK");
  assert.equal(plan.open_questions?.[1].srcColor, C.muted);
});
