import {
  AgentId,
  BaselineProvider,
  BaselineStatus,
  CerebrasTimeInfo,
  CerebrasUsage,
  CommanderPlan,
  RunMode,
  TtftSource,
} from "@/lib/types";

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
  runId?: string;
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
  baseline?: BaselineRunVM;
}

export interface BaselineAgentVM {
  agent: AgentId;
  status: "queued" | "running" | "done" | "error";
  startedAt?: number;
  doneAt?: number;
  latencyMs?: number;
  ttftMs?: number;
  tokps?: number;
  tokens?: number;
  tokensEstimated?: boolean;
  usage?: CerebrasUsage;
  error?: string;
}

export interface BaselineRunVM {
  provider: BaselineProvider;
  model: string;
  status: BaselineStatus;
  startedAt?: number;
  doneAt?: number;
  totalMs?: number;
  totalTokens?: number;
  tokensEstimated?: boolean;
  usage?: CerebrasUsage;
  error?: string;
  agents: Record<AgentId, BaselineAgentVM>;
}
