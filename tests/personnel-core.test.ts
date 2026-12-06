import { test } from "node:test";
import assert from "node:assert/strict";
import { adjustRate, effective, parsePositionsCsv, planPositionEdits, positionCost, positionsNeedingExplanation, summarize, type PositionRow } from "../src/lib/personnel/core";
import { capabilitiesFor, type BudgetActor } from "../src/lib/budget/core";

const open = { status: "open", deadline: null };
const admin: BudgetActor = { kind: "admin", id: "a", name: "A", email: "a@x.gov", townId: "t", departmentIds: [] };
const prep: BudgetActor = { kind: "staff", id: "s", name: "S", email: "s@x.gov", townId: "t", departmentIds: [], budgetRoles: { d1: "preparer" } };
const viewer: BudgetActor = { ...prep, budgetRoles: { d1: "viewer" } };
const caps = (a: BudgetActor, status = "draft") => capabilitiesFor(a, { departmentId: "d1", status }, open);
const pos = (o: Partial<PositionRow> = {}): PositionRow => ({ id: "p1", title: "Highway Foreman", payGroup: "Teamsters", grade: "7", step: "3", baseline: { fte: 1, rate: 70000, otherPay: 1000 }, requested: { fte: 1, rate: 70000, otherPay: 1000, justification: "" }, recommended: null, ...o });

test("cost = FTE x rate + other pay, rounded to cents", () => {
  assert.equal(positionCost(1, 70000, 1000), 71000);
  assert.equal(positionCost(0.5, 70001, 0), 35000.5);
  assert.equal(positionCost(0, 70000, 0), 0);
});

test("the recommended figure falls back to the request", () => {
  assert.deepEqual(effective(pos()), { fte: 1, rate: 70000, otherPay: 1000 });
  assert.equal(effective(pos({ recommended: { fte: 0.5, rate: 70000, otherPay: 0 } })).fte, 0.5);
});

test("summary totals FTE and cost for adopted, requested and recommended", () => {
  const rows = [pos(), pos({ id: "p2", baseline: null, requested: { fte: 1, rate: 50000, otherPay: 0, justification: "new need" }, recommended: { fte: 0.5, rate: 50000, otherPay: 0 } })];
  const s = summarize(rows);
  assert.deepEqual(s.baseline, { fte: 1, cost: 71000 });
  assert.deepEqual(s.requested, { fte: 2, cost: 121000 });
  assert.deepEqual(s.recommended, { fte: 1.5, cost: 96000 });
  assert.equal(s.requestedChange, 50000);
});

test("COLA and step adjustments", () => {
  assert.equal(adjustRate(70000, 2.5), 71750);
  assert.equal(adjustRate(70000, 2, 3), 73542);
  assert.equal(adjustRate(70000, 0), 70000);
});

test("a department preparer may change FTE, other pay and the explanation, but never the pay rate or title", () => {
  const r = planPositionEdits(caps(prep), [pos()], [{ id: "p1", fte: "0.5", otherPay: "1,500", justification: "Part-time", rate: 99999, title: "Boss", recFte: 9 }]);
  assert.deepEqual(r.patches[0].year, { fte: 0.5, otherPay: 1500, justification: "Part-time" });
  assert.equal(r.patches[0].position, undefined);
  assert.equal(r.errors.length, 1); assert.match(r.errors[0], /pay rates are set/i);
});

test("the reviewer can set rates, titles and recommended figures, and clear a recommendation", () => {
  const r = planPositionEdits(caps(admin, "submitted"), [pos({ recommended: { fte: 1, rate: 70000, otherPay: 0 } })], [{ id: "p1", rate: 71750, title: "Highway Superintendent", recFte: 0.75, recRate: "", recOtherPay: 500 }]);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.patches[0].year, { rate: 71750, recFte: 0.75, recRate: null, recOtherPay: 500 });
  assert.deepEqual(r.patches[0].position, { title: "Highway Superintendent" });
});

test("nobody without edit rights can change anything", () => {
  for (const a of [viewer, prep]) {
    const c = a === viewer ? caps(a) : caps(a, "submitted");
    const r = planPositionEdits(c, [pos()], [{ id: "p1", fte: 3 }, { title: "New", fte: 1 }]);
    assert.equal(r.patches.length + r.creates.length, 0); assert.ok(r.errors.length >= 1);
  }
});

test("FTE and money validation", () => {
  const c = caps(prep);
  for (const bad of ["abc", -1, 25, ""]) assert.ok(planPositionEdits(c, [pos()], [{ id: "p1", fte: bad }]).errors.length, String(bad));
  assert.ok(planPositionEdits(c, [pos()], [{ id: "p1", otherPay: -5 }]).errors.length);
});

test("requesting a new position", () => {
  const r = planPositionEdits(caps(prep), [], [{ title: "Part-time clerk", fte: 0.5, rate: "42000", justification: "Front-counter coverage" }, { title: "" }, { title: "Bad", fte: 99 }]);
  assert.equal(r.creates.length, 1); assert.deepEqual([r.creates[0].fte, r.creates[0].rate], [0.5, 42000]); assert.equal(r.errors.length, 2);
});

test("deleting: departments only their own new requests; the reviewer anything", () => {
  const rows = [pos(), pos({ id: "p2", baseline: null })];
  const d = planPositionEdits(caps(prep), rows, [{ id: "p1", delete: true }, { id: "p2", delete: true }]);
  assert.deepEqual(d.deletes, ["p2"]); assert.equal(d.errors.length, 1);
  assert.deepEqual(planPositionEdits(caps(admin), rows, [{ id: "p1", delete: true }]).deletes, ["p1"]);
});

test("unknown ids are rejected", () => {
  assert.equal(planPositionEdits(caps(admin), [pos()], [{ id: "ghost", fte: 1 }]).errors.length, 1);
});

test("changes and new positions need an explanation before submitting", () => {
  assert.deepEqual(positionsNeedingExplanation([pos()]), []);
  assert.deepEqual(positionsNeedingExplanation([pos({ requested: { fte: 0.5, rate: 70000, otherPay: 1000, justification: "" } })]), ["Highway Foreman"]);
  assert.deepEqual(positionsNeedingExplanation([pos({ requested: { fte: 0.5, rate: 70000, otherPay: 1000, justification: "Reduced hours" } })]), []);
  assert.deepEqual(positionsNeedingExplanation([pos({ baseline: null })]), ["Highway Foreman"]);
});

test("importing a positions spreadsheet: flexible headers, quotes, blanks and helpful errors", () => {
  const csv = `Department,Position Title,Union,Grade,Step,FTE,Annual Salary,Stipend\nPublic Works,"Foreman, Highway",Teamsters,7,3,1,"$70,000",1000\nPublic Works,Laborer,Teamsters,4,1,,52000.50,\n,,,,,,,\nLibrary,Director,Non-union,,,0.5,40000,`;
  const r = parsePositionsCsv(csv);
  assert.deepEqual(r.errors, []);
  assert.equal(r.rows.length, 3);
  assert.deepEqual([r.rows[0].title, r.rows[0].rate, r.rows[0].otherPay, r.rows[0].payGroup], ["Foreman, Highway", 70000, 1000, "Teamsters"]);
  assert.equal(r.rows[1].fte, 1);                         // blank FTE means full time
  assert.equal(r.rows[2].fte, 0.5);
  assert.ok(parsePositionsCsv("Name,Pay\nA,1").errors.length);                      // missing required columns
  const bad = parsePositionsCsv("Department,Title,Salary,FTE\nDPW,Clerk,lots,1\nDPW,Aide,30000,50\n,Orphan,1,1");
  assert.equal(bad.rows.length, 0); assert.equal(bad.errors.length, 3);
  assert.ok(parsePositionsCsv("Department,Title,Salary\n").errors.length);          // header only
});
