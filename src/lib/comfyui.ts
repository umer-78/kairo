export type ComfyMedia = { filename: string; subfolder?: string; type?: string };
export type ComfyWorkflow = Record<string, { class_type?: string; inputs?: Record<string, unknown> }>;

export function comfyBaseUrl(candidate?: string) {
  const configured = process.env.COMFYUI_BASE_URL;
  const value = configured || candidate || "http://127.0.0.1:8188";
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("ComfyUI must use HTTP or HTTPS.");
  if (!configured) {
    const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
    if (!local) throw new Error("For security, browser-entered ComfyUI addresses must be local. Set COMFYUI_BASE_URL for a trusted LAN server.");
  }
  return url.toString().replace(/\/$/, "");
}

export async function queueComfyWorkflow({
  baseUrl,
  workflow,
  prompt,
  promptNodeId,
  promptField,
  seedNodeId,
  seed,
}: {
  baseUrl: string;
  workflow: ComfyWorkflow;
  prompt: string;
  promptNodeId: string;
  promptField: string;
  seedNodeId?: string;
  seed: number;
}) {
  const nodes = Object.keys(workflow);
  if (!nodes.length || nodes.length > 250) throw new Error("Import an API-format ComfyUI workflow with 1–250 nodes.");
  const copy = JSON.parse(JSON.stringify(workflow)) as ComfyWorkflow;
  const promptNode = copy[promptNodeId];
  if (!promptNode?.inputs) throw new Error(`Prompt node ${promptNodeId} was not found or has no inputs.`);
  promptNode.inputs[promptField || "text"] = prompt;
  if (seedNodeId) {
    const seedNode = copy[seedNodeId];
    if (!seedNode?.inputs) throw new Error(`Seed node ${seedNodeId} was not found or has no inputs.`);
    const field = "seed" in seedNode.inputs ? "seed" : "noise_seed" in seedNode.inputs ? "noise_seed" : "seed";
    seedNode.inputs[field] = seed;
  }
  const response = await fetch(`${baseUrl}/prompt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: copy, client_id: "kairo-personal-studio" }),
    signal: AbortSignal.timeout(30_000),
  });
  const data = (await response.json().catch(() => ({}))) as { prompt_id?: string; error?: string | { message?: string }; node_errors?: Record<string, unknown> };
  if (!response.ok || !data.prompt_id) {
    const detail = typeof data.error === "string" ? data.error : data.error?.message;
    throw new Error(detail || `ComfyUI rejected the workflow (${response.status}). Check its API-format export and installed nodes.`);
  }
  return { promptId: data.prompt_id, workflow: copy };
}

export async function readComfyHistory(baseUrl: string, promptId: string) {
  if (!/^[\w-]+$/.test(promptId)) throw new Error("Invalid ComfyUI prompt id.");
  const response = await fetch(`${baseUrl}/history/${encodeURIComponent(promptId)}`, {
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`ComfyUI history returned ${response.status}.`);
  const history = (await response.json()) as Record<string, {
    status?: { completed?: boolean; status_str?: string; messages?: unknown };
    outputs?: Record<string, { images?: ComfyMedia[]; gifs?: ComfyMedia[]; videos?: ComfyMedia[]; video?: ComfyMedia[] }>;
  }>;
  const entry = history[promptId];
  if (!entry) return { status: "processing" as const };
  if (entry.status?.status_str === "error") {
    return { status: "failed" as const, error: JSON.stringify(entry.status.messages ?? "ComfyUI workflow failed").slice(0, 1200) };
  }
  if (!entry.status?.completed) return { status: "processing" as const };
  for (const output of Object.values(entry.outputs ?? {})) {
    const files = [output.videos, output.video, output.gifs, output.images].find((items) => items?.length);
    const file = files?.[0];
    if (file) {
      const extension = file.filename.split(".").pop()?.toLowerCase() ?? "";
      return {
        status: "completed" as const,
        output: file,
        mediaType: ["mp4", "webm", "mov", "m4v"].includes(extension) ? "video" : "image",
      };
    }
  }
  return { status: "failed" as const, error: "ComfyUI completed without a saved output. Add a SaveImage, SaveVideo, or animated-output node." };
}
