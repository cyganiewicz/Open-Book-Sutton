// Budget development: database operations. Every function takes the Actor and checks permissions
// through core.ts, so API routes stay thin.

import { prisma } from "@/lib/db";
import { inBackground, notifyDecision, notifySubmitted, sendBudgetCallout } from "./notify";
import { appBaseUrl } from "@/lib/email";
import { moduleAllowed } from "@/lib/modules/server";
import {
  buildSeedGroups, capabilitiesFor, makeDeptCode, missingJustifications, planLineEdits, totals, cycleOpenNow,
  type BudgetActor as Actor, type BudgetCaps, type ExistingLine, type LineEdit,
} from "./core";

export class BudgetError extends Error {
  constructor(message: string, public status = 400, public details: string[] = []) { super(message); }
}

const requireAdmin = (a: Actor) => { if (a.kind !== "admin") throw new BudgetError("Administrators only.", 403); };
const asLine = (l: { id: string; accountNumber: string; description: string; baselineAmount: number; requestedAmount: number; recommendedAmount: number | null; justification: string; isNew: boolean }): ExistingLine => l;

async function currentCycle(townId: string, cycleId?: string) {
  if (cycleId) return prisma.budgetCycle.findFirst({ where: { id: cycleId, townId } });
  return prisma.budgetCycle.findFirst({ where: { townId }, orderBy: { fiscalYear: "desc" } });
}

/** Everything the budget screens need for the list view. Departments only see their own. */
export async function overview(actor: Actor, cycleId?: string) {
  const cycle = await currentCycle(actor.townId, actor.kind === "admin" ? cycleId : undefined);
  if (cycleId && actor.kind === "admin" && !cycle) throw new BudgetError("Budget cycle not found.", 404);
  const cycles = actor.kind === "admin" ? await prisma.budgetCycle.findMany({ where: { townId: actor.townId }, orderBy: { fiscalYear: "desc" }, select: { id: true, fiscalYear: true } }) : [];
  const years = actor.kind === "admin" ? await availableBaselineYears(actor.townId) : [];
  if (!cycle) return { cycle: null, cycles, baselineYears: years, rows: [], open: false };
  const subs = await prisma.budgetSubmission.findMany({
    where: { cycleId: cycle.id, ...(actor.kind === "admin" ? {} : { departmentId: { in: Object.keys(actor.budgetRoles ?? {}) } }) },
    include: { department: { select: { name: true } }, lines: { select: { baselineAmount: true, requestedAmount: true, recommendedAmount: true } }, },
    orderBy: { department: { name: "asc" } },
  });
  return {
    cycle: { id: cycle.id, fiscalYear: cycle.fiscalYear, baselineYear: cycle.baselineYear, status: cycle.status, deadline: cycle.deadline, instructions: cycle.instructions },
    cycles, baselineYears: years, open: cycleOpenNow(cycle),
    rows: subs.map(s => ({ id: s.id, departmentName: s.department.name, status: s.status, submittedAt: s.submittedAt?.toISOString() ?? null, lineCount: s.lines.length, ...totals(s.lines) })),
  };
}

async function availableBaselineYears(townId: string) {
  const rows = await prisma.budgetRow.groupBy({ by: ["fiscalYear"], where: { townId, dataCategory: "expenses", amountType: "budget" } });
  return rows.map(r => r.fiscalYear).filter(y => /^\d{4}$/.test(y)).sort().reverse();
}

export async function createCycle(actor: Actor, input: { fiscalYear: unknown; baselineYear: unknown; deadline?: unknown; instructions?: unknown }) {
  requireAdmin(actor);
  const fiscalYear = String(input.fiscalYear ?? "").trim(), baselineYear = String(input.baselineYear ?? "").trim();
  if (!/^\d{4}$/.test(fiscalYear)) throw new BudgetError("Enter the fiscal year being built as four digits, like 2029.");
  if (!/^\d{4}$/.test(baselineYear)) throw new BudgetError("Choose the adopted year the requests start from.");
  if (await prisma.budgetCycle.findUnique({ where: { townId_fiscalYear: { townId: actor.townId, fiscalYear } } })) throw new BudgetError(`A FY${fiscalYear} budget cycle already exists.`);
  const deadline = typeof input.deadline === "string" && /^\d{4}-\d{2}-\d{2}/.test(input.deadline) ? input.deadline.slice(0, 10) : null;
  const cycle = await prisma.budgetCycle.create({ data: { townId: actor.townId, fiscalYear, baselineYear, deadline, instructions: String(input.instructions ?? "").slice(0, 4000) } });
  return seedCycle(actor, cycle.id);
}

export async function updateCycle(actor: Actor, cycleId: string, input: { status?: unknown; deadline?: unknown; instructions?: unknown }) {
  requireAdmin(actor);
  const cycle = await currentCycle(actor.townId, cycleId);
  if (!cycle) throw new BudgetError("Budget cycle not found.", 404);
  const data: { status?: string; deadline?: string | null; instructions?: string } = {};
  if (input.status === "open" || input.status === "closed") data.status = input.status;
  if (input.deadline !== undefined) data.deadline = typeof input.deadline === "string" && /^\d{4}-\d{2}-\d{2}/.test(input.deadline) ? input.deadline.slice(0, 10) : null;
  if (input.instructions !== undefined) data.instructions = String(input.instructions).slice(0, 4000);
  await prisma.budgetCycle.update({ where: { id: cycle.id }, data });
}

/** Creates a submission (with level-funded lines) for every department found in the baseline year. Safe to run again: it never overwrites existing work. */
export async function seedCycle(actor: Actor, cycleId: string) {
  requireAdmin(actor);
  const cycle = await currentCycle(actor.townId, cycleId);
  if (!cycle) throw new BudgetError("Budget cycle not found.", 404);
  const rows = await prisma.budgetRow.findMany({
    where: { townId: actor.townId, dataCategory: "expenses", amountType: "budget", fiscalYear: cycle.baselineYear },
    select: { department: true, departmentCode: true, objectCode: true, lineItem: true, amount: true },
  });
  const groups = buildSeedGroups(rows);
  const depts = await prisma.capitalDepartment.findMany({ where: { townId: actor.townId } });
  const byName = new Map(depts.map(d => [d.name.trim().toLowerCase(), d]));
  const codes = new Set(depts.map(d => d.code));
  const existing = new Set((await prisma.budgetSubmission.findMany({ where: { cycleId: cycle.id }, select: { departmentId: true } })).map(s => s.departmentId));
  let created = 0, skipped = 0, newDepartments = 0, lineCount = 0;

  for (const g of groups) {
    let dept = byName.get(g.departmentName.trim().toLowerCase());
    if (!dept) {
      const code = makeDeptCode(g.departmentName, codes); codes.add(code);
      dept = await prisma.capitalDepartment.create({ data: { townId: actor.townId, name: g.departmentName, code, sortOrder: depts.length + newDepartments } });
      byName.set(dept.name.trim().toLowerCase(), dept); newDepartments++;
    }
    if (existing.has(dept.id)) { skipped++; continue; }
    await prisma.budgetSubmission.create({
      data: { cycleId: cycle.id, departmentId: dept.id, lines: { create: g.lines.map((l, i) => ({ accountNumber: l.accountNumber, description: l.description, baselineAmount: l.baselineAmount, requestedAmount: l.baselineAmount, sortOrder: i })) } },
    });
    created++; lineCount += g.lines.length;
  }
  return { cycleId: cycle.id, created, skipped, newDepartments, lineCount, sourceRows: rows.length };
}

export async function getSubmission(actor: Actor, id: string) {
  const sub = await prisma.budgetSubmission.findFirst({
    where: { id, cycle: { townId: actor.townId } },
    include: { cycle: true, department: { select: { name: true } }, lines: { orderBy: [{ sortOrder: "asc" }, { accountNumber: "asc" }] } },
  });
  if (!sub) throw new BudgetError("Not found.", 404);
  const caps = capabilitiesFor(actor, sub, sub.cycle);
  if (!caps.canView) throw new BudgetError("Not found.", 404); // don't reveal other departments exist
  return {
    id: sub.id, departmentName: sub.department.name, status: sub.status, narrative: sub.narrative, adminNote: sub.adminNote,
    submittedAt: sub.submittedAt?.toISOString() ?? null,
    cycle: { id: sub.cycle.id, fiscalYear: sub.cycle.fiscalYear, baselineYear: sub.cycle.baselineYear, status: sub.cycle.status, deadline: sub.cycle.deadline, instructions: sub.cycle.instructions },
    caps, totals: totals(sub.lines), lines: sub.lines,
    personnelEnabled: await moduleAllowed("personnel", actor.townId),
  };
}

export async function saveSubmission(actor: Actor, id: string, body: { narrative?: unknown; adminNote?: unknown; lines?: unknown }) {
  const sub = await prisma.budgetSubmission.findFirst({ where: { id, cycle: { townId: actor.townId } }, include: { cycle: true, lines: true } });
  if (!sub) throw new BudgetError("Not found.", 404);
  const caps = capabilitiesFor(actor, sub, sub.cycle);
  if (!caps.canView) throw new BudgetError("Not found.", 404);
  if (!caps.canEditRequests && !caps.canEditRecommended) throw new BudgetError(caps.readOnlyReason || "This request can't be edited right now.", 403);

  const edits = Array.isArray(body.lines) ? (body.lines as LineEdit[]) : [];
  const plan = planLineEdits(caps, sub.lines.map(asLine), edits);
  if (plan.errors.length) throw new BudgetError("Some changes could not be saved.", 400, plan.errors);

  const next = sub.lines.reduce((m, l) => Math.max(m, l.sortOrder), 0);
  await prisma.$transaction([
    ...plan.patches.map(p => prisma.budgetLine.update({ where: { id: p.id }, data: p.data })),
    ...plan.deletes.map(lid => prisma.budgetLine.delete({ where: { id: lid } })),
    ...plan.creates.map((c, i) => prisma.budgetLine.create({ data: { ...c, submissionId: sub.id, sortOrder: next + 1 + i } })),
    prisma.budgetSubmission.update({
      where: { id: sub.id },
      data: {
        ...(caps.canEditRequests && typeof body.narrative === "string" ? { narrative: body.narrative.slice(0, 4000) } : {}),
        ...(caps.isAdmin && typeof body.adminNote === "string" ? { adminNote: body.adminNote.slice(0, 2000) } : {}),
      },
    }),
  ]);
  return getSubmission(actor, id);
}

export type BudgetAction = "submit" | "return" | "recommend" | "reopen";

export async function act(actor: Actor, id: string, action: BudgetAction, note?: unknown) {
  const sub = await prisma.budgetSubmission.findFirst({ where: { id, cycle: { townId: actor.townId } }, include: { cycle: true, lines: true } });
  if (!sub) throw new BudgetError("Not found.", 404);
  const caps: BudgetCaps = capabilitiesFor(actor, sub, sub.cycle);
  if (!caps.canView) throw new BudgetError("Not found.", 404);

  if (action === "submit") {
    if (!caps.canSubmit) throw new BudgetError(caps.readOnlyReason || "This request can't be submitted right now.", 403);
    const missing = missingJustifications(sub.lines.map(asLine));
    if (missing.length && !caps.isAdmin) throw new BudgetError("Please explain the larger changes before submitting.", 400, [`Add a short justification to: ${missing.join(", ")}`]);
    if (!caps.isAdmin && (await moduleAllowed("personnel", actor.townId))) {
      const { getPositions } = await import("@/lib/personnel/service");
      const need = (await getPositions(actor, id)).needExplanation;
      if (need.length) throw new BudgetError("Please explain the staffing changes before submitting.", 400, [`Add a short explanation on the Positions tab for: ${need.join(", ")}`]);
    }
    await prisma.budgetSubmission.update({ where: { id }, data: { status: "submitted", submittedAt: new Date(), submittedBy: actor.name } });
    inBackground(notifySubmitted(id, actor.name, await appBaseUrl()));
  } else if (action === "return") {
    if (!caps.canReturn) throw new BudgetError("Only submitted requests can be returned.", 400);
    await prisma.budgetSubmission.update({ where: { id }, data: { status: "returned", ...(typeof note === "string" ? { adminNote: note.slice(0, 2000) } : {}) } });
    inBackground(notifyDecision(id, "returned", await appBaseUrl()));
  } else if (action === "recommend") {
    if (!caps.canRecommend) throw new BudgetError("This request can't be recommended in its current state.", 400);
    await prisma.$transaction([
      // lines the reviewer didn't change are recommended at the amount requested
      ...sub.lines.filter(l => l.recommendedAmount === null).map(l => prisma.budgetLine.update({ where: { id: l.id }, data: { recommendedAmount: l.requestedAmount } })),
      prisma.budgetSubmission.update({ where: { id }, data: { status: "recommended" } }),
    ]);
    inBackground(notifyDecision(id, "recommended", await appBaseUrl()));
  } else if (action === "reopen") {
    if (!caps.canReopen) throw new BudgetError("Only recommended requests can be reopened.", 400);
    await prisma.budgetSubmission.update({ where: { id }, data: { status: "submitted" } });
  } else throw new BudgetError("Unknown action.");
  return getSubmission(actor, id);
}

/** Admin: email every department preparer that the cycle is open. */
export async function announceCycle(actor: Actor, cycleId: string, note?: unknown) {
  requireAdmin(actor);
  return sendBudgetCallout(actor.townId, cycleId, typeof note === "string" ? note : undefined);
}
