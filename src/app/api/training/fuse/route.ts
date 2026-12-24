import { db } from "@/db";
import { macActions, trainingJobs } from "@/db/schema";
import { shouldPause } from "@/lib/autonomy";
import { getSettingsRecord } from "@/lib/store";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { trainingJobId?: string; savePath?: string };
    if (!body.trainingJobId || !body.savePath?.trim()) return Response.json({ error: "Training job and fused-model save path are required." }, { status: 400 });
    const [job] = await db.select().from(trainingJobs).where(eq(trainingJobs.id, body.trainingJobId));
    if (!job || job.provider !== "mlx" || job.status !== "succeeded") return Response.json({ error: "Choose a completed MLX training job." }, { status: 400 });
    const [trainingAction] = await db.select().from(macActions).where(eq(macActions.id, job.remoteId || ""));
    if (!trainingAction) return Response.json({ error: "The original training device action is unavailable." }, { status: 404 });
    const baseModel = typeof job.options.baseModel === "string" ? job.options.baseModel : "";
    const adapterPath = typeof job.options.adapterPath === "string" ? job.options.adapterPath : "";
    if (!baseModel || !adapterPath) return Response.json({ error: "The completed job has no base model or adapter path." }, { status: 400 });
    const settings = await getSettingsRecord();
    const status = shouldPause("fuse", settings.actionThreshold) ? "pending" : "queued";
    const [action] = await db.insert(macActions).values({
      deviceId: trainingAction.deviceId,
      kind: "fuse",
      label: `Fuse standalone model from ${adapterPath}`,
      payload: { baseModel, adapterPath, savePath: body.savePath.trim(), trainingJobId: job.id },
      status,
      riskScore: 85,
    }).returning();
    return Response.json({ action }, { status: 201 });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
