import { db } from "@/db";
import { agents } from "@/db/schema";
import { runAgent } from "@/lib/agents";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    if (!/^[\w-]{20,80}$/.test(token)) return Response.json({ error: "Invalid trigger token." }, { status: 400 });
    const [agent] = await db.select().from(agents).where(eq(agents.triggerToken, token));
    if (!agent) return Response.json({ error: "Trigger not found or rotated." }, { status: 404 });
    const body = (await request.json().catch(() => ({}))) as { input?: string; payload?: unknown };
    const input = (body.input ?? (body.payload ? JSON.stringify(body.payload) : agent.input)).slice(0, 20_000);
    const run = await runAgent(agent.id, "webhook", input);
    return Response.json({ accepted: true, runId: run.id, status: run.status, output: run.output.slice(0, 20_000), sources: run.sources }, { status: 201 });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
