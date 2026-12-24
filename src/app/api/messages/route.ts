import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** Persists user/tool messages for client-orchestrated media runs. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      conversationId?: string;
      role?: "user" | "assistant";
      content?: string;
      mode?: string;
      provider?: string;
    };
    if (!body.conversationId || !body.content?.trim() || !["user", "assistant"].includes(body.role ?? "")) {
      return Response.json({ error: "A conversation, role, and message are required." }, { status: 400 });
    }
    const [conversation] = await db.select().from(conversations).where(eq(conversations.id, body.conversationId));
    if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
    const [message] = await db.insert(messages).values({
      conversationId: body.conversationId,
      role: body.role!,
      content: body.content.slice(0, 300_000),
      mode: body.mode || conversation.mode,
      provider: body.provider || null,
      sources: [],
    }).returning();
    await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, body.conversationId));
    return Response.json({ message }, { status: 201 });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
