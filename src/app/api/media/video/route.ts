import { db } from "@/db";
import { mediaJobs } from "@/db/schema";
import { generatePollinationsVideo } from "@/lib/pollinations";
import { createPrediction, outputUrl } from "@/lib/replicate";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      prompt?: string;
      ratio?: string;
      duration?: number;
      style?: string;
      provider?: "pollinations" | "replicate";
      model?: "seedance" | "veo";
      camera?: string;
      negativePrompt?: string;
    };
    const prompt = body.prompt?.trim() ?? "";
    if (prompt.length < 3) return Response.json({ error: "Describe the video first." }, { status: 400 });
    const ratio = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"].includes(body.ratio ?? "") ? body.ratio! : "16:9";
    const style = (body.style ?? "Cinematic realism").slice(0, 120);
    const camera = (body.camera ?? "Auto — director chooses").slice(0, 100);
    const negative = body.negativePrompt?.trim().slice(0, 800);
    const fullPrompt = `${prompt}\nVisual direction: ${style}. Camera: ${camera}. Coherent physical motion, stable subjects, no titles or watermarks.${negative ? `\nAvoid: ${negative}.` : ""}`;
    const provider = body.provider ?? "pollinations";

    if (provider === "pollinations") {
      const duration = Math.min(10, Math.max(2, Math.round(body.duration ?? 6)));
      const model = body.model === "veo" ? "veo" : process.env.POLLINATIONS_VIDEO_MODEL || "seedance";
      const generated = await generatePollinationsVideo({ prompt: fullPrompt, ratio, duration, model });
      const [created] = await db.insert(mediaJobs).values({
        kind: "video",
        prompt,
        provider: "pollinations",
        model,
        status: "completed",
        resultUrl: generated.remoteUrl ?? null,
        options: { ratio, duration, style, camera, negativePrompt: negative ?? "", requestUrl: generated.requestUrl, bytes: generated.bytes ?? null },
      }).returning();
      const job = generated.remoteUrl ? created : (await db.update(mediaJobs).set({ resultUrl: `/api/media/output?id=${created.id}` }).where(eqMedia(created.id)).returning())[0];
      return Response.json({ job }, { status: 201 });
    }

    if (!process.env.REPLICATE_API_TOKEN) {
      return Response.json({ error: "REPLICATE_API_TOKEN is not configured. Choose Seedance or local ComfyUI." }, { status: 503 });
    }
    const duration = Math.min(15, Math.max(4, Math.round(body.duration ?? 6)));
    const model = process.env.REPLICATE_VIDEO_MODEL || "minimax/h3-lite";
    const prediction = await createPrediction(model, { prompt: fullPrompt, ratio, duration, resolution: "768P" });
    const resultUrl = outputUrl(prediction.output);
    const status = prediction.status === "succeeded" && resultUrl ? "completed" : ["failed", "canceled"].includes(prediction.status) ? "failed" : "processing";
    const [job] = await db.insert(mediaJobs).values({
      kind: "video", prompt, provider: "replicate", model, status,
      remoteId: prediction.id, resultUrl, error: prediction.error,
      options: { ratio, duration, style, camera, negativePrompt: negative ?? "" },
    }).returning();
    return Response.json({ job }, { status: 201 });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}

function eqMedia(id: string) {
  // Kept in a helper so creation and proxy URL updates share the same typed column.
  return eq(mediaJobs.id, id);
}
