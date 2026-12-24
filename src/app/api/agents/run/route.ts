import { runAgent } from "@/lib/agents";
import { safeError } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { agentId?: string; input?: string };
    if (!body.agentId) return Response.json({ error: "Choose an agent to run." }, { status: 400 });
    const run = await runAgent(body.agentId, "manual", body.input);
    return Response.json({ run }, { status: 201 });
  } catch (error) { return Response.json({ error: safeError(error) }, { status: 500 }); }
}
