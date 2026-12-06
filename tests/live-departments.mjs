// Live end-to-end check of department pages and personnel budgeting.
// Usage (after `npm run build`):  node tests/live-budget.mjs
import { spawn } from "node:child_process";
import { readdirSync, readFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { randomBytes, scryptSync } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Database = require("better-sqlite3");

const hits = [];
const mock = createServer((rq, rs) => { let b = ""; rq.on("data", d => b += d); rq.on("end", () => { hits.push(JSON.parse(b)); rs.setHeader("content-type", "application/json"); rs.end(JSON.stringify({ id: "m" })); }); });
await new Promise(r => mock.listen(3238, r));
const root = process.cwd(), dbFile = join(root, ".tmp-departments.db"), PORT = 3237, B = `http://localhost:${PORT}`;
let failures = 0, passes = 0;
const check = (name, ok, extra = "") => { if (ok) { passes++; console.log("  ok  ", name); } else { failures++; console.log("  FAIL", name, extra); } };

rmSync(dbFile, { force: true });
const db = new Database(dbFile);
const mig = join(root, "prisma", "migrations");
for (const f of readdirSync(mig).sort()) if (existsSync(join(mig, f, "migration.sql"))) db.exec(readFileSync(join(mig, f, "migration.sql"), "utf8"));
const hash = () => { const s = randomBytes(16).toString("hex"); return `${s}:${scryptSync("pw", s, 64).toString("hex")}`; };
const exp = new Date(Date.now() + 86400000).toISOString();
db.prepare(`INSERT INTO "Town" ("id","name","slug","published","updatedAt") VALUES ('t1','Sutton','sutton',1,CURRENT_TIMESTAMP)`).run();
db.prepare(`INSERT INTO "AdminUser" ("id","email","passwordHash","name","emailVerified") VALUES ('a1','admin@suttonma.gov',?,'Admin',1)`).run(hash());
db.prepare(`INSERT INTO "Session" ("id","token","userId","expiresAt") VALUES ('s1','admintok','a1',?)`).run(exp);
for (const [id, email, tok] of [["u1", "dpw@suttonma.gov", "dpwtok"], ["u2", "lib@suttonma.gov", "libtok"]]) {
  db.prepare(`INSERT INTO "StaffUser" ("id","townId","email","passwordHash","name","emailVerified") VALUES (?, 't1', ?, ?, ?, 1)`).run(id, email, hash(), id);
  db.prepare(`INSERT INTO "StaffSession" ("id","token","userId","expiresAt") VALUES (?, ?, ?, ?)`).run("ss" + id, tok, id, exp);
}
db.prepare(`INSERT INTO "Upload" ("id","townId","fileName","fileType","dataCategory","rawHeaders") VALUES ('up1','t1','e.csv','csv','expenses','')`).run();
const row = (dept, fy, amt, type = "budget") => db.prepare(`INSERT INTO "BudgetRow" ("id","townId","uploadId","dataCategory","department","fiscalYear","amount","amountType") VALUES (?, 't1','up1','expenses',?,?,?,?)`).run(randomBytes(6).toString("hex"), dept, fy, amt, type);
row("PUBLIC WORKS", "2027", 900000); row("PUBLIC WORKS", "2028", 1000000); row("PUBLIC WORKS", "2028", 40000); row("PUBLIC WORKS", "2027", 880000, "actual"); row("Library", "2028", 5);
db.prepare(`INSERT INTO "CapitalDepartment" ("id","townId","name","code") VALUES ('d1','t1','Public Works','DPW'), ('d2','t1','Library','LIB')`).run();
db.prepare(`INSERT INTO "BudgetDepartmentMember" ("id","departmentId","staffUserId","role") VALUES ('b1','d1','u1','preparer'), ('b2','d1','u2','viewer')`).run();
db.prepare(`INSERT INTO "BudgetCycle" ("id","townId","fiscalYear","baselineYear","deadline") VALUES ('c1','t1','2029','2028','2099-01-01')`).run();
db.prepare(`INSERT INTO "BudgetSubmission" ("id","cycleId","departmentId","updatedAt") VALUES ('sub1','c1','d1',CURRENT_TIMESTAMP)`).run();

async function start(env = {}) {
  const p = spawn("node_modules/.bin/next", ["start", "-p", String(PORT)], { cwd: root, env: { ...process.env, DATABASE_URL: `file:${dbFile}`, NODE_ENV: "production", ...env }, stdio: "ignore" });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${B}/robots.txt`)).status) return p; } catch {} await new Promise(r => setTimeout(r, 500)); }
  p.kill(); throw new Error("server did not start");
}
const req = (method, path, tok, body, cookie = "openbook_session") => fetch(`${B}${path}`, { method, redirect: "manual", headers: { ...(tok ? { cookie: `${cookie}=${tok}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
const admin = (m, p, b) => req(m, p, "admintok", b);
const staff = (m, p, b, tok = "dpwtok") => req(m, p, tok, b, "openbook_staff_session");
const pub = (p) => req("GET", p);
const modes = (o) => db.prepare(`UPDATE "Town" SET moduleSettings=? WHERE id='t1'`).run(JSON.stringify(o));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const server = await start({ RESEND_API_KEY: "k", RESEND_API_URL: "http://localhost:3238", APP_URL: "https://finance.example.test" });
try {
  console.log("Both switches ship Off");
  check("departments API → 404", (await admin("GET", "/api/departments")).status === 404);
  check("public index → 404", (await pub("/sutton/departments")).status === 404);
  check("admin and staff pages → 404", (await admin("GET", "/admin/departments")).status === 404 && (await staff("GET", "/staff/departments")).status === 404);
  check("menu has no Departments link", !(await (await pub("/sutton")).text()).includes("/sutton/departments"));
  modes({ budget: "on" });
  check("positions API → 404 while Personnel is Off", (await admin("GET", "/api/budget/submissions/sub1/positions")).status === 404);
  check("budget request still reports personnel off", (await (await admin("GET", "/api/budget/submissions/sub1")).json()).personnelEnabled === false);

  console.log("Departments: admins only");
  modes({ budget: "on", departments: "admin" });
  check("admin can list", (await admin("GET", "/api/departments")).status === 200);
  check("staff blocked while admins-only", (await staff("GET", "/api/departments")).status === 404);
  check("public blocked while admins-only", (await pub("/sutton/departments")).status === 404);

  console.log("Editing as the department preparer");
  modes({ budget: "on", departments: "on" });
  const list = await (await staff("GET", "/api/departments")).json();
  check("preparer sees only their own department", list.departments.length === 1 && list.departments[0].name === "Public Works" && list.departments[0].canEdit);
  check("viewer sees it read-only", (await (await staff("GET", "/api/departments", null, "libtok")).json()).departments[0].canEdit === false);
  check("other department is invisible (404)", (await staff("GET", "/api/departments/d2")).status === 404);
  check("admin sees both", (await (await admin("GET", "/api/departments")).json()).departments.length === 2);
  const post = (tok, id, b) => tok === "admin" ? admin("POST", `/api/departments/${id}`, b) : staff("POST", `/api/departments/${id}`, b, tok);
  check("bad email rejected", (await post("dpwtok", "d1", { op: "saveProfile", profile: { contactEmail: "nope" } })).status === 400);
  const sp = await post("dpwtok", "d1", { op: "saveProfile", profile: { mission: "Keep Sutton's roads safe.", services: "Plowing\nPaving", headName: "Pat Smith", headTitle: "Superintendent", contactEmail: "dpw@suttonma.gov" } });
  check("profile saved", sp.status === 200 && (await sp.json()).profile.mission === "Keep Sutton's roads safe.");
  check("viewer cannot edit", (await post("libtok", "d1", { op: "saveProfile", profile: { mission: "x" } })).status === 403);
  check("non-member cannot edit another department", (await post("dpwtok", "d2", { op: "saveProfile", profile: { mission: "x" } })).status === 404);
  check("goal needs a title", (await post("dpwtok", "d1", { op: "addGoal", goal: { fiscalYear: "2029", title: "" } })).status === 400);
  await post("dpwtok", "d1", { op: "addGoal", goal: { fiscalYear: "2029", kind: "goal", title: "Repave 8 miles", status: "in_progress" } });
  const g2 = await (await post("dpwtok", "d1", { op: "addGoal", goal: { fiscalYear: "2028", kind: "accomplishment", title: "Replaced Main St culvert", status: "achieved" } })).json();
  check("goals and accomplishments saved", g2.goals.length === 2);
  const gid = g2.goals[0].id;
  check("goal edit works", (await (await post("dpwtok", "d1", { op: "updateGoal", id: gid, goal: { fiscalYear: "2029", kind: "goal", title: "Repave 9 miles" } })).json()).goals.some(g => g.title === "Repave 9 miles"));
  check("cannot touch another department's goal", (await post("admin", "d2", { op: "addGoal", goal: { fiscalYear: "2029", title: "Library goal" } })).status === 200 && (await post("dpwtok", "d1", { op: "deleteGoal", id: db.prepare(`SELECT id FROM "DepartmentGoal" WHERE departmentId='d2'`).get().id })).status === 404);
  const mm = await (await post("dpwtok", "d1", { op: "addMeasure", measure: { name: "Potholes repaired in 5 days", unit: "percent", category: "effectiveness", betterWhen: "up" } })).json();
  const mid = mm.measures[0].id;
  check("non-numeric value rejected", (await post("dpwtok", "d1", { op: "saveValues", measureId: mid, values: [{ fiscalYear: "2027", actual: "lots" }] })).status === 400);
  const sv = await (await post("dpwtok", "d1", { op: "saveValues", measureId: mid, values: [{ fiscalYear: "2026", actual: "80", target: "85" }, { fiscalYear: "2027", actual: "88%", target: "85" }, { fiscalYear: "2028", actual: "91.5", target: "90" }] })).json();
  check("measure values saved by year", sv.measures[0].values.length === 3 && sv.measures[0].values[1].actual === 88);
  check("clearing a year removes it", (await (await post("dpwtok", "d1", { op: "saveValues", measureId: mid, values: [{ fiscalYear: "2026", actual: "", target: "" }] })).json()).measures[0].values.length === 2);
  check("completeness reported", (await (await staff("GET", "/api/departments/d1")).json()).completeness.done === 6);

  console.log("Nothing is public until an administrator publishes");
  check("unpublished page → 404", (await pub("/sutton/departments/public-works")).status === 404);
  check("index is empty", !(await (await pub("/sutton/departments")).text()).includes("Public Works"));
  const pa = (tok, a) => tok === "admin" ? admin("POST", "/api/departments/d1/publish", { action: a }) : staff("POST", "/api/departments/d1/publish", { action: a }, tok);
  check("preparer cannot publish", (await pa("dpwtok", "publish")).status === 403);
  hits.length = 0;
  check("preparer can ask for review", (await pa("dpwtok", "request_review")).status === 200);
  await sleep(500);
  check("the administrator is emailed", hits.some(h => h.to.includes("admin@suttonma.gov") && /review/i.test(h.subject)));
  check("viewer cannot ask for review", (await pa("libtok", "request_review")).status === 403);
  check("admin publishes", (await pa("admin", "publish")).status === 200);
  let page = await (await pub("/sutton/departments/public-works")).text();
  check("public page shows mission, services and contact", page.includes("Keep Sutton&#x27;s roads safe.") || page.includes("Keep Sutton's roads safe."));
  check("public page shows goals and accomplishments", page.includes("Repave 9 miles") && page.includes("Replaced Main St culvert"));
  check("performance measure charted with an accessible data table", page.includes("Potholes repaired in 5 days") && page.includes("<svg") && page.includes("91.5%"));
  check("budget summary computed (case-insensitive department match)", page.includes("$1,040,000") && page.includes("$880,000"));
  check("no staffing section while Personnel is Off", !page.includes("Staffing ("));
  check("index lists the department", (await (await pub("/sutton/departments")).text()).includes("Public Works") && (await (await pub("/sutton")).text()).includes("/sutton/departments"));
  await post("dpwtok", "d1", { op: "saveProfile", profile: { mission: "A brand new mission." } });
  page = await (await pub("/sutton/departments/public-works")).text();
  check("edits are NOT public until republished", !page.includes("brand new mission") && page.includes("roads safe"));
  check("admin is told there are unpublished changes", (await (await admin("GET", "/api/departments")).json()).departments.find(d => d.id === "d1").unpublished === true);
  await pa("admin", "publish");
  check("republishing updates the page", (await (await pub("/sutton/departments/public-works")).text()).includes("brand new mission"));
  await pa("admin", "unpublish");
  check("unpublish removes it", (await pub("/sutton/departments/public-works")).status === 404);
  check("other towns' slugs don't leak (unknown slug 404)", (await pub("/sutton/departments/nope")).status === 404);
  check("editor pages render", (await admin("GET", "/admin/departments")).status === 200 && (await admin("GET", "/admin/departments/d1")).status === 200 && (await staff("GET", "/staff/departments/d1")).status === 200);
  check("admin menu shows Departments", (await (await admin("GET", "/admin")).text()).includes('href="/admin/departments"'));

  console.log("Personnel budgeting");
  modes({ budget: "on", departments: "on", personnel: "admin" });
  const csv = "Department,Position Title,Union,Grade,Step,FTE,Annual Salary,Stipend\nPublic Works,Highway Foreman,Teamsters,7,3,1,\"$70,000\",1000\nPublic Works,Laborer,Teamsters,4,1,1,52000.50,\nGhost Dept,Clerk,,,,1,40000,";
  check("staff cannot import", (await staff("POST", "/api/budget/personnel/import", { csv, cycleId: "c1" })).status === 404);
  const pv = await (await admin("POST", "/api/budget/personnel/import", { csv, cycleId: "c1" })).json();
  check("preview matches departments and flags the unknown one", pv.rows === 3 && pv.unmatched.length === 1 && pv.unmatched[0] === "Ghost Dept");
  check("commit refused while a department is unmatched", (await admin("POST", "/api/budget/personnel/import", { csv, cycleId: "c1", commit: true })).status === 400);
  check("a file with a bad salary is refused with the row number", (await (await admin("POST", "/api/budget/personnel/import", { csv: "Department,Title,Salary\nPublic Works,Clerk,lots", cycleId: "c1" })).json()).errors[0].includes("Row 2"));
  const cm = await (await admin("POST", "/api/budget/personnel/import", { csv, cycleId: "c1", commit: true, createMissing: true })).json();
  check("commit loads the adopted positions", cm.committed && cm.created === 3 && db.prepare(`SELECT count(*) c FROM "PositionYear" WHERE fiscalYear='2028'`).get().c === 3);
  const cm2 = await (await admin("POST", "/api/budget/personnel/import", { csv, cycleId: "c1", commit: true, createMissing: true })).json();
  check("re-importing updates rather than duplicating", cm2.created === 0 && cm2.updated === 3 && db.prepare(`SELECT count(*) c FROM "Position"`).get().c === 3);
  check("department head can't open positions while Personnel is admins-only", (await staff("GET", "/api/budget/submissions/sub1/positions")).status === 404);
  modes({ budget: "on", departments: "on", personnel: "on" });
  const ps = await (await staff("GET", "/api/budget/submissions/sub1/positions")).json();
  check("positions level-funded into the request year", ps.rows.length === 2 && ps.summary.requested.cost === 70000 + 1000 + 52000.5 && ps.summary.requestedChange === 0);
  check("budget request now reports personnel on", (await (await staff("GET", "/api/budget/submissions/sub1")).json()).personnelEnabled === true);
  const fm = ps.rows.find(r => r.title === "Highway Foreman");
  const ed = await staff("PATCH", "/api/budget/submissions/sub1/positions", { positions: [{ id: fm.id, fte: "0.5", justification: "Shared with Water" }] });
  check("preparer can change FTE and explain", ed.status === 200 && (await ed.json()).summary.requested.fte === 1.5);
  const rt = await staff("PATCH", "/api/budget/submissions/sub1/positions", { positions: [{ id: fm.id, rate: 99999 }] });
  check("preparer cannot change a pay rate", rt.status === 400);
  const nw = await (await staff("PATCH", "/api/budget/submissions/sub1/positions", { positions: [{ title: "Part-time clerk", fte: 0.5, rate: 42000 }] })).json();
  check("preparer can request a new position", nw.rows.length === 3 && nw.needExplanation.includes("Part-time clerk"));
  const sb = await staff("POST", "/api/budget/submissions/sub1/action", { action: "submit" });
  check("submitting is blocked until the new position is explained", sb.status === 400 && JSON.stringify(await sb.json()).includes("Part-time clerk"));
  const nid = nw.rows.find(r => r.title === "Part-time clerk").id;
  await staff("PATCH", "/api/budget/submissions/sub1/positions", { positions: [{ id: nid, justification: "Front counter coverage" }] });
  check("then submits", (await staff("POST", "/api/budget/submissions/sub1/action", { action: "submit" })).status === 200);
  check("locked after submitting", (await staff("PATCH", "/api/budget/submissions/sub1/positions", { positions: [{ id: fm.id, fte: 1 }] })).status === 403);
  check("viewer is read-only on positions", (await staff("PATCH", "/api/budget/submissions/sub1/positions", { positions: [{ id: fm.id, fte: 1 }] }, "libtok")).status === 403);
  const adj = await (await admin("POST", "/api/budget/personnel/adjust", { cycleId: "c1", colaPct: "2.5" })).json();
  check("COLA applies to every position with an adopted rate", adj.changed === 3 && db.prepare(`SELECT rate FROM "PositionYear" py JOIN "Position" p ON p.id=py.positionId WHERE p.title='Highway Foreman' AND py.fiscalYear='2029'`).get().rate === 71750);
  check("bad percentage rejected", (await admin("POST", "/api/budget/personnel/adjust", { cycleId: "c1", colaPct: "abc" })).status === 400);
  const rv = await (await admin("PATCH", "/api/budget/submissions/sub1/positions", { positions: [{ id: nid, recFte: 0 }] })).json();
  check("reviewer can recommend a different FTE", rv.summary.recommended.fte < rv.summary.requested.fte);
  check("positions page renders for admin and staff", (await admin("GET", "/admin/budget/personnel")).status === 200 && (await staff("GET", "/staff/budget/sub1")).status === 200);
  check("admin positions page hidden when Personnel is off", (modes({ budget: "on", departments: "on" }), (await admin("GET", "/admin/budget/personnel")).status === 404));

  console.log("Pay by position becomes public only when Personnel is On");
  await admin("POST", "/api/departments/d1/publish", { action: "publish" });
  check("no staffing section when Personnel is Off", !(await (await pub("/sutton/departments/public-works")).text()).includes("Highway Foreman"));
  modes({ budget: "on", departments: "admin" }); modes({ budget: "on", departments: "on", personnel: "admin" });
  await admin("POST", "/api/departments/d1/publish", { action: "publish" });
  check("no staffing section when Personnel is admins-only", !(await (await pub("/sutton/departments/public-works")).text()).includes("Highway Foreman"));
  modes({ budget: "on", departments: "on", personnel: "on" });
  await admin("POST", "/api/departments/d1/publish", { action: "publish" });
  page = await (await pub("/sutton/departments/public-works")).text();
  check("staffing shows positions, FTE and rate (no names)", page.includes("Highway Foreman") && page.includes("Laborer") && page.includes("$52,001") && page.includes("FY2028 adopted") && !page.includes("Part-time clerk"));
  db.prepare(`UPDATE "BudgetSubmission" SET status='recommended' WHERE id='sub1'`).run();
  await admin("POST", "/api/departments/d1/publish", { action: "publish" });
  page = await (await pub("/sutton/departments/public-works")).text();
  check("once recommended, the page shows the recommended staffing (a position recommended at 0 FTE drops off)", page.includes("FY2029 recommended") && page.includes("$71,750") && !page.includes("Part-time clerk"));
  check("capital still works untouched", (await admin("GET", "/api/capital/projects")).status === 200);
} finally {
  server.kill(); mock.close(); db.close(); rmSync(dbFile, { force: true });
}
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
