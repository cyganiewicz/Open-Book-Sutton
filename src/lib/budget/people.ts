// Who may work on each department's budget request.

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { appBaseUrl, sendInviteEmail } from "@/lib/email";
import { BudgetError } from "./service";
import { inBackground, notifyAssigned } from "./notify";
import { isBudgetRole, type BudgetActor, type BudgetRole } from "./core";

const requireAdmin = (a: BudgetActor) => { if (a.kind !== "admin") throw new BudgetError("Administrators only.", 403); };
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export interface Presets { budget?: { departmentId: string; role: BudgetRole }[] }
export function parsePresets(json: string | null | undefined): Presets {
  try { const p = json ? JSON.parse(json) : {}; return p && typeof p === "object" ? (p as Presets) : {}; } catch { return {}; }
}

export async function listPeople(actor: BudgetActor) {
  requireAdmin(actor);
  const [departments, users, invites] = await Promise.all([
    prisma.capitalDepartment.findMany({ where: { townId: actor.townId }, orderBy: { name: "asc" }, select: { id: true, name: true, budgetMembers: { select: { role: true, staffUser: { select: { id: true, name: true, email: true } } } }, _count: { select: { budgetSubmissions: true } } } }),
    prisma.staffUser.findMany({ where: { townId: actor.townId }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true } }),
    prisma.staffInvite.findMany({ where: { townId: actor.townId, used: false }, select: { email: true, presets: true } }),
  ]);
  const pending = invites.flatMap(i => (parsePresets(i.presets).budget ?? []).map(b => ({ email: i.email, departmentId: b.departmentId, role: b.role })));
  return {
    departments: departments.filter(d => d._count.budgetSubmissions > 0 || d.budgetMembers.length > 0).map(d => ({
      id: d.id, name: d.name,
      members: d.budgetMembers.map(m => ({ staffUserId: m.staffUser.id, name: m.staffUser.name, email: m.staffUser.email, role: m.role })).sort((a, b) => a.name.localeCompare(b.name)),
      pending: pending.filter(p => p.departmentId === d.id).map(p => ({ email: p.email, role: p.role })),
    })),
    users,
  };
}

export async function assign(actor: BudgetActor, input: { departmentId: unknown; role: unknown; staffUserId?: unknown; email?: unknown }, request?: Request) {
  requireAdmin(actor);
  const departmentId = String(input.departmentId ?? "");
  const role: BudgetRole = isBudgetRole(input.role) ? input.role : "preparer";
  const dept = await prisma.capitalDepartment.findFirst({ where: { id: departmentId, townId: actor.townId } });
  if (!dept) throw new BudgetError("Department not found.", 404);

  let userId = typeof input.staffUserId === "string" && input.staffUserId ? input.staffUserId : null;
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!userId) {
    if (!EMAIL.test(email)) throw new BudgetError("Choose a person, or enter their email address.");
    const existing = await prisma.staffUser.findFirst({ where: { townId: actor.townId, email } });
    if (existing) userId = existing.id;
    else return invite(actor, email, dept.id, dept.name, role, request);
  }
  const user = await prisma.staffUser.findFirst({ where: { id: userId, townId: actor.townId } });
  if (!user) throw new BudgetError("That person isn't a staff user yet.", 404);
  const before = await prisma.budgetDepartmentMember.findUnique({ where: { departmentId_staffUserId: { departmentId, staffUserId: userId } } });
  await prisma.budgetDepartmentMember.upsert({ where: { departmentId_staffUserId: { departmentId, staffUserId: userId } }, update: { role }, create: { departmentId, staffUserId: userId, role } });
  if (!before || before.role !== role) inBackground(notifyAssigned(userId, departmentId, role, await appBaseUrl(request)));
  return { assigned: true, invited: false, name: user.name };
}

async function invite(actor: BudgetActor, email: string, departmentId: string, deptName: string, role: BudgetRole, request?: Request) {
  const town = await prisma.town.findUnique({ where: { id: actor.townId } });
  if (!town) throw new BudgetError("No town configured.", 404);
  const allowed = (town.allowedDomains || "").split(",").map(d => d.trim().toLowerCase()).filter(Boolean);
  if (allowed.length && !allowed.includes(email.split("@")[1] ?? "")) throw new BudgetError(`Only these email domains are allowed: ${allowed.map(d => "@" + d).join(", ")}`);
  let inv = await prisma.staffInvite.findFirst({ where: { townId: town.id, email, used: false } });
  const presets = parsePresets(inv?.presets);
  const list = (presets.budget ?? []).filter(b => b.departmentId !== departmentId);
  list.push({ departmentId, role });
  const json = JSON.stringify({ ...presets, budget: list });
  inv = inv ? await prisma.staffInvite.update({ where: { id: inv.id }, data: { presets: json } }) : await prisma.staffInvite.create({ data: { townId: town.id, email, token: randomUUID(), presets: json } });
  const joinUrl = `${await appBaseUrl(request)}/staff/join?token=${inv.token}`;
  const sent = await sendInviteEmail({ to: email, joinUrl, townId: town.id, invitedBy: actor.name });
  return { assigned: false, invited: true, emailSent: sent.ok, emailError: sent.ok ? null : (sent.error ?? "The email could not be sent."), joinUrl: sent.ok ? null : joinUrl, department: deptName };
}

export async function unassign(actor: BudgetActor, departmentId: string, staffUserId: string) {
  requireAdmin(actor);
  const dept = await prisma.capitalDepartment.findFirst({ where: { id: departmentId, townId: actor.townId }, select: { id: true } });
  if (!dept) throw new BudgetError("Department not found.", 404);
  await prisma.budgetDepartmentMember.deleteMany({ where: { departmentId, staffUserId } });
}

/** One click: everyone who is a capital department head becomes a budget Preparer for that department. Never changes existing budget roles. */
export async function copyFromCapital(actor: BudgetActor) {
  requireAdmin(actor);
  const members = await prisma.capitalDepartmentMember.findMany({ where: { department: { townId: actor.townId } }, select: { departmentId: true, staffUserId: true } });
  const have = new Set((await prisma.budgetDepartmentMember.findMany({ where: { department: { townId: actor.townId } }, select: { departmentId: true, staffUserId: true } })).map(m => `${m.departmentId}:${m.staffUserId}`));
  const fresh = members.filter(m => !have.has(`${m.departmentId}:${m.staffUserId}`));
  if (fresh.length) await prisma.budgetDepartmentMember.createMany({ data: fresh.map(m => ({ departmentId: m.departmentId, staffUserId: m.staffUserId, role: "preparer" })) });
  return { added: fresh.length };
}

/** Called when someone accepts an invitation: apply any assignments the invitation carried. */
export async function applyInvitePresets(staffUserId: string, townId: string, presetsJson: string) {
  const list = parsePresets(presetsJson).budget ?? [];
  if (!list.length) return;
  const depts = new Set((await prisma.capitalDepartment.findMany({ where: { townId, id: { in: list.map(b => b.departmentId) } }, select: { id: true } })).map(d => d.id));
  for (const b of list) {
    if (!depts.has(b.departmentId) || !isBudgetRole(b.role)) continue;
    await prisma.budgetDepartmentMember.upsert({ where: { departmentId_staffUserId: { departmentId: b.departmentId, staffUserId } }, update: { role: b.role }, create: { departmentId: b.departmentId, staffUserId, role: b.role } });
  }
}
