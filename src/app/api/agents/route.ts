import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { agents, type AgentStep } from "@/db/schema";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
const schedules = [0, 15, 30, 60, 360, 720, 1440, 10080];
function values(body: { name?: string; description?: string; category?: string; input?: string; steps?: AgentStep[]; enabled?: boolean; scheduleMinutes?: number }) {
  if (!body.name?.trim()) throw new Error("Agent name is required.");
  if (!body.steps?.length || body.steps.length > 10) throw new Error("Add between one and ten steps.");
  for (const step of body.steps) {
    if (!["research", "reason", "artifact", "image", "webhook", "mac_notify"].includes(step.type)) throw new Error("Unsupported agent step.");
    if (step.type === "mac_notify" && !step.config.deviceId) throw new Error("Mac notification steps need a target device.");
    if (!step.name?.trim()) throw new Error("Every step needs a name.");
    if (step.type === "webhook" && !(step.config.url || step.prompt)) throw new Error("Webhook steps need a URL.");
  }
  const scheduleMinutes = schedules.includes(body.scheduleMinutes ?? 0) ? body.scheduleMinutes! : 0;
  const enabled = Boolean(body.enabled) && scheduleMinutes > 0;
  return {
    name: body.name.trim().slice(0, 160),
    description: (body.description || "").slice(0, 2000),
    category: (body.category || "custom").slice(0, 60),
    input: (body.input || "").slice(0, 20_000),
    steps: body.steps.slice(0, 10),
    enabled,
    scheduleMinutes,
    nextRunAt: enabled ? new Date(Date.now() + scheduleMinutes * 60_000) : null,
  };
}

export async function POST(request: Request) {
  try { const body = await request.json(); const [agent] = await db.insert(agents).values({ ...values(body), triggerToken: randomBytes(18).toString("base64url") }).returning(); return Response.json({ agent }, { status: 201 }); }
  catch (error) { return Response.json({ error: safeError(error) }, { status: 400 }); }
}
export async function PATCH(request: Request) {
  try {
    const body = await request.json(); if (!body.id) return Response.json({ error: "Agent id is required." }, { status: 400 });
    const [agent] = await db.update(agents).set({ ...values(body), updatedAt: new Date() }).where(eq(agents.id, body.id)).returning();
    return Response.json({ agent });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 400 }); }
}
export async function DELETE(request: Request) {
  try { const id = new URL(request.url).searchParams.get("id"); if (!id) return Response.json({ error: "Agent id is required." }, { status: 400 }); await db.delete(agents).where(eq(agents.id, id)); return Response.json({ ok: true }); }
  catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
