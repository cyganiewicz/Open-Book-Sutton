import { TRANSPARENCY } from "../transparency";
// Feature switches ("modules"). Pure logic only, so it can be tested without Next.js or a database.
//
// Each town sets every module to one of three modes:
//   off    – hidden from everyone, including its menu items; its pages and APIs answer "not found"
//   admin  – only a signed-in administrator can see or use it (use this to try a feature in production)
//   on     – live for everyone it is meant for
//
// RULE FOR NEW FEATURES: add them here with defaultMode "off". A town that has never touched the
// switches then gets exactly what it had before, and the new feature stays dark until an admin turns it on.
// Modules that were already live when switches were introduced default to "on" so nothing changes.

export type ModuleMode = "off" | "admin" | "on";
export const MODULE_MODES: { key: ModuleMode; label: string; help: string }[] = [
  { key: "off", label: "Off", help: "Hidden from everyone." },
  { key: "admin", label: "Admins only", help: "Only signed-in administrators can see it. Use this to test with real data." },
  { key: "on", label: "On", help: "Live for the people it is meant for." },
];

export interface ModuleDef {
  key: string;
  label: string;
  description: string;
  defaultMode: ModuleMode;
}

export const MODULES: ModuleDef[] = [
  { key: "capital", label: "Capital planning", description: "Department capital requests, the funded plan, staff portal and the public Capital page.", defaultMode: "on" },
  { key: "checkbook", label: "Open Checkbook", description: "Vendor payment uploads, review queue and the public Checkbook page.", defaultMode: "on" },
  { key: "budget", label: "Budget development", description: "Department operating-budget requests by account line, review and recommended amounts.", defaultMode: "off" },
  { key: "departments", label: "Department pages", description: "A page for each department with its mission, goals, performance measures, and budget and staffing summary. Nothing is public until an administrator publishes it.", defaultMode: "off" },
  { key: "personnel", label: "Personnel budgeting", description: "Position-level staffing requests (FTE, pay rate and cost) inside each department's budget request. Needs Budget development. Pay by position is shown on public department pages.", defaultMode: "off" },
  ...TRANSPARENCY.map(m => ({key:m.key,label:m.label,description:m.description,defaultMode:"off" as const})),
  // New modules go here with defaultMode: "off".
];

export type ModuleKey = string;
export const moduleDef = (key: string) => MODULES.find(m => m.key === key);
export const isModuleMode = (v: unknown): v is ModuleMode => v === "off" || v === "admin" || v === "on";

/** Turns the stored JSON into a mode for every known module (unknown or invalid entries fall back to the default). */
export function parseModuleSettings(json: string | null | undefined): Record<string, ModuleMode> {
  let stored: Record<string, unknown> = {};
  try {
    const p = json && json.trim() ? JSON.parse(json) : {};
    if (p && typeof p === "object" && !Array.isArray(p)) stored = p as Record<string, unknown>;
  } catch { /* fall back to defaults */ }
  const out: Record<string, ModuleMode> = {};
  for (const m of MODULES) out[m.key] = isModuleMode(stored[m.key]) ? (stored[m.key] as ModuleMode) : m.defaultMode;
  return out;
}

/** Merges requested changes into the stored settings; ignores unknown modules and invalid modes. */
export function applyModuleChanges(json: string | null | undefined, changes: Record<string, unknown>): string {
  const current = parseModuleSettings(json);
  for (const m of MODULES) if (isModuleMode(changes[m.key])) current[m.key] = changes[m.key] as ModuleMode;
  return JSON.stringify(current);
}

/** Can this viewer use a module that is set to `mode`? */
export function canAccessMode(mode: ModuleMode, isAdmin: boolean): boolean {
  return mode === "on" || (mode === "admin" && isAdmin);
}

/** Admin menu items that belong to a module, so the menu can hide them when the module is off. */
export const MODULE_ADMIN_HREFS: Record<string, string[]> = {
  capital: ["/admin/capital"],
  checkbook: ["/admin/checkbook"],
  budget: ["/admin/budget", "/admin/budget/personnel"],
  personnel: ["/admin/budget/personnel"],
  departments: ["/admin/departments"],
};
