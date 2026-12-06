import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanGoal, cleanMeasure, cleanMeasureValue, cleanProfile, completeness, contentHash, formatValue, slugify, trend, uniqueSlug, type Content } from "../src/lib/departments/core";

test("slugs are URL-safe, readable and unique", () => {
  assert.equal(slugify("Public Works & Highway"), "public-works-and-highway");
  assert.equal(slugify("  !!!  "), "department");
  assert.equal(uniqueSlug("Library", new Set(["library", "library-2"])), "library-3");
});

test("profile input is trimmed, limited and the email is validated", () => {
  const r = cleanProfile({ mission: "  Serve  ", services: "x".repeat(5000), contactEmail: "nope", bogus: "ignored" });
  assert.equal(r.data.mission, "Serve"); assert.equal(r.data.services!.length, 4000);
  assert.equal(r.errors.length, 1); assert.equal("bogus" in r.data, false);
  assert.deepEqual(cleanProfile({ contactEmail: "dpw@suttonma.gov" }).errors, []);
  assert.deepEqual(cleanProfile({ contactEmail: "" }).errors, []);
});

test("goals need a title and a fiscal year; unknown kinds and statuses fall back safely", () => {
  assert.ok(cleanGoal({ title: "", fiscalYear: "2029" }).error);
  assert.ok(cleanGoal({ title: "Pave roads", fiscalYear: "29" }).error);
  const g = cleanGoal({ title: "Pave roads", fiscalYear: 2029, kind: "weird", status: "weird" }).data!;
  assert.deepEqual([g.kind, g.status, g.fiscalYear], ["goal", "planned", "2029"]);
  assert.equal(cleanGoal({ title: "Done", fiscalYear: "2028", kind: "accomplishment", status: "achieved" }).data!.kind, "accomplishment");
});

test("measures and their values", () => {
  assert.ok(cleanMeasure({ name: " " }).error);
  const m = cleanMeasure({ name: "Potholes repaired", unit: "bogus", betterWhen: "up" }).data!;
  assert.deepEqual([m.unit, m.category, m.betterWhen], ["number", "workload", "up"]);
  const v = cleanMeasureValue({ fiscalYear: "2028", actual: "1,250", target: "" }).data!;
  assert.deepEqual([v.actual, v.target], [1250, null]);
  assert.equal(cleanMeasureValue({ fiscalYear: "2028", actual: "12abc" }).data, undefined);
  assert.ok(cleanMeasureValue({ fiscalYear: "x", actual: 1 }).error);
  assert.equal(cleanMeasureValue({ fiscalYear: "2028", actual: "94.5%" }).data!.actual, 94.5);
});

test("values format by unit", () => {
  assert.equal(formatValue("percent", 94.5), "94.5%");
  assert.equal(formatValue("percent", 95), "95%");
  assert.equal(formatValue("dollars", 1234.4), "$1,234");
  assert.equal(formatValue("number", 12500), "12,500");
  assert.equal(formatValue("days", 3), "3 days");
  assert.equal(formatValue("number", null), "–");
});

test("trend respects which direction is better", () => {
  const v = (a: number, b: number) => [{ fiscalYear: "2027", actual: a }, { fiscalYear: "2028", actual: b }];
  assert.equal(trend(v(10, 12), "up"), "improving");
  assert.equal(trend(v(10, 12), "down"), "declining");
  assert.equal(trend(v(12, 10), "down"), "improving");
  assert.equal(trend(v(10, 10), "up"), "steady");
  assert.equal(trend(v(10, 12), "none"), "unknown");
  assert.equal(trend([{ fiscalYear: "2028", actual: 5 }], "up"), "unknown");
  assert.equal(trend([{ fiscalYear: "2028", actual: 5 }, { fiscalYear: "2027", actual: null }], "up"), "unknown");
});

const base: Content = { name: "DPW", slug: "dpw", mission: "m", services: "s", headName: "A", headTitle: "", contactEmail: "", contactPhone: "", location: "", goals: [], measures: [], staffing: null };
test("the content fingerprint changes when anything public changes", () => {
  assert.equal(contentHash(base), contentHash({ ...base }));
  assert.notEqual(contentHash(base), contentHash({ ...base, mission: "m2" }));
  assert.notEqual(contentHash(base), contentHash({ ...base, goals: [{ fiscalYear: "2029", kind: "goal", title: "t", description: "", townGoal: "", status: "planned" }] }));
});

test("completeness lists what a page is still missing", () => {
  const c = completeness({ ...base, mission: "", goals: [{ fiscalYear: "2029", kind: "goal", title: "t", description: "", townGoal: "", status: "planned" }] });
  assert.deepEqual(c.missing, ["Mission", "Accomplishments", "Performance measures"]); assert.equal(c.done, 3);
  assert.equal(completeness({ ...base, goals: [{ fiscalYear: "2029", kind: "goal", title: "t", description: "", townGoal: "", status: "x" }, { fiscalYear: "2028", kind: "accomplishment", title: "t", description: "", townGoal: "", status: "achieved" }], measures: [{ name: "n", description: "", unit: "number", category: "workload", betterWhen: "up", values: [] }] }).missing.length, 0);
});
