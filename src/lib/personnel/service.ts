// Position-level personnel budgeting: database operations. Lives inside a department's budget request,
// so it reuses the budget permissions (Preparer / Viewer / admin) and the same submit / return / recommend flow.

import { prisma } from "@/lib/db";
import { capabilitiesFor, type BudgetActor as Actor } from "@/lib/budget/core";
import { BudgetError } from "@/lib/budget/service";
import { adjustRate, parsePositionsCsv, planPositionEdits, positionCost, positionsNeedingExplanation, summarize, type PositionEdit, type PositionRow } from "./core";

async function load(actor: Actor, submissionId: string) {
  const sub = await prisma.budgetSubmission.findFirst({ where: { id: submissionId, cycle: { townId: actor.townId } }, include: { cycle: true, department: { select: { id: true, name: true } } } });
  if (!sub) throw new BudgetError("Not found.", 404);
  const caps = capabilitiesFor(actor, sub, sub.cycle);
  if (!caps.canView) throw new BudgetError("Not found.", 404);
  return { sub, caps };
}

/** Positions that existed in the adopted year get a matching request row, level-funded, the first time anyone looks. */
async function levelFund(departmentId: string, baselineYear: string, fiscalYear: string) {
  if (baselineYear === fiscalYear) return;
  const positions = await prisma.position.findMany({ where: { departmentId }, include: { years: { where: { fiscalYear: { in: [baselineYear, fiscalYear] } } } } });
  for (const p of positions) {
    const base = p.years.find(y => y.fiscalYear === baselineYear);
    if (base && !p.years.some(y => y.fiscalYear === fiscalYear)) {
      await prisma.positionYear.create({ data: { positionId: p.id, fiscalYear, fte: base.fte, rate: base.rate, otherPay: base.otherPay } }).catch(() => {});
    }
  }
}

async function rowsFor(departmentId: string, baselineYear: string, fiscalYear: string): Promise<PositionRow[]> {
  const positions = await prisma.position.findMany({ where: { departmentId }, include: { years: { where: { fiscalYear: { in: [baselineYear, fiscalYear] } } } }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] });
  const out: PositionRow[] = [];
  for (const p of positions) {
    const b = p.years.find(y => y.fiscalYear === baselineYear), r = p.years.find(y => y.fiscalYear === fiscalYear);
    if (!r) continue; // retired before this year
    const hasRec = r.recFte !== null || r.recRate !== null || r.recOtherPay !== null;
    out.push({
      id: p.id, title: p.title, payGroup: p.payGroup, grade: p.grade, step: p.step,
      baseline: b ? { fte: b.fte, rate: b.rate, otherPay: b.otherPay } : null,
      requested: { fte: r.fte, rate: r.rate, otherPay: r.otherPay, justification: r.justification },
      recommended: hasRec ? { fte: r.recFte ?? r.fte, rate: r.recRate ?? r.rate, otherPay: r.recOtherPay ?? r.otherPay } : null,
    });
  }
  return out;
}

export async function getPositions(actor: Actor, submissionId: string) {
  const { sub, caps } = await load(actor, submissionId);
  await levelFund(sub.departmentId, sub.cycle.baselineYear, sub.cycle.fiscalYear);
  const rows = await rowsFor(sub.departmentId, sub.cycle.baselineYear, sub.cycle.fiscalYear);
  // salary-account lines in the operating request, to compare with the position total
  const salaryLines = await prisma.budgetLine.findMany({ where: { submissionId, OR: [{ description: { contains: "salar" } }, { description: { contains: "wage" } }, { description: { contains: "payroll" } }] }, select: { requestedAmount: true } });
  return {
    submissionId, cycleId: sub.cycle.id, departmentName: sub.department.name, fiscalYear: sub.cycle.fiscalYear, baselineYear: sub.cycle.baselineYear,
    caps, rows, summary: summarize(rows), needExplanation: positionsNeedingExplanation(rows),
    salaryAccountTotal: salaryLines.reduce((t, l) => t + l.requestedAmount, 0), hasSalaryAccounts: salaryLines.length > 0,
  };
}

export async function savePositions(actor: Actor, submissionId: string, edits: unknown) {
  const { sub, caps } = await load(actor, submissionId);
  if (!caps.canEditRequests && !caps.canEditRecommended) throw new BudgetError(caps.readOnlyReason || "Positions can't be edited right now.", 403);
  await levelFund(sub.departmentId, sub.cycle.baselineYear, sub.cycle.fiscalYear);
  const rows = await rowsFor(sub.departmentId, sub.cycle.baselineYear, sub.cycle.fiscalYear);
  const plan = planPositionEdits(caps, rows, Array.isArray(edits) ? (edits as PositionEdit[]) : []);
  if (plan.errors.length) throw new BudgetError("Some changes could not be saved.", 400, plan.errors);
  const fy = sub.cycle.fiscalYear;
  const next = (await prisma.position.aggregate({ where: { departmentId: sub.departmentId }, _max: { sortOrder: true } }))._max.sortOrder ?? 0;
  await prisma.$transaction([
    ...plan.patches.flatMap(p => [
      ...(p.position ? [prisma.position.update({ where: { id: p.id }, data: p.position })] : []),
      ...(p.year ? [prisma.positionYear.update({ where: { positionId_fiscalYear: { positionId: p.id, fiscalYear: fy } }, data: p.year })] : []),
    ]),
    ...plan.deletes.map(id => prisma.position.delete({ where: { id } })),
    ...plan.creates.map((c, i) => prisma.position.create({ data: { townId: actor.townId, departmentId: sub.departmentId, title: c.title, payGroup: c.payGroup, grade: c.grade, step: c.step, sortOrder: next + 1 + i, years: { create: { fiscalYear: fy, fte: c.fte, rate: c.rate, otherPay: c.otherPay, justification: c.justification } } } })),
  ]);
  return getPositions(actor, submissionId);
}

// ── Administrator tools ─────────────────────────────────────────────────────

const requireAdmin = (a: Actor) => { if (a.kind !== "admin") throw new BudgetError("Administrators only.", 403); };

/** Applies a cost-of-living and/or step increase to the requested rates of positions that have an adopted rate. */
export async function applyAdjustment(actor: Actor, input: { cycleId: unknown; colaPct: unknown; stepPct?: unknown; departmentId?: unknown }) {
  requireAdmin(actor);
  const cycle = await prisma.budgetCycle.findFirst({ where: { id: String(input.cycleId), townId: actor.townId } });
  if (!cycle) throw new BudgetError("Budget cycle not found.", 404);
  const cola = Number(input.colaPct), step = input.stepPct === undefined || input.stepPct === "" ? 0 : Number(input.stepPct);
  if (!Number.isFinite(cola) || !Number.isFinite(step) || cola < -20 || cola > 30 || step < 0 || step > 30) throw new BudgetError("Enter percentages like 2.5 (cost-of-living between -20 and 30, step between 0 and 30).");
  const positions = await prisma.position.findMany({ where: { townId: actor.townId, ...(input.departmentId ? { departmentId: String(input.departmentId) } : {}) }, include: { years: { where: { fiscalYear: { in: [cycle.baselineYear, cycle.fiscalYear] } } } } });
  let changed = 0;
  for (const p of positions) {
    const b = p.years.find(y => y.fiscalYear === cycle.baselineYear); if (!b) continue;
    const rate = adjustRate(b.rate, cola, step);
    const r = p.years.find(y => y.fiscalYear === cycle.fiscalYear);
    if (r) await prisma.positionYear.update({ where: { id: r.id }, data: { rate } });
    else await prisma.positionYear.create({ data: { positionId: p.id, fiscalYear: cycle.fiscalYear, fte: b.fte, rate, otherPay: b.otherPay } });
    changed++;
  }
  return { changed };
}

/** Preview or commit a spreadsheet of the adopted positions. Departments are matched by name; positions by department + title + grade + step. */
export async function importPositions(actor: Actor, input: { csv: unknown; cycleId: unknown; commit?: unknown; createMissing?: unknown }) {
  requireAdmin(actor);
  const cycle = await prisma.budgetCycle.findFirst({ where: { id: String(input.cycleId), townId: actor.townId } });
  if (!cycle) throw new BudgetError("Create a budget cycle first; the file is loaded as the adopted year of that cycle.", 400);
  if (typeof input.csv !== "string" || !input.csv.trim()) throw new BudgetError("Choose a CSV file.");
  if (input.csv.length > 2_000_000) throw new BudgetError("That file is too large.");
  const parsed = parsePositionsCsv(input.csv);
  if (parsed.errors.length && !parsed.rows.length) return { ok: false as const, errors: parsed.errors, rows: 0 };

  const depts = await prisma.capitalDepartment.findMany({ where: { townId: actor.townId } });
  const byName = new Map(depts.map(d => [d.name.trim().toLowerCase(), d]));
  const names = [...new Set(parsed.rows.map(r => r.department))];
  const unmatched = names.filter(n => !byName.has(n.trim().toLowerCase()));
  const summary = names.map(n => ({ department: n, matched: byName.has(n.trim().toLowerCase()), positions: parsed.rows.filter(r => r.department === n).length }));
  if (!input.commit) return { ok: true as const, committed: false, rows: parsed.rows.length, errors: parsed.errors, departments: summary, unmatched, baselineYear: cycle.baselineYear };

  if (parsed.errors.length) throw new BudgetError("Fix the problems in the file first.", 400, parsed.errors);
  if (unmatched.length && !input.createMissing) throw new BudgetError("Some departments in the file don't match existing departments.", 400, unmatched.map(n => `No department named "${n}"`));
  const codes = new Set(depts.map(d => d.code));
  for (const n of unmatched) {
    const base = n.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "DEPT"; let code = base, i = 2; while (codes.has(code)) code = `${base}${i++}`; codes.add(code);
    byName.set(n.trim().toLowerCase(), await prisma.capitalDepartment.create({ data: { townId: actor.townId, name: n, code, sortOrder: depts.length } }));
  }
  let created = 0, updated = 0;
  for (const r of parsed.rows) {
    const dept = byName.get(r.department.trim().toLowerCase())!;
    const existing = await prisma.position.findFirst({ where: { departmentId: dept.id, title: r.title, grade: r.grade, step: r.step } });
    const pos = existing ?? await prisma.position.create({ data: { townId: actor.townId, departmentId: dept.id, title: r.title, payGroup: r.payGroup, grade: r.grade, step: r.step, sortOrder: created } });
    existing ? updated++ : created++;
    await prisma.positionYear.upsert({
      where: { positionId_fiscalYear: { positionId: pos.id, fiscalYear: cycle.baselineYear } },
      update: { fte: r.fte, rate: r.rate, otherPay: r.otherPay }, create: { positionId: pos.id, fiscalYear: cycle.baselineYear, fte: r.fte, rate: r.rate, otherPay: r.otherPay },
    });
  }
  return { ok: true as const, committed: true, created, updated, rows: parsed.rows.length, baselineYear: cycle.baselineYear, errors: [] as string[] };
}

export { positionCost };
