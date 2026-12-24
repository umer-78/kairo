import { db } from "@/db";
import { mediaJobs } from "@/db/schema";
import { generateFreeImage } from "@/lib/pollinations";
import { createPrediction, outputUrl } from "@/lib/replicate";
import { safeError } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      prompt?: string;
      ratio?: string;
      style?: string;
      provider?: "free" | "replicate" | "openai";
      seed?: number;
      negativePrompt?: string;
    };
    const prompt = body.prompt?.trim() ?? "";
    if (prompt.length < 3) return Response.json({ error: "Describe the image first." }, { status: 400 });
    if (prompt.length > 6000) return Response.json({ error: "Keep the prompt under 6,000 characters." }, { status: 400 });
    const ratio = ["1:1", "16:9", "9:16", "4:3", "3:4"].includes(body.ratio ?? "") ? body.ratio! : "1:1";
    const style = (body.style ?? "Editorial photograph").slice(0, 120);
    const seed = Math.min(2_147_483_647, Math.max(0, Math.round(body.seed ?? 42)));
    const negative = body.negativePrompt?.trim().slice(0, 800);
    const fullPrompt = `${prompt}\nArt direction: ${style}. No typography, embedded brand logos, or watermarks in the scene.${negative ? `\nAvoid: ${negative}.` : ""}`;
    const provider = body.provider ?? "free";

    if (provider === "free") {
      const generated = await generateFreeImage(fullPrompt, ratio, seed);
      const [job] = await db.insert(mediaJobs).values({
        kind: "image",
        prompt,
        provider: "pollinations-free",
        model: "flux-classic",
        status: "completed",
        resultUrl: generated.url,
        options: { ratio, style, seed, negativePrompt: negative ?? "", width: generated.width, height: generated.height, bytes: generated.bytes, notice: "Anonymous free tier; small provider logo and per-IP limits." },
      }).returning();
      return Response.json({ job }, { status: 201 });
    }

    if (provider === "replicate") {
      if (!process.env.REPLICATE_API_TOKEN) return Response.json({ error: "REPLICATE_API_TOKEN is not configured. Choose Free Flux instead." }, { status: 503 });
      const model = process.env.REPLICATE_IMAGE_MODEL || "black-forest-labs/flux-1.1-pro";
      const prediction = await createPrediction(model, {
        prompt: fullPrompt,
        aspect_ratio: ratio,
        seed,
        output_format: "webp",
        output_quality: 90,
        safety_tolerance: 2,
      });
      const resultUrl = outputUrl(prediction.output);
      const status = prediction.status === "succeeded" && resultUrl ? "completed" : ["failed", "canceled"].includes(prediction.status) ? "failed" : "processing";
      const [job] = await db.insert(mediaJobs).values({
        kind: "image", prompt, provider: "replicate", model, status,
        remoteId: prediction.id, resultUrl, error: prediction.error,
        options: { ratio, style, seed, negativePrompt: negative ?? "" },
      }).returning();
      return Response.json({ job }, { status: 201 });
    }

    if (!process.env.OPENAI_API_KEY) return Response.json({ error: "OPENAI_API_KEY is not configured. Choose Free Flux instead." }, { status: 503 });
    const model = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1.5";
    const size = ratio === "16:9" || ratio === "4:3" ? "1536x1024" : ratio === "9:16" || ratio === "3:4" ? "1024x1536" : "1024x1024";
    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt: fullPrompt, size, quality: "medium" }),
      signal: AbortSignal.timeout(150_000),
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      throw new Error(data?.error?.message || `OpenAI Images returned ${response.status}`);
    }
    const data = (await response.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
    const image = data.data?.[0];
    const resultUrl = image?.b64_json ? `data:image/png;base64,${image.b64_json}` : image?.url;
    if (!resultUrl) throw new Error("The image provider returned no image data.");
    const [job] = await db.insert(mediaJobs).values({
      kind: "image", prompt, provider: "openai", model, status: "completed", resultUrl,
      options: { ratio, style, size, negativePrompt: negative ?? "", seedControl: "Provider-controlled" },
    }).returning();
    return Response.json({ job }, { status: 201 });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
