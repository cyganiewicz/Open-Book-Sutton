// Which copy of OpenBook is this? Set APP_ENV=staging in the staging environment's Railway variables.
// Production needs no variable. Staging is a safe place to try features: it hides itself from search
// engines, skips analytics, shows a banner, and never emails real people.
//
//   APP_ENV=staging            turns staging safeguards on
//   STAGING_EMAIL_TO=you@...   optional – staging emails are redirected to this one address instead of being blocked
//
// Pure functions take the environment as a parameter so they can be tested.

type Env = Record<string, string | undefined>;

export const isStaging = (env: Env = process.env): boolean => (env["APP_ENV"] || "").trim().toLowerCase() === "staging";

export type StagingEmailPlan =
  | { mode: "normal" }
  | { mode: "redirect"; to: string }
  | { mode: "block" };

export function stagingEmailPlan(env: Env = process.env): StagingEmailPlan {
  if (!isStaging(env)) return { mode: "normal" };
  const to = (env["STAGING_EMAIL_TO"] || "").trim();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to) ? { mode: "redirect", to } : { mode: "block" };
}

/** What Admin → Email shows so nobody is surprised by silent emails on staging. */
export function stagingSummary(env: Env = process.env) {
  const plan = stagingEmailPlan(env);
  return { staging: isStaging(env), emailMode: plan.mode, redirectTo: plan.mode === "redirect" ? plan.to : null };
}
