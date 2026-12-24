import type { Source, TrainingExample, EvaluationCaseResult, AgentStep, AgentStepResult, Attachment, DataColumnProfile } from "@/db/schema";

export type ProviderName = "openai" | "anthropic" | "gemini" | "ollama" | "pollinations" | "custom" | "local";
export type WorkspaceTab = "today" | "chat" | "agents" | "playbooks" | "research" | "data" | "repositories" | "code" | "media" | "models" | "mac" | "memory";

export type Settings = {
  id: string;
  displayName: string;
  role: string;
  instructions: string;
  humanIndex: number;
  provider: string;
  model: string;
  responseLength: string;
  webEnabled: boolean;
  actionThreshold: number;
  customBaseUrl: string;
  customApiKeyEnv: string;
  updatedAt: string;
};

export type Conversation = {
  id: string;
  title: string;
  parentId: string | null;
  pinned: boolean;
  shareToken: string | null;
  shareEnabled: boolean;
  mode: string;
  createdAt: string;
  updatedAt: string;
};

export type Message = {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  mode: string;
  provider: string | null;
  sources: Source[];
  knowledge: Array<{ title: string; documentId: string; score: number }>;
  attachments: Attachment[];
  createdAt: string;
};

export type Memory = {
  id: string;
  category: string;
  title: string;
  content: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Artifact = {
  id: string;
  conversationId: string | null;
  title: string;
  language: string;
  content: string;
  kind: string;
  createdAt: string;
  updatedAt: string;
};

export type Device = {
  id: string;
  name: string;
  hostname: string;
  platform: string;
  roots: string[];
  lastSeenAt: string;
  createdAt: string;
};

export type MacAction = {
  id: string;
  deviceId: string;
  kind: "list" | "read" | "write" | "run" | "notify" | "train" | "fuse" | "repo_index";
  label: string;
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  status: "pending" | "queued" | "running" | "completed" | "failed" | "cancelled";
  riskScore: number;
  createdAt: string;
  updatedAt: string;
};

export type MediaJob = {
  id: string;
  kind: "image" | "video";
  prompt: string;
  provider: string;
  model: string;
  status: "processing" | "completed" | "failed";
  remoteId: string | null;
  resultUrl: string | null;
  error: string | null;
  options: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type ProviderStatus = {
  id: ProviderName;
  label: string;
  available: boolean;
  detail: string;
};

export type KnowledgeDocument = {
  id: string;
  title: string;
  source: string;
  enabled: boolean;
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
};

export type TrainingDataset = {
  id: string;
  name: string;
  description: string;
  baseModel: string;
  examples: TrainingExample[];
  createdAt: string;
  updatedAt: string;
};

export type TrainingJob = {
  id: string;
  datasetId: string;
  provider: "openai" | "mlx";
  status: "pending" | "uploading" | "queued" | "running" | "succeeded" | "failed" | "cancelled";
  remoteId: string | null;
  resultModel: string | null;
  error: string | null;
  options: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type { TrainingExample };

export type EvaluationRun = {
  id: string;
  datasetId: string;
  trainingJobId: string | null;
  provider: string;
  baseModel: string;
  candidateModel: string;
  status: "running" | "completed" | "failed";
  heldOut: boolean;
  metrics: Record<string, unknown>;
  results: EvaluationCaseResult[];
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

export type { EvaluationCaseResult };

export type Agent = {
  id: string;
  name: string;
  description: string;
  category: string;
  input: string;
  steps: AgentStep[];
  enabled: boolean;
  scheduleMinutes: number;
  triggerToken: string | null;
  nextRunAt: string | null;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AgentRun = {
  id: string;
  agentId: string;
  trigger: string;
  status: "running" | "completed" | "completed_with_errors" | "failed";
  input: string;
  steps: AgentStepResult[];
  sources: Source[];
  output: string;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  updatedAt: string;
};

export type AgentDesign = {
  name: string;
  description: string;
  category: string;
  input: string;
  steps: AgentStep[];
};

export type { AgentStep, AgentStepResult, Attachment };

export type DataReport = {
  id: string;
  name: string;
  sourceName: string;
  rowCount: number;
  columns: DataColumnProfile[];
  preview: Array<Record<string, string>>;
  metrics: Record<string, unknown>;
  narrative: string;
  createdAt: string;
  updatedAt: string;
};

export type { DataColumnProfile };

export type Repository = {
  id: string;
  deviceId: string;
  path: string;
  actionId: string | null;
  knowledgeDocumentId: string | null;
  status: string;
  files: Array<{ path: string; language: string; bytes: number; truncated: boolean }>;
  languages: Record<string, number>;
  summary: string;
  lastIndexedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceState = {
  settings: Settings;
  conversations: Conversation[];
  memories: Memory[];
  artifacts: Artifact[];
  devices: Device[];
  actions: MacAction[];
  media: MediaJob[];
  knowledge: KnowledgeDocument[];
  datasets: TrainingDataset[];
  trainingJobs: TrainingJob[];
  evaluations: EvaluationRun[];
  agents: Agent[];
  agentRuns: AgentRun[];
  dataReports: DataReport[];
  repositories: Repository[];
  providers: ProviderStatus[];
  defaults: { models: Record<string, string>; videoModel: string; imageModel: string; replicateAvailable: boolean; openAIImageAvailable: boolean; pollinationsKeyAvailable: boolean; comfyAvailable: boolean; comfyUrl: string };
};

export type ResearchSource = Source & { accessedAt?: string };
export type { Source };
