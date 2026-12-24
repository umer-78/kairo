import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { safeError, titleFromPrompt } from "@/lib/utils";
import { asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "A conversation id is required." }, { status: 400 });
    const [conversation] = await db.select().from(conversations).where(eq(conversations.id, id));
    if (!conversation) return Response.json({ error: "Conversation not found." }, { status: 404 });
    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(asc(messages.createdAt));
    return Response.json({ conversation, messages: rows });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { title?: string; mode?: string };
    const [conversation] = await db
      .insert(conversations)
      .values({
        title: titleFromPrompt(body.title ?? ""),
        mode: ["think", "code", "research", "create"].includes(body.mode ?? "")
          ? body.mode
          : "think",
      })
      .returning();
    return Response.json({ conversation, messages: [] }, { status: 201 });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as { id?: string; title?: string; mode?: string; pinned?: boolean };
    if (!body.id) return Response.json({ error: "A conversation id is required." }, { status: 400 });
    const [conversation] = await db
      .update(conversations)
      .set({
        ...(typeof body.title === "string" ? { title: titleFromPrompt(body.title) } : {}),
        ...(body.mode ? { mode: body.mode } : {}),
        ...(typeof body.pinned === "boolean" ? { pinned: body.pinned } : {}),
        updatedAt: new Date(),
      })
      .where(eq(conversations.id, body.id))
      .returning();
    return Response.json({ conversation });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "A conversation id is required." }, { status: 400 });
    await db.delete(conversations).where(eq(conversations.id, id));
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
