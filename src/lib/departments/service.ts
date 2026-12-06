// Department pages: database operations. Staff and administrators edit the working copy;
// the public sees only the snapshot an administrator publishes.

import { prisma } from "@/lib/db";
import { appBaseUrl, renderEmail, sendEmail } from "@/lib/email";
import { moduleAllowed, getModuleModes } from "@/lib/modules/server";
import type { BudgetActor as Actor, BudgetRole } from "@/lib/budget/core";
import { cleanGoal, cleanMeasure, cleanMeasureValue, cleanProfile, completeness, contentHash, uniqueSlug, type Content } from "./core";
import { effective, type PositionRow } from "@/lib/personnel/core";

export class DeptError extends Error {
  constructor(message: string, public status = 400, public details: string[] = []) { super(message); }
}

export interface DeptCaps { canView: boolean; canEdit: boolean; isAdmin: boolean }

export async function loadRoles(actorId: string): Promise<Record<string, BudgetRole>> {
  const rows = await prisma.budgetDepartmentMember.findMany({ where: { staffUserId: actorId }, select: { departmentId: true, role: true } });
  return Object.fromEntries(rows.map(r => [r.departmentId, r.role as BudgetRole]));
}

export function deptCaps(actor: Actor, departmentId: string): DeptCaps {
  if (actor.kind === "admin") return { canView: true, canEdit: true, isAdmin: true };
  const role = actor.budgetRoles?.[departmentId];
  return { canView: !!role, canEdit: role === "preparer", isAdmin: false };
}

async function loadDept(actor: Actor, id: string) {
  const dept = await prisma.capitalDepartment.findFirst({ where: { id, townId: actor.townId } });
  const caps = dept ? deptCaps(actor, id) : null;
  if (!dept || !caps?.canView) throw new DeptError("Not found.", 404); // don't reveal other departments exist
  return { dept, caps };
}

async function ensureProfile(townId: string, deptId: string, name: string) {
  const found = await prisma.departmentProfile.findUnique({ where: { departmentId: deptId } });
  if (found) return found;
  const taken = new Set((await prisma.departmentProfile.findMany({ where: { townId }, select: { slug: true } })).map(p => p.slug));
  return prisma.departmentProfile.create({ data: { townId, departmentId: deptId, slug: uniqueSlug(name, taken) } });
}

const parse = (s: string): Content | null => { try { return s ? (JSON.parse(s) as Content) : null; } catch { return null; } };

/** The public staffing section: adopted positions, or the reviewer's recommended figures once the request is recommended. */
async function staffingFor(townId: string, deptId: string): Promise<Content["staffing"]> {
  const modes = await getModuleModes(townId);
  if (modes.personnel !== "on") return null; // pay by position is public only when Personnel is fully on
  const cycle = await prisma.budgetCycle.findFirst({ where: { townId }, orderBy: { fiscalYear: "desc" } });
  const sub = cycle ? await prisma.budgetSubmission.findFirst({ where: { cycleId: cycle.id, departmentId: deptId }, select: { status: true } }) : null;
  const useRec = !!cycle && sub?.status === "recommended";
  const year = useRec ? cycle!.fiscalYear : cycle?.baselineYear;
  if (!year) return null;
  const positions = await prisma.position.findMany({ where: { departmentId: deptId }, include: { years: { where: { fiscalYear: year } } }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] });
  const list = positions.filter(p => p.years[0]).map(p => {
    const y = p.years[0];
    const v = useRec ? effective({ requested: { fte: y.fte, rate: y.rate, otherPay: y.otherPay, justification: "" }, recommended: y.recFte !== null || y.recRate !== null || y.recOtherPay !== null ? { fte: y.recFte ?? y.fte, rate: y.recRate ?? y.rate, otherPay: y.recOtherPay ?? y.otherPay } : null } as PositionRow) : { fte: y.fte, rate: y.rate, otherPay: y.otherPay };
    return { title: p.title, payGroup: p.payGroup, grade: p.grade, fte: v.fte, rate: v.rate, otherPay: v.otherPay };
  }).filter(p => p.fte > 0);
  return list.length ? { fiscalYear: year, label: useRec ? `FY${year} recommended` : `FY${year} adopted`, positions: list } : null;
}

export async function buildContent(townId: string, deptId: string): Promise<Content> {
  const dept = await prisma.capitalDepartment.findFirstOrThrow({ where: { id: deptId, townId } });
  const profile = await ensureProfile(townId, deptId, dept.name);
  const [goals, measures] = await Promise.all([
    prisma.departmentGoal.findMany({ where: { departmentId: deptId }, orderBy: [{ fiscalYear: "desc" }, { sortOrder: "asc" }, { title: "asc" }] }),
    prisma.performanceMeasure.findMany({ where: { departmentId: deptId }, include: { values: { orderBy: { fiscalYear: "asc" } } }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ]);
  return {
    name: dept.name, slug: profile.slug, mission: profile.mission, services: profile.services, headName: profile.headName, headTitle: profile.headTitle,
    contactEmail: profile.contactEmail, contactPhone: profile.contactPhone, location: profile.location,
    goals: goals.map(g => ({ fiscalYear: g.fiscalYear, kind: g.kind, title: g.title, description: g.description, townGoal: g.townGoal, status: g.status })),
    measures: measures.map(m => ({ name: m.name, description: m.description, unit: m.unit, category: m.category, betterWhen: m.betterWhen, values: m.values.map(v => ({ fiscalYear: v.fiscalYear, actual: v.actual, target: v.target, note: v.note })) })),
    staffing: await staffingFor(townId, deptId),
  };
}

// ── Lists and the editor ────────────────────────────────────────────────────

export async function listDepartments(actor: Actor) {
  const depts = await prisma.capitalDepartment.findMany({
    where: { townId: actor.townId, ...(actor.kind === "admin" ? {} : { id: { in: Object.keys(actor.budgetRoles ?? {}) } }) },
    orderBy: { name: "asc" }, include: { profile: true },
  });
  const out = [];
  for (const d of depts) {
    const c = await buildContent(actor.townId, d.id);
    const profile = d.profile ?? await prisma.departmentProfile.findUniqueOrThrow({ where: { departmentId: d.id } });
    const snap = parse(profile.snapshot);
    out.push({ id: d.id, name: d.name, slug: profile.slug, isPublished: profile.isPublished, publishedAt: profile.publishedAt?.toISOString() ?? null, reviewRequested: !!profile.reviewRequestedAt, unpublished: profile.isPublished ? !snap || contentHash(snap) !== contentHash(c) : false, completeness: completeness(c), canEdit: deptCaps(actor, d.id).canEdit });
  }
  return out;
}

export async function getEditor(actor: Actor, deptId: string) {
  const { dept, caps } = await loadDept(actor, deptId);
  const profile = await ensureProfile(actor.townId, dept.id, dept.name);
  const [goals, measures, content] = await Promise.all([
    prisma.departmentGoal.findMany({ where: { departmentId: dept.id }, orderBy: [{ fiscalYear: "desc" }, { sortOrder: "asc" }, { title: "asc" }] }),
    prisma.performanceMeasure.findMany({ where: { departmentId: dept.id }, include: { values: { orderBy: { fiscalYear: "asc" } } }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    buildContent(actor.townId, dept.id),
  ]);
  const snap = parse(profile.snapshot);
  const cycle = await prisma.budgetCycle.findFirst({ where: { townId: actor.townId }, orderBy: { fiscalYear: "desc" }, select: { fiscalYear: true, baselineYear: true } });
  return {
    department: { id: dept.id, name: dept.name }, caps,
    profile: { slug: profile.slug, mission: profile.mission, services: profile.services, headName: profile.headName, headTitle: profile.headTitle, contactEmail: profile.contactEmail, contactPhone: profile.contactPhone, location: profile.location },
    goals, measures, preview: content, completeness: completeness(content),
    status: { isPublished: profile.isPublished, publishedAt: profile.publishedAt?.toISOString() ?? null, reviewRequested: !!profile.reviewRequestedAt, unpublished: profile.isPublished ? !snap || contentHash(snap) !== contentHash(content) : false },
    years: yearOptions(cycle), publicModeOn: (await getModuleModes(actor.townId)).departments === "on",
  };
}

function yearOptions(c: { fiscalYear: string; baselineYear: string } | null): string[] {
  const now = new Date(); const fy = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  const top = Math.max(fy + 1, c ? Number(c.fiscalYear) : 0);
  return Array.from({ length: 8 }, (_, i) => String(top - i));
}

// ── Edits ───────────────────────────────────────────────────────────────────

export async function mutate(actor: Actor, deptId: string, body: Record<string, unknown>) {
  const { dept, caps } = await loadDept(actor, deptId);
  if (!caps.canEdit) throw new DeptError("You have view-only access to this department page.", 403);
  const op = String(body.op ?? "");
  const owns = async (kind: "goal" | "measure", id: unknown) => {
    const found = kind === "goal" ? await prisma.departmentGoal.findFirst({ where: { id: String(id), departmentId: dept.id } }) : await prisma.performanceMeasure.findFirst({ where: { id: String(id), departmentId: dept.id } });
    if (!found) throw new DeptError("That item no longer exists. Reload the page.", 404);
  };
  const touch = () => prisma.departmentProfile.update({ where: { departmentId: dept.id }, data: { updatedBy: actor.name } });
  await ensureProfile(actor.townId, dept.id, dept.name);

  switch (op) {
    case "saveProfile": {
      const { data, errors } = cleanProfile((body.profile ?? {}) as Record<string, unknown>);
      if (errors.length) throw new DeptError("Some changes could not be saved.", 400, errors);
      await prisma.departmentProfile.update({ where: { departmentId: dept.id }, data: { ...data, updatedBy: actor.name } });
      break;
    }
    case "addGoal": case "updateGoal": {
      const r = cleanGoal((body.goal ?? {}) as Record<string, unknown>);
      if (!r.data) throw new DeptError(r.error!);
      if (op === "addGoal") { const n = await prisma.departmentGoal.count({ where: { departmentId: dept.id, fiscalYear: r.data.fiscalYear } }); await prisma.departmentGoal.create({ data: { ...r.data, departmentId: dept.id, sortOrder: n } }); }
      else { await owns("goal", body.id); await prisma.departmentGoal.update({ where: { id: String(body.id) }, data: r.data }); }
      await touch(); break;
    }
    case "deleteGoal": await owns("goal", body.id); await prisma.departmentGoal.delete({ where: { id: String(body.id) } }); await touch(); break;
    case "addMeasure": case "updateMeasure": {
      const r = cleanMeasure((body.measure ?? {}) as Record<string, unknown>);
      if (!r.data) throw new DeptError(r.error!);
      if (op === "addMeasure") { const n = await prisma.performanceMeasure.count({ where: { departmentId: dept.id } }); await prisma.performanceMeasure.create({ data: { ...r.data, departmentId: dept.id, sortOrder: n } }); }
      else { await owns("measure", body.id); await prisma.performanceMeasure.update({ where: { id: String(body.id) }, data: r.data }); }
      await touch(); break;
    }
    case "deleteMeasure": await owns("measure", body.id); await prisma.performanceMeasure.delete({ where: { id: String(body.id) } }); await touch(); break;
    case "saveValues": {
      await owns("measure", body.measureId);
      const list = Array.isArray(body.values) ? (body.values as Record<string, unknown>[]) : [];
      const cleaned = list.map(v => cleanMeasureValue(v));
      const errors = cleaned.filter(c => !c.data).map(c => c.error!);
      if (errors.length) throw new DeptError("Some values could not be saved.", 400, errors);
      const mid = String(body.measureId);
      for (const c of cleaned) {
        const d = c.data!;
        if (d.actual === null && d.target === null && !d.note) await prisma.measureValue.deleteMany({ where: { measureId: mid, fiscalYear: d.fiscalYear } });
        else await prisma.measureValue.upsert({ where: { measureId_fiscalYear: { measureId: mid, fiscalYear: d.fiscalYear } }, update: { actual: d.actual, target: d.target, note: d.note }, create: { measureId: mid, ...d } });
      }
      await touch(); break;
    }
    default: throw new DeptError("Unknown action.");
  }
  return getEditor(actor, deptId);
}

// ── Review and publishing ───────────────────────────────────────────────────

export async function publishAction(actor: Actor, deptId: string, action: string) {
  const { dept, caps } = await loadDept(actor, deptId);
  const profile = await ensureProfile(actor.townId, dept.id, dept.name);
  if (action === "request_review") {
    if (!caps.canEdit) throw new DeptError("You have view-only access to this department page.", 403);
    await prisma.departmentProfile.update({ where: { departmentId: dept.id }, data: { reviewRequestedAt: new Date() } });
    notifyReview(actor, dept.name, dept.id).catch(e => console.error("Department review notice failed:", e));
  } else if (action === "publish") {
    if (!caps.isAdmin) throw new DeptError("Only an administrator can publish a department page.", 403);
    const content = await buildContent(actor.townId, dept.id);
    await prisma.departmentProfile.update({ where: { departmentId: dept.id }, data: { isPublished: true, snapshot: JSON.stringify(content), publishedAt: new Date(), publishedBy: actor.name, reviewRequestedAt: null } });
  } else if (action === "unpublish") {
    if (!caps.isAdmin) throw new DeptError("Only an administrator can unpublish a department page.", 403);
    await prisma.departmentProfile.update({ where: { departmentId: dept.id }, data: { isPublished: false } });
  } else throw new DeptError("Unknown action.");
  void profile;
  return getEditor(actor, deptId);
}

async function notifyReview(actor: Actor, deptName: string, deptId: string) {
  const town = await prisma.town.findUnique({ where: { id: actor.townId }, select: { name: true, primaryColor: true } });
  const env = (process.env.CAPITAL_NOTIFY_EMAIL || "").split(",").map(s => s.trim()).filter(Boolean);
  const to = env.length ? env : (await prisma.adminUser.findMany({ select: { email: true } })).map(a => a.email);
  if (!to.length) return;
  const base = await appBaseUrl();
  const e = renderEmail({ townName: town?.name ?? "Your Town", color: town?.primaryColor ?? undefined, heading: `Department page ready for review: ${deptName}`, paragraphs: [`${actor.name} asked you to review the ${deptName} department page before it is published.`], button: { label: "Review the page", url: `${base}/admin/departments/${deptId}` } });
  await sendEmail({ to, subject: `Department page ready for review: ${deptName}`, html: e.html, text: e.text, kind: "department_review", townId: actor.townId });
}

// ── Public reads (published snapshots only) ─────────────────────────────────

export async function publicList(townId: string) {
  const profiles = await prisma.departmentProfile.findMany({ where: { townId, isPublished: true }, include: { department: { select: { name: true } } }, orderBy: { department: { name: "asc" } } });
  return profiles.map(p => { const s = parse(p.snapshot); return { slug: p.slug, name: p.department.name, mission: s?.mission ?? "", headName: s?.headName ?? "" }; });
}

export async function budgetSummary(townId: string, deptName: string) {
  const rows = await prisma.budgetRow.groupBy({ by: ["fiscalYear", "amountType"], where: { townId, dataCategory: "expenses", department: { equals: deptName } }, _sum: { amount: true } });
  // SQLite's equals is case-sensitive; fall back to a case-insensitive match
  let data = rows;
  if (!data.length) {
    const all = await prisma.budgetRow.groupBy({ by: ["fiscalYear", "amountType", "department"], where: { townId, dataCategory: "expenses" }, _sum: { amount: true } });
    const want = deptName.trim().toLowerCase();
    const m = new Map<string, number>();
    for (const r of all) if ((r.department ?? "").trim().toLowerCase() === want) m.set(`${r.fiscalYear}|${r.amountType}`, (m.get(`${r.fiscalYear}|${r.amountType}`) ?? 0) + (r._sum.amount ?? 0));
    data = [...m].map(([k, v]) => { const [fiscalYear, amountType] = k.split("|"); return { fiscalYear, amountType, _sum: { amount: v } }; });
  }
  const years = new Map<string, { budget: number | null; actual: number | null }>();
  for (const r of data) {
    const y = years.get(r.fiscalYear) ?? { budget: null, actual: null };
    if (r.amountType === "budget") y.budget = (y.budget ?? 0) + (r._sum.amount ?? 0);
    if (r.amountType === "actual") y.actual = (y.actual ?? 0) + (r._sum.amount ?? 0);
    years.set(r.fiscalYear, y);
  }
  return [...years].filter(([y]) => /^\d{4}$/.test(y)).sort((a, b) => a[0].localeCompare(b[0])).map(([fiscalYear, v]) => ({ fiscalYear, ...v }));
}

export async function publicPage(townId: string, slug: string) {
  const p = await prisma.departmentProfile.findFirst({ where: { townId, slug, isPublished: true }, include: { department: { select: { name: true } } } });
  const content = p ? parse(p.snapshot) : null;
  if (!p || !content) return null;
  return { content, publishedAt: p.publishedAt, budget: await budgetSummary(townId, p.department.name) };
}

export { moduleAllowed };
