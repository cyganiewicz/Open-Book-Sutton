// Live check of the feature switches and staging mode against a real `next start` server.
// Usage (after `npm run build`):  node tests/live-modules.mjs
// It builds a throwaway database, starts the server on a free port, and exercises it over HTTP.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "node:http";
import { randomBytes, scryptSync } from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Database = require("better-sqlite3");

const root = process.cwd();
const dbFile = join(root, ".tmp-live.db");
const PORT = 3217, MOCK = 3218;
let failures = 0, passes = 0;
const check = (name, ok, extra = "") => { if (ok) { passes++; console.log("  ok  ", name); } else { failures++; console.log("  FAIL", name, extra); } };

function buildDb() {
  rmSync(dbFile, { force: true });
  const db = new Database(dbFile);
  const dir = join(root, "prisma", "migrations");
  for (const f of readdirSync(dir).sort()) if (existsSync(join(dir, f, "migration.sql"))) db.exec(readFileSync(join(dir, f, "migration.sql"), "utf8"));
  const salt = randomBytes(16).toString("hex");
  const hash = `${salt}:${scryptSync("pw-123456", salt, 64).toString("hex")}`;
  db.prepare(`INSERT INTO "Town" ("id","name","slug","published","updatedAt") VALUES ('t1','Sutton','sutton',1,CURRENT_TIMESTAMP)`).run();
  db.prepare(`INSERT INTO "AdminUser" ("id","email","passwordHash","name","emailVerified") VALUES ('a1','admin@suttonma.gov',?, 'Admin',1)`).run(hash);
  db.prepare(`INSERT INTO "Session" ("id","token","userId","expiresAt") VALUES ('s1','tok123','a1',?)`).run(new Date(Date.now() + 86400000).toISOString());
  return db;
}

const mockHits = [];
const mock = createServer((req, res) => { let b = ""; req.on("data", d => b += d); req.on("end", () => { mockHits.push(JSON.parse(b)); res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ id: "mock-1" })); }); });

async function startServer(env) {
  const p = spawn("node_modules/.bin/next", ["start", "-p", String(PORT)], { cwd: root, env: { ...process.env, DATABASE_URL: `file:${dbFile}`, NODE_ENV: "production", ...env }, stdio: "ignore" });
  for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://localhost:${PORT}/robots.txt`); if (r.status) return p; } catch {} await new Promise(r => setTimeout(r, 500)); }
  p.kill(); throw new Error("server did not start");
}
const get = (path, admin = false) => fetch(`http://localhost:${PORT}${path}`, { redirect: "manual", headers: admin ? { cookie: "openbook_session=tok123" } : {} });
const setModes = (db, modes) => db.prepare(`UPDATE "Town" SET moduleSettings=? WHERE id='t1'`).run(modes ? JSON.stringify(modes) : "");

await new Promise(r => mock.listen(MOCK, r));
const db = buildDb();
let server = await startServer({});
try {
  console.log("Defaults (no settings saved): live modules stay On");
  check("public /sutton/capital is reachable", (await get("/sutton/capital")).status === 200);
  check("public /sutton/checkbook is reachable", (await get("/sutton/checkbook")).status === 200);
  check("public checkbook API is reachable", (await get("/api/public/checkbook/sutton")).status === 200);
  const home = await (await get("/sutton")).text();
  check("public menu lists Capital and Checkbook", home.includes("/sutton/capital") && home.includes("/sutton/checkbook"));
  check("production page is indexable (no noindex, no banner)", !/noindex/i.test(home) && !home.includes("STAGING"));
  check("robots.txt allows the site but hides admin", /Disallow: \/admin/.test(await (await get("/robots.txt")).text()));

  console.log("Capital = Off");
  setModes(db, { capital: "off" });
  check("public capital page → 404", (await get("/sutton/capital")).status === 404);
  check("public capital page → 404 even for signed-in admin", (await get("/sutton/capital", true)).status === 404);
  check("capital API → 404", (await get("/api/capital/projects", true)).status === 404);
  check("capital photo API → 404", (await get("/api/capital/files/abc")).status === 404);
  check("staff portal → 404", (await get("/staff/login")).status === 404);
  check("admin capital page → 404", (await get("/admin/capital", true)).status === 404);
  const homeOff = await (await get("/sutton")).text();
  check("public menu no longer links Capital", !homeOff.includes('href="/sutton/capital"'));
  check("checkbook is unaffected", (await get("/sutton/checkbook")).status === 200);
  const adminOff = await (await get("/admin", true)).text();
  check("admin menu hides Capital", !adminOff.includes('href="/admin/capital"') && adminOff.includes('href="/admin/checkbook"'));

  console.log("Capital = Admins only");
  setModes(db, { capital: "admin" });
  check("public visitor → 404", (await get("/sutton/capital")).status === 404);
  check("signed-in admin → 200", (await get("/sutton/capital", true)).status === 200);
  check("capital API for visitor → 404", (await get("/api/capital/projects")).status === 404);
  check("capital API for admin works", (await get("/api/capital/projects", true)).status === 200);
  check("staff portal (non-admin) → 404", (await get("/staff/login")).status === 404);
  const adminOnly = await (await get("/admin", true)).text();
  check("admin menu flags it as admins only", /Capital\s*\(admins only\)/.test(adminOnly) || adminOnly.includes("admins only"));
  check("public menu hides it from visitors", !(await (await get("/sutton")).text()).includes('href="/sutton/capital"'));

  console.log("Checkbook = Off");
  setModes(db, { checkbook: "off" });
  check("public checkbook page → 404", (await get("/sutton/checkbook")).status === 404);
  check("public checkbook API → 404", (await get("/api/public/checkbook/sutton")).status === 404);
  check("public checkbook CSV → 404", (await get("/api/public/checkbook/sutton/export")).status === 404);
  check("admin checkbook API → 404", (await get("/api/checkbook/admin?townId=t1", true)).status === 404);

  console.log("Features screen API");
  setModes(db, null);
  check("modules API rejects visitors", (await get("/api/admin/modules")).status === 401);
  const r = await fetch(`http://localhost:${PORT}/api/admin/modules`, { method: "PUT", headers: { cookie: "openbook_session=tok123", "content-type": "application/json" }, body: JSON.stringify({ changes: { capital: "admin", bogus: "on", checkbook: "nope" } }) });
  const j = await r.json();
  check("admin can save; invalid input ignored", r.status === 200 && j.settings.capital === "admin" && j.settings.checkbook === "on" && !("bogus" in j.settings));
  const stored = db.prepare(`SELECT moduleSettings FROM "Town" WHERE id='t1'`).get().moduleSettings;
  check("setting persisted", JSON.parse(stored).capital === "admin");
  const rv = await fetch(`http://localhost:${PORT}/api/admin/modules`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ changes: { capital: "off" } }) });
  check("visitor cannot change settings", rv.status === 401);
  check("features page renders for admin", (await get("/admin/modules", true)).status === 200);

  console.log("Email in production sends normally");
  setModes(db, null);
  server.kill(); await new Promise(r => setTimeout(r, 800));
  server = await startServer({ RESEND_API_KEY: "k", RESEND_API_URL: `http://localhost:${MOCK}`, APP_URL: "https://example.test" });
  mockHits.length = 0;
  const t = await fetch(`http://localhost:${PORT}/api/admin/email`, { method: "POST", headers: { cookie: "openbook_session=tok123" } });
  check("test email sent to the real recipient", t.status === 200 && mockHits.length === 1 && mockHits[0].to[0] === "admin@suttonma.gov" && !mockHits[0].subject.startsWith("[STAGING]"));

  console.log("Staging: email blocked");
  server.kill(); await new Promise(r => setTimeout(r, 800));
  server = await startServer({ APP_ENV: "staging", RESEND_API_KEY: "k", RESEND_API_URL: `http://localhost:${MOCK}` });
  mockHits.length = 0;
  const t2 = await (await fetch(`http://localhost:${PORT}/api/admin/email`, { method: "POST", headers: { cookie: "openbook_session=tok123" } })).json();
  check("nothing reached Resend", mockHits.length === 0 && t2.status === "skipped");
  const stagedHome = await (await get("/sutton")).text();
  check("banner shown", stagedHome.includes("STAGING"));
  check("noindex meta present", /name="robots" content="noindex/.test(stagedHome));
  check("analytics script absent", !stagedHome.includes("googletagmanager"));
  check("robots.txt disallows everything", /Disallow: \/\s*$/m.test(await (await get("/robots.txt")).text()));

  console.log("Staging: email redirected");
  server.kill(); await new Promise(r => setTimeout(r, 800));
  server = await startServer({ APP_ENV: "staging", STAGING_EMAIL_TO: "austin@suttonma.gov", RESEND_API_KEY: "k", RESEND_API_URL: `http://localhost:${MOCK}` });
  mockHits.length = 0;
  db.prepare(`UPDATE "AdminUser" SET email='someone.else@suttonma.gov' WHERE id='a1'`).run();
  await fetch(`http://localhost:${PORT}/api/admin/email`, { method: "POST", headers: { cookie: "openbook_session=tok123" } });
  check("redirected to the staging address only", mockHits.length === 1 && mockHits[0].to.length === 1 && mockHits[0].to[0] === "austin@suttonma.gov");
  check("subject tagged and original recipient noted", mockHits[0]?.subject.startsWith("[STAGING]") && mockHits[0].text.includes("someone.else@suttonma.gov"));
} finally {
  server.kill(); mock.close(); db.close(); rmSync(dbFile, { force: true });
}
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
