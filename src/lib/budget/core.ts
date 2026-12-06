// Budget development: pure rules (no database, no Next.js) so they can be tested exhaustively.
// The API layer calls these and never trusts the browser.

import type { Actor } from "@/lib/capital/permissions";

export const SUBMISSION_STATUSES = [
  { key: "draft", label: "Draft", tone: "gray" },
  { key: "submitted", label: "Submitted", tone: "blue" },
  { key: "returned", label: "Returned for changes", tone: "amber" },
  { key: "recommended", label: "Recommended", tone: "green" },
] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number]["key"];
export const statusLabel = (k: string) => SUBMISSION_STATUSES.find(s => s.key === k)?.label ?? k;

export type BudgetRole = "preparer" | "viewer";
export const BUDGET_ROLES: { key: BudgetRole; label: string; help: string }[] = [
  { key: "preparer", label: "Preparer", help: "Can enter the request and submit it." },
  { key: "viewer", label: "Viewer", help: "Can see the request but not change it." },
];
export const isBudgetRole = (v: unknown): v is BudgetRole => v === "preparer" || v === "viewer";

/** An Actor plus the budget role they hold in each department (separate from capital membership). */
export type BudgetActor = Actor & { budgetRoles?: Record<string, BudgetRole> };

export interface CycleLike { status: string; deadline: string | null }
export interface SubmissionLike { departmentId: string; status: string }

export const MAX_AMOUNT = 1_000_000_000_000;

/** Departments may edit until the end of the deadline day. No deadline means "while the cycle is open". */
export function cycleOpenNow(c: CycleLike, now = new Date()): boolean {
  if (c.status !== "open") return false;
  if (!c.deadline) return true;
  const end = new Date(`${c.deadline.slice(0, 10)}T23:59:59`);
  return Number.isNaN(end.getTime()) ? true : now.getTime() <= end.getTime();
}

export interface BudgetCaps {
  canView: boolean;
  isAdmin: boolean;
  /** change requested amounts and justifications on existing lines, and the narrative */
  canEditRequests: boolean;
  /** add lines that are not in last year's budget */
  canAddLines: boolean;
  /** delete lines: admin any; department only lines they added themselves */
  canDeleteAnyLine: boolean;
  /** rename accounts, change baseline, set recommended amounts */
  canEditStructure: boolean;
  canEditRecommended: boolean;
  canSubmit: boolean;
  canReturn: boolean;
  canRecommend: boolean;
  canReopen: boolean;
  readOnlyReason: string | null;
}

const NONE: BudgetCaps = { canView: false, isAdmin: false, canEditRequests: false, canAddLines: false, canDeleteAnyLine: false, canEditStructure: false, canEditRecommended: false, canSubmit: false, canReturn: false, canRecommend: false, canReopen: false, readOnlyReason: null };

export function capabilitiesFor(actor: BudgetActor | null, sub: SubmissionLike | null, cycle: CycleLike, now = new Date()): BudgetCaps {
  if (!actor || !sub) return NONE;
  if (actor.kind === "admin") {
    return {
      ...NONE, canView: true, isAdmin: true, canEditRequests: true, canAddLines: true, canDeleteAnyLine: true, canEditStructure: true, canEditRecommended: true,
      canSubmit: sub.status === "draft" || sub.status === "returned",
      canReturn: sub.status === "submitted" || sub.status === "recommended",
      canRecommend: sub.status === "submitted" || sub.status === "returned",
      canReopen: sub.status === "recommended",
    };
  }
  const role = actor.budgetRoles?.[sub.departmentId];
  if (!role) return NONE;
  if (role === "viewer") return { ...NONE, canView: true, readOnlyReason: "You have view-only access to this department's budget request." };
  const open = cycleOpenNow(cycle, now);
  const statusEditable = sub.status === "draft" || sub.status === "returned";
  const canEdit = open && statusEditable;
  let readOnlyReason: string | null = null;
  if (!open) readOnlyReason = "Budget requests are closed for editing right now.";
  else if (sub.status === "submitted") readOnlyReason = "This request has been submitted and is waiting for review. Contact the Town Manager's office if you need to change it.";
  else if (sub.status === "recommended") readOnlyReason = "This request has been recommended and is locked. Contact the Town Manager's office to change it.";
  return { ...NONE, canView: true, canEditRequests: canEdit, canAddLines: canEdit, canSubmit: canEdit, readOnlyReason };
}

// ── Money ────────────────────────────────────────────────────────────────────

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Accepts numbers or strings like "$12,345.50". Returns null when it isn't a usable amount. */
export function parseAmountInput(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && Math.abs(v) <= MAX_AMOUNT ? round2(v) : null;
  if (typeof v !== "string") return null;
  const t = v.replace(/[$,\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Math.abs(n) <= MAX_AMOUNT ? round2(n) : null;
}

export interface LineLike { baselineAmount: number; requestedAmount: number; recommendedAmount: number | null }

export function totals(lines: LineLike[]) {
  const baseline = round2(lines.reduce((s, l) => s + l.baselineAmount, 0));
  const requested = round2(lines.reduce((s, l) => s + l.requestedAmount, 0));
  const recommended = round2(lines.reduce((s, l) => s + (l.recommendedAmount ?? l.requestedAmount), 0));
  return { baseline, requested, recommended, requestedChange: round2(requested - baseline), requestedPct: pct(requested, baseline), recommendedChange: round2(recommended - baseline), recommendedPct: pct(recommended, baseline) };
}
export function pct(value: number, base: number): number | null {
  return base === 0 ? null : Math.round(((value - base) / Math.abs(base)) * 1000) / 10;
}

// ── Starting a cycle from last year's adopted budget ────────────────────────

export interface SourceRow { department: string | null; departmentCode: string | null; objectCode: string | null; lineItem: string | null; amount: number }
export interface SeedLine { accountNumber: string; description: string; baselineAmount: number }
export interface SeedGroup { departmentName: string; lines: SeedLine[] }

export function buildSeedGroups(rows: SourceRow[]): SeedGroup[] {
  const groups = new Map<string, Map<string, SeedLine>>();
  for (const r of rows) {
    const dept = (r.department?.trim() || r.departmentCode?.trim() || "Unassigned").slice(0, 120);
    const acct = (r.objectCode?.trim() || r.lineItem?.trim() || "").slice(0, 60);
    if (!acct) continue;
    if (!groups.has(dept)) groups.set(dept, new Map());
    const g = groups.get(dept)!;
    const cur = g.get(acct);
    if (cur) cur.baselineAmount = round2(cur.baselineAmount + r.amount);
    else g.set(acct, { accountNumber: acct, description: (r.lineItem?.trim() || acct).slice(0, 200), baselineAmount: round2(r.amount) });
  }
  return [...groups.entries()]
    .map(([departmentName, m]) => ({ departmentName, lines: [...m.values()].sort((a, b) => a.accountNumber.localeCompare(b.accountNumber)) }))
    .sort((a, b) => a.departmentName.localeCompare(b.departmentName));
}

/** A short unique department code like "PUB" or "PUB2" for a new department name. */
export function makeDeptCode(name: string, taken: Set<string>): string {
  const base = (name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4)) || "DEPT";
  let code = base, n = 2;
  while (taken.has(code)) code = `${base}${n++}`;
  return code;
}

// ── Saving edits ─────────────────────────────────────────────────────────────

export interface ExistingLine { id: string; accountNumber: string; description: string; baselineAmount: number; requestedAmount: number; recommendedAmount: number | null; justification: string; isNew: boolean }
export interface LineEdit {
  id?: string; delete?: boolean;
  accountNumber?: unknown; description?: unknown; baselineAmount?: unknown; requestedAmount?: unknown; recommendedAmount?: unknown; justification?: unknown;
}
export interface LinePatch { id: string; data: Partial<Pick<ExistingLine, "accountNumber" | "description" | "baselineAmount" | "requestedAmount" | "recommendedAmount" | "justification">> }
export interface LineCreate { accountNumber: string; description: string; baselineAmount: number; requestedAmount: number; recommendedAmount: number | null; justification: string; isNew: boolean }
export interface EditResult { patches: LinePatch[]; creates: LineCreate[]; deletes: string[]; errors: string[] }

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function planLineEdits(caps: BudgetCaps, existing: ExistingLine[], edits: LineEdit[]): EditResult {
  const out: EditResult = { patches: [], creates: [], deletes: [], errors: [] };
  const byId = new Map(existing.map(l => [l.id, l]));
  const seen = new Set<string>();

  for (const e of edits) {
    if (!e || typeof e !== "object") continue;

    if (e.id) {
      const cur = byId.get(e.id);
      if (!cur) { out.errors.push("One of the lines no longer exists. Reload the page and try again."); continue; }
      if (seen.has(e.id)) continue;
      seen.add(e.id);

      if (e.delete) {
        if (caps.canDeleteAnyLine || (caps.canEditRequests && cur.isNew)) out.deletes.push(cur.id);
        else out.errors.push(`${cur.accountNumber}: lines from last year's budget can't be deleted. Set the request to 0 instead.`);
        continue;
      }
      const data: LinePatch["data"] = {};
      if (e.requestedAmount !== undefined) {
        if (!caps.canEditRequests) out.errors.push(`${cur.accountNumber}: you can't change this request.`);
        else {
          const n = parseAmountInput(e.requestedAmount);
          if (n === null || n < 0) out.errors.push(`${cur.accountNumber}: enter the request as a dollar amount (0 or more).`);
          else if (n !== cur.requestedAmount) data.requestedAmount = n;
        }
      }
      if (e.justification !== undefined) {
        if (!caps.canEditRequests) out.errors.push(`${cur.accountNumber}: you can't change this request.`);
        else { const j = clip(e.justification, 1000); if (j !== cur.justification) data.justification = j; }
      }
      if (e.recommendedAmount !== undefined) {
        if (!caps.canEditRecommended) { /* departments never set recommended amounts: ignore silently */ }
        else if (e.recommendedAmount === null || e.recommendedAmount === "") { if (cur.recommendedAmount !== null) data.recommendedAmount = null; }
        else {
          const n = parseAmountInput(e.recommendedAmount);
          if (n === null || n < 0) out.errors.push(`${cur.accountNumber}: enter the recommended amount as a dollar amount (0 or more).`);
          else if (n !== cur.recommendedAmount) data.recommendedAmount = n;
        }
      }
      if (caps.canEditStructure) {
        if (e.accountNumber !== undefined) { const a = clip(e.accountNumber, 60); if (!a) out.errors.push("An account number can't be blank."); else if (a !== cur.accountNumber) data.accountNumber = a; }
        if (e.description !== undefined) { const d = clip(e.description, 200); if (!d) out.errors.push(`${cur.accountNumber}: the description can't be blank.`); else if (d !== cur.description) data.description = d; }
        if (e.baselineAmount !== undefined) { const n = parseAmountInput(e.baselineAmount); if (n === null) out.errors.push(`${cur.accountNumber}: the baseline must be a dollar amount.`); else if (n !== cur.baselineAmount) data.baselineAmount = n; }
      }
      if (Object.keys(data).length) out.patches.push({ id: cur.id, data });
      continue;
    }

    // a new line
    if (e.delete) continue;
    if (!caps.canAddLines) { out.errors.push("You can't add lines right now."); continue; }
    const accountNumber = clip(e.accountNumber, 60);
    const description = clip(e.description, 200);
    const requested = e.requestedAmount === undefined || e.requestedAmount === "" ? 0 : parseAmountInput(e.requestedAmount);
    if (!accountNumber || !description) { out.errors.push("A new line needs an account number and a description."); continue; }
    if (requested === null || requested < 0) { out.errors.push(`${accountNumber}: enter the request as a dollar amount (0 or more).`); continue; }
    let recommended: number | null = null;
    if (caps.canEditRecommended && e.recommendedAmount !== undefined && e.recommendedAmount !== "" && e.recommendedAmount !== null) {
      recommended = parseAmountInput(e.recommendedAmount);
      if (recommended === null || recommended < 0) { out.errors.push(`${accountNumber}: enter the recommended amount as a dollar amount (0 or more).`); continue; }
    }
    out.creates.push({ accountNumber, description, baselineAmount: caps.canEditStructure && e.baselineAmount !== undefined ? (parseAmountInput(e.baselineAmount) ?? 0) : 0, requestedAmount: requested, recommendedAmount: recommended, justification: clip(e.justification, 1000), isNew: true });
  }
  return out;
}

/** A change big enough that the department must explain it before submitting (over 10% and at least $1,000). */
export function needsJustification(l: Pick<ExistingLine, "baselineAmount" | "requestedAmount" | "justification">, thresholdPct = 10, minDollars = 1000): boolean {
  const delta = Math.abs(l.requestedAmount - l.baselineAmount);
  if (delta < minDollars) return false;
  const p = pct(l.requestedAmount, l.baselineAmount);
  return (p === null || Math.abs(p) > thresholdPct) && !l.justification.trim();
}

/** Account numbers of lines whose request changed by more than the threshold and have no explanation yet. */
export function missingJustifications(lines: ExistingLine[], thresholdPct = 10, minDollars = 1000): string[] {
  return lines.filter(l => needsJustification(l, thresholdPct, minDollars)).map(l => l.accountNumber);
}
