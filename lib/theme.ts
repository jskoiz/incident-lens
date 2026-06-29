// Design tokens ported verbatim from the Incident Lens.dc.html design.

export const C = {
  bg: "#0a0c10",
  bgGrad: "radial-gradient(1200px 600px at 80% -10%, #11151f 0%, #0a0c10 55%)",
  panel: "#11141b",
  panelAlt: "#0e1118",
  ink: "#0a0c10",
  border: "#1a1f29",
  border2: "#1e232e",
  border3: "#232a36",
  text: "#e7eaf0",
  textHi: "#f0f2f6",
  text2: "#cdd3df",
  muted: "#8a92a2",
  muted2: "#a9b1c0",
  faint: "#5c6473",
  faint2: "#565e6d",
  faint3: "#454c5a",
  faint4: "#3d4452",
  // accents
  orange: "#ff7a45",
  orangeDeep: "#fb5a3c",
  green: "#5ed99a",
  blue: "#5bc8f5",
  amber: "#f5b454",
  purple: "#b38cf0",
  red: "#fb6a5a",
} as const;

export const FONT = {
  sans: "var(--font-plex-sans), -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  mono: "var(--font-plex-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;

// Per-agent accent colors (match design).
export const AGENT_ACCENT: Record<string, string> = {
  vision: C.blue,
  log: C.amber,
  runbook: C.purple,
  risk: C.red,
  commander: C.green,
};
