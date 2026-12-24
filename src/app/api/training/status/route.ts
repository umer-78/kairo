import { db } from "@/db";
import { macActions, trainingJobs } from "@/db/schema";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "A training job id is required." }, { status: 400 });
    const [existing] = await db.select().from(trainingJobs).where(eq(trainingJobs.id, id));
    if (!existing) return Response.json({ error: "Training job not found." }, { status: 404 });
    if (["succeeded", "failed", "cancelled"].includes(existing.status)) return Response.json({ job: existing });

    if (existing.provider === "mlx") {
      const [action] = await db.select().from(macActions).where(eq(macActions.id, existing.remoteId || ""));
      if (!action) return Response.json({ error: "The linked Mac training action was removed." }, { status: 404 });
      const status = action.status === "completed" ? "succeeded" : action.status;
      const adapterPath = typeof existing.options.adapterPath === "string" ? existing.options.adapterPath : null;
      const [job] = await db.update(trainingJobs).set({
        status,
        resultModel: status === "succeeded" && adapterPath ? `MLX adapter: ${adapterPath}` : null,
        error: status === "failed" ? String(action.result?.error || "MLX training failed.") : null,
        options: { ...existing.options, actionResult: action.result },
        updatedAt: new Date(),
      }).where(eq(trainingJobs.id, id)).returning();
      return Response.json({ job });
    }

    if (!process.env.OPENAI_API_KEY || !existing.remoteId) throw new Error("The hosted training credential or remote job id is missing.");
    const response = await fetch(`https://api.openai.com/v1/fine_tuning/jobs/${encodeURIComponent(existing.remoteId)}`, {
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      signal: AbortSignal.timeout(20_000),
    });
    const remote = (await response.json().catch(() => ({}))) as { status?: string; fine_tuned_model?: string; error?: { message?: string } | string };
    if (!response.ok) throw new Error(typeof remote.error === "string" ? remote.error : remote.error?.message || `OpenAI training status returned ${response.status}.`);
    const status = remote.status === "succeeded" ? "succeeded" : remote.status === "failed" ? "failed" : remote.status === "cancelled" ? "cancelled" : remote.status === "running" ? "running" : "queued";
    const [job] = await db.update(trainingJobs).set({
      status,
      resultModel: remote.fine_tuned_model || null,
      error: typeof remote.error === "string" ? remote.error : remote.error?.message || null,
      updatedAt: new Date(),
    }).where(eq(trainingJobs.id, id)).returning();
    return Response.json({ job });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
