// Optional password protection. When KAIRO_PASSWORD is set, every page and API route
// needs a signed session cookie; when it is not set, Kairo runs open for local use.
export const SESSION_COOKIE = "kairo_session";
const SESSION_DAYS = 30;
export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;

export function passwordEnabled() {
  return Boolean(process.env.KAIRO_PASSWORD);
}

async function hmac(key: string, message: string) {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return diff === 0;
}

export async function createSessionValue() {
  const expires = Date.now() + SESSION_MAX_AGE * 1000;
  return `${expires}.${await hmac(process.env.KAIRO_PASSWORD ?? "", `kairo-session:${expires}`)}`;
}

export async function validSessionValue(value: string | undefined) {
  if (!passwordEnabled()) return true;
  if (!value) return false;
  const [expires, signature] = value.split(".");
  if (!expires || !signature || Number(expires) < Date.now()) return false;
  return safeEqual(signature, await hmac(process.env.KAIRO_PASSWORD ?? "", `kairo-session:${expires}`));
}

export async function checkPassword(supplied: string) {
  const expected = process.env.KAIRO_PASSWORD ?? "";
  if (!expected) return false;
  return safeEqual(await hmac("kairo-login", supplied), await hmac("kairo-login", expected));
}

export function sessionFromRequest(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.split(/;\s*/).find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return validSessionValue(match ? decodeURIComponent(match.slice(SESSION_COOKIE.length + 1)) : undefined);
}
