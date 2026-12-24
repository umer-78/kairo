import { db } from "@/db";
import { settings } from "@/db/schema";
import { getWorkspaceState } from "@/lib/store";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getWorkspaceState());
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const allowedProviders = ["auto", "openai", "anthropic", "gemini", "ollama", "pollinations", "custom", "local"];
    const provider = typeof body.provider === "string" ? body.provider : undefined;
    if (provider && !allowedProviders.includes(provider)) {
      return Response.json({ error: "Choose a supported model provider." }, { status: 400 });
    }
    const values = {
      ...(typeof body.displayName === "string"
        ? { displayName: body.displayName.slice(0, 100) }
        : {}),
      ...(typeof body.role === "string" ? { role: body.role.slice(0, 160) } : {}),
      ...(typeof body.instructions === "string"
        ? { instructions: body.instructions.slice(0, 5000) }
        : {}),
      ...(typeof body.humanIndex === "number"
        ? { humanIndex: Math.round(Math.min(100, Math.max(0, body.humanIndex))) }
        : {}),
      ...(provider ? { provider } : {}),
      ...(typeof body.model === "string" ? { model: body.model.slice(0, 160) } : {}),
      ...(body.responseLength === "short" ||
      body.responseLength === "balanced" ||
      body.responseLength === "deep"
        ? { responseLength: body.responseLength }
        : {}),
      ...(typeof body.webEnabled === "boolean" ? { webEnabled: body.webEnabled } : {}),
      ...(typeof body.actionThreshold === "number"
        ? { actionThreshold: Math.round(Math.min(100, Math.max(0, body.actionThreshold))) }
        : {}),
      ...(typeof body.customBaseUrl === "string" ? { customBaseUrl: body.customBaseUrl.slice(0, 500) } : {}),
      ...(typeof body.customApiKeyEnv === "string" && /^[A-Z_][A-Z0-9_]*$/.test(body.customApiKeyEnv)
        ? { customApiKeyEnv: body.customApiKeyEnv }
        : {}),
      updatedAt: new Date(),
    };
    await db.update(settings).set(values).where(eq(settings.id, "personal"));
    return Response.json(await getWorkspaceState());
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
