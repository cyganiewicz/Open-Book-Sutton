// Live end-to-end check of the budget module: switch, seeding, department edits, review, and isolation between departments.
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
await new Promise(r => mock.listen(3228, r));
const root = process.cwd(), dbFile = join(root, ".tmp-budget.db"), PORT = 3227, B = `http://localhost:${PORT}`;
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
const row = (dept, code, acct, item, fy, amt) => db.prepare(`INSERT INTO "BudgetRow" ("id","townId","uploadId","dataCategory","department","departmentCode","objectCode","lineItem","fiscalYear","amount","amountType") VALUES (?, 't1','up1','expenses',?,?,?,?,?,?, 'budget')`).run(randomBytes(6).toString("hex"), dept, code, acct, item, fy, amt);
row("Public Works", "420", "010-420-51000", "SALARIES", "2028", 500000);
row("Public Works", "420", "010-420-52000", "UTILITIES", "2028", 60000);
row("Public Works", "420", "010-420-52000", "UTILITIES", "2027", 1);   // other year: must be ignored
row("Library", "610", "010-610-51000", "SALARIES", "2028", 200000);
db.prepare(`INSERT INTO "CapitalDepartment" ("id","townId","name","code") VALUES ('d1','t1','public works','DPW')`).run(); // existing dept, different case
db.prepare(`INSERT INTO "CapitalDepartmentMember" ("id","departmentId","staffUserId") VALUES ('m1','d1','u1')`).run(); // capital only: must NOT grant budget access

async function start(env = {}) {
  const p = spawn("node_modules/.bin/next", ["start", "-p", String(PORT)], { cwd: root, env: { ...process.env, DATABASE_URL: `file:${dbFile}`, NODE_ENV: "production", ...env }, stdio: "ignore" });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${B}/robots.txt`)).status) return p; } catch {} await new Promise(r => setTimeout(r, 500)); }
  p.kill(); throw new Error("server did not start");
}
const req = (method, path, tok, body, cookie = "openbook_session") => fetch(`${B}${path}`, { method, redirect: "manual", headers: { ...(tok ? { cookie: `${cookie}=${tok}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
const admin = (m, p, b) => req(m, p, "admintok", b);
const staff = (m, p, b, tok = "dpwtok") => req(m, p, tok, b, "openbook_staff_session");

const server = await start({ RESEND_API_KEY: "k", RESEND_API_URL: "http://localhost:3228", APP_URL: "https://finance.example.test" });
try {
  console.log("Switch: Budget ships Off");
  check("API → 404 for admin when Off", (await admin("GET", "/api/budget")).status === 404);
  check("admin page → 404 when Off", (await admin("GET", "/admin/budget")).status === 404);
  check("staff budget page → 404 when Off", (await staff("GET", "/staff/budget")).status === 404);
  check("admin menu has no Budget link", !(await (await admin("GET", "/admin")).text()).includes('href="/admin/budget"'));

  db.prepare(`UPDATE "Town" SET moduleSettings='{"budget":"admin"}' WHERE id='t1'`).run();
  console.log("Switch: Admins only");
  check("admin API works", (await admin("GET", "/api/budget")).status === 200);
  check("department head is blocked", (await staff("GET", "/api/budget")).status === 404);
  check("visitor is blocked", (await req("GET", "/api/budget")).status === 404);

  console.log("Starting a cycle");
  const bad = await admin("POST", "/api/budget", { action: "createCycle", fiscalYear: "29", baselineYear: "2028" });
  check("bad fiscal year rejected", bad.status === 400);
  const ov0 = await (await admin("GET", "/api/budget")).json();
  check("baseline years come from uploaded expense budgets", ov0.baselineYears.join() === "2028,2027");
  const cr = await admin("POST", "/api/budget", { action: "createCycle", fiscalYear: "2029", baselineYear: "2028", deadline: "2099-01-01", instructions: "Level service" });
  const crj = await cr.json();
  check("cycle created with 2 departments / 3 lines", cr.status === 200 && crj.result.created === 2 && crj.result.lineCount === 3, JSON.stringify(crj));
  check("existing department matched by name (no duplicate), one new one created", db.prepare(`SELECT count(*) c FROM "CapitalDepartment"`).get().c === 2 && crj.result.newDepartments === 1);
  check("duplicate cycle rejected", (await admin("POST", "/api/budget", { action: "createCycle", fiscalYear: "2029", baselineYear: "2028" })).status === 400);
  const again = await (await admin("POST", "/api/budget", { action: "seed", cycleId: crj.result.cycleId })).json();
  check("re-seeding overwrites nothing", again.result.created === 0 && again.result.skipped === 2);

  const ov = await (await admin("GET", "/api/budget")).json();
  const dpw = ov.rows.find(r => r.departmentName === "public works"), lib = ov.rows.find(r => r.departmentName === "Library");
  check("level-funded: requested equals last year's", dpw.baseline === 560000 && dpw.requested === 560000 && lib.baseline === 200000);

  console.log("Assigning people");
  db.prepare(`UPDATE "Town" SET moduleSettings='{"budget":"on"}' WHERE id='t1'`).run();
  const noAccess = await (await staff("GET", "/api/budget")).json();
  check("capital membership alone gives NO budget access", noAccess.rows.length === 0);
  check("department head cannot manage people", (await staff("GET", "/api/budget/people")).status === 404 || (await staff("GET", "/api/budget/people")).status === 403);
  const pe0 = await (await admin("GET", "/api/budget/people")).json();
  check("people screen lists departments and staff", pe0.departments.length === 2 && pe0.users.length === 2);
  const cp = await (await admin("POST", "/api/budget/people", { action: "copyFromCapital" })).json();
  check("copy capital heads: adds the one membership", cp.result.added === 1);
  check("copy is idempotent", (await (await admin("POST", "/api/budget/people", { action: "copyFromCapital" })).json()).result.added === 0);
  hits.length = 0;
  const as1 = await (await admin("POST", "/api/budget/people", { action: "assign", departmentId: dpw.departmentId ?? "d1", staffUserId: "u2", role: "viewer" })).json();
  await new Promise(r => setTimeout(r, 600));
  check("assign existing person as viewer, and they are emailed", as1.result.assigned && hits.some(h => h.to.includes("lib@suttonma.gov") && /budget/i.test(h.subject)));
  const viewer = await (await staff("GET", "/api/budget", null, "libtok")).json();
  check("viewer sees the department request", viewer.rows.length === 1 && viewer.rows[0].id === dpw.id);
  const vsub = await (await staff("GET", `/api/budget/submissions/${dpw.id}`, null, "libtok")).json();
  check("viewer is read-only", vsub.caps.canView && !vsub.caps.canEditRequests && !vsub.caps.canSubmit);
  check("viewer cannot edit or submit", (await staff("PATCH", `/api/budget/submissions/${dpw.id}`, { narrative: "x" }, "libtok")).status === 403 && (await staff("POST", `/api/budget/submissions/${dpw.id}/action`, { action: "submit" }, "libtok")).status === 403);
  check("viewer cannot see other departments", (await staff("GET", `/api/budget/submissions/${lib.id}`, null, "libtok")).status === 404);
  hits.length = 0;
  const inv = await (await admin("POST", "/api/budget/people", { action: "assign", departmentId: "d1", email: "new.person@suttonma.gov", role: "preparer" })).json();
  await new Promise(r => setTimeout(r, 400));
  check("a new email creates an invitation and sends it", inv.result.invited && inv.result.emailSent && hits.some(h => h.to.includes("new.person@suttonma.gov") && /invited/i.test(h.subject)));
  const pending = (await (await admin("GET", "/api/budget/people")).json()).departments.find(d => d.id === "d1").pending;
  check("pending invitation shows on the people screen", pending.some(p => p.email === "new.person@suttonma.gov" && p.role === "preparer"));
  const token = db.prepare(`SELECT token FROM "StaffInvite" WHERE email='new.person@suttonma.gov'`).get().token;
  const join = await fetch(`${B}/api/staff/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, name: "New Person", password: "secret1" }) });
  check("joining works", join.status === 200);
  const m = db.prepare(`SELECT role FROM "BudgetDepartmentMember" bm JOIN "StaffUser" su ON su.id=bm.staffUserId WHERE su.email='new.person@suttonma.gov' AND bm.departmentId='d1'`).get();
  check("the invitation's budget role was applied on joining", m && m.role === "preparer");
  const blocked = await admin("POST", "/api/budget/people", { action: "assign", departmentId: "d1", email: "not-an-email", role: "preparer" });
  check("bad email rejected", blocked.status === 400);
  check("another department's id is rejected", (await admin("POST", "/api/budget/people", { action: "assign", departmentId: "nope", staffUserId: "u2" })).status === 404);
  await admin("POST", "/api/budget/people", { action: "remove", departmentId: "d1", staffUserId: (db.prepare(`SELECT id FROM "StaffUser" WHERE email='new.person@suttonma.gov'`).get().id) });
  check("removing a person works", !db.prepare(`SELECT 1 FROM "BudgetDepartmentMember" WHERE staffUserId=(SELECT id FROM "StaffUser" WHERE email='new.person@suttonma.gov')`).get());
  hits.length = 0;
  const an = await (await admin("POST", "/api/budget", { action: "announce", cycleId: crj.result.cycleId })).json();
  check("announce emails each preparer once", an.result.recipients === 1 && an.result.sent === 1 && hits.some(h => h.to.includes("dpw@suttonma.gov")));

  console.log("Department head");
  const mine = await (await staff("GET", "/api/budget")).json();
  check("sees only their own department", mine.rows.length === 1 && mine.rows[0].id === dpw.id);
  check("cannot open another department's request", (await staff("GET", `/api/budget/submissions/${lib.id}`)).status === 404);
  check("cannot edit another department's request", (await staff("PATCH", `/api/budget/submissions/${lib.id}`, { narrative: "x" })).status === 404);
  check("cannot create cycles", (await staff("POST", "/api/budget", { action: "createCycle", fiscalYear: "2030", baselineYear: "2028" })).status === 403);
  check("staff budget page renders when On", (await staff("GET", "/staff/budget")).status === 200);
  check("staff home goes somewhere valid", [307, 308].includes((await staff("GET", "/staff")).status));

  const sub = await (await staff("GET", `/api/budget/submissions/${dpw.id}`)).json();
  const sal = sub.lines.find(l => l.description === "SALARIES"), util = sub.lines.find(l => l.description === "UTILITIES");
  check("department can edit", sub.caps.canEditRequests && !sub.caps.canEditRecommended && !sub.caps.canEditStructure);
  const e1 = await staff("PATCH", `/api/budget/submissions/${dpw.id}`, { narrative: "Hold flat", lines: [
    { id: sal.id, requestedAmount: "$525,000", justification: "Contract step increases", description: "HACKED", recommendedAmount: 1, baselineAmount: 1 },
    { accountNumber: "010-420-58000", description: "New plow", requestedAmount: "30,000" } ] });
  const e1j = await e1.json();
  const sal2 = e1j.lines.find(l => l.id === sal.id);
  check("request and justification saved", e1.status === 200 && sal2.requestedAmount === 525000 && sal2.justification === "Contract step increases");
  check("protected fields untouched", sal2.description === "SALARIES" && sal2.baselineAmount === 500000 && sal2.recommendedAmount === null);
  check("new line added and flagged new", e1j.lines.some(l => l.accountNumber === "010-420-58000" && l.isNew && l.baselineAmount === 0 && l.requestedAmount === 30000));
  check("bad amount rejected with a clear message", (await staff("PATCH", `/api/budget/submissions/${dpw.id}`, { lines: [{ id: util.id, requestedAmount: "lots" }] })).status === 400);
  check("cannot delete a line from last year's budget", (await staff("PATCH", `/api/budget/submissions/${dpw.id}`, { lines: [{ id: util.id, delete: true }] })).status === 400);
  const noJust = await staff("POST", `/api/budget/submissions/${dpw.id}/action`, { action: "submit" });
  check("big new line must be explained before submitting", noJust.status === 400);
  const newLine = e1j.lines.find(l => l.isNew);
  await staff("PATCH", `/api/budget/submissions/${dpw.id}`, { lines: [{ id: newLine.id, justification: "Replace failed 2009 plow" }] });
  hits.length = 0;
  const sb = await staff("POST", `/api/budget/submissions/${dpw.id}/action`, { action: "submit" });
  check("submit works", sb.status === 200 && (await sb.json()).status === "submitted");
  await new Promise(r => setTimeout(r, 600));
  check("administrators are emailed when a request is submitted", hits.some(h => h.to.includes("admin@suttonma.gov") && /submitted/i.test(h.subject)));
  check("locked after submit", (await staff("PATCH", `/api/budget/submissions/${dpw.id}`, { narrative: "sneaky" })).status === 403);
  check("department cannot recommend or return", (await staff("POST", `/api/budget/submissions/${dpw.id}/action`, { action: "recommend" })).status === 400 && (await staff("POST", `/api/budget/submissions/${dpw.id}/action`, { action: "return" })).status === 400);

  console.log("Review");
  hits.length = 0;
  const rt = await (await admin("POST", `/api/budget/submissions/${dpw.id}/action`, { action: "return", note: "Please trim the plow" })).json();
  await new Promise(r => setTimeout(r, 600));
  check("preparers are emailed with the note when a request is returned", hits.some(h => h.to.includes("dpw@suttonma.gov") && /changes requested/i.test(h.subject) && h.text.includes("Please trim the plow")));
  check("admin returns it with a note", rt.status === "returned" && rt.adminNote === "Please trim the plow");
  const back = await (await staff("GET", `/api/budget/submissions/${dpw.id}`)).json();
  check("department can edit again and sees the note", back.caps.canEditRequests && back.adminNote === "Please trim the plow");
  await staff("POST", `/api/budget/submissions/${dpw.id}/action`, { action: "submit" });
  const rv = await admin("PATCH", `/api/budget/submissions/${dpw.id}`, { lines: [{ id: sal.id, recommendedAmount: "515,000" }] });
  check("admin sets a recommended amount", rv.status === 200 && (await rv.json()).lines.find(l => l.id === sal.id).recommendedAmount === 515000);
  const rec = await (await admin("POST", `/api/budget/submissions/${dpw.id}/action`, { action: "recommend" })).json();
  check("recommend fills unset lines with the request", rec.status === "recommended" && rec.lines.every(l => l.recommendedAmount !== null) && rec.lines.find(l => l.id === util.id).recommendedAmount === 60000);
  check("recommended totals add up", rec.totals.recommended === 515000 + 60000 + 30000 && rec.totals.baseline === 560000);
  check("department locked once recommended", (await staff("PATCH", `/api/budget/submissions/${dpw.id}`, { narrative: "x" })).status === 403);
  const ro = await (await admin("POST", `/api/budget/submissions/${dpw.id}/action`, { action: "reopen" })).json();
  check("admin can reopen", ro.status === "submitted");

  console.log("Closing the cycle");
  await admin("POST", "/api/budget", { action: "updateCycle", cycleId: crj.result.cycleId, status: "closed" });
  await admin("POST", `/api/budget/submissions/${dpw.id}/action`, { action: "return" });
  check("department cannot edit a closed cycle", (await staff("PATCH", `/api/budget/submissions/${dpw.id}`, { narrative: "late" })).status === 403);
  check("admin still can", (await admin("PATCH", `/api/budget/submissions/${dpw.id}`, { narrative: "admin edit" })).status === 200);

  console.log("Pages");
  check("admin list page renders", (await admin("GET", "/admin/budget")).status === 200);
  check("admin review page renders", (await admin("GET", `/admin/budget/${dpw.id}`)).status === 200);
  check("staff editor page renders", (await staff("GET", `/staff/budget/${dpw.id}`)).status === 200);
  check("admin menu shows Budget when On", (await (await admin("GET", "/admin")).text()).includes('href="/admin/budget"'));
  check("capital still works untouched", (await admin("GET", "/api/capital/projects")).status === 200);
} finally {
  server.kill(); mock.close(); db.close(); rmSync(dbFile, { force: true });
}
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
