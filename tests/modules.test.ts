import { test } from "node:test";
import assert from "node:assert/strict";
import { MODULES, applyModuleChanges, canAccessMode, parseModuleSettings } from "../src/lib/modules/registry";
import { isStaging, stagingEmailPlan, stagingSummary } from "../src/lib/environment";

test("empty or broken settings give every module its default", () => {
  for (const input of ["", "   ", "not json", "[]", "null", "42", undefined, null]) {
    const s = parseModuleSettings(input as string | null | undefined);
    for (const m of MODULES) assert.equal(s[m.key], m.defaultMode, `${String(input)} → ${m.key}`);
  }
});

test("modules that were live before switches existed default to On, so nothing regresses", () => {
  const s = parseModuleSettings("");
  assert.equal(s.capital, "on");
  assert.equal(s.checkbook, "on");
});

test("every module declared 'new' must default to Off (guard for future additions)", () => {
  const LIVE_BEFORE_SWITCHES = new Set(["capital", "checkbook"]);
  for (const m of MODULES) if (!LIVE_BEFORE_SWITCHES.has(m.key)) assert.equal(m.defaultMode, "off", `${m.key} must ship Off`);
});

test("stored modes are honored; invalid values and unknown modules are ignored", () => {
  const s = parseModuleSettings(JSON.stringify({ capital: "admin", checkbook: "banana", ghost: "on" }));
  assert.equal(s.capital, "admin");
  assert.equal(s.checkbook, "on");
  assert.equal("ghost" in s, false);
});

test("applyModuleChanges merges, validates and keeps the rest", () => {
  const start = JSON.stringify({ capital: "admin" });
  const next = parseModuleSettings(applyModuleChanges(start, { checkbook: "off", capital: "nope", ghost: "on" }));
  assert.equal(next.capital, "admin");   // invalid change ignored
  assert.equal(next.checkbook, "off");
  assert.equal("ghost" in next, false);
});

test("access rules: On = everyone, Admins only = admins, Off = nobody", () => {
  assert.equal(canAccessMode("on", false), true);
  assert.equal(canAccessMode("on", true), true);
  assert.equal(canAccessMode("admin", false), false);
  assert.equal(canAccessMode("admin", true), true);
  assert.equal(canAccessMode("off", false), false);
  assert.equal(canAccessMode("off", true), false);
});

test("staging detection", () => {
  assert.equal(isStaging({}), false);
  assert.equal(isStaging({ APP_ENV: "production" }), false);
  assert.equal(isStaging({ APP_ENV: "staging" }), true);
  assert.equal(isStaging({ APP_ENV: " Staging " }), true);
});

test("staging email: production sends normally; staging blocks or redirects, never sends to real recipients", () => {
  assert.deepEqual(stagingEmailPlan({}), { mode: "normal" });
  assert.deepEqual(stagingEmailPlan({ APP_ENV: "staging" }), { mode: "block" });
  assert.deepEqual(stagingEmailPlan({ APP_ENV: "staging", STAGING_EMAIL_TO: "bad address" }), { mode: "block" });
  assert.deepEqual(stagingEmailPlan({ APP_ENV: "staging", STAGING_EMAIL_TO: "me@suttonma.gov" }), { mode: "redirect", to: "me@suttonma.gov" });
  // STAGING_EMAIL_TO alone must not change production behaviour
  assert.deepEqual(stagingEmailPlan({ STAGING_EMAIL_TO: "me@suttonma.gov" }), { mode: "normal" });
  assert.equal(stagingSummary({ APP_ENV: "staging", STAGING_EMAIL_TO: "me@suttonma.gov" }).redirectTo, "me@suttonma.gov");
});
