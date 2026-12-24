import { generateAnswer } from "@/lib/ai";
import { getPublicSettings } from "@/lib/store";
import { safeError } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 150;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      prompt?: string;
      target?: "image" | "video" | "storyboard";
      style?: string;
      ratio?: string;
      duration?: number;
      camera?: string;
    };
    const prompt = body.prompt?.trim();
    if (!prompt) return Response.json({ error: "Add a concept before enhancing it." }, { status: 400 });
    const settings = await getPublicSettings();
    const target = body.target ?? "image";
    const instruction = target === "storyboard"
      ? `Turn this concept into exactly three production-ready video shots. Return exactly three lines and no introduction. Each line must describe shot size, subject, action, lighting, and camera movement in under 45 words. Concept: ${prompt}. Visual direction: ${body.style}. Camera preference: ${body.camera}.`
      : `Rewrite this as one excellent text-to-${target} prompt. Preserve the owner's intent, do not add brands or text overlays, and return only the prompt with no preamble. Include subject, environment, composition, lighting, materials, and ${target === "video" ? `physical motion, temporal consistency, and camera movement (${body.camera}). Duration ${body.duration} seconds, aspect ${body.ratio}` : `composition for aspect ${body.ratio}`}. Style: ${body.style}. Original concept: ${prompt}`;
    const result = await generateAnswer({ settings, memories: [], history: [{ role: "user", content: instruction }], mode: "create" });
    if (result.provider === "local") throw new Error("The selected text model is unavailable. Choose Free AI in Settings before enhancing a prompt.");
    return Response.json({ text: result.text.trim(), provider: result.provider, model: result.model });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
