# Incident Lens Submission Package

## Project Description

Incident Lens is a multimodal incident-response swarm powered by `gemma-4-31b`
on Cerebras. It turns fake but realistic incident packets - dashboard and
dependency images, service logs, runbook/change docs, and stakeholder notes - into
evidence-backed action plans with visible specialist-agent work and latency
metrics. Bundled samples cover checkout payments, API gateway TLS, auth replica
lag, search indexing, and analytics freshness incidents.

The app is a local demo workspace, not a hosted production service. With
`CEREBRAS_API_KEY` configured, it calls Gemma 4 on Cerebras live and labels the
run `LIVE INFERENCE`. Without credentials or if the API is unavailable, it falls
back to recorded sample outputs and labels the run `DEMO PLAYBACK`.
Live runs preserve per-agent latency, provider `usage`, and Cerebras `time_info`
when the stream returns those fields; if usage is missing, token totals are
labeled `tokens_estimated` instead of presented as provider-reported numbers.
With `OPENAI_API_KEY` configured, the Telemetry tab runs the same specialist and
Commander prompts against OpenAI as a live measured baseline. Without an OpenAI
key, the baseline remains a clearly labeled simulated estimate.

## Track Fit

### Track 1: Multiverse Agents - Best Multi-Agent + Multimodal Use Case

- Five visible agents collaborate: Vision, Log, Runbook, Risk, and Commander.
- The Vision agent sends every bundled incident image as multimodal `image_url`
  input to Gemma 4 on Cerebras in live mode.
- The Log, Runbook, and Risk agents analyze different evidence types in
  parallel, then Commander synthesizes a final plan.
- The interface shows agent statuses, streamed deltas, findings, evidence chips,
  and per-agent speed metrics.

### Track 3: Enterprise Impact - Best Enterprise Use Case

- The scenario maps to a real enterprise incident workflow: checkout failures,
  payment timeouts, queue growth, customer impact, and operational mitigation.
- Output is practical for incident command: severity, likely root cause, blast
  radius, immediate actions, commands/checks, customer message, and postmortem
  outline.
- Source attribution is preserved so responders can see whether a conclusion
  came from the images, logs, runbooks/change docs, notes, or risk analysis.
- Commander output keeps evidence references visible through the final plan, so
  claims can be traced back to specific packet items and specialist agents.
- Secret handling is local-only: Cerebras credentials are read server-side from
  environment variables and are not displayed in the browser.

## Demo Flow

1. Open the app at `http://localhost:3009`.
2. Show the Intake tab with incident `INC-4471`: checkout failures across all
   regions, two Vision images, payment/Redis logs, RB-204, deploy notes, and
   stakeholder anecdotes.
3. Click `Run live triage`.
4. Show the Live Analysis tab as specialist agents stream in parallel.
5. Call out the live/demo badge:
   - `LIVE INFERENCE` means the run is using Cerebras live.
   - `DEMO PLAYBACK` means recorded sample outputs are being replayed.
6. Show the Commander action plan with root cause, blast radius, fix steps,
   commands, support message, and postmortem outline.
7. Switch to Telemetry and show measured Cerebras per-agent latency replayed against
   the live OpenAI baseline when configured, or the clearly simulated fallback
   baseline when OpenAI is unavailable.

## 60-Second Video Script

| Time | Visual | Voiceover / Caption |
| --- | --- | --- |
| 0-5s | Intake tab, incident banner, images, logs, docs | "Incident Lens starts with the evidence responders already have: a checkout outage, dashboard and dependency images, logs, runbooks, and stakeholder notes." |
| 5-12s | Click `Run live triage`; Live Analysis opens | "One click dispatches a multimodal incident swarm running Gemma 4 on Cerebras." |
| 12-24s | Vision, Log, Runbook, and Risk cards stream in parallel | "Each agent owns a slice of the evidence: Vision compares the images, Log parses multiple streams, Runbook maps procedures, and Risk estimates customer impact." |
| 24-34s | Live/demo badge and token/latency metrics | "In live mode, the model output streams from Cerebras with measured latency and provider telemetry when available. Estimated token counts are labeled." |
| 34-48s | Commander plan reveals root cause, blast radius, fixes, commands, support message | "Commander merges the findings into an action plan: likely Redis pool exhaustion after deploy, rollback steps, checks to run, and customer-facing language." |
| 48-56s | Telemetry tab | "The Cerebras timeline is drawn from measured provider events. With OpenAI configured, the comparison provider is live and measured too; otherwise it is simulated and labeled." |
| 56-60s | Commander plan plus Telemetry metric close | "Incident Lens shows how multimodal, multi-agent AI can reduce MTTR for enterprise responders." |

## Architecture

| Path | Role |
| --- | --- |
| `lib/types.ts` | Canonical incident-packet schema and NDJSON streaming event protocol |
| `lib/sampleIncident.ts` | Bundled fake incident packets and intake display data |
| `lib/agents.ts` | Specialist and Commander prompt construction |
| `lib/cerebras.ts` | Server-only Cerebras chat-completions streaming client |
| `lib/openai.ts` | Server-only OpenAI baseline streaming client |
| `lib/commander.ts` | Commander JSON parsing into the typed action plan |
| `lib/demoPlayback.ts` | Recorded fallback outputs for clearly labeled demo playback |
| `app/api/analyze/route.ts` | Live-to-demo streaming orchestration endpoint |
| `app/page.tsx` | Client state machine and stream consumer |
| `app/components/*` | Intake, live analysis, provider telemetry, and top navigation views |

## Setup

```bash
npm install
npm run gen:sample
cp .env.example .env
# Add CEREBRAS_API_KEY and optional OPENAI_API_KEY without printing keys.
npm run dev
```

Open `http://localhost:3009` and click `Run live triage`.

## Verification Checklist

- `npm run gen:sample` creates the bundled dashboard and secondary-evidence PNGs under `public/sample/`.
- `npm run verify` passes (`lint`, `typecheck`, `build`, and fallback API smoke).
- `npm run capture` writes `exports/run-<mode>.ndjson` and
  `exports/run-<mode>.summary.json` without printing secrets.
- `npm run build` succeeds before final submission or recording.
- Live mode has a configured `CEREBRAS_API_KEY` and shows `LIVE INFERENCE`.
- Demo fallback shows `DEMO PLAYBACK` if live inference is unavailable.
- Vision agent uses all bundled incident images as image input in live mode.
- Specialist agents stream visibly before the Commander final plan.
- Commander output includes root cause, evidence, mitigation, checks, support
  message, and postmortem outline.
- Live capture summaries include provider `usage` and `time_info` when Cerebras
  returns them; otherwise token counts are flagged with `tokens_estimated`.
- Telemetry tab is described as measured Cerebras latency replayed against live
  measured OpenAI when `OPENAI_API_KEY` is configured, otherwise against the
  clearly labeled simulated baseline.
- Browser, terminal, screenshots, and recording contain no API keys, emails,
  private paths, or real customer data.

## Pre-Recording Checklist

- Hide desktop notifications and close unrelated browser tabs/windows.
- Use a desktop viewport wide enough to show the operational command-center UI.
- Start on the Intake tab with the sample incident loaded.
- Confirm whether the run is `LIVE INFERENCE` or `DEMO PLAYBACK` before
  narrating it.
- Keep `.env`, terminal output, shell history, browser devtools, and private
  folders out of frame.
- Use only bundled fake incident packets; do not introduce real outage data.
- When showing Telemetry, say the Cerebras side uses the completed run's measured
  per-agent latency in live mode. If OpenAI is configured, say the baseline is a
  live measured OpenAI run; otherwise say it is simulated and labeled.
- Keep the recording under 60 seconds.

## Judge-Facing Copy

### One-Line Description

Incident Lens is a multimodal incident-response swarm powered by Gemma 4 on
Cerebras that turns incident images, logs, runbooks, and stakeholder notes into an
evidence-backed action plan in seconds.

### Discord Post - Track 1

Incident Lens is my Track 1 submission: a multimodal incident-response swarm
using `gemma-4-31b` on Cerebras. The demo loads a fake checkout outage packet
with dashboard/dependency images, logs, runbook excerpts, deploy notes, and
support anecdotes. Vision,
Log, Runbook, and Risk agents analyze the evidence in parallel, then Commander
streams a concise incident plan with source attribution, root cause, mitigation
steps, checks to run, and customer messaging. Live mode uses Cerebras inference;
fallback playback is clearly labeled when credentials are unavailable. The Telemetry
view replays measured Cerebras agent latencies against a live OpenAI baseline
when configured, or a labeled simulated estimate otherwise.

### Discord Post - Track 3

Incident Lens is my Track 3 enterprise-impact submission: an incident command
workspace that helps responders move from evidence intake to an actionable plan
quickly. The sample scenario is a checkout/payment outage with latency spikes,
Redis pool exhaustion logs, a matching runbook, and customer-impact notes. The
Commander output gives severity, confidence, root cause, blast radius, rollback
and mitigation steps, commands/checks, support messaging, and a postmortem
outline. The Telemetry view compares the Cerebras swarm against live measured OpenAI
when configured, or a clearly labeled simulated fallback otherwise; in live mode,
the Cerebras bars come from measured per-agent latency for the completed run.

### Optional X Post

Built Incident Lens for the Cerebras + Google Gemma 4 hackathon: a multimodal
incident-response swarm where Vision, Log, Runbook, Risk, and Commander agents
turn outage screenshots, logs, and runbooks into an evidence-backed action plan
using Gemma 4 on Cerebras. The Cerebras side uses measured run latency, and the
baseline is live OpenAI when configured or simulated and labeled when not.

## Known Limitations

- The bundled incident packet is fake sample data, not a real outage or real
  customer record.
- The OpenAI baseline is a real second-provider runtime benchmark only when
  `OPENAI_API_KEY` is configured and the UI/capture marks it live measured.
  Without that key, the fallback baseline is simulated and labeled.
- The app is a local demo and no hosted deployment is claimed here.
- Elevated hackathon quota or special throughput is not claimed without a
  separate controlled verification.
- Uploads, saved runs, authentication, and incident-management integrations are
  out of scope for this package.
