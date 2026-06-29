// Canonical incident-packet schema. One shape, no alias fields (see AGENTS.md).

export interface Screenshot {
  id: string;
  label: string;
  mime_type: string;
  /** data:image/...;base64,... — canonical packet image payload. */
  data_url: string;
}

export interface LogBlob {
  id: string;
  label: string;
  content: string;
}

export interface RunbookBlob {
  id: string;
  label: string;
  content: string;
}

export interface NoteBlob {
  id: string;
  label: string;
  content: string;
}

export interface IncidentPacket {
  incident_id: string;
  title: string;
  started_at: string;
  services: string[];
  severity: "SEV-1" | "SEV-2" | "SEV-3";
  screenshots: Screenshot[];
  logs: LogBlob[];
  runbooks: RunbookBlob[];
  notes: NoteBlob[];
}

// ---- Agent identity ----

export type AgentId = "vision" | "log" | "runbook" | "risk" | "commander";

export interface AgentMeta {
  id: AgentId;
  name: string;
  role: string;
  accent: string;
}

// ---- Streaming protocol (server -> client, NDJSON) ----

export type RunMode = "live" | "demo";
export type BaselineProvider = "openai";
export type BaselineStatus = "not_configured" | "running" | "complete" | "failed";

export interface CerebrasUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  [key: string]: unknown;
}

export interface CerebrasTimeInfo {
  queue_time?: number;
  prompt_time?: number;
  completion_time?: number;
  total_time?: number;
  [key: string]: unknown;
}

export type TtftSource = "live_stream" | "demo_playback";

export type AnalyzeEvent =
  | { type: "run_start"; mode: RunMode; model: string; baseline_simulated: boolean; reason?: string }
  | { type: "baseline_start"; provider: BaselineProvider; model: string }
  | { type: "baseline_agent_start"; provider: BaselineProvider; agent: AgentId }
  | {
      type: "baseline_agent_done";
      provider: BaselineProvider;
      agent: AgentId;
      latency_ms: number;
      ttft_ms?: number;
      tokps: number;
      tokens: number;
      tokens_estimated?: boolean;
      usage?: CerebrasUsage;
    }
  | { type: "baseline_agent_error"; provider: BaselineProvider; agent: AgentId; message: string }
  | {
      type: "baseline_done";
      provider: BaselineProvider;
      model: string;
      status: BaselineStatus;
      total_ms?: number;
      total_tokens?: number;
      tokens_estimated?: boolean;
      usage?: CerebrasUsage;
      error?: string;
    }
  | { type: "agent_start"; agent: AgentId }
  | { type: "agent_first_token"; agent: AgentId; ttft_ms: number; ttft_source: TtftSource }
  | { type: "agent_delta"; agent: AgentId; text: string }
  | {
      type: "agent_done";
      agent: AgentId;
      finding: string;
      latency_ms: number;
      ttft_ms?: number;
      ttft_source?: TtftSource;
      tokps: number;
      tokens: number;
      tokens_estimated?: boolean;
      usage?: CerebrasUsage;
      time_info?: CerebrasTimeInfo;
    }
  | { type: "agent_error"; agent: AgentId; message: string }
  | { type: "commander_first_token"; ttft_ms: number; ttft_source: TtftSource }
  | { type: "commander_delta"; text: string }
  | {
      type: "commander_done";
      plan: CommanderPlan;
      latency_ms: number;
      ttft_ms?: number;
      ttft_source?: TtftSource;
      tokps: number;
      tokens: number;
      tokens_estimated?: boolean;
      degraded?: boolean;
      usage?: CerebrasUsage;
      time_info?: CerebrasTimeInfo;
    }
  | {
      type: "run_done";
      total_ms: number;
      total_tokens: number;
      baseline_simulated: boolean;
      tokens_estimated?: boolean;
      usage?: CerebrasUsage;
    };

// ---- Commander structured output ----

export interface EvidenceRef {
  label: string; // VISION | LOG | RUNBOOK | RISK
  color: string;
}

export interface FixStep {
  n: string;
  text: string;
  src: string;
  srcColor: string;
}

export interface BlastItem {
  text: string;
  color: string;
  src?: string; // VISION | LOG | RUNBOOK | RISK
  srcColor?: string;
}

export interface CommandItem {
  cmd: string;
  src?: string; // VISION | LOG | RUNBOOK | RISK
  srcColor?: string;
}

export interface OpenQuestion {
  text: string;
  src?: string; // VISION | LOG | RUNBOOK | RISK
  srcColor?: string;
}

export interface CommanderPlan {
  confidence: string;
  triage: string;
  triage_sources: EvidenceRef[];
  root_cause: string;
  root_sources: EvidenceRef[];
  open_questions?: OpenQuestion[];
  blast: BlastItem[];
  fix_steps: FixStep[];
  commands: CommandItem[];
  support_message: string;
  postmortem_outline: string[];
}
