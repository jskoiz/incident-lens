// Design tokens for the understated dark "operational console" redesign.
// Flat surfaces separated by hairline borders. One indigo accent for all
// interactive state; severity red used sparingly. No gradients, no glows.

export const C = {
  // surfaces
  bg: "#0b0c0e", // page background (also deepest inset: logs, commands)
  headerBg: "#0c0d10", // sticky top bar
  panel: "#121317", // cards, banner, vision panel, commander card, cerebras card
  panelAlt: "#0e0f12", // inset surfaces on a panel (ingest rows, plan sub-cards, run proof)
  inset: "#0b0c0e", // code/log/command blocks

  // hairline borders (borders do all the work)
  border: "#1b1d22", // default hairline (inset blocks, ingest rows, plan sub-cards)
  border2: "#1d1f25", // panel borders, top bar divider, footer divider
  borderEmph: "#232730", // commander card + cerebras card border
  borderBtn: "#262931", // ghost button border
  chipBorder: "#2a2d34", // neutral chips, tag pills, fix-step number box

  // ink
  ink: "#e7e9ed", // primary text
  ink2: "#b4b9c2", // secondary text, "done" state, metric values
  muted: "#868d97", // tertiary text, section labels, source chips text
  faint: "#5c626c", // labels, $ prefix, idle dots, ts column
  faint2: "#41464e", // footer, deepest captions

  // the ONE accent (indigo)
  accent: "#7c87f0", // active tab/selector, primary CTA, online dot, running agent,
  // all agent progress bars, vision-focus box, cerebras side accent, LIVE badge
  accentHover: "#929bf3", // primary CTA hover
  accentBorder: "rgba(124,135,240,.35)", // active/running agent card border

  // severity red — used sparingly
  red: "#df5a51", // SEV badge, root-cause left border, risk blast dots, log ERROR/5xx, incident pulse
} as const;

export const FONT = {
  sans: "var(--font-plex-sans), -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  mono: "var(--font-plex-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;
