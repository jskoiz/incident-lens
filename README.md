# Incident Lens

Turn a messy outage into one action plan. Drop in the evidence — a dashboard
screenshot, logs, a runbook, a support note — and a team of five Gemma 4 agents
on Cerebras turns it into a ranked, evidence-backed plan.

Built for the Cerebras + Google Gemma 4 hackathon.

## Screenshots

### Intake

![Incident Lens intake screen showing a SEV-1 checkout failure and bundled evidence packet](docs/images/incident-lens-intake.png)

### Analysis

![Incident Lens analysis screen showing five specialist agents, live inference, and image evidence](docs/images/incident-lens-analysis.png)

### Telemetry

![Incident Lens telemetry screen comparing Gemma 4 on Cerebras with a measured OpenAI baseline](docs/images/incident-lens-telemetry.png)

## What it does

- **Multimodal** — a Vision agent reads the dashboard image alongside the text.
- **Five agents** — Vision, Log, Runbook, and Risk each take one angle in
  parallel; a Commander merges them into the plan.
- **Real speed, on screen** — measured Cerebras timing as the run streams, with
  an optional live OpenAI side-by-side.
- **Operator-ready** — root cause, blast radius, fix steps, commands to run, a
  customer message, and a postmortem outline — every line cites its source.

## Run it

```bash
npm install
npm run gen:sample   # builds the sample dashboard images
cp .env.example .env
npm run dev          # http://localhost:3009
```

Add `CEREBRAS_API_KEY` for live Gemma 4 on Cerebras; add `OPENAI_API_KEY` only
for the optional side-by-side. With no keys, the app runs clearly labeled demo
playback.

## Bundled incidents

Five ready-to-run outages — checkout failure, API gateway TLS, auth replica lag,
search backlog, warehouse freshness — each with a screenshot, logs, a runbook,
and a support note.

## Safety

Keys live in a gitignored `.env`. Don't commit real customer data or credentials.
