import { db } from "@/db";
import { trainingDatasets, trainingJobs } from "@/db/schema";
import { examplesJsonl, splitExamples, validateExamples } from "@/lib/training";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

async function uploadTrainingFile(filename: string, jsonl: string) {
  const form = new FormData();
  form.append("purpose", "fine-tune");
  form.append("file", new Blob([jsonl], { type: "application/jsonl" }), filename);
  const response = await fetch("https://api.openai.com/v1/files", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(90_000),
  });
  const data = (await response.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!response.ok || !data.id) throw new Error(data.error?.message || `Training file upload failed (${response.status}).`);
  return data.id;
}

export async function POST(request: Request) {
  let jobId = "";
  try {
    if (!process.env.OPENAI_API_KEY) return Response.json({ error: "Hosted fine-tuning needs OPENAI_API_KEY. MLX local training remains available without it." }, { status: 503 });
    const body = (await request.json()) as { datasetId?: string; baseModel?: string; suffix?: string };
    if (!body.datasetId) return Response.json({ error: "Choose a dataset." }, { status: 400 });
    const [dataset] = await db.select().from(trainingDatasets).where(eq(trainingDatasets.id, body.datasetId));
    if (!dataset) return Response.json({ error: "Dataset not found." }, { status: 404 });
    const issues = validateExamples(dataset.examples);
    if (issues.length) return Response.json({ error: issues[0], issues }, { status: 400 });
    const baseModel = (body.baseModel || dataset.baseModel || "gpt-4.1-mini-2025-04-14").slice(0, 180);
    const suffix = (body.suffix || dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 55) || "kairo").slice(0, 64);
    const split = splitExamples(dataset.examples);
    const [job] = await db.insert(trainingJobs).values({ datasetId: dataset.id, provider: "openai", status: "uploading", options: { baseModel, suffix, exampleCount: dataset.examples.length } }).returning();
    jobId = job.id;
    const trainingFile = await uploadTrainingFile(`${suffix}-train.jsonl`, examplesJsonl(split.train));
    const validationFile = split.valid.length ? await uploadTrainingFile(`${suffix}-valid.jsonl`, examplesJsonl(split.valid)) : null;
    const response = await fetch("https://api.openai.com/v1/fine_tuning/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: baseModel, training_file: trainingFile, ...(validationFile ? { validation_file: validationFile } : {}), suffix }),
      signal: AbortSignal.timeout(60_000),
    });
    const remote = (await response.json().catch(() => ({}))) as { id?: string; status?: string; error?: { message?: string } };
    if (!response.ok || !remote.id) throw new Error(remote.error?.message || `OpenAI could not create the fine-tuning job (${response.status}).`);
    const [updated] = await db.update(trainingJobs).set({
      status: remote.status === "running" ? "running" : "queued",
      remoteId: remote.id,
      options: { ...job.options, trainingFile, validationFile },
      updatedAt: new Date(),
    }).where(eq(trainingJobs.id, job.id)).returning();
    return Response.json({ job: updated }, { status: 201 });
  } catch (error) {
    if (jobId) await db.update(trainingJobs).set({ status: "failed", error: safeError(error), updatedAt: new Date() }).where(eq(trainingJobs.id, jobId));
    return Response.json({ error: safeError(error), jobId }, { status: 500 });
  }
}
