import { retrieveKnowledge } from "@/lib/knowledge";
import { safeError } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { query?: string };
    if (!body.query?.trim()) return Response.json({ error: "Enter a retrieval test query." }, { status: 400 });
    const matches = await retrieveKnowledge(body.query, 6);
    return Response.json({ matches, method: "Local lexical retrieval over enabled knowledge chunks" });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
