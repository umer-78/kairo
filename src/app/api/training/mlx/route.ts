import { db } from "@/db";
import { devices, macActions, trainingDatasets, trainingJobs } from "@/db/schema";
import { shouldPause } from "@/lib/autonomy";
import { getSettingsRecord } from "@/lib/store";
import { validateExamples } from "@/lib/training";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      datasetId?: string; deviceId?: string; dataDir?: string; adapterPath?: string;
      baseModel?: string; iters?: number; learningRate?: number; numLayers?: number;
    };
    if (!body.datasetId || !body.deviceId || !body.dataDir || !body.adapterPath) return Response.json({ error: "Dataset, Mac, data folder, and adapter folder are required." }, { status: 400 });
    const [[dataset], [device], settings] = await Promise.all([
      db.select().from(trainingDatasets).where(eq(trainingDatasets.id, body.datasetId)),
      db.select().from(devices).where(eq(devices.id, body.deviceId)),
      getSettingsRecord(),
    ]);
    if (!dataset) return Response.json({ error: "Dataset not found." }, { status: 404 });
    if (!device) return Response.json({ error: "Connect and select your Mac first." }, { status: 404 });
    const issues = validateExamples(dataset.examples);
    if (issues.length) return Response.json({ error: issues[0], issues }, { status: 400 });
    const baseModel = (body.baseModel || "mlx-community/Llama-3.2-1B-Instruct-4bit").trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(baseModel)) return Response.json({ error: "Use a valid Hugging Face model identifier such as mlx-community/Llama-3.2-1B-Instruct-4bit." }, { status: 400 });
    const iters = Math.min(5000, Math.max(10, Math.round(body.iters ?? 200)));
    const learningRate = Math.min(0.01, Math.max(0.000001, body.learningRate ?? 0.00001));
    const numLayers = Math.min(64, Math.max(1, Math.round(body.numLayers ?? 8)));
    const payload = { dataDir: body.dataDir, adapterPath: body.adapterPath, baseModel, iters, learningRate, numLayers };
    const status = shouldPause("train", settings.actionThreshold) ? "pending" : "queued";
    const [action] = await db.insert(macActions).values({
      deviceId: device.id,
      kind: "train",
      label: `Train ${dataset.name} · ${iters} MLX iterations`,
      payload,
      status,
      riskScore: 90,
    }).returning();
    const [job] = await db.insert(trainingJobs).values({
      datasetId: dataset.id,
      provider: "mlx",
      status,
      remoteId: action.id,
      options: { ...payload, deviceId: device.id, exampleCount: dataset.examples.length },
    }).returning();
    return Response.json({ job, action }, { status: 201 });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
