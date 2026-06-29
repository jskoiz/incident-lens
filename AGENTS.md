# Incident Lens Agent Guide

## Project Objective

Incident Lens is a 24-hour hackathon project for the Cerebras and Google DeepMind Gemma 4 hackathon.

The product goal is a fast multimodal incident-response workspace for enterprise teams. A user should be able to drop in incident evidence such as dashboard screenshots, log excerpts, traces, runbook snippets, customer reports, and short screen recordings, then watch a coordinated agent team produce a practical incident plan in seconds.

Primary submission targets:

- Track 1: Multiverse Agents - Best Multi-Agent + Multimodal Use Case
- Track 3: Enterprise Impact - Best Enterprise Use Case

The same implementation should serve both tracks. Do not fork the product into separate track-specific apps unless explicitly requested.

## Winning Demo Thesis

The demo should make one thing obvious:

During an incident, Cerebras speed changes the workflow from "wait for analysis" to "operate with live AI support."

The 60-second video should show:

1. A realistic incident packet loaded into the app.
2. Multiple specialized agents working in parallel.
3. Near-immediate streamed output from Gemma 4 on Cerebras.
4. A side-by-side or visible latency comparison against a slower GPU/provider baseline if feasible.
5. A final commander summary with concrete actions, customer impact, and follow-up artifacts.

## Core Scenario

Default incident scenario:

- A checkout or payments API is failing.
- Dashboard screenshots show elevated p95 latency, error rate, or queue depth.
- Logs show timeouts, retry loops, connection pool exhaustion, deploy IDs, or upstream dependency failures.
- Runbook snippets describe standard checks and mitigation steps.
- Customer/support notes show business impact.

Default final output:

- Executive summary
- Severity and confidence
- Likely root cause
- Evidence table
- Blast radius
- Immediate mitigation plan
- Commands/checks to run next
- Customer/support message
- Postmortem draft outline

## Model and API Requirements

Primary model:

- Provider: Cerebras Inference API
- Model: `gemma-4-31b`
- API style: OpenAI-compatible Chat Completions
- Required capabilities: text input, image input, streaming output

Environment variables:

- `CEREBRAS_API_KEY`: required for live model calls
- `CEREBRAS_BASE_URL`: optional override, default should be `https://api.cerebras.ai/v1`
- `CEREBRAS_MODEL`: optional override, default should be `gemma-4-31b`

Local project setup:

- This Desktop checkout uses a local `.env` file for Cerebras credentials and model settings.
- `.env` is intentionally ignored by git and must stay local-only.
- Future agents should load `CEREBRAS_API_KEY`, `CEREBRAS_BASE_URL`, and `CEREBRAS_MODEL` from `.env` during development.
- Do not duplicate the key into source files, docs, screenshots, terminal transcripts, demo videos, or committed fixtures.

Secret handling:

- Never commit API keys, provider tokens, customer data, incident data, or credentials.
- Never print full API keys in app logs, browser UI, demo scripts, telemetry, screenshots, or terminal output.
- Redact keys as prefix plus suffix only, for example `csk-cyv...ttc5`.
- Prefer `.env.local` for local development and keep it ignored by git.
- If a key is pasted into chat or recorded in a demo, treat it as exposed and rotate it.

API behavior to preserve:

- Use streaming for user-visible agent responses.
- Keep `reasoning_effort: "none"` or low for fast demo paths unless a deeper mode is explicitly being tested.
- Capture and display latency metrics when available, including round-trip latency, usage, and Cerebras `time_info`.
- Make speed visible in the UX, not just in a console log.

## Agent Architecture

Use a multi-agent design with explicit responsibilities. Agents may be implemented as separate model calls, structured prompts, workers, or orchestrated functions, but the UI should make their collaboration visible.

Required agents:

### Vision Agent

Responsibilities:

- Inspect screenshots, charts, dashboards, alerts, and status-page images.
- Extract visible metrics, timestamps, service names, labels, graph direction, and anomalies.
- Avoid inventing chart values that are not visible.
- Emit structured findings with confidence and source references.

Expected output fields:

- `observations`
- `visible_metrics`
- `anomalies`
- `confidence`
- `source_refs`

### Log Agent

Responsibilities:

- Parse logs, stack traces, exception excerpts, deploy messages, and trace snippets.
- Identify error signatures, repeated failures, temporal clustering, and impacted services.
- Distinguish direct evidence from hypotheses.

Expected output fields:

- `error_signatures`
- `timeline`
- `impacted_services`
- `suspected_causes`
- `evidence`

### Runbook Agent

Responsibilities:

- Read runbook or knowledge-base snippets supplied in the incident packet.
- Match observed symptoms to known procedures.
- Recommend checks and mitigations that are grounded in the provided runbook text.
- Flag gaps where the runbook is missing or stale.

Expected output fields:

- `matched_procedures`
- `recommended_checks`
- `mitigation_steps`
- `runbook_gaps`

### Risk Agent

Responsibilities:

- Estimate business impact, customer impact, operational risk, and security/privacy risk.
- Identify blast radius and escalation requirements.
- Draft short internal and customer-facing status language.

Expected output fields:

- `severity`
- `blast_radius`
- `customer_impact`
- `security_or_privacy_risk`
- `escalation_needed`
- `status_message`

### Commander Agent

Responsibilities:

- Synthesize all agent outputs.
- Resolve conflicts between agents.
- Produce the final incident plan.
- Keep the plan concise, actionable, and evidence-backed.
- Clearly separate facts, likely causes, and next checks.

Expected output fields:

- `summary`
- `most_likely_root_cause`
- `confidence`
- `evidence_table`
- `immediate_actions`
- `next_checks`
- `owner_suggestions`
- `support_message`
- `postmortem_outline`

## Coordination Rules

- Run Vision, Log, Runbook, and Risk agents in parallel when possible.
- Run Commander only after at least two specialist agents return, and update its answer as late-arriving evidence appears if the UI supports it.
- Preserve source attribution through the full chain. The final answer should reference which screenshot, log excerpt, or runbook snippet supports each conclusion.
- Do not let one confident agent override direct contradictory evidence without calling out the conflict.
- Keep each specialist response structured enough for the Commander to consume without fragile string parsing.
- Prefer JSON schema or typed objects for inter-agent payloads.
- Avoid compatibility layers and duplicate data shapes. Pick one incident-packet schema and update all callers to use it.

## Incident Packet Schema

Use one canonical incident-packet shape:

```json
{
  "incident_id": "demo-checkout-001",
  "title": "Checkout failures after deploy",
  "started_at": "2026-06-28T18:05:00Z",
  "services": ["checkout-api", "payment-worker", "redis"],
  "screenshots": [
    {
      "id": "latency-dashboard",
      "label": "Checkout latency dashboard",
      "mime_type": "image/png",
      "data_url": "data:image/png;base64,..."
    }
  ],
  "logs": [
    {
      "id": "payment-errors",
      "label": "Payment worker errors",
      "content": "..."
    }
  ],
  "runbooks": [
    {
      "id": "checkout-runbook",
      "label": "Checkout incident runbook",
      "content": "..."
    }
  ],
  "notes": [
    {
      "id": "support-notes",
      "label": "Support report",
      "content": "..."
    }
  ]
}
```

Do not add old/new alias fields for this schema. If the schema changes, update all code and sample data to the new shape.

## UX Requirements

The first screen should be the actual incident workspace, not a marketing landing page.

Expected layout:

- Left side: incident packet inputs and sample incident selector.
- Main area: live agent timeline or parallel agent panes.
- Right side or bottom area: Commander summary, action plan, evidence, and speed metrics.

Required UX behaviors:

- Show visible streaming as agents respond.
- Show per-agent status: queued, running, complete, failed.
- Show latency per model call.
- Show which evidence each agent used.
- Let the demo run from a bundled sample incident with one click.
- Provide a clean fallback demo mode using prerecorded sample outputs only if live API access is unavailable, and label it clearly as demo playback. Do not silently pretend playback is live inference.

Visual priorities:

- Enterprise incident command center, not a consumer chatbot.
- Dense, readable, operational UI.
- Avoid decorative hero sections, fake marketing copy, oversized cards, and vague AI illustrations.
- Use charts, logs, screenshots, code blocks, badges, status indicators, and timelines as the main visual language.

## Demo Requirements

The demo video is limited to 60 seconds.

Recommended structure:

- 0-5s: Show incident packet and the problem.
- 5-20s: Start analysis and show agents streaming in parallel.
- 20-35s: Show Cerebras speed metrics and optional baseline comparison.
- 35-50s: Show final Commander plan with evidence and actions.
- 50-60s: Show enterprise impact and track fit in one concise closing shot.

The video must demonstrate:

- Cerebras speed.
- Gemma 4 multimodal input.
- Multi-agent coordination.
- Concrete enterprise incident-response value.

Before recording:

- Hide notifications.
- Close unrelated browser tabs.
- Use fake but realistic incident data.
- Confirm no API keys, email, credentials, customer data, or private paths are visible.

## Build Priorities

Priority 1:

- Working live Cerebras call to `gemma-4-31b`.
- Sample incident packet.
- Parallel specialist agents.
- Commander synthesis.
- Visible speed metrics.
- One-click demo flow.

Priority 2:

- Image input through the Vision Agent.
- Streaming UI.
- Latency comparison with another provider or simulated baseline clearly labeled.
- Exportable final incident report.

Priority 3:

- Upload user-provided screenshots/logs.
- More polished visuals.
- Saved demo runs.
- Postmortem markdown export.

Do not spend early time on:

- Authentication.
- Billing.
- Multi-tenant admin settings.
- Complex database persistence.
- Full incident-management integrations.
- Generic landing pages.
- Large design systems.

## Technical Direction

Default stack unless the project chooses otherwise:

- Frontend: React or Next.js with TypeScript
- Styling: lightweight CSS modules, Tailwind, or the existing project choice
- API routes/server: Node.js
- Local sample data: checked-in fixtures under a clearly named sample-data folder

Implementation preferences:

- Keep the app local-demo friendly.
- Keep model client code isolated behind one small provider module.
- Use typed request and response objects.
- Log enough timing information for demo proof, but never log secrets.
- Use deterministic sample data and deterministic demo labels.
- Prefer end-state implementation over transitional scaffolding.
- Remove obsolete fields and routes instead of keeping compatibility fallbacks.

## Testing and Verification

Before claiming the project is ready:

- Run the local app.
- Verify `gemma-4-31b` text completion works.
- Verify image input works if the Vision Agent is part of the demo.
- Verify streaming works if the UI shows streaming.
- Verify the sample incident can complete from start to final Commander summary.
- Verify latency metrics appear in the UI.
- Verify no secrets are displayed in browser screenshots, terminal output, logs, or committed files.

Suggested provisioning check:

```bash
npm run dev   # open http://localhost:3009, run the sample, confirm LIVE INFERENCE
```

The key is read from local `.env` server-side; never paste it into a command or echo it. Do not copy the API key into commands that may persist in shell history.

## Git and Project Hygiene

- If this folder becomes a git repo, set commit attribution before committing:
  - `git config user.name jskoiz`
  - `git config user.email 20649937+jskoiz@users.noreply.github.com`
- Never include AI-assistant, Codex, Claude, ChatGPT, OpenAI, Anthropic, generated-by, or co-authored-by attribution in commits.
- Keep `.env.local`, recordings with secrets, and local screenshots with private data out of git.
- Keep generated demo artifacts in a predictable folder such as `demo-output/` or `exports/`.
- If deploying, clearly separate local proof from hosted proof.

## Hackathon Submission Notes

Track 1 Discord post should emphasize:

- Multiple collaborating agents.
- Multimodal evidence analysis.
- Streaming speed.
- Creative incident command workflow.

Track 3 Discord post should emphasize:

- Enterprise incident response.
- Business impact.
- Production-oriented architecture.
- Security and privacy hygiene.
- Why Cerebras speed materially improves MTTR.

Potential one-line project description:

Incident Lens is a multimodal incident-response swarm powered by Gemma 4 on Cerebras that turns screenshots, logs, and runbooks into an evidence-backed action plan in seconds.

Potential X post angle:

Built Incident Lens for the Cerebras + Google Gemma 4 hackathon: a multimodal incident-response swarm where Vision, Log, Runbook, Risk, and Commander agents turn outage evidence into an action plan in seconds using Gemma 4 on Cerebras.
