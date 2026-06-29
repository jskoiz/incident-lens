import { AgentId, CommanderPlan, RunMode } from "@/lib/types";

export type AgentStatus = "idle" | "queued" | "running" | "done" | "error";

export interface AgentLine {
  text: string;
  color: string;
  prefix: string;
}

export interface AgentVM {
  id: AgentId;
  name: string;
  role: string;
  accent: string;
  status: AgentStatus;
  statusLabel: string;
  statusColor: string;
  text: string;
  lines: AgentLine[];
  finding?: string;
  tokps?: number;
  latencyMs?: number;
  tokens: number;
  progressPct: number;
}

export interface RunVM {
  mode: RunMode | null;
  reason?: string;
  running: boolean;
  done: boolean;
  startedAt: number | null;
  totalMs?: number;
  totalTokens: number;
  commanderText: string;
  commanderStarted: boolean;
  plan?: CommanderPlan;
  commanderDoneAt: number | null;
}
