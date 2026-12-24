import { db } from "@/db";
import { mediaJobs } from "@/db/schema";
import { comfyBaseUrl, queueComfyWorkflow, type ComfyWorkflow } from "@/lib/comfyui";
import { safeError } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      prompt?: string;
      style?: string;
      camera?: string;
      negativePrompt?: string;
      ratio?: string;
      duration?: number;
      baseUrl?: string;
      workflow?: ComfyWorkflow;
      promptNodeId?: string;
      promptField?: string;
      seedNodeId?: string;
      seed?: number;
    };
    if (!body.prompt?.trim()) return Response.json({ error: "Describe the video first." }, { status: 400 });
    if (!body.workflow) return Response.json({ error: "Import an API-format ComfyUI workflow JSON first." }, { status: 400 });
    if (JSON.stringify(body.workflow).length > 2_000_000) return Response.json({ error: "Workflow JSON must be under 2 MB." }, { status: 400 });
    const baseUrl = comfyBaseUrl(body.baseUrl);
    const seed = Math.min(2_147_483_647, Math.max(0, Math.round(body.seed ?? 42)));
    const prompt = `${body.prompt.trim()}\nStyle: ${body.style ?? "Cinematic realism"}. Camera: ${body.camera ?? "Auto"}. Stable subjects and coherent motion.${body.negativePrompt ? ` Avoid: ${body.negativePrompt.slice(0, 800)}.` : ""}`;
    const queued = await queueComfyWorkflow({
      baseUrl,
      workflow: body.workflow,
      prompt,
      promptNodeId: body.promptNodeId || "6",
      promptField: body.promptField || "text",
      seedNodeId: body.seedNodeId || "3",
      seed,
    });
    const [job] = await db.insert(mediaJobs).values({
      kind: "video",
      prompt: body.prompt.trim(),
      provider: "comfyui",
      model: "Local workflow",
      status: "processing",
      remoteId: queued.promptId,
      options: {
        baseUrl,
        ratio: body.ratio ?? "16:9",
        duration: body.duration ?? 6,
        style: body.style ?? "Cinematic realism",
        camera: body.camera ?? "Auto",
        seed,
        workflow: queued.workflow,
      },
    }).returning();
    return Response.json({ job }, { status: 201 });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
