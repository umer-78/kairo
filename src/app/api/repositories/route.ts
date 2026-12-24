import { db } from "@/db";
import { devices, knowledgeDocuments, macActions, repositories } from "@/db/schema";
import { shouldPause } from "@/lib/autonomy";
import { getSettingsRecord } from "@/lib/store";
import { safeError } from "@/lib/utils";
import { and, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { deviceId?: string; path?: string; maxFiles?: number; maxDepth?: number };
    if (!body.deviceId || !body.path?.trim()) return Response.json({ error: "Choose a Mac and repository path." }, { status: 400 });
    const [device] = await db.select().from(devices).where(eq(devices.id, body.deviceId));
    if (!device) return Response.json({ error: "Connect and select a Mac first." }, { status: 404 });
    const settings = await getSettingsRecord();
    const status = shouldPause("repo_index", settings.actionThreshold) ? "pending" : "queued";
    const payload = { path: body.path.trim(), maxFiles: Math.min(250, Math.max(20, Math.round(body.maxFiles ?? 180))), maxDepth: Math.min(8, Math.max(2, Math.round(body.maxDepth ?? 6))) };
    const [action] = await db.insert(macActions).values({ deviceId: device.id, kind: "repo_index", label: `Index repository ${body.path}`, payload, status, riskScore: 40 }).returning();
    const [existing] = await db.select().from(repositories).where(and(eq(repositories.deviceId, device.id), eq(repositories.path, body.path.trim())));
    const values = { actionId: action.id, status, files: [], languages: {}, updatedAt: new Date() };
    const [repository] = existing
      ? await db.update(repositories).set(values).where(eq(repositories.id, existing.id)).returning()
      : await db.insert(repositories).values({ deviceId: device.id, path: body.path.trim(), ...values }).returning();
    return Response.json({ repository, action }, { status: 201 });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "Repository id is required." }, { status: 400 });
    const [repository] = await db.select().from(repositories).where(eq(repositories.id, id));
    if (!repository) return Response.json({ ok: true });
    await db.transaction(async (tx) => {
      if (repository.knowledgeDocumentId) await tx.delete(knowledgeDocuments).where(eq(knowledgeDocuments.id, repository.knowledgeDocumentId));
      await tx.delete(repositories).where(eq(repositories.id, id));
    });
    return Response.json({ ok: true });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
