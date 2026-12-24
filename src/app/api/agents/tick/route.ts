import { db } from "@/db";
import { agents } from "@/db/schema";
import { runAgent } from "@/lib/agents";
import { safeError } from "@/lib/utils";
import { and, asc, eq, gt, lte } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

export async function POST(request: Request) {
  try {
    if (process.env.CRON_SECRET && request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
      return Response.json({ error: "A valid cron bearer token is required." }, { status: 401 });
    }
    const now = new Date();
    const due = await db.select().from(agents).where(and(eq(agents.enabled, true), gt(agents.scheduleMinutes, 0), lte(agents.nextRunAt, now))).orderBy(asc(agents.nextRunAt)).limit(1);
    if (!due.length) return Response.json({ ran: [], message: "No agents are due." });
    // Advance the schedule before execution to prevent overlapping cron workers.
    await db.update(agents).set({ nextRunAt: new Date(now.getTime() + due[0].scheduleMinutes * 60_000), updatedAt: now }).where(eq(agents.id, due[0].id));
    try {
      const run = await runAgent(due[0].id, "schedule");
      return Response.json({ ran: [{ agentId: due[0].id, runId: run.id, status: run.status }] });
    } catch (error) {
      return Response.json({ ran: [{ agentId: due[0].id, status: "failed", error: safeError(error) }] }, { status: 200 });
    }
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
