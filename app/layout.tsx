import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Incident Lens — multimodal incident-response swarm",
  description:
    "Drop in incident evidence and watch a Vision/Log/Runbook/Risk/Commander agent swarm produce an evidence-backed action plan in seconds, powered by gemma-4-31b on Cerebras.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
