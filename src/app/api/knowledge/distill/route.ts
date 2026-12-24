import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { knowledgeDocuments } from "@/db/schema";
import { generateAnswer } from "@/lib/ai";
import { getPublicSettings } from "@/lib/store";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 150;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { documentId?: string; count?: number; instruction?: string };
    if (!body.documentId) return Response.json({ error: "Choose a knowledge document." }, { status: 400 });
    const [document] = await db.select().from(knowledgeDocuments).where(eq(knowledgeDocuments.id, body.documentId));
    if (!document) return Response.json({ error: "Document not found." }, { status: 404 });
    const settings = await getPublicSettings();
    const count = Math.min(8, Math.max(3, Math.round(body.count ?? 5)));
    const prompt = `Create ${count} diverse, high-quality supervised fine-tuning examples grounded only in the SOURCE below. Cover different tasks a software developer and marketing engineer would ask. Never invent facts absent from the source. ${body.instruction?.slice(0, 600) || "Match a clear, practical expert assistant style."}\n\nReturn ONLY a valid JSON array. Each item must have exactly "user" and "assistant" string fields. No Markdown, no code fence, no explanation.\n\nSOURCE TITLE: ${document.title}\nSOURCE:\n${document.content.slice(0, 45_000)}`;
    const result = await generateAnswer({ settings, memories: [], history: [{ role: "user", content: prompt }], mode: "think" });
    if (result.provider === "local") throw new Error("Choose an available generative provider before distilling examples.");
    const clean = result.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
    const parsed = JSON.parse(clean) as unknown;
    if (!Array.isArray(parsed)) throw new Error("The model did not return a JSON array. Review the model output by trying again.");
    const examples = parsed.slice(0, count).flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as { user?: unknown; assistant?: unknown };
      if (typeof row.user !== "string" || typeof row.assistant !== "string" || !row.user.trim() || !row.assistant.trim()) return [];
      return [{ id: randomUUID(), user: row.user.slice(0, 16_000), assistant: row.assistant.slice(0, 16_000), source: "distilled" as const }];
    });
    if (examples.length < 3) throw new Error("Fewer than three valid examples were returned. No dataset was changed.");
    return Response.json({ examples, provider: result.provider, reviewRequired: true });
  } catch (error) {
    const message = error instanceof SyntaxError ? "The model returned invalid JSON. No examples were added; try again or use a stronger provider." : safeError(error);
    return Response.json({ error: message }, { status: 500 });
  }
}
