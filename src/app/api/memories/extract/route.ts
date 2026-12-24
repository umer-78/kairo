import { db } from "@/db";
import { messages } from "@/db/schema";
import { generateAnswer } from "@/lib/ai";
import { getPublicSettings } from "@/lib/store";
import { safeError } from "@/lib/utils";
import { and, asc, eq, lte } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 150;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { conversationId?: string; messageId?: string };
    if (!body.conversationId || !body.messageId) return Response.json({ error: "Conversation and message are required." }, { status: 400 });
    const [anchor] = await db.select().from(messages).where(and(eq(messages.id, body.messageId), eq(messages.conversationId, body.conversationId)));
    if (!anchor) return Response.json({ error: "Message not found." }, { status: 404 });
    const history = await db.select().from(messages).where(and(eq(messages.conversationId, body.conversationId), lte(messages.createdAt, anchor.createdAt))).orderBy(asc(messages.createdAt)).limit(30);
    const settings = await getPublicSettings();
    const transcript = history.map((message) => `${message.role.toUpperCase()}: ${message.content}`).join("\n\n").slice(-28_000);
    const result = await generateAnswer({ settings, memories: [], knowledge: [], sources: [], history: [{ role: "user", content: `Extract only durable, useful personal context about the user from this conversation. Return ONLY a JSON array with up to 5 objects: {"category":"preference|profile|project|goal|boundary","title":"short specific title","content":"accurate self-contained memory","reason":"why this will improve future work"}. Include only facts or preferences explicitly supported by the user's messages. Exclude assistant-invented facts, transient tasks, dates, one-off code, secrets, credentials, and generic instructions already obvious from the conversation. If nothing durable is explicit, return [].\n\nTRANSCRIPT:\n${transcript}` }], mode: "think" });
    if (result.provider === "local") throw new Error("Choose a generative provider before extracting memories.");
    const clean = result.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
    const parsed = JSON.parse(clean) as unknown;
    if (!Array.isArray(parsed)) throw new Error("The model did not return a candidate list.");
    const candidates = parsed.slice(0, 5).flatMap((item, index) => {
      if (!item || typeof item !== "object") return [];
      const row = item as { category?: string; title?: string; content?: string; reason?: string };
      if (!row.title || !row.content) return [];
      return [{ id: `candidate-${index}-${Date.now()}`, category: ["preference", "profile", "project", "goal", "boundary"].includes(row.category || "") ? row.category! : "project", title: row.title.slice(0, 140), content: row.content.slice(0, 3000), reason: (row.reason || "Explicitly supported by this conversation.").slice(0, 500), selected: true }];
    });
    return Response.json({ candidates, provider: result.provider, reviewRequired: true });
  } catch (error) {
    const message = error instanceof SyntaxError ? "The model returned invalid JSON. No memories were changed." : safeError(error);
    return Response.json({ error: message }, { status: 500 });
  }
}
