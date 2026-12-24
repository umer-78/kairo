import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { conversations } from "@/db/schema";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { id?: string; enabled?: boolean };
    if (!body.id || typeof body.enabled !== "boolean") return Response.json({ error: "Conversation and share state are required." }, { status: 400 });
    const [existing] = await db.select().from(conversations).where(eq(conversations.id, body.id));
    if (!existing) return Response.json({ error: "Conversation not found." }, { status: 404 });
    const token = body.enabled ? existing.shareToken || randomBytes(24).toString("base64url") : existing.shareToken;
    const [conversation] = await db.update(conversations).set({ shareEnabled: body.enabled, shareToken: token, updatedAt: new Date() }).where(eq(conversations.id, body.id)).returning();
    return Response.json({ conversation });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
