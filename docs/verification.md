# Verification Harness

Incident Lens uses local, non-interactive checks so future agents can validate the
demo without exposing Cerebras credentials.

## Commands

```bash
npm run lint
npm run typecheck
npm run build
npm run smoke:api
```

For a full local gate, run:

```bash
npm run verify
```

## What Each Check Covers

- `npm run lint` runs the ESLint CLI with `eslint-config-next`; it does not invoke
  the removed/deprecated `next lint` flow or open setup prompts.
- `npm run typecheck` runs TypeScript without incremental output. Direct
  `npx tsc --noEmit` remains safe because `*.tsbuildinfo` is ignored.
- `npm run build` proves the Next production build compiles.
- `npm run smoke:api` starts a temporary local Next dev server on a free localhost
  port with `CEREBRAS_API_KEY` and `OPENAI_API_KEY` intentionally blank, posts to
  `/api/analyze`, and validates the NDJSON event contract:
  `run_start`, streamed agent deltas, specialist completion, `commander_done`, and
  `run_done`.

The smoke script prints only aggregate event counts, timing, mode, and token totals.
It does not print environment variables, raw model output, request bodies, API keys,
or `.env` contents.

## Run Capture (reproducible proof artifact)

```bash
npm run capture
```

`npm run capture` records one full `/api/analyze` run to `exports/`:

- `exports/run-<mode>.ndjson` — the raw streamed event log.
- `exports/run-<mode>.summary.json` — mode, model, total runtime, token totals,
  measured first-token latency/TTFT for live streams, token totals, whether
  tokens were provider-reported or estimated, and per-agent
  latency/TTFT/throughput/usage/`time_info`, plus OpenAI baseline timing when
  `OPENAI_API_KEY` is configured.

It loads the same local `.env` files that Next uses, passes that environment
through unchanged, and reports only whether `CEREBRAS_API_KEY` and
`OPENAI_API_KEY` are available to the server. The final captured mode is taken
from the streamed `run_start` event, so the console cannot pre-claim `demo` or
`live` before the server decides. With a usable Cerebras key it captures a
`live` run with measured Cerebras latency, first-token latency/TTFT, and any
provider `usage` / `time_info`; without a key, or if live inference fails, it
captures a clearly labeled `demo` playback run. With a usable OpenAI key, the
same capture includes live OpenAI baseline status and timing.

The script never prints or stores the API key or request bodies. `exports/` is
git-ignored; attach a `live` summary to a submission manually if you want to
share measured proof. Demo playback may include playback first-chunk timing for
UI proof, but it is labeled `demo_playback` and is not provider TTFT. Use this to
produce the latency/token evidence judges can inspect.

Token counts have two possible meanings:

- `tokens_estimated: false` means token counts came from provider `usage`.
- `tokens_estimated: true` means the app estimated tokens from output length
  because provider usage was absent in the stream.
- `tokens_estimated: null` in per-agent capture fields means the field was not
  applicable for that event, usually demo playback or missing telemetry.

The Telemetry view has mixed proof semantics by design: the Cerebras timeline uses the
completed run's per-agent latencies when the captured or browser run is live.
When `OPENAI_API_KEY` is configured, the OpenAI baseline uses live measured
calls; otherwise the GPU baseline remains a simulated estimate and is labeled as
simulated.

## Stream Hardening

The analyze route forwards the browser request cancellation signal into live
`streamChat` calls. The Cerebras client applies a conservative per-attempt stream
timeout and one retry for pre-stream transport failures, including 429 and 5xx
responses. Once a response stream has been accepted, it does not retry failures:
retrying mid-stream could duplicate user-visible tokens or blur the live/demo
boundary. A mid-stream failure marks the affected live agent as failed or degrades
the Commander plan rather than replaying output.

## Live Cerebras Validation

Use the live app for model-access checks:

```bash
npm run dev
```

Then open `http://localhost:3009`, run the sample incident, and confirm the UI shows
`LIVE INFERENCE`, per-agent latency, token metrics, and a Commander plan. Do not
paste API keys into shell commands or screenshots.

For a live model-access check, run the app locally and exercise the sample:

```bash
npm run dev   # open http://localhost:3009, run the sample, confirm LIVE INFERENCE
```

The Cerebras key is read from local `.env` server-side only. Never paste it into a
command, echo it, or include it in committed logs or demo recordings.

## Browser Smoke

For UI smoke testing, start the app with `npm run dev` and verify:

- the first screen is the incident workspace, not a landing page;
- **Run live triage** moves to the live analysis view;
- the mode badge truthfully says `LIVE INFERENCE` or `DEMO PLAYBACK`;
- specialist panes stream and complete;
- the Commander plan appears with evidence-backed actions;
- the Telemetry view renders a Cerebras-vs-baseline comparison, with OpenAI labeled
  live measured only when `OPENAI_API_KEY` is configured.

Keep screenshots and recordings that might contain private paths, notifications, or
live credentials out of git.

## Audit Posture

`npm audit` previously reported GHSA-qx2v-qp2m-jg93 through Next's pinned PostCSS
dependency. `npm audit fix --force` proposed `next@9.3.3`, which would downgrade and
break the Next 15 / React 19 app.

This project instead pins an npm override for transitive `postcss` to `8.5.10`, the
patched PostCSS release, and keeps Next on the existing 15.x line. Re-run `npm audit`
after dependency changes and do not use force-fix unless the app is intentionally
migrated to a compatible Next release.
