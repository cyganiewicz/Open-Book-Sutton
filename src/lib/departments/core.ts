// Department pages: pure rules (no database, no Next.js) so they can be tested exhaustively.

export const UNITS = [
  { key: "number", label: "Number" }, { key: "percent", label: "Percent" }, { key: "dollars", label: "Dollars" }, { key: "days", label: "Days" }, { key: "hours", label: "Hours" },
] as const;
export const CATEGORIES = [
  { key: "workload", label: "Workload", help: "How much the department does (calls answered, permits issued)." },
  { key: "efficiency", label: "Efficiency", help: "Cost or time per unit of work." },
  { key: "effectiveness", label: "Effectiveness", help: "How well the work meets its purpose." },
  { key: "outcome", label: "Outcome", help: "The result for the community." },
] as const;
export const BETTER_WHEN = [{ key: "up", label: "Higher is better" }, { key: "down", label: "Lower is better" }, { key: "none", label: "Neither (context only)" }] as const;
export const GOAL_STATUSES = [{ key: "planned", label: "Planned" }, { key: "in_progress", label: "In progress" }, { key: "achieved", label: "Achieved" }, { key: "deferred", label: "Deferred" }] as const;
export const GOAL_KINDS = [{ key: "goal", label: "Goal for the year" }, { key: "accomplishment", label: "Accomplishment" }] as const;

const has = <T extends { key: string }>(list: readonly T[], v: unknown): v is T["key"] => typeof v === "string" && list.some(i => i.key === v);
const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const MAX = 1_000_000_000_000;

export function slugify(name: string): string {
  const s = name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return s || "department";
}
export function uniqueSlug(name: string, taken: Set<string>): string {
  const base = slugify(name); let slug = base, n = 2;
  while (taken.has(slug)) slug = `${base}-${n++}`;
  return slug;
}

export interface ProfileInput { mission: string; services: string; headName: string; headTitle: string; contactEmail: string; contactPhone: string; location: string }
export function cleanProfile(input: Record<string, unknown>): { data: Partial<ProfileInput>; errors: string[] } {
  const data: Partial<ProfileInput> = {}, errors: string[] = [];
  const limits: Record<keyof ProfileInput, number> = { mission: 1500, services: 4000, headName: 120, headTitle: 120, contactEmail: 160, contactPhone: 40, location: 200 };
  for (const k of Object.keys(limits) as (keyof ProfileInput)[]) if (input[k] !== undefined) data[k] = clip(input[k], limits[k]);
  if (data.contactEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.contactEmail)) errors.push("Enter a valid contact email address, or leave it blank.");
  return { data, errors };
}

export function cleanGoal(input: Record<string, unknown>): { data?: { fiscalYear: string; kind: string; title: string; description: string; townGoal: string; status: string }; error?: string } {
  const title = clip(input.title, 200);
  if (!title) return { error: "Give the goal or accomplishment a title." };
  const fiscalYear = typeof input.fiscalYear === "string" || typeof input.fiscalYear === "number" ? String(input.fiscalYear).trim() : "";
  if (!/^\d{4}$/.test(fiscalYear)) return { error: "Choose a fiscal year." };
  return { data: { fiscalYear, kind: has(GOAL_KINDS, input.kind) ? input.kind : "goal", title, description: clip(input.description, 1500), townGoal: clip(input.townGoal, 200), status: has(GOAL_STATUSES, input.status) ? input.status : "planned" } };
}

export function cleanMeasure(input: Record<string, unknown>): { data?: { name: string; description: string; unit: string; category: string; betterWhen: string }; error?: string } {
  const name = clip(input.name, 160);
  if (!name) return { error: "Give the measure a name." };
  return { data: { name, description: clip(input.description, 600), unit: has(UNITS, input.unit) ? input.unit : "number", category: has(CATEGORIES, input.category) ? input.category : "workload", betterWhen: has(BETTER_WHEN, input.betterWhen) ? input.betterWhen : "none" } };
}

/** "" and null mean "no value"; numbers and strings like "1,234.5" are accepted. Returns undefined when invalid. */
export function parseMeasureNumber(v: unknown): number | null | undefined {
  if (v === null || v === "" || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) && Math.abs(v) <= MAX ? v : undefined;
  if (typeof v !== "string") return undefined;
  const t = v.replace(/[$,%\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  const n = Number(t);
  return Math.abs(n) <= MAX ? n : undefined;
}
export function cleanMeasureValue(input: Record<string, unknown>): { data?: { fiscalYear: string; actual: number | null; target: number | null; note: string }; error?: string } {
  const fiscalYear = String(input.fiscalYear ?? "").trim();
  if (!/^\d{4}$/.test(fiscalYear)) return { error: "Choose a fiscal year." };
  const actual = parseMeasureNumber(input.actual), target = parseMeasureNumber(input.target);
  if (actual === undefined || target === undefined) return { error: `FY${fiscalYear}: enter numbers only (like 1,250 or 94.5).` };
  return { data: { fiscalYear, actual, target, note: clip(input.note, 300) } };
}

export function formatValue(unit: string, v: number | null | undefined): string {
  if (v === null || v === undefined) return "–";
  const dec = Math.abs(v) >= 1000 || Number.isInteger(v) ? 0 : 1;
  const n = v.toLocaleString("en-US", { minimumFractionDigits: unit === "percent" || unit === "days" || unit === "hours" ? (Number.isInteger(v) ? 0 : 1) : 0, maximumFractionDigits: unit === "dollars" ? 0 : Math.max(dec, 1) });
  if (unit === "percent") return `${n}%`;
  if (unit === "dollars") return `$${n}`;
  if (unit === "days") return `${n} days`;
  if (unit === "hours") return `${n} hrs`;
  return n;
}

export type Direction = "improving" | "declining" | "steady" | "unknown";
/** Compares the two most recent actual values, using what "better" means for the measure. */
export function trend(values: { fiscalYear: string; actual: number | null }[], betterWhen: string): Direction {
  const a = values.filter(v => v.actual !== null).sort((x, y) => x.fiscalYear.localeCompare(y.fiscalYear));
  if (a.length < 2 || betterWhen === "none") return "unknown";
  const last = a[a.length - 1].actual as number, prev = a[a.length - 2].actual as number;
  if (last === prev) return "steady";
  return (last > prev) === (betterWhen === "up") ? "improving" : "declining";
}

// ── What the public sees: a snapshot taken when an administrator publishes ──

export interface Content {
  name: string; slug: string;
  mission: string; services: string; headName: string; headTitle: string; contactEmail: string; contactPhone: string; location: string;
  goals: { fiscalYear: string; kind: string; title: string; description: string; townGoal: string; status: string }[];
  measures: { name: string; description: string; unit: string; category: string; betterWhen: string; values: { fiscalYear: string; actual: number | null; target: number | null; note: string }[] }[];
  staffing: { fiscalYear: string; label: string; positions: { title: string; payGroup: string; grade: string; fte: number; rate: number; otherPay: number }[] } | null;
}

/** A short stable fingerprint, used to tell whether the working copy differs from what is published. */
export function contentHash(c: Content): string {
  const s = JSON.stringify(c);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** How complete a page is, for the admin list: counts the sections a GFOA-style page expects. */
export function completeness(c: Pick<Content, "mission" | "services" | "goals" | "measures" | "headName" | "contactEmail">): { done: number; total: number; missing: string[] } {
  const checks: [string, boolean][] = [
    ["Mission", c.mission.trim().length > 0], ["Services", c.services.trim().length > 0],
    ["Contact", !!(c.headName.trim() || c.contactEmail.trim())], ["Goals", c.goals.some(g => g.kind === "goal")],
    ["Accomplishments", c.goals.some(g => g.kind === "accomplishment")], ["Performance measures", c.measures.length > 0],
  ];
  return { done: checks.filter(x => x[1]).length, total: checks.length, missing: checks.filter(x => !x[1]).map(x => x[0]) };
}
