import { db } from "@/db";
import { dataReports } from "@/db/schema";
import { generateAnswer } from "@/lib/ai";
import { getPublicSettings } from "@/lib/store";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 150;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { reportId?: string; question?: string };
    if (!body.reportId || !body.question?.trim()) return Response.json({ error: "Report and question are required." }, { status: 400 });
    const [report] = await db.select().from(dataReports).where(eq(dataReports.id, body.reportId));
    if (!report) return Response.json({ error: "Report not found." }, { status: 404 });
    const settings = await getPublicSettings();
    const evidence = JSON.stringify({ metrics: report.metrics, columns: report.columns, preview: report.preview.slice(0, 15) }).slice(0, 30_000);
    const answer = await generateAnswer({ settings, memories: [], knowledge: [], sources: [], history: [{ role: "user", content: `Answer this question about the dataset using only the supplied computed profile and preview rows. Distinguish what the evidence can and cannot answer, use exact available numbers, and suggest a query or chart if more computation is needed. QUESTION: ${body.question.trim().slice(0, 2000)}\n\nDATASET: ${report.name}\nEVIDENCE: ${evidence}` }], mode: "think" });
    if (answer.provider === "local") throw new Error("No generative provider is available for this question.");
    const addition = `\n\n## ${body.question.trim().slice(0, 180)}\n\n${answer.text}`;
    const [updated] = await db.update(dataReports).set({ narrative: `${report.narrative}${addition}`.slice(0, 250_000), updatedAt: new Date() }).where(eq(dataReports.id, report.id)).returning();
    return Response.json({ answer: answer.text, provider: answer.provider, report: updated });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
