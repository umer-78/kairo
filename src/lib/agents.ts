import { db } from "@/db";
import { agentRuns, agents, artifacts, devices, macActions, mediaJobs, memories, type AgentStep, type AgentStepResult, type Source } from "@/db/schema";
import { generateAnswer } from "@/lib/ai";
import { generateFreeImage } from "@/lib/pollinations";
import { retrieveKnowledge } from "@/lib/knowledge";
import { getPublicSettings, getSettingsRecord } from "@/lib/store";
import { shouldPause } from "@/lib/autonomy";
import { searchInternet } from "@/lib/research";
import { safeError } from "@/lib/utils";
import { and, desc, eq } from "drizzle-orm";

function interpolate(value: string, context: Record<string, string>) {
  return value.replace(/\{\{(agent|input|previous|date|isoDate)\}\}/g, (_, key: string) => context[key] ?? "");
}
function skipReason(step: AgentStep, previous: string, input: string, sourceCount: number) {
  const condition = step.config.condition || "always";
  const expected = (step.config.value || "").toLowerCase();
  if (condition !== "always" && !expected) return "Condition is incomplete; add its match value before running.";
  if (condition === "sources_at_least" && !Number.isFinite(Number(expected))) return "Source-count condition is not a valid number.";
  if (condition === "previous_contains" && !previous.toLowerCase().includes(expected)) return `Previous output does not contain “${step.config.value}”.`;
  if (condition === "previous_not_contains" && previous.toLowerCase().includes(expected)) return `Previous output contains excluded text “${step.config.value}”.`;
  if (condition === "input_contains" && !input.toLowerCase().includes(expected)) return `Agent input does not contain “${step.config.value}”.`;
  if (condition === "sources_at_least" && sourceCount < Number(step.config.value || 1)) return `Only ${sourceCount} sources are available; ${step.config.value} required.`;
  return "";
}

function publicWebhook(value: string) {
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  const privateHost = host === "localhost" || host === "::1" || host.endsWith(".local") || /^(127|10|192\.168|169\.254)\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (!["https:", "http:"].includes(url.protocol) || (privateHost && process.env.ALLOW_PRIVATE_WEBHOOKS !== "true")) throw new Error("Webhook must be a public HTTP(S) URL. Set ALLOW_PRIVATE_WEBHOOKS=true only for a trusted private deployment.");
  return url.toString();
}

export async function runAgent(agentId: string, trigger = "manual", inputOverride?: string) {
  const [agent] = await db.select().from(agents).where(eq(agents.id, agentId));
  if (!agent) throw new Error("Agent not found.");
  if (!agent.steps.length || agent.steps.length > 10) throw new Error("Agent needs between one and ten steps.");
  const [running] = await db.select().from(agentRuns).where(and(eq(agentRuns.agentId, agentId), eq(agentRuns.status, "running"))).orderBy(desc(agentRuns.startedAt)).limit(1);
  if (running && Date.now() - running.startedAt.getTime() < 30 * 60_000) throw new Error("This agent already has an active run.");
  if (running) await db.update(agentRuns).set({ status: "failed", error: "Run was interrupted before completion.", finishedAt: new Date() }).where(eq(agentRuns.id, running.id));

  const input = (inputOverride ?? agent.input).slice(0, 20_000);
  const [run] = await db.insert(agentRuns).values({
    agentId,
    trigger,
    input,
    status: "running",
    steps: agent.steps.map((step) => ({ id: step.id, status: "pending", output: "" })),
  }).returning();
  let previous = input;
  let sources: Source[] = [];
  let hadErrors = false;

  try {
    for (let index = 0; index < agent.steps.length; index++) {
      const step = agent.steps[index];
      const results = (await db.select().from(agentRuns).where(eq(agentRuns.id, run.id)).then((rows) => rows[0].steps)) as AgentStepResult[];
      results[index] = { ...results[index], status: "running", startedAt: new Date().toISOString() };
      await db.update(agentRuns).set({ steps: results, updatedAt: new Date() }).where(eq(agentRuns.id, run.id));
      const context = { agent: agent.name, input, previous, date: new Date().toLocaleDateString("en", { year: "numeric", month: "long", day: "numeric" }), isoDate: new Date().toISOString() };
      const skipped = skipReason(step, previous, input, sources.length);
      if (skipped) {
        results[index] = { ...results[index], status: "skipped", output: skipped, metadata: { condition: step.config.condition, value: step.config.value }, finishedAt: new Date().toISOString() };
        await db.update(agentRuns).set({ steps: results, updatedAt: new Date() }).where(eq(agentRuns.id, run.id));
        continue;
      }
      try {
        let output = "";
        let metadata: Record<string, unknown> = {};
        if (step.type === "research") {
          const query = interpolate(step.prompt, context).slice(0, 2000);
          const research = await searchInternet(query);
          if (!research.sources.length) throw new Error(research.notice || "No live sources were found.");
          sources = [...sources, ...research.sources].filter((source, sourceIndex, all) => all.findIndex((item) => item.url === source.url) === sourceIndex).slice(0, 12);
          previous = `Research for: ${query}\n${research.sources.map((source, i) => `[${i + 1}] ${source.title}\n${source.snippet.slice(0, 1600)}`).join("\n\n")}`;
          output = `${research.sources.length} live sources retrieved from ${research.providers.join(", ")}.`;
          metadata = { query, providers: research.providers, sourceCount: research.sources.length };
        } else if (step.type === "reason") {
          const [settings, memoryRows, knowledge] = await Promise.all([
            getPublicSettings(),
            db.select().from(memories).where(eq(memories.enabled, true)).limit(30),
            retrieveKnowledge(`${interpolate(step.prompt, context)}\n${previous}`.slice(0, 5000), 4),
          ]);
          const instruction = interpolate(step.prompt, context);
          const prompt = instruction.includes(previous) && previous ? instruction : `${instruction}\n\nCURRENT CONTEXT:\n${previous}`;
          const generated = await generateAnswer({
            settings,
            memories: memoryRows.map((memory) => ({ ...memory, createdAt: memory.createdAt.toISOString(), updatedAt: memory.updatedAt.toISOString() })),
            history: [{ role: "user", content: prompt }],
            mode: step.config.mode || "think",
            sources,
            knowledge,
          });
          if (generated.provider === "local") throw new Error("No generative provider is available for this reasoning step.");
          previous = generated.text;
          output = generated.text;
          metadata = { provider: generated.provider, model: generated.model, knowledgeDocuments: knowledge.map((item) => item.title) };
        } else if (step.type === "artifact") {
          const title = interpolate(step.prompt || "{{agent}} — {{date}}", context).slice(0, 160);
          const [artifact] = await db.insert(artifacts).values({ title, content: previous.slice(0, 300_000), language: step.config.language || "markdown", kind: "document" }).returning();
          output = `Artifact saved: ${title}`;
          metadata = { artifactId: artifact.id, title };
        } else if (step.type === "image") {
          const prompt = interpolate(step.prompt, context).slice(0, 5000);
          const image = await generateFreeImage(prompt, step.config.ratio || "16:9", Number(step.config.seed) || Date.now() % 2_147_483_647);
          const [job] = await db.insert(mediaJobs).values({ kind: "image", prompt, provider: "pollinations-free", model: "flux-classic", status: "completed", resultUrl: image.url, options: { ratio: step.config.ratio || "16:9", agentId, runId: run.id, bytes: image.bytes } }).returning();
          output = image.url;
          previous = `![${agent.name} visual](${image.url})\n\n${previous}`;
          metadata = { mediaJobId: job.id, provider: "pollinations-free", url: image.url };
        } else if (step.type === "mac_notify") {
          const [device] = await db.select().from(devices).where(eq(devices.id, step.config.deviceId || ""));
          if (!device) throw new Error("The selected Mac is no longer registered.");
          const settings = await getSettingsRecord();
          const message = interpolate(step.prompt || "{{agent}} completed", context).slice(0, 300);
          const status = shouldPause("notify", settings.actionThreshold) ? "pending" : "queued";
          const [action] = await db.insert(macActions).values({ deviceId: device.id, kind: "notify", label: `${agent.name}: ${message}`, payload: { message }, status, riskScore: 20 }).returning();
          output = status === "queued" ? `Mac notification queued on ${device.name}.` : `Mac notification paused at your autonomy threshold.`;
          metadata = { actionId: action.id, status, deviceId: device.id };
        } else if (step.type === "webhook") {
          const url = publicWebhook(interpolate(step.config.url || step.prompt, context));
          const envName = step.config.credentialEnv || "";
          if (envName && !/^[A-Z_][A-Z0-9_]*$/.test(envName)) throw new Error("Invalid webhook credential environment name.");
          const credential = envName ? process.env[envName] : "";
          const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(credential ? { Authorization: `Bearer ${credential}` } : {}) },
            body: JSON.stringify({ agent: { id: agent.id, name: agent.name }, runId: run.id, input, output: previous.slice(0, 50_000), sources, completedAt: new Date().toISOString() }),
            signal: AbortSignal.timeout(20_000),
          });
          const responseText = (await response.text()).slice(0, 2000);
          if (!response.ok) throw new Error(`Webhook returned ${response.status}: ${responseText.slice(0, 300)}`);
          output = `Webhook delivered (${response.status}).`;
          metadata = { url, status: response.status, response: responseText };
        }
        results[index] = { ...results[index], status: "completed", output, metadata, finishedAt: new Date().toISOString() };
      } catch (error) {
        const message = safeError(error);
        results[index] = { ...results[index], status: "failed", error: message, finishedAt: new Date().toISOString() };
        hadErrors = true;
        await db.update(agentRuns).set({ steps: results, sources, error: message, updatedAt: new Date() }).where(eq(agentRuns.id, run.id));
        if (step.onError === "stop") throw new Error(`${step.name}: ${message}`);
      }
      await db.update(agentRuns).set({ steps: results, sources, output: previous, updatedAt: new Date() }).where(eq(agentRuns.id, run.id));
    }
    const finishedAt = new Date();
    const [completed] = await db.update(agentRuns).set({ status: hadErrors ? "completed_with_errors" : "completed", output: previous, sources, finishedAt, updatedAt: finishedAt }).where(eq(agentRuns.id, run.id)).returning();
    await db.update(agents).set({ lastRunAt: finishedAt, nextRunAt: agent.scheduleMinutes > 0 && agent.enabled ? new Date(finishedAt.getTime() + agent.scheduleMinutes * 60_000) : null, updatedAt: finishedAt }).where(eq(agents.id, agent.id));
    return completed;
  } catch (error) {
    const message = safeError(error);
    const finishedAt = new Date();
    await db.update(agentRuns).set({ status: "failed", output: previous, sources, error: message, finishedAt, updatedAt: finishedAt }).where(eq(agentRuns.id, run.id));
    await db.update(agents).set({ lastRunAt: finishedAt, nextRunAt: agent.scheduleMinutes > 0 && agent.enabled ? new Date(finishedAt.getTime() + agent.scheduleMinutes * 60_000) : null, updatedAt: finishedAt }).where(eq(agents.id, agent.id));
    throw error;
  }
}

