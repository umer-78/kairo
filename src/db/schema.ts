import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export type Attachment = {
  name: string;
  type: "image/jpeg" | "image/png" | "image/webp";
  data: string;
  size: number;
};

export type Source = {
  title: string;
  url: string;
  snippet: string;
  provider?: string;
  publishedAt?: string;
};

export const settings = pgTable("settings", {
  id: text("id").primaryKey().default("personal"),
  displayName: text("display_name").notNull().default(""),
  role: text("role").notNull().default("Software developer & marketing engineer"),
  instructions: text("instructions").notNull().default("Be direct and practical. For software, include implementation details, tests, and deployment considerations. For marketing, connect strategy to instrumentation and measurable experiments."),
  profileInitialized: boolean("profile_initialized").notNull().default(false),
  humanIndex: integer("human_index").notNull().default(60),
  provider: text("provider").notNull().default("pollinations"),
  model: text("model").notNull().default(""),
  responseLength: text("response_length").notNull().default("balanced"),
  webEnabled: boolean("web_enabled").notNull().default(true),
  actionThreshold: integer("action_threshold").notNull().default(60),
  customBaseUrl: text("custom_base_url").notNull().default(""),
  customApiKeyEnv: text("custom_api_key_env").notNull().default("CUSTOM_MODEL_API_KEY"),
  connectorToken: text("connector_token"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const conversations = pgTable("conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull().default("New conversation"),
  parentId: uuid("parent_id"),
  pinned: boolean("pinned").notNull().default(false),
  shareToken: text("share_token"),
  shareEnabled: boolean("share_enabled").notNull().default(false),
  mode: text("mode").notNull().default("think"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  mode: text("mode").notNull().default("think"),
  provider: text("provider"),
  sources: jsonb("sources").$type<Source[]>().notNull().default([]),
  knowledge: jsonb("knowledge").$type<Array<{ title: string; documentId: string; score: number }>>().notNull().default([]),
  attachments: jsonb("attachments").$type<Attachment[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memories = pgTable("memories", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: text("category").notNull().default("preference"),
  title: text("title").notNull(),
  content: text("content").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const artifacts = pgTable("artifacts", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id").references(() => conversations.id, {
    onDelete: "set null",
  }),
  title: text("title").notNull(),
  language: text("language").notNull().default("javascript"),
  content: text("content").notNull().default(""),
  kind: text("kind").notNull().default("code"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const devices = pgTable("devices", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  hostname: text("hostname").notNull().default(""),
  platform: text("platform").notNull().default("darwin"),
  roots: jsonb("roots").$type<string[]>().notNull().default([]),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const macActions = pgTable("mac_actions", {
  id: uuid("id").primaryKey().defaultRandom(),
  deviceId: uuid("device_id")
    .notNull()
    .references(() => devices.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  label: text("label").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
  result: jsonb("result").$type<Record<string, unknown>>(),
  status: text("status").notNull().default("pending"),
  riskScore: integer("risk_score").notNull().default(60),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type TrainingExample = {
  id: string;
  user: string;
  assistant: string;
  system?: string;
  source: "manual" | "conversation" | "distilled" | "imported";
};

export const knowledgeDocuments = pgTable("knowledge_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  source: text("source").notNull().default("manual"),
  content: text("content").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  chunkCount: integer("chunk_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const knowledgeChunks = pgTable("knowledge_chunks", {
  id: uuid("id").primaryKey().defaultRandom(),
  documentId: uuid("document_id").notNull().references(() => knowledgeDocuments.id, { onDelete: "cascade" }),
  chunkIndex: integer("chunk_index").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const trainingDatasets = pgTable("training_datasets", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  baseModel: text("base_model").notNull().default("gpt-4.1-mini-2025-04-14"),
  examples: jsonb("examples").$type<TrainingExample[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const trainingJobs = pgTable("training_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  datasetId: uuid("dataset_id").notNull().references(() => trainingDatasets.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  status: text("status").notNull().default("pending"),
  remoteId: text("remote_id"),
  resultModel: text("result_model"),
  error: text("error"),
  options: jsonb("options").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type EvaluationCaseResult = {
  exampleId: string;
  prompt: string;
  reference: string;
  baseOutput: string;
  candidateOutput: string;
  baseError?: string;
  candidateError?: string;
  baseLatencyMs: number;
  candidateLatencyMs: number;
  baseTokenF1: number;
  candidateTokenF1: number;
  baseClarity: number;
  candidateClarity: number;
  judge?: { winner: "base" | "candidate" | "tie"; baseScore: number; candidateScore: number; rationale: string } | null;
  judgeError?: string;
};

export const evaluationRuns = pgTable("evaluation_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  datasetId: uuid("dataset_id").notNull().references(() => trainingDatasets.id, { onDelete: "cascade" }),
  trainingJobId: uuid("training_job_id").references(() => trainingJobs.id, { onDelete: "set null" }),
  provider: text("provider").notNull(),
  baseModel: text("base_model").notNull(),
  candidateModel: text("candidate_model").notNull(),
  status: text("status").notNull().default("running"),
  heldOut: boolean("held_out").notNull().default(false),
  metrics: jsonb("metrics").$type<Record<string, unknown>>().notNull().default({}),
  results: jsonb("results").$type<EvaluationCaseResult[]>().notNull().default([]),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AgentStep = {
  id: string;
  type: "research" | "reason" | "artifact" | "image" | "webhook" | "mac_notify";
  name: string;
  prompt: string;
  onError: "stop" | "continue";
  config: Record<string, string>;
};

export type AgentStepResult = {
  id: string;
  status: "pending" | "running" | "completed" | "failed" | "skipped";
  output: string;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
  metadata?: Record<string, unknown>;
};

export const agents = pgTable("agents", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  category: text("category").notNull().default("custom"),
  input: text("input").notNull().default(""),
  steps: jsonb("steps").$type<AgentStep[]>().notNull().default([]),
  enabled: boolean("enabled").notNull().default(false),
  scheduleMinutes: integer("schedule_minutes").notNull().default(0),
  triggerToken: text("trigger_token"),
  nextRunAt: timestamp("next_run_at", { withTimezone: true }),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agentRuns = pgTable("agent_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
  trigger: text("trigger").notNull().default("manual"),
  status: text("status").notNull().default("running"),
  input: text("input").notNull().default(""),
  steps: jsonb("steps").$type<AgentStepResult[]>().notNull().default([]),
  sources: jsonb("sources").$type<Source[]>().notNull().default([]),
  output: text("output").notNull().default(""),
  error: text("error"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type DataColumnProfile = {
  name: string;
  type: "numeric" | "date" | "boolean" | "categorical" | "text";
  missing: number;
  missingPct: number;
  unique: number;
  mean?: number;
  median?: number;
  min?: number;
  max?: number;
  stdDev?: number;
  topValues: Array<{ value: string; count: number }>;
  anomalies: Array<{ row: number; value: number; zScore: number }>;
  histogram: Array<{ label: string; count: number }>;
};

export const dataReports = pgTable("data_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  sourceName: text("source_name").notNull(),
  rawData: text("raw_data").notNull(),
  rowCount: integer("row_count").notNull().default(0),
  columns: jsonb("columns").$type<DataColumnProfile[]>().notNull().default([]),
  preview: jsonb("preview").$type<Array<Record<string, string>>>().notNull().default([]),
  metrics: jsonb("metrics").$type<Record<string, unknown>>().notNull().default({}),
  narrative: text("narrative").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const repositories = pgTable("repositories", {
  id: uuid("id").primaryKey().defaultRandom(),
  deviceId: uuid("device_id").notNull().references(() => devices.id, { onDelete: "cascade" }),
  path: text("path").notNull(),
  actionId: uuid("action_id"),
  knowledgeDocumentId: uuid("knowledge_document_id").references(() => knowledgeDocuments.id, { onDelete: "set null" }),
  status: text("status").notNull().default("pending"),
  files: jsonb("files").$type<Array<{ path: string; language: string; bytes: number; truncated: boolean }>>().notNull().default([]),
  languages: jsonb("languages").$type<Record<string, number>>().notNull().default({}),
  summary: text("summary").notNull().default(""),
  lastIndexedAt: timestamp("last_indexed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const mediaJobs = pgTable("media_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull(),
  prompt: text("prompt").notNull(),
  provider: text("provider").notNull(),
  model: text("model").notNull().default(""),
  status: text("status").notNull().default("processing"),
  remoteId: text("remote_id"),
  resultUrl: text("result_url"),
  error: text("error"),
  options: jsonb("options").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
