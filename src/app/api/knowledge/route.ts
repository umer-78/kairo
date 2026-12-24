import { db } from "@/db";
import { knowledgeChunks, knowledgeDocuments } from "@/db/schema";
import { chunkKnowledge } from "@/lib/knowledge";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "A document id is required." }, { status: 400 });
    const [document] = await db.select().from(knowledgeDocuments).where(eq(knowledgeDocuments.id, id));
    if (!document) return Response.json({ error: "Document not found." }, { status: 404 });
    return Response.json({ document });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { title?: string; content?: string; source?: string };
    if (!body.title?.trim() || !body.content?.trim()) return Response.json({ error: "A title and useful content are required." }, { status: 400 });
    const chunks = chunkKnowledge(body.content);
    if (!chunks.length) return Response.json({ error: "No readable text was found." }, { status: 400 });
    const document = await db.transaction(async (tx) => {
      const [created] = await tx.insert(knowledgeDocuments).values({ title: body.title!.trim().slice(0, 180), content: body.content!.slice(0, 300_000), source: (body.source || "manual").slice(0, 60), chunkCount: chunks.length }).returning();
      await tx.insert(knowledgeChunks).values(chunks.map((content, chunkIndex) => ({ documentId: created.id, chunkIndex, content })));
      return created;
    });
    return Response.json({ document }, { status: 201 });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as { id?: string; enabled?: boolean };
    if (!body.id || typeof body.enabled !== "boolean") return Response.json({ error: "Document and enabled state are required." }, { status: 400 });
    const [document] = await db.update(knowledgeDocuments).set({ enabled: body.enabled, updatedAt: new Date() }).where(eq(knowledgeDocuments.id, body.id)).returning();
    return Response.json({ document });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "A document id is required." }, { status: 400 });
    await db.delete(knowledgeDocuments).where(eq(knowledgeDocuments.id, id));
    return Response.json({ ok: true });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
