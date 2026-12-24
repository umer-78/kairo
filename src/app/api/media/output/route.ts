import { db } from "@/db";
import { mediaJobs } from "@/db/schema";
import type { ComfyMedia } from "@/lib/comfyui";
import { safeError } from "@/lib/utils";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "A media job id is required." }, { status: 400 });
    const [job] = await db.select().from(mediaJobs).where(eq(mediaJobs.id, id));
    if (!job) return Response.json({ error: "Media job not found." }, { status: 404 });

    let url = "";
    const headers: Record<string, string> = {};
    if (job.provider === "comfyui") {
      const output = job.options.output as ComfyMedia | undefined;
      const baseUrl = typeof job.options.baseUrl === "string" ? job.options.baseUrl : "";
      if (!output || !baseUrl) return Response.json({ error: "ComfyUI has not produced an output yet." }, { status: 409 });
      const params = new URLSearchParams({ filename: output.filename, subfolder: output.subfolder ?? "", type: output.type ?? "output" });
      url = `${baseUrl}/view?${params}`;
    } else if (job.provider === "pollinations") {
      if (typeof job.options.requestUrl !== "string") return Response.json({ error: "No provider output is available." }, { status: 404 });
      url = job.options.requestUrl;
      headers.Accept = "video/mp4,application/octet-stream";
      if (process.env.POLLINATIONS_API_KEY) headers.Authorization = `Bearer ${process.env.POLLINATIONS_API_KEY}`;
    } else {
      return Response.json({ error: "This media provider does not use the output proxy." }, { status: 400 });
    }

    const upstream = await fetch(url, { headers, signal: AbortSignal.timeout(280_000) });
    if (!upstream.ok || !upstream.body) return Response.json({ error: `Output provider returned ${upstream.status}.` }, { status: 502 });
    return new Response(upstream.body, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
        "Content-Disposition": `inline; filename="kairo-${job.kind}-${job.id}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
