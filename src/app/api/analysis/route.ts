import { db } from "@/db";
import { dataReports } from "@/db/schema";
import { generateAnswer } from "@/lib/ai";
import { analyzeRows, parseTabular } from "@/lib/data-analysis";
import { getPublicSettings } from "@/lib/store";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "Report id is required." }, { status: 400 });
    const [report] = await db.select().from(dataReports).where(eq(dataReports.id, id));
    if (!report) return Response.json({ error: "Report not found." }, { status: 404 });
    return Response.json({ report });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { name?: string; sourceName?: string; content?: string; explain?: boolean };
    if (!body.content?.trim()) return Response.json({ error: "Upload or paste CSV/JSON data first." }, { status: 400 });
    if (body.content.length > 5_000_000) return Response.json({ error: "Keep each analysis upload under 5 MB." }, { status: 400 });
    const parsed = parseTabular(body.content, body.sourceName || "data.csv");
    if (!parsed.rows.length || !parsed.columns.length) return Response.json({ error: "No tabular rows with named columns were found." }, { status: 400 });
    const analysis = analyzeRows(parsed.rows, parsed.columns, parsed.warnings);
    let narrative = "";
    let narrativeError = "";
    if (body.explain !== false) {
      try {
        const settings = await getPublicSettings();
        const evidence = JSON.stringify({ metrics: analysis.metrics, columns: analysis.profiles, sampleRows: parsed.rows.slice(0, 8) }).slice(0, 28_000);
        const generated = await generateAnswer({ settings, memories: [], knowledge: [], sources: [], history: [{ role: "user", content: `Analyze this dataset for a software developer and marketing engineer. Use only the computed statistics and sample rows supplied. Return: 1) concise dataset assessment, 2) strongest supported patterns with numbers, 3) data-quality risks, 4) correlations clearly labeled as non-causal, 5) three practical next analyses or actions. Do not invent trends or business outcomes. COMPUTED EVIDENCE: ${evidence}` }], mode: "think" });
        if (generated.provider === "local") throw new Error("No generative provider is available.");
        narrative = generated.text;
      } catch (error) { narrativeError = safeError(error); }
    }
    const [report] = await db.insert(dataReports).values({
      name: (body.name || body.sourceName || "Untitled analysis").slice(0, 180),
      sourceName: (body.sourceName || "data.csv").slice(0, 180),
      rawData: body.content,
      rowCount: parsed.rows.length,
      columns: analysis.profiles,
      preview: parsed.rows.slice(0, 50),
      metrics: { ...analysis.metrics, narrativeError },
      narrative,
    }).returning();
    return Response.json({ report }, { status: 201 });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "Report id is required." }, { status: 400 });
    await db.delete(dataReports).where(eq(dataReports.id, id));
    return Response.json({ ok: true });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
