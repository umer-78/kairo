import { NextResponse, type NextRequest } from "next/server";
import { passwordEnabled, SESSION_COOKIE, validSessionValue } from "@/lib/session";

const PUBLIC_PATHS = ["/login", "/api/session", "/api/health"];

export async function proxy(request: NextRequest) {
  if (!passwordEnabled()) return NextResponse.next();
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.includes(pathname) || pathname.startsWith("/share/")) return NextResponse.next();

  // The Mac companion signs its calls with its own device token, which the route checks.
  if (pathname === "/api/mac" && request.method === "POST" && request.headers.get("authorization")) return NextResponse.next();

  // A webhook trigger carries the agent's own trigger token in its path, which the route checks.
  if (request.method === "POST" && /^\/api\/agents\/trigger\/[\w-]{20,80}$/.test(pathname)) return NextResponse.next();

  // An external scheduler may call the agent tick with the cron secret.
  const cronSecret = process.env.CRON_SECRET;
  if (pathname === "/api/agents/tick" && cronSecret && request.headers.get("authorization") === `Bearer ${cronSecret}`) return NextResponse.next();

  if (await validSessionValue(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in to Kairo first." }, { status: 401 });
  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
