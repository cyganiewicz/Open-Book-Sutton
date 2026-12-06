// Server-side enforcement of the feature switches. Every page and API of a switchable module calls these,
// so hiding a menu link is never the only protection.

import { notFound } from "next/navigation";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canAccessMode, parseModuleSettings, type ModuleMode } from "./registry";

export async function getModuleModes(townId?: string): Promise<Record<string, ModuleMode>> {
  const town = townId
    ? await prisma.town.findUnique({ where: { id: townId }, select: { moduleSettings: true } })
    : await prisma.town.findFirst({ orderBy: { createdAt: "asc" }, select: { moduleSettings: true } });
  return parseModuleSettings(town?.moduleSettings);
}

/** True when the current visitor may use the module. */
export async function moduleAllowed(key: string, townId?: string): Promise<boolean> {
  const modes = await getModuleModes(townId);
  const mode = modes[key];
  if (!mode) return false; // an unregistered module is never reachable
  if (mode === "on") return true;
  if (mode === "off") return false;
  return !!(await getCurrentUser());
}

/** For pages and layouts: shows the normal "page not found" screen when the module is not available. */
export async function gatePage(key: string, townId?: string): Promise<void> {
  if (!(await moduleAllowed(key, townId))) notFound();
}

/** For API routes: returns a 404 response when the module is not available, otherwise null. */
export async function gateApi(key: string, townId?: string): Promise<NextResponse | null> {
  return (await moduleAllowed(key, townId)) ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}

export { canAccessMode };
