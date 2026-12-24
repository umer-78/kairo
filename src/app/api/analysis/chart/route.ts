import { db } from "@/db";
import { dataReports } from "@/db/schema";
import { computeChart, parseTabular } from "@/lib/data-analysis";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { reportId?: string; x?: string; y?: string; aggregation?: "count" | "sum" | "average" | "min" | "max" };
    if (!body.reportId || !body.x || !body.aggregation) return Response.json({ error: "Report, grouping column, and aggregation are required." }, { status: 400 });
    const [report] = await db.select().from(dataReports).where(eq(dataReports.id, body.reportId));
    if (!report) return Response.json({ error: "Report not found." }, { status: 404 });
    if (body.aggregation !== "count" && !body.y) return Response.json({ error: "Choose a numeric value column." }, { status: 400 });
    const parsed = parseTabular(report.rawData, report.sourceName);
    const chart = computeChart(parsed.rows, body.x, body.y || "", body.aggregation);
    return Response.json({ ...chart, rowCount: parsed.rows.length, aggregation: body.aggregation });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
