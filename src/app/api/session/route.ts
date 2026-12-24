import { checkPassword, createSessionValue, passwordEnabled, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session";

export const dynamic = "force-dynamic";

const attempts = new Map<string, { count: number; until: number }>();

function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export async function POST(request: Request) {
  if (!passwordEnabled()) return Response.json({ ok: true });
  const key = clientKey(request);
  const record = attempts.get(key);
  if (record && record.count >= 5 && record.until > Date.now()) {
    return Response.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }
  const body = (await request.json().catch(() => ({}))) as { password?: unknown };
  if (!(await checkPassword(String(body.password ?? "")))) {
    const count = record && record.until > Date.now() ? record.count + 1 : 1;
    attempts.set(key, { count, until: Date.now() + 10 * 60 * 1000 });
    return Response.json({ error: "That password is not right." }, { status: 401 });
  }
  attempts.delete(key);
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return new Response(JSON.stringify({ ok: true }), {
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": `${SESSION_COOKIE}=${encodeURIComponent(await createSessionValue())}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}${secure}`,
    },
  });
}

export async function DELETE() {
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` },
  });
}
