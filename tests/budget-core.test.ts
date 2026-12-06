import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSeedGroups, capabilitiesFor, cycleOpenNow, makeDeptCode, missingJustifications, parseAmountInput, planLineEdits, totals, type ExistingLine } from "../src/lib/budget/core";
import type { Actor } from "../src/lib/capital/permissions";
import type { BudgetActor } from "../src/lib/budget/core";

const admin: Actor = { kind: "admin", id: "a", name: "A", email: "a@x.gov", townId: "t", departmentIds: [] };
const head: BudgetActor = { kind: "staff", id: "s", name: "S", email: "s@x.gov", townId: "t", departmentIds: [], budgetRoles: { d1: "preparer" } };
const viewer: BudgetActor = { ...head, budgetRoles: { d1: "viewer" } };
const capitalOnly: BudgetActor = { ...head, departmentIds: ["d1"], budgetRoles: {} };
const open = { status: "open", deadline: null };
const line = (o: Partial<ExistingLine> = {}): ExistingLine => ({ id: "l1", accountNumber: "010-113-57300", description: "ACTUARIAL", baselineAmount: 5000, requestedAmount: 5000, recommendedAmount: null, justification: "", isNew: false, ...o });

test("cycle open: status and deadline (inclusive of the whole deadline day)", () => {
  assert.equal(cycleOpenNow({ status: "closed", deadline: null }), false);
  assert.equal(cycleOpenNow(open), true);
  assert.equal(cycleOpenNow({ status: "open", deadline: "2026-12-10" }, new Date("2026-12-10T20:00:00")), true);
  assert.equal(cycleOpenNow({ status: "open", deadline: "2026-12-10" }, new Date("2026-12-11T00:30:00")), false);
});

test("department head can edit own draft or returned request only while open", () => {
  for (const status of ["draft", "returned"]) assert.equal(capabilitiesFor(head, { departmentId: "d1", status }, open).canEditRequests, true);
  for (const status of ["submitted", "recommended"]) {
    const c = capabilitiesFor(head, { departmentId: "d1", status }, open);
    assert.equal(c.canEditRequests, false); assert.ok(c.readOnlyReason);
  }
  assert.equal(capabilitiesFor(head, { departmentId: "d1", status: "draft" }, { status: "closed", deadline: null }).canEditRequests, false);
});

test("department head can never see another department, set recommended amounts, or review", () => {
  assert.equal(capabilitiesFor(head, { departmentId: "d2", status: "draft" }, open).canView, false);
  const c = capabilitiesFor(head, { departmentId: "d1", status: "draft" }, open);
  assert.equal(c.canEditRecommended, false); assert.equal(c.canRecommend, false); assert.equal(c.canReturn, false); assert.equal(c.canEditStructure, false);
  assert.equal(capabilitiesFor(null, { departmentId: "d1", status: "draft" }, open).canView, false);
});

test("admin can do everything regardless of cycle state, with sensible transitions", () => {
  const closed = { status: "closed", deadline: null };
  const c = capabilitiesFor(admin, { departmentId: "d1", status: "submitted" }, closed);
  assert.equal(c.canEditRequests && c.canEditRecommended && c.canEditStructure, true);
  assert.equal(c.canReturn && c.canRecommend, true);
  assert.equal(c.canSubmit, false);
  assert.equal(capabilitiesFor(admin, { departmentId: "d1", status: "recommended" }, closed).canReopen, true);
});

test("amount parsing", () => {
  assert.equal(parseAmountInput("$12,345.5"), 12345.5);
  assert.equal(parseAmountInput(" 0 "), 0);
  assert.equal(parseAmountInput(7), 7);
  for (const bad of ["abc", "", "1e9", "12.3.4", NaN, Infinity, 1e13, null, undefined, {}]) assert.equal(parseAmountInput(bad), null, String(bad));
});

test("totals and percent change", () => {
  const t = totals([{ baselineAmount: 100, requestedAmount: 120, recommendedAmount: null }, { baselineAmount: 100, requestedAmount: 80, recommendedAmount: 90 }]);
  assert.deepEqual([t.baseline, t.requested, t.recommended, t.requestedChange, t.requestedPct], [200, 200, 210, 0, 0]);
  assert.equal(totals([{ baselineAmount: 0, requestedAmount: 5, recommendedAmount: null }]).requestedPct, null);
});

test("seeding groups last year's rows by department and account, summing duplicates", () => {
  const g = buildSeedGroups([
    { department: "Town Moderator", departmentCode: "114", objectCode: "010-114-52000", lineItem: "GENERAL EXPENSES", amount: 400 },
    { department: "Professional Services", departmentCode: "113", objectCode: "010-113-57900", lineItem: "ANNUAL AUDIT", amount: 40000 },
    { department: "Professional Services", departmentCode: "113", objectCode: "010-113-57900", lineItem: "ANNUAL AUDIT", amount: 17000 },
    { department: null, departmentCode: "999", objectCode: "010-999-1", lineItem: "X", amount: 1 },
    { department: null, departmentCode: null, objectCode: null, lineItem: null, amount: 5 },
  ]);
  assert.deepEqual(g.map(x => x.departmentName), ["999", "Professional Services", "Town Moderator"]);
  assert.equal(g[1].lines.length, 1); assert.equal(g[1].lines[0].baselineAmount, 57000);
});

test("department codes are short, unique and never empty", () => {
  assert.equal(makeDeptCode("Public Works", new Set()), "PUBL");
  assert.equal(makeDeptCode("Public Works", new Set(["PUBL"])), "PUBL2");
  assert.equal(makeDeptCode("!!!", new Set()), "DEPT");
});

test("department head edits: request and justification only; structure and recommended are protected", () => {
  const caps = capabilitiesFor(head, { departmentId: "d1", status: "draft" }, open);
  const r = planLineEdits(caps, [line()], [{ id: "l1", requestedAmount: "6,000", justification: "Audit cost rising", accountNumber: "HACK", description: "HACK", baselineAmount: 1, recommendedAmount: 99999 }]);
  assert.deepEqual(r.errors, []);
  assert.equal(r.patches.length, 1);
  assert.deepEqual(r.patches[0].data, { requestedAmount: 6000, justification: "Audit cost rising" });
});

test("department head cannot edit when locked", () => {
  const caps = capabilitiesFor(head, { departmentId: "d1", status: "submitted" }, open);
  const r = planLineEdits(caps, [line()], [{ id: "l1", requestedAmount: 1 }, { accountNumber: "X", description: "Y", requestedAmount: 5 }]);
  assert.equal(r.patches.length, 0); assert.equal(r.creates.length, 0); assert.ok(r.errors.length >= 2);
});

test("new lines: validated, flagged as new, baseline forced to 0 for departments", () => {
  const caps = capabilitiesFor(head, { departmentId: "d1", status: "draft" }, open);
  const r = planLineEdits(caps, [], [{ accountNumber: "010-1-1", description: "New software", requestedAmount: "2500", baselineAmount: 9999 }, { accountNumber: "", description: "no acct" }, { accountNumber: "A", description: "B", requestedAmount: -5 }]);
  assert.equal(r.creates.length, 1);
  assert.equal(r.creates[0].baselineAmount, 0); assert.equal(r.creates[0].isNew, true); assert.equal(r.errors.length, 2);
});

test("departments can delete only lines they added; admin can delete any", () => {
  const caps = capabilitiesFor(head, { departmentId: "d1", status: "draft" }, open);
  const lines = [line({ id: "old" }), line({ id: "mine", isNew: true })];
  const r = planLineEdits(caps, lines, [{ id: "old", delete: true }, { id: "mine", delete: true }]);
  assert.deepEqual(r.deletes, ["mine"]); assert.equal(r.errors.length, 1);
  const a = planLineEdits(capabilitiesFor(admin, { departmentId: "d1", status: "submitted" }, open), lines, [{ id: "old", delete: true }]);
  assert.deepEqual(a.deletes, ["old"]);
});

test("admin sets recommended amounts (and can clear them) and edits structure", () => {
  const caps = capabilitiesFor(admin, { departmentId: "d1", status: "submitted" }, open);
  const r = planLineEdits(caps, [line({ recommendedAmount: 4000 })], [{ id: "l1", recommendedAmount: "4,500", description: "Actuarial svc" }]);
  assert.deepEqual(r.patches[0].data, { recommendedAmount: 4500, description: "Actuarial svc" });
  const c = planLineEdits(caps, [line({ recommendedAmount: 4000 })], [{ id: "l1", recommendedAmount: null }]);
  assert.deepEqual(c.patches[0].data, { recommendedAmount: null });
});

test("unknown line ids are rejected, not applied", () => {
  const caps = capabilitiesFor(admin, { departmentId: "d1", status: "draft" }, open);
  const r = planLineEdits(caps, [line()], [{ id: "ghost", requestedAmount: 1 }]);
  assert.equal(r.patches.length, 0); assert.equal(r.errors.length, 1);
});

test("big changes need a justification before submitting", () => {
  const lines = [line({ id: "a", accountNumber: "A", requestedAmount: 9000 }), line({ id: "b", accountNumber: "B", requestedAmount: 5200 }), line({ id: "c", accountNumber: "C", requestedAmount: 9000, justification: "reason" })];
  assert.deepEqual(missingJustifications(lines), ["A"]);
});

test("budget access comes only from budget roles, never from capital membership", () => {
  assert.equal(capabilitiesFor(capitalOnly, { departmentId: "d1", status: "draft" }, open).canView, false);
});

test("a viewer can see the request but never change, submit or review it", () => {
  for (const status of ["draft", "submitted", "returned", "recommended"]) {
    const c = capabilitiesFor(viewer, { departmentId: "d1", status }, open);
    assert.equal(c.canView, true, status);
    assert.equal(c.canEditRequests || c.canAddLines || c.canSubmit || c.canRecommend || c.canReturn || c.canEditRecommended || c.canEditStructure, false, status);
    assert.ok(c.readOnlyReason);
  }
  const r = planLineEdits(capabilitiesFor(viewer, { departmentId: "d1", status: "draft" }, open), [line()], [{ id: "l1", requestedAmount: 1 }, { accountNumber: "A", description: "B" }]);
  assert.equal(r.patches.length + r.creates.length, 0);
});

test("a preparer in one department has no access to another", () => {
  assert.equal(capabilitiesFor(head, { departmentId: "d2", status: "draft" }, open).canView, false);
});
