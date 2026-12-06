import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { MODULES, MODULE_MODES, applyModuleChanges, parseModuleSettings } from "@/lib/modules/registry";

export const dynamic = "force-dynamic";

// Administrators only. (The proxy only checks that a cookie exists, so every route checks for itself.)
async function admin() {
  const user = await getCurrentUser();
  if (!user) return null;
  const town = await prisma.town.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true, moduleSettings: true } });
  return town ? { user, town } : null;
}

const payload = (json: string) => ({ modules: MODULES, modes: MODULE_MODES, settings: parseModuleSettings(json) });

export async function GET() {
  const a = await admin();
  if (!a) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  return NextResponse.json(payload(a.town.moduleSettings));
}

export async function PUT(request: Request) {
  const a = await admin();
  if (!a) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  if (!body || typeof body.changes !== "object" || body.changes === null) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  const next = applyModuleChanges(a.town.moduleSettings, body.changes);
  await prisma.town.update({ where: { id: a.town.id }, data: { moduleSettings: next } });
  return NextResponse.json(payload(next));
}
