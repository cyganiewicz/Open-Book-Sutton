// Position-level personnel budgeting: pure rules. Positions, not people: title, FTE and pay rate.

import Papa from "papaparse";
import type { BudgetCaps } from "@/lib/budget/core";
import { parseAmountInput, round2 } from "@/lib/budget/core";

export const MAX_FTE = 20;

export const positionCost = (fte: number, rate: number, otherPay: number) => round2(fte * rate + otherPay);

export interface YearValues { fte: number; rate: number; otherPay: number }
export interface PositionRow {
  id: string; title: string; payGroup: string; grade: string; step: string;
  baseline: YearValues | null;            // the adopted year; null for a newly requested position
  requested: YearValues & { justification: string };
  recommended: YearValues | null;         // set by the reviewer; null means "as requested"
}

/** What counts as the recommended figure: the reviewer's value if set, otherwise the request. */
export function effective(p: Pick<PositionRow, "requested" | "recommended">): YearValues {
  return p.recommended ?? { fte: p.requested.fte, rate: p.requested.rate, otherPay: p.requested.otherPay };
}

export function summarize(rows: PositionRow[]) {
  const sum = (f: (p: PositionRow) => YearValues | null) => rows.reduce((t, p) => { const v = f(p); return v ? { fte: round2(t.fte + v.fte), cost: round2(t.cost + positionCost(v.fte, v.rate, v.otherPay)) } : t; }, { fte: 0, cost: 0 });
  const baseline = sum(p => p.baseline), requested = sum(p => p.requested), recommended = sum(p => effective(p));
  return { baseline, requested, recommended, requestedChange: round2(requested.cost - baseline.cost), recommendedChange: round2(recommended.cost - baseline.cost) };
}

/** New pay rate after a cost-of-living adjustment and/or a step increase, both in percent. */
export function adjustRate(rate: number, colaPct: number, stepPct = 0): number {
  return round2(rate * (1 + colaPct / 100) * (1 + stepPct / 100));
}

export interface PositionEdit {
  id?: string; delete?: boolean;
  fte?: unknown; rate?: unknown; otherPay?: unknown; justification?: unknown;
  recFte?: unknown; recRate?: unknown; recOtherPay?: unknown;
  title?: unknown; payGroup?: unknown; grade?: unknown; step?: unknown;
}
export interface PositionPatch {
  id: string;
  position?: Partial<{ title: string; payGroup: string; grade: string; step: string }>;
  year?: Partial<{ fte: number; rate: number; otherPay: number; justification: string; recFte: number | null; recRate: number | null; recOtherPay: number | null }>;
}
export interface PositionCreate { title: string; payGroup: string; grade: string; step: string; fte: number; rate: number; otherPay: number; justification: string }
export interface PositionPlan { patches: PositionPatch[]; creates: PositionCreate[]; deletes: string[]; errors: string[] }

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const parseFte = (v: unknown): number | null => { const n = parseAmountInput(v); return n === null || n < 0 || n > MAX_FTE ? null : n; };
const parseMoney = (v: unknown): number | null => { const n = parseAmountInput(v); return n === null || n < 0 ? null : n; };

/**
 * Departments (preparers) may change FTE, other pay and the explanation of existing positions, and request new
 * positions. Pay rates, titles and recommended figures belong to the reviewer (canEditStructure / canEditRecommended).
 */
export function planPositionEdits(caps: BudgetCaps, existing: PositionRow[], edits: PositionEdit[]): PositionPlan {
  const out: PositionPlan = { patches: [], creates: [], deletes: [], errors: [] };
  const byId = new Map(existing.map(p => [p.id, p]));
  const seen = new Set<string>();

  for (const e of edits) {
    if (!e || typeof e !== "object") continue;
    if (e.id) {
      const cur = byId.get(e.id);
      if (!cur) { out.errors.push("A position no longer exists. Reload the page and try again."); continue; }
      if (seen.has(e.id)) continue; seen.add(e.id);
      const label = cur.title;

      if (e.delete) {
        if (caps.canDeleteAnyLine || (caps.canEditRequests && cur.baseline === null)) out.deletes.push(cur.id);
        else out.errors.push(`${label}: positions in the adopted budget can't be deleted. Set the FTE to 0 and explain why.`);
        continue;
      }
      const year: NonNullable<PositionPatch["year"]> = {}; const position: NonNullable<PositionPatch["position"]> = {};
      const needEdit = (field: string) => { if (!caps.canEditRequests) { out.errors.push(`${label}: you can't change ${field}.`); return false; } return true; };

      if (e.fte !== undefined && needEdit("the FTE")) { const n = parseFte(e.fte); if (n === null) out.errors.push(`${label}: FTE must be between 0 and ${MAX_FTE}.`); else if (n !== cur.requested.fte) year.fte = n; }
      if (e.otherPay !== undefined && needEdit("other pay")) { const n = parseMoney(e.otherPay); if (n === null) out.errors.push(`${label}: other pay must be a dollar amount (0 or more).`); else if (n !== cur.requested.otherPay) year.otherPay = n; }
      if (e.justification !== undefined && needEdit("the explanation")) { const j = clip(e.justification, 1000); if (j !== cur.requested.justification) year.justification = j; }
      if (e.rate !== undefined) {
        if (!caps.canEditStructure) out.errors.push(`${label}: pay rates are set by the Town Manager's office.`);
        else { const n = parseMoney(e.rate); if (n === null) out.errors.push(`${label}: the pay rate must be a dollar amount.`); else if (n !== cur.requested.rate) year.rate = n; }
      }
      if (caps.canEditStructure) {
        for (const k of ["title", "payGroup", "grade", "step"] as const) if (e[k] !== undefined) { const v = clip(e[k], k === "title" ? 160 : 60); if (k === "title" && !v) out.errors.push("A position needs a title."); else if (v !== cur[k]) position[k] = v; }
      }
      if (caps.canEditRecommended) {
        const rec = (k: "recFte" | "recRate" | "recOtherPay", parse: (v: unknown) => number | null, cur0: number | null | undefined) => {
          const v = e[k]; if (v === undefined) return;
          if (v === null || v === "") { if (cur0 !== null && cur0 !== undefined) year[k] = null; return; }
          const n = parse(v); if (n === null) out.errors.push(`${label}: enter the recommended figure as a number (0 or more).`); else if (n !== cur0) year[k] = n;
        };
        rec("recFte", parseFte, cur.recommended?.fte); rec("recRate", parseMoney, cur.recommended?.rate); rec("recOtherPay", parseMoney, cur.recommended?.otherPay);
      }
      if (Object.keys(year).length || Object.keys(position).length) out.patches.push({ id: cur.id, ...(Object.keys(year).length ? { year } : {}), ...(Object.keys(position).length ? { position } : {}) });
      continue;
    }

    if (e.delete) continue;
    if (!caps.canAddLines) { out.errors.push("You can't request new positions right now."); continue; }
    const title = clip(e.title, 160);
    const fte = e.fte === undefined || e.fte === "" ? 1 : parseFte(e.fte);
    const rate = e.rate === undefined || e.rate === "" ? 0 : parseMoney(e.rate);
    const other = e.otherPay === undefined || e.otherPay === "" ? 0 : parseMoney(e.otherPay);
    if (!title) { out.errors.push("A new position needs a title."); continue; }
    if (fte === null || rate === null || other === null) { out.errors.push(`${title}: check the FTE and pay amounts.`); continue; }
    out.creates.push({ title, payGroup: clip(e.payGroup, 60), grade: clip(e.grade, 60), step: clip(e.step, 60), fte, rate, otherPay: other, justification: clip(e.justification, 1000) });
  }
  return out;
}

/** Positions whose FTE or pay changed from the adopted year (or that are new) and have no explanation. */
export function positionsNeedingExplanation(rows: PositionRow[]): string[] {
  return rows.filter(p => {
    if (p.requested.justification.trim()) return false;
    if (p.baseline === null) return true;
    return p.requested.fte !== p.baseline.fte || p.requested.otherPay !== p.baseline.otherPay || p.requested.rate !== p.baseline.rate;
  }).map(p => p.title);
}

// ── Importing the adopted positions list from a spreadsheet (CSV) ──────────

export interface ImportRow { department: string; title: string; payGroup: string; grade: string; step: string; fte: number; rate: number; otherPay: number }
export interface ImportResult { rows: ImportRow[]; errors: string[] }

const HEADERS: Record<keyof ImportRow, string[]> = {
  department: ["department", "dept", "department name"],
  title: ["title", "position", "position title", "job title"],
  payGroup: ["group", "pay group", "union", "bargaining unit", "classification"],
  grade: ["grade", "pay grade", "range"],
  step: ["step"],
  fte: ["fte", "full time equivalent", "full-time equivalent"],
  rate: ["rate", "annual rate", "annual salary", "salary", "base", "base salary", "annual pay", "pay"],
  otherPay: ["other", "other pay", "stipend", "stipends", "longevity", "differential"],
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 -]/g, " ").replace(/\s+/g, " ").trim();

export function parsePositionsCsv(text: string): ImportResult {
  const out: ImportResult = { rows: [], errors: [] };
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), { header: true, skipEmptyLines: "greedy", transformHeader: h => norm(h) });
  const cols = parsed.meta.fields ?? [];
  const pick = (k: keyof ImportRow) => cols.find(c => HEADERS[k].includes(c));
  const map = Object.fromEntries((Object.keys(HEADERS) as (keyof ImportRow)[]).map(k => [k, pick(k)])) as Record<keyof ImportRow, string | undefined>;
  for (const need of ["department", "title", "rate"] as const) if (!map[need]) out.errors.push(`The file needs a "${need === "rate" ? "salary / annual rate" : need}" column.`);
  if (out.errors.length) return out;
  parsed.data.forEach((r, i) => {
    const line = i + 2;
    const department = (r[map.department!] ?? "").trim(), title = (r[map.title!] ?? "").trim();
    if (!department && !title) return;
    if (!department || !title) { out.errors.push(`Row ${line}: needs both a department and a title.`); return; }
    const rate = parseAmountInput((r[map.rate!] ?? "").trim() || "0");
    const fteRaw = map.fte ? (r[map.fte] ?? "").trim() : "";
    const fte = fteRaw ? parseAmountInput(fteRaw) : 1;
    const other = map.otherPay ? parseAmountInput((r[map.otherPay] ?? "").trim() || "0") : 0;
    if (rate === null || rate < 0) { out.errors.push(`Row ${line} (${title}): the salary isn't a dollar amount.`); return; }
    if (fte === null || fte < 0 || fte > MAX_FTE) { out.errors.push(`Row ${line} (${title}): FTE must be between 0 and ${MAX_FTE}.`); return; }
    if (other === null || other < 0) { out.errors.push(`Row ${line} (${title}): other pay isn't a dollar amount.`); return; }
    out.rows.push({ department: department.slice(0, 120), title: title.slice(0, 160), payGroup: map.payGroup ? (r[map.payGroup] ?? "").trim().slice(0, 60) : "", grade: map.grade ? (r[map.grade] ?? "").trim().slice(0, 60) : "", step: map.step ? (r[map.step] ?? "").trim().slice(0, 60) : "", fte, rate, otherPay: other });
  });
  if (!out.rows.length && !out.errors.length) out.errors.push("No positions were found in the file.");
  return out;
}
