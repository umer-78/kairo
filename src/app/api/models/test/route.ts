import { customCredential, customModelsUrl } from "@/lib/custom-model";
import { safeError } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { baseUrl?: string; apiKeyEnv?: string };
    if (!body.baseUrl) return Response.json({ error: "Enter the OpenAI-compatible base URL." }, { status: 400 });
    const key = customCredential(body.apiKeyEnv);
    const response = await fetch(customModelsUrl(body.baseUrl), {
      headers: { Accept: "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await response.json().catch(() => ({}))) as { data?: Array<{ id?: string }>; error?: { message?: string } | string };
    if (!response.ok) {
      const detail = typeof data.error === "string" ? data.error : data.error?.message;
      throw new Error(detail || `Model endpoint returned ${response.status}.`);
    }
    const models = (data.data ?? []).flatMap((item) => item.id ? [item.id] : []);
    return Response.json({ connected: true, models, message: models.length ? `Connected. ${models.length} models advertised.` : "Connected, but the endpoint returned an empty model catalog. Enter its model ID manually." });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
