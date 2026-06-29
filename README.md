# Incident Lens

Multimodal incident-response swarm powered by **gemma-4-31b on Cerebras**. Drop in
incident evidence — dashboards, dependency images, logs, runbooks, and notes — and a
team of specialist agents produces an evidence-backed action plan in seconds.

Implements the `Incident Lens.dc.html` design (Intake / Live Analysis / Telemetry).

## Agents

Vision, Log, Runbook and Risk run **in parallel**; the Commander synthesizes their
reports into a final action plan with confidence, triage, root cause, blast radius,
fix steps, commands, a customer status message and a postmortem outline. Every
conclusion carries source attribution (which agent / evidence supports it).

The Vision agent is **multimodal**: it receives every bundled incident image as
base64 `image_url` inputs and extracts only visible metrics.

## Run

```bash
npm install
npm run gen:sample   # builds the bundled dashboard/map images for Vision input
cp .env.example .env # add your CEREBRAS_API_KEY
npm run dev          # http://localhost:3009
```

Open the app, choose a bundled incident, press **Run live triage**, and watch the swarm stream. The
**Telemetry** tab shows the completed provider run: in live mode the Cerebras timeline uses the
measured per-agent latencies from that run, and an optional OpenAI comparison uses
live measured calls when `OPENAI_API_KEY` is configured. If no OpenAI key is
available, the baseline remains a clearly labeled simulated estimate.

The Intake screen starts with a bundled incident loaded, lets you switch between
bundled sample packets, then lets you replace the primary image, inspect the
secondary images, and edit each log stream, runbook/change doc, and note before
dispatching the swarm. The request body uses the same canonical
`IncidentPacket` shape for bundled and user-provided evidence; screenshots are
sent as in-memory `data_url` values and are not written to project files.

Bundled incident packets now include two generated images, two log streams, two
procedure/change docs, and two stakeholder notes each:

- Checkout payments outage: Redis pool saturation after a deploy.
- API gateway TLS expiry: expired gateway certificate breaks public API handshakes.
- Auth DB replica lag: read-replica lag causes login and SSO failures.
- Search indexing backlog: schema deploy causes stale catalog search results.
- Warehouse freshness breach: analytics backfill blocks revenue dashboard refresh.

### Live vs demo

- With `CEREBRAS_API_KEY` set, the app calls Gemma 4 on Cerebras live — the UI shows
  a green **● LIVE INFERENCE** badge, real latency / token metrics, and any
  Cerebras `usage` / `time_info` telemetry returned by the stream.
- With `OPENAI_API_KEY` set, the Telemetry tab runs the same specialist/Commander
  prompts against `OPENAI_MODEL` as a live baseline and shows measured OpenAI
  latency, first-token timing, token rate, and usage when available.
- If Cerebras does not return provider token usage, the UI and capture summary
  mark token counts as `tokens_estimated` so estimated totals are not confused
  with provider-reported usage.
- Without a key (or if the API is unreachable) it streams deterministic
  packet-aware fallback output, clearly labeled **▶ DEMO PLAYBACK**. Playback is
  never presented as live.
- The Telemetry tab calls OpenAI only when `OPENAI_API_KEY` is configured. Otherwise,
  its GPU baseline is a simulated comparison estimate and is labeled that way in
  the app.

## Architecture

| Path | Role |
| --- | --- |
| `lib/types.ts` | Canonical incident-packet schema + streaming event protocol |
| `lib/sampleIncident.ts` | Bundled incident registry and packet factories |
| `lib/agents.ts` | Agent metadata + prompt construction |
| `lib/cerebras.ts` | Server-only Cerebras provider (OpenAI-compatible streaming) |
| `lib/openai.ts` | Server-only OpenAI baseline provider |
| `lib/commander.ts` | Parses the Commander's JSON into a typed plan |
| `lib/demoPlayback.ts` | Recorded fallback outputs |
| `app/api/analyze/route.ts` | Streams the swarm as NDJSON (live → demo fallback) |
| `app/page.tsx` | Workspace state machine + stream consumer |
| `app/components/*` | TopBar, Intake, Analysis, Telemetry views |

Cerebras credentials are read **server-side only** and never reach the client bundle.

## Verification

Local non-interactive checks:

```bash
npm run verify
npm run lint
npm run typecheck
npm run build
npm run smoke:api
npm run capture
```

`npm run smoke:api` starts a temporary localhost Next server with
`CEREBRAS_API_KEY` blanked and validates the `/api/analyze` NDJSON stream contract
without printing secrets or raw model output. See `docs/verification.md` for the
full harness, live Cerebras validation, browser smoke steps, capture artifact
format, and audit posture.
