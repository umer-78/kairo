import { getWorkspaceState } from "@/lib/store";
import { safeError } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await getWorkspaceState();
    return Response.json({
      ok: true,
      database: "connected",
      workspace: "ready",
      counts: {
        conversations: state.conversations.length,
        memories: state.memories.length,
        artifacts: state.artifacts.length,
        devices: state.devices.length,
      },
    });
  } catch (error) {
    return Response.json({ ok: false, error: safeError(error) }, { status: 500 });
  }
}
