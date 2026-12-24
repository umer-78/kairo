import { db } from "@/db";
import { repositories } from "@/db/schema";
import { generateAnswer } from "@/lib/ai";
import { retrieveKnowledge } from "@/lib/knowledge";
import { getPublicSettings } from "@/lib/store";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 150;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { repositoryId?: string; question?: string };
    if (!body.repositoryId || !body.question?.trim()) return Response.json({ error: "Repository and question are required." }, { status: 400 });
    const [repository] = await db.select().from(repositories).where(eq(repositories.id, body.repositoryId));
    if (!repository?.knowledgeDocumentId) return Response.json({ error: "Sync this repository into AI knowledge first." }, { status: 409 });
    const [settings, knowledge] = await Promise.all([getPublicSettings(), retrieveKnowledge(body.question, 6, repository.knowledgeDocumentId)]);
    const manifest = repository.files.slice(0, 80).map((file) => `${file.path} (${file.language}, ${file.bytes} bytes)`).join("\n");
    const answer = await generateAnswer({
      settings, memories: [], sources: [], knowledge, mode: "code",
      history: [{ role: "user", content: `Answer as a senior engineer analyzing this repository. Use only retrieved source chunks and the file manifest. Cite exact file paths for code claims, distinguish evidence from inference, and say when the bounded index is insufficient. Do not claim you ran the project. Repository: ${repository.path}\n\nQUESTION: ${body.question.trim().slice(0, 3000)}\n\nFILE MANIFEST (partial):\n${manifest}` }],
    });
    if (answer.provider === "local") throw new Error("No generative provider is available for repository questions.");
    const [updated] = await db.update(repositories).set({ summary: answer.text, updatedAt: new Date() }).where(eq(repositories.id, repository.id)).returning();
    return Response.json({ answer: answer.text, provider: answer.provider, model: answer.model, repository: updated, matches: knowledge.map((item) => ({ title: item.title, score: item.score, excerpt: item.content.slice(0, 500) })) });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
