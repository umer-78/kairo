import { randomUUID } from "node:crypto";
import { generateAnswer } from "@/lib/ai";
import { getPublicSettings } from "@/lib/store";
import type { AgentDesign } from "@/lib/types";
import { safeError } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 150;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { goal?: string };
    const goal = body.goal?.trim();
    if (!goal) return Response.json({ error: "Describe the outcome the agent should accomplish." }, { status: 400 });
    const settings = await getPublicSettings();
    const prompt = `Design the smallest reliable AI agent workflow for this goal. Return ONLY valid JSON with shape {"name":"...","description":"...","input":"a useful editable default input containing the user's goal","steps":[{"type":"research|reason|artifact|image","name":"...","prompt":"...","onError":"stop|continue","config":{}}]}. Use 2–6 steps. Use research only when current evidence is needed, reason for analysis or writing, artifact to save a useful deliverable, and image only when a visual is explicitly useful. Do not use webhooks or Mac actions because they require user configuration. Reason prompts may use {{input}}, {{previous}}, {{agent}}, and {{date}}. Reason config may specify mode think, code, research, or create. Image config may specify ratio 16:9, 1:1, 9:16, or 4:3. Conditions are optional config condition previous_contains, previous_not_contains, input_contains, or sources_at_least with config value. GOAL:\n${goal.slice(0, 14_000)}`;
    const result = await generateAnswer({ settings, memories: [], knowledge: [], sources: [], history: [{ role: "user", content: prompt }], mode: "think" });
    if (result.provider === "local") throw new Error("Choose a generative provider before designing an agent.");
    const clean = result.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
    const parsed = JSON.parse(clean) as { name?: unknown; description?: unknown; input?: unknown; steps?: Array<{ type?: string; name?: string; prompt?: string; onError?: string; config?: Record<string, string> }> };
    if (typeof parsed.name !== "string" || !Array.isArray(parsed.steps)) throw new Error("The model returned an invalid agent structure.");
    const steps = parsed.steps.slice(0, 6).flatMap((step) => {
      if (!step.type || !["research", "reason", "artifact", "image"].includes(step.type) || !step.name || !step.prompt) return [];
      return [{ id: randomUUID(), type: step.type as "research" | "reason" | "artifact" | "image", name: step.name.slice(0, 120), prompt: step.prompt.slice(0, 12_000), onError: step.onError === "continue" ? "continue" as const : "stop" as const, config: step.config && typeof step.config === "object" ? Object.fromEntries(Object.entries(step.config).filter(([, value]) => typeof value === "string").slice(0, 8)) : {} }];
    });
    if (steps.length < 2) throw new Error("The model returned fewer than two usable steps. Nothing was saved.");
    const design: AgentDesign = {
      name: parsed.name.slice(0, 160),
      description: (typeof parsed.description === "string" ? parsed.description : `AI-designed workflow for ${goal.slice(0, 120)}`).slice(0, 2000),
      category: "AI designed",
      input: (typeof parsed.input === "string" ? parsed.input : goal).slice(0, 20_000),
      steps,
    };
    return Response.json({ design, provider: result.provider, reviewRequired: true });
  } catch (error) {
    const message = error instanceof SyntaxError ? "The model returned invalid JSON. No agent was changed; try again or use a stronger provider." : safeError(error);
    return Response.json({ error: message }, { status: 500 });
  }
}
