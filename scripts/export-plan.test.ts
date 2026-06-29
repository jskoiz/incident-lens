import assert from "node:assert/strict";
import { buildDemoCommanderPlan } from "../lib/demoPlayback";
import { buildPlanMarkdownFilename, exportPlanMarkdown } from "../lib/exportPlan";
import { DEFAULT_SAMPLE_INCIDENT_ID, getSampleIncidentDefinition } from "../lib/sampleIncident";

const generatedAt = "2026-06-29T08:00:00.000Z";
const sample = getSampleIncidentDefinition(DEFAULT_SAMPLE_INCIDENT_ID);
const incident = sample.createPacket(
  sample.screenshots.map((shot) => ({
    id: shot.id,
    label: shot.label,
    mime_type: shot.mime_type,
    data_url: "data:image/png;base64,example",
  })),
);
const plan = buildDemoCommanderPlan(incident);

const demoMarkdown = exportPlanMarkdown({
  incident,
  plan,
  run: {
    generatedAt,
    mode: "demo",
    model: "gemma-4-31b",
    totalMs: 2432,
    totalTokens: 1234,
    tokensEstimated: true,
    baselineSimulated: true,
    usage: { prompt_tokens: 100, completion_tokens: 200, total_tokens: 300 },
  },
});

assert.match(demoMarkdown, /^# Incident Action Plan: Checkout failures across all regions/m);
assert.match(demoMarkdown, /## Triage/);
assert.match(demoMarkdown, /## Most Likely Root Cause/);
assert.match(demoMarkdown, /## Disagreements \/ Open Questions/);
assert.match(demoMarkdown, /## Blast Radius/);
assert.match(demoMarkdown, /## Immediate Fix Steps/);
assert.match(demoMarkdown, /## Commands \/ Checks To Run Next/);
assert.match(demoMarkdown, /## Customer \/ Support Message/);
assert.match(demoMarkdown, /## Postmortem Outline/);
assert.match(demoMarkdown, /## Source Attribution/);
assert.match(demoMarkdown, /Run mode: DEMO PLAYBACK/);
assert.match(demoMarkdown, /Demo playback cannot inspect image pixels live/);
assert.match(demoMarkdown, /Model: gemma-4-31b/);
assert.match(demoMarkdown, /Total latency: 2\.4s/);
assert.match(demoMarkdown, /Tokens: 1,234 estimated/);
assert.match(demoMarkdown, /API usage: prompt 100, completion 200, total 300/);
assert.match(demoMarkdown, /GPU baseline simulated \(not a live second-provider measurement\)/);
assert.match(demoMarkdown, /\[latency-dashboard\] Checkout latency dashboard \(image\/png\)/);
assert.match(demoMarkdown, /\[checkout-dependency-map\] Checkout dependency and queue map \(image\/png\)/);
assert.match(demoMarkdown, /\[payment-errors\] payment-service/);
assert.match(demoMarkdown, /\[redis-and-k8s-events\] redis-primary \+ kubernetes events/);
assert.match(demoMarkdown, /\[checkout-runbook\] RB-204 - Checkout latency escalation/);
assert.match(demoMarkdown, /\[payment-deploy-notes\] DEP-771 - payment-service deploy notes/);
assert.match(demoMarkdown, /\[support-notes\] Support report/);
assert.match(demoMarkdown, /\[incident-bridge-notes\] Incident bridge anecdotes/);
assert.doesNotMatch(demoMarkdown, /data:image\/png;base64/);

const liveMarkdown = exportPlanMarkdown({
  incident,
  plan,
  run: {
    generatedAt,
    mode: "live",
    model: "gemma-4-31b",
    totalMs: 980,
    totalTokens: 456,
    baselineSimulated: true,
  },
});
assert.match(liveMarkdown, /Run mode: LIVE INFERENCE/);
assert.match(liveMarkdown, /Total latency: 980ms/);

const liveOpenAIMarkdown = exportPlanMarkdown({
  incident,
  plan,
  run: {
    generatedAt,
    mode: "live",
    model: "gemma-4-31b",
    totalMs: 980,
    totalTokens: 456,
    baselineSimulated: false,
  },
});
assert.match(liveOpenAIMarkdown, /OpenAI live baseline recorded by run metadata/);

assert.equal(buildPlanMarkdownFilename(incident, generatedAt), "inc-4471-action-plan-20260629T080000Z.md");
