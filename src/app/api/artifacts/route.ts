import { db } from "@/db";
import { artifacts } from "@/db/schema";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      content?: string;
      language?: string;
      kind?: string;
      conversationId?: string;
    };
    if (!body.title?.trim()) return Response.json({ error: "Name this artifact." }, { status: 400 });
    const [artifact] = await db
      .insert(artifacts)
      .values({
        title: body.title.trim().slice(0, 160),
        content: (body.content ?? "").slice(0, 300_000),
        language: (body.language ?? "javascript").slice(0, 40),
        kind: ["code", "document", "storyboard", "image"].includes(body.kind ?? "")
          ? body.kind
          : "code",
        conversationId: body.conversationId || null,
      })
      .returning();
    return Response.json({ artifact }, { status: 201 });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      id?: string;
      title?: string;
      content?: string;
      language?: string;
      kind?: string;
    };
    if (!body.id) return Response.json({ error: "An artifact id is required." }, { status: 400 });
    const [artifact] = await db
      .update(artifacts)
      .set({
        ...(typeof body.title === "string" ? { title: body.title.slice(0, 160) } : {}),
        ...(typeof body.content === "string" ? { content: body.content.slice(0, 300_000) } : {}),
        ...(typeof body.language === "string" ? { language: body.language.slice(0, 40) } : {}),
        ...(typeof body.kind === "string" ? { kind: body.kind } : {}),
        updatedAt: new Date(),
      })
      .where(eq(artifacts.id, body.id))
      .returning();
    return Response.json({ artifact });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "An artifact id is required." }, { status: 400 });
    await db.delete(artifacts).where(eq(artifacts.id, id));
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
