import { AgentId, CerebrasTimeInfo, CerebrasUsage, CommanderPlan, RunMode, TtftSource } from "@/lib/types";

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
  error?: string;
  tokps?: number;
  latencyMs?: number;
  ttftMs?: number;
  ttftSource?: TtftSource;
  tokens: number;
  tokensEstimated?: boolean;
  usage?: CerebrasUsage;
  timeInfo?: CerebrasTimeInfo;
  progressPct: number;
}

export interface RunVM {
  mode: RunMode | null;
  model?: string;
  reason?: string;
  baselineSimulated: boolean;
  running: boolean;
  done: boolean;
  startedAt: number | null;
  totalMs?: number;
  totalTokens: number;
  tokensEstimated?: boolean;
  usage?: CerebrasUsage;
  commanderText: string;
  commanderStarted: boolean;
  commanderDegraded?: boolean;
  plan?: CommanderPlan;
  commanderDoneAt: number | null;
}
