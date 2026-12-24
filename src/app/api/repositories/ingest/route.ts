import { db } from "@/db";
import { knowledgeChunks, knowledgeDocuments, macActions, repositories } from "@/db/schema";
import { chunkKnowledge } from "@/lib/knowledge";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { repositoryId?: string };
    if (!body.repositoryId) return Response.json({ error: "Repository id is required." }, { status: 400 });
    const [repository] = await db.select().from(repositories).where(eq(repositories.id, body.repositoryId));
    if (!repository) return Response.json({ error: "Repository not found." }, { status: 404 });
    const [action] = await db.select().from(macActions).where(eq(macActions.id, repository.actionId || ""));
    if (!action || action.status !== "completed") return Response.json({ error: "The repository scan has not completed yet." }, { status: 409 });
    const content = typeof action.result?.content === "string" ? action.result.content : "";
    if (!content) return Response.json({ error: "The scan returned no readable source files." }, { status: 400 });
    const chunks = chunkKnowledge(content);
    if (!chunks.length) return Response.json({ error: "No usable repository chunks were produced." }, { status: 400 });
    const files = Array.isArray(action.result?.files) ? action.result.files as Array<{ path: string; language: string; bytes: number; truncated: boolean }> : [];
    const languages = action.result?.languages && typeof action.result.languages === "object" ? action.result.languages as Record<string, number> : {};
    const title = `Repository: ${repository.path.split("/").filter(Boolean).pop() || repository.path}`;
    const documentId = await db.transaction(async (tx) => {
      let id = repository.knowledgeDocumentId;
      if (id) {
        await tx.update(knowledgeDocuments).set({ title, content, chunkCount: chunks.length, enabled: true, updatedAt: new Date() }).where(eq(knowledgeDocuments.id, id));
        await tx.delete(knowledgeChunks).where(eq(knowledgeChunks.documentId, id));
      } else {
        const [document] = await tx.insert(knowledgeDocuments).values({ title, content, source: `repository:${repository.id}`, chunkCount: chunks.length, enabled: true }).returning();
        id = document.id;
      }
      await tx.insert(knowledgeChunks).values(chunks.map((chunk, chunkIndex) => ({ documentId: id!, chunkIndex, content: chunk })));
      return id;
    });
    const [updated] = await db.update(repositories).set({ status: "ready", knowledgeDocumentId: documentId, files, languages, lastIndexedAt: new Date(), updatedAt: new Date() }).where(eq(repositories.id, repository.id)).returning();
    return Response.json({ repository: updated, chunks: chunks.length });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
