import { db } from "@/db";
import { trainingDatasets, type TrainingExample } from "@/db/schema";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { name?: string; description?: string; baseModel?: string; examples?: TrainingExample[] };
    if (!body.name?.trim()) return Response.json({ error: "Name the dataset." }, { status: 400 });
    const [dataset] = await db.insert(trainingDatasets).values({
      name: body.name.trim().slice(0, 160),
      description: (body.description || "").slice(0, 2000),
      baseModel: (body.baseModel || "gpt-4.1-mini-2025-04-14").slice(0, 180),
      examples: (body.examples || []).slice(0, 500),
    }).returning();
    return Response.json({ dataset }, { status: 201 });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as { id?: string; name?: string; description?: string; baseModel?: string; examples?: TrainingExample[] };
    if (!body.id) return Response.json({ error: "A dataset id is required." }, { status: 400 });
    const [dataset] = await db.update(trainingDatasets).set({
      ...(typeof body.name === "string" ? { name: body.name.slice(0, 160) } : {}),
      ...(typeof body.description === "string" ? { description: body.description.slice(0, 2000) } : {}),
      ...(typeof body.baseModel === "string" ? { baseModel: body.baseModel.slice(0, 180) } : {}),
      ...(body.examples ? { examples: body.examples.slice(0, 500) } : {}),
      updatedAt: new Date(),
    }).where(eq(trainingDatasets.id, body.id)).returning();
    return Response.json({ dataset });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "A dataset id is required." }, { status: 400 });
    await db.delete(trainingDatasets).where(eq(trainingDatasets.id, id));
    return Response.json({ ok: true });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
