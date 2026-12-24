import { db } from "@/db";
import { mediaJobs } from "@/db/schema";
import { readComfyHistory } from "@/lib/comfyui";
import { getPrediction, outputUrl } from "@/lib/replicate";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "A media job id is required." }, { status: 400 });
    const [existing] = await db.select().from(mediaJobs).where(eq(mediaJobs.id, id));
    if (!existing) return Response.json({ error: "Media job not found." }, { status: 404 });
    if (existing.status !== "processing" || !existing.remoteId) return Response.json({ job: existing });

    if (existing.provider === "comfyui") {
      const baseUrl = typeof existing.options.baseUrl === "string" ? existing.options.baseUrl : "";
      if (!baseUrl) throw new Error("This ComfyUI job has no server address.");
      const remote = await readComfyHistory(baseUrl, existing.remoteId);
      const resultUrl = remote.status === "completed" ? `/api/media/output?id=${existing.id}` : null;
      const [job] = await db.update(mediaJobs).set({
        status: remote.status,
        resultUrl,
        error: remote.status === "failed" ? remote.error : null,
        options: { ...existing.options, ...(remote.status === "completed" ? { output: remote.output, mediaType: remote.mediaType } : {}) },
        updatedAt: new Date(),
      }).where(eq(mediaJobs.id, id)).returning();
      return Response.json({ job });
    }

    const prediction = await getPrediction(existing.remoteId);
    const resultUrl = outputUrl(prediction.output);
    const status = prediction.status === "succeeded" && resultUrl ? "completed" : ["failed", "canceled"].includes(prediction.status) ? "failed" : "processing";
    const [job] = await db.update(mediaJobs).set({ status, resultUrl, error: prediction.error, updatedAt: new Date() }).where(eq(mediaJobs.id, id)).returning();
    return Response.json({ job });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
