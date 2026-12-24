import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { safeError } from "@/lib/utils";
import { and, asc, eq, lte } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { conversationId?: string; messageId?: string };
    if (!body.conversationId || !body.messageId) return Response.json({ error: "Conversation and branch point are required." }, { status: 400 });
    const [source] = await db.select().from(conversations).where(eq(conversations.id, body.conversationId));
    if (!source) return Response.json({ error: "Conversation not found." }, { status: 404 });
    const [anchor] = await db.select().from(messages).where(and(eq(messages.id, body.messageId), eq(messages.conversationId, body.conversationId)));
    if (!anchor) return Response.json({ error: "Branch point not found." }, { status: 404 });
    const history = await db.select().from(messages).where(and(eq(messages.conversationId, source.id), lte(messages.createdAt, anchor.createdAt))).orderBy(asc(messages.createdAt));
    const branched = await db.transaction(async (tx) => {
      const [conversation] = await tx.insert(conversations).values({ title: `${source.title.replace(/\s*\/ branch.*$/i, "")} / branch`, parentId: source.id, mode: source.mode }).returning();
      if (history.length) await tx.insert(messages).values(history.map((message) => ({ conversationId: conversation.id, role: message.role, content: message.content, mode: message.mode, provider: message.provider, sources: message.sources, knowledge: message.knowledge, attachments: message.attachments, createdAt: message.createdAt })));
      return conversation;
    });
    const copied = await db.select().from(messages).where(eq(messages.conversationId, branched.id)).orderBy(asc(messages.createdAt));
    return Response.json({ conversation: branched, messages: copied }, { status: 201 });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
