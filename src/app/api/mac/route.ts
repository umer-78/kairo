import { randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { devices, macActions, settings } from "@/db/schema";
import { getSettingsRecord } from "@/lib/store";
import { riskForKind, shouldPause } from "@/lib/autonomy";
import { safeError } from "@/lib/utils";
import { sessionFromRequest } from "@/lib/session";
import { and, desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

async function authorized(request: Request) {
  const record = await getSettingsRecord();
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!record.connectorToken || !supplied) return false;
  const expected = Buffer.from(record.connectorToken);
  const received = Buffer.from(supplied);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

async function listState() {
  const [deviceRows, actionRows] = await Promise.all([
    db.select().from(devices).orderBy(desc(devices.lastSeenAt)),
    db.select().from(macActions).orderBy(desc(macActions.createdAt)).limit(60),
  ]);
  return { devices: deviceRows, actions: actionRows };
}

export async function GET() {
  try {
    return Response.json(await listState());
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const operation = String(body.operation ?? "");

    if (["register", "heartbeat", "poll", "complete"].includes(operation)) {
      if (!(await authorized(request))) {
        return Response.json({ error: "Invalid or missing companion token." }, { status: 401 });
      }
    } else if (!(await sessionFromRequest(request))) {
      return Response.json({ error: "Sign in to Kairo first." }, { status: 401 });
    }

    if (operation === "token") {
      const existing = await getSettingsRecord();
      if (existing.connectorToken && body.rotate !== true) return Response.json({ token: existing.connectorToken });
      const token = randomBytes(24).toString("base64url");
      await db.update(settings).set({ connectorToken: token }).where(eq(settings.id, "personal"));
      return Response.json({ token });
    }

    if (operation === "register") {
      const name = String(body.name ?? "My Mac").slice(0, 100);
      const roots = Array.isArray(body.roots)
        ? body.roots.filter((root): root is string => typeof root === "string").slice(0, 8)
        : [];
      if (!roots.length) return Response.json({ error: "Share at least one folder with --root." }, { status: 400 });
      const [device] = await db.insert(devices).values({
        name,
        hostname: String(body.hostname ?? "").slice(0, 160),
        platform: String(body.platform ?? process.platform).slice(0, 40),
        roots,
      }).returning();
      return Response.json({ device }, { status: 201 });
    }

    const deviceId = typeof body.deviceId === "string" ? body.deviceId : "";
    if (operation === "heartbeat") {
      const [device] = await db.update(devices).set({
        lastSeenAt: new Date(),
        ...(typeof body.hostname === "string" ? { hostname: body.hostname.slice(0, 160) } : {}),
      }).where(eq(devices.id, deviceId)).returning();
      if (!device) return Response.json({ error: "Device not found; register again." }, { status: 404 });
      return Response.json({ ok: true });
    }

    if (operation === "poll") {
      const [device] = await db.update(devices).set({ lastSeenAt: new Date() }).where(eq(devices.id, deviceId)).returning();
      if (!device) return Response.json({ error: "Device not found; register again." }, { status: 404 });
      const queued = await db.update(macActions).set({ status: "running", updatedAt: new Date() })
        .where(and(eq(macActions.deviceId, deviceId), eq(macActions.status, "queued"))).returning();
      return Response.json({ actions: queued });
    }

    if (operation === "complete") {
      const id = String(body.id ?? "");
      const status = body.status === "completed" ? "completed" : "failed";
      const result = body.result && typeof body.result === "object"
        ? body.result as Record<string, unknown>
        : { message: "No result supplied." };
      const [action] = await db.update(macActions).set({ status, result, updatedAt: new Date() })
        .where(and(eq(macActions.id, id), eq(macActions.deviceId, deviceId))).returning();
      if (!action) return Response.json({ error: "Action not found." }, { status: 404 });
      return Response.json({ action });
    }

    if (operation === "create") {
      const kind = String(body.kind ?? "");
      if (!["list", "read", "write", "run", "notify", "train", "fuse", "repo_index"].includes(kind))
        return Response.json({ error: "Unsupported Mac action." }, { status: 400 });
      const [device] = await db.select().from(devices).where(eq(devices.id, deviceId));
      if (!device) return Response.json({ error: "Choose a connected Mac." }, { status: 404 });
      const record = await getSettingsRecord();
      const riskScore = riskForKind(kind);
      const status = shouldPause(kind, record.actionThreshold) ? "pending" : "queued";
      const payload = body.payload && typeof body.payload === "object"
        ? JSON.parse(JSON.stringify(body.payload).slice(0, 100_000)) as Record<string, unknown>
        : {};
      const [action] = await db.insert(macActions).values({
        deviceId,
        kind,
        label: String(body.label ?? `${kind} on ${device.name}`).slice(0, 180),
        payload,
        status,
        riskScore,
      }).returning();
      return Response.json({ action }, { status: 201 });
    }

    if (operation === "approve") {
      const [action] = await db.update(macActions).set({ status: "queued", updatedAt: new Date() })
        .where(and(eq(macActions.id, String(body.id ?? "")), eq(macActions.status, "pending"))).returning();
      if (!action) return Response.json({ error: "This action is no longer awaiting approval." }, { status: 409 });
      return Response.json({ action });
    }

    if (operation === "cancel") {
      const [action] = await db.update(macActions).set({ status: "cancelled", updatedAt: new Date() })
        .where(eq(macActions.id, String(body.id ?? ""))).returning();
      return Response.json({ action });
    }

    if (operation === "remove") {
      await db.delete(devices).where(eq(devices.id, deviceId));
      return Response.json({ ok: true });
    }

    return Response.json({ error: "Unknown Mac operation." }, { status: 400 });
  } catch (error) {
    return Response.json({ error: safeError(error) }, { status: 500 });
  }
}
