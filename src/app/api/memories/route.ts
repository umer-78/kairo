import { db } from "@/db";
import { memories } from "@/db/schema";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { title?: string; content?: string; category?: string };
    if (!body.title?.trim() || !body.content?.trim())
      return Response.json({ error: "A memory needs a title and details." }, { status: 400 });
    const [memory] = await db
      .insert(memories)
      .values({
        title: body.title.trim().slice(0, 140),
        content: body.content.trim().slice(0, 3000),
        category: ["preference", "profile", "project", "goal", "boundary"].includes(
          body.category ?? "",
        )
          ? body.category
          : "preference",
      })
      .returning();
    return Response.json({ memory }, { status: 201 });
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
      category?: string;
      enabled?: boolean;
    };
    if (!body.id) return Response.json({ error: "A memory id is required." }, { status: 400 });
    const [memory] = await db
      .update(memories)
      .set({
        ...(typeof body.title === "string" ? { title: body.title.slice(0, 140) } : {}),
        ...(typeof body.content === "string" ? { content: body.content.slice(0, 3000) } : {}),
        ...(typeof body.category === "string" ? { category: body.category } : {}),
        ...(typeof body.enabled === "boolean" ? { enabled: body.enabled } : {}),
        updatedAt: new Date(),
      })
      .where(eq(memories.id, body.id))
      .returning();
    return Response.json({ memory });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "A memory id is required." }, { status: 400 });
    await db.delete(memories).where(eq(memories.id, id));
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
