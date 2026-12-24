import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { agents } from "@/db/schema";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { agentId?: string };
    if (!body.agentId) return Response.json({ error: "Agent id is required." }, { status: 400 });
    const [agent] = await db.update(agents).set({ triggerToken: randomBytes(18).toString("base64url"), updatedAt: new Date() }).where(eq(agents.id, body.agentId)).returning();
    if (!agent) return Response.json({ error: "Agent not found." }, { status: 404 });
    return Response.json({ agent });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
