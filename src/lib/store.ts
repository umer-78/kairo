import { db } from "@/db";
import {
  artifacts,
  conversations,
  devices,
  macActions,
  mediaJobs,
  memories,
  settings,
  knowledgeDocuments,
  trainingDatasets,
  trainingJobs,
  evaluationRuns,
  agents,
  agentRuns,
  dataReports,
  repositories,
} from "@/db/schema";
import { defaultModels, getProviderStatuses } from "@/lib/ai";
import { desc, eq } from "drizzle-orm";

export async function getSettingsRecord() {
  await db.insert(settings).values({ id: "personal" }).onConflictDoNothing();
  let [record] = await db.select().from(settings).where(eq(settings.id, "personal")).limit(1);
  if (!record.profileInitialized) {
    [record] = await db.update(settings).set({
      role: record.role || "Software developer & marketing engineer",
      instructions: record.instructions || "Be direct and practical. For software, include implementation details, tests, and deployment considerations. For marketing, connect strategy to instrumentation and measurable experiments.",
      provider: record.provider === "auto" ? "pollinations" : record.provider,
      profileInitialized: true,
    }).where(eq(settings.id, "personal")).returning();
  }
  return record;
}

export async function getPublicSettings() {
  const record = await getSettingsRecord();
  const { connectorToken: _connectorToken, profileInitialized: _profileInitialized, ...publicRecord } = record;
  return { ...publicRecord, updatedAt: publicRecord.updatedAt.toISOString() };
}

export async function getWorkspaceState() {
  const [
    publicSettings,
    conversationRows,
    memoryRows,
    artifactRows,
    deviceRows,
    actionRows,
    mediaRows,
    knowledgeRows,
    datasetRows,
    trainingJobRows,
    evaluationRows,
    agentRows,
    agentRunRows,
    dataReportRows,
    repositoryRows,
  ] = await Promise.all([
    getPublicSettings(),
    db.select().from(conversations).orderBy(desc(conversations.pinned), desc(conversations.updatedAt)).limit(50),
    db.select().from(memories).orderBy(desc(memories.updatedAt)).limit(100),
    db.select().from(artifacts).orderBy(desc(artifacts.updatedAt)).limit(60),
    db.select().from(devices).orderBy(desc(devices.lastSeenAt)).limit(10),
    db.select().from(macActions).orderBy(desc(macActions.createdAt)).limit(60),
    db.select().from(mediaJobs).orderBy(desc(mediaJobs.createdAt)).limit(30),
    db.select({ id: knowledgeDocuments.id, title: knowledgeDocuments.title, source: knowledgeDocuments.source, enabled: knowledgeDocuments.enabled, chunkCount: knowledgeDocuments.chunkCount, createdAt: knowledgeDocuments.createdAt, updatedAt: knowledgeDocuments.updatedAt }).from(knowledgeDocuments).orderBy(desc(knowledgeDocuments.updatedAt)).limit(80),
    db.select().from(trainingDatasets).orderBy(desc(trainingDatasets.updatedAt)).limit(30),
    db.select().from(trainingJobs).orderBy(desc(trainingJobs.createdAt)).limit(40),
    db.select().from(evaluationRuns).orderBy(desc(evaluationRuns.createdAt)).limit(20),
    db.select().from(agents).orderBy(desc(agents.updatedAt)).limit(40),
    db.select().from(agentRuns).orderBy(desc(agentRuns.startedAt)).limit(50),
    db.select({ id: dataReports.id, name: dataReports.name, sourceName: dataReports.sourceName, rowCount: dataReports.rowCount, columns: dataReports.columns, preview: dataReports.preview, metrics: dataReports.metrics, narrative: dataReports.narrative, createdAt: dataReports.createdAt, updatedAt: dataReports.updatedAt }).from(dataReports).orderBy(desc(dataReports.updatedAt)).limit(30),
    db.select().from(repositories).orderBy(desc(repositories.updatedAt)).limit(30),
  ]);

  return {
    settings: publicSettings,
    conversations: conversationRows,
    memories: memoryRows,
    artifacts: artifactRows,
    devices: deviceRows,
    actions: actionRows,
    media: mediaRows,
    knowledge: knowledgeRows,
    datasets: datasetRows,
    trainingJobs: trainingJobRows,
    evaluations: evaluationRows,
    agents: agentRows,
    agentRuns: agentRunRows,
    dataReports: dataReportRows,
    repositories: repositoryRows,
    providers: getProviderStatuses(),
    defaults: {
      models: defaultModels,
      videoModel: process.env.REPLICATE_VIDEO_MODEL || "minimax/h3-lite",
      imageModel: process.env.REPLICATE_IMAGE_MODEL || "black-forest-labs/flux-1.1-pro",
      replicateAvailable: Boolean(process.env.REPLICATE_API_TOKEN),
      openAIImageAvailable: Boolean(process.env.OPENAI_API_KEY),
      pollinationsKeyAvailable: Boolean(process.env.POLLINATIONS_API_KEY),
      comfyAvailable: Boolean(process.env.COMFYUI_BASE_URL),
      comfyUrl: process.env.COMFYUI_BASE_URL || "http://127.0.0.1:8188",
    },
  };
}
