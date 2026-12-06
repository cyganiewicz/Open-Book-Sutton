// Emails sent during the budget process. Best effort: a failure to send is logged (Admin → Email)
// but never blocks the action that caused it. Staging mode blocks or redirects these like all email.

import { prisma } from "@/lib/db";
import { appBaseUrl, renderEmail, sendEmail } from "@/lib/email";

async function ctx(townId: string, base?: string) {
  const town = await prisma.town.findUnique({ where: { id: townId }, select: { name: true, primaryColor: true } });
  return { townName: town?.name ?? "Your Town", color: town?.primaryColor ?? undefined, base: base ?? (await appBaseUrl()) };
}

async function adminEmails(): Promise<string[]> {
  const env = (process.env.CAPITAL_NOTIFY_EMAIL || "").split(",").map(s => s.trim()).filter(Boolean);
  if (env.length) return env;
  return (await prisma.adminUser.findMany({ select: { email: true } })).map(a => a.email);
}

export function inBackground(task: Promise<unknown>) { task.catch(e => console.error("Budget notification failed:", e)); }

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

async function load(submissionId: string) {
  return prisma.budgetSubmission.findUnique({
    where: { id: submissionId },
    select: {
      id: true, adminNote: true, department: { select: { id: true, name: true, townId: true } }, cycle: { select: { fiscalYear: true, deadline: true } },
      lines: { select: { baselineAmount: true, requestedAmount: true } },
    },
  });
}
async function preparers(departmentId: string) {
  return (await prisma.budgetDepartmentMember.findMany({ where: { departmentId, role: "preparer" }, select: { staffUser: { select: { email: true, name: true } } } })).map(m => m.staffUser);
}

export async function notifyAssigned(staffUserId: string, departmentId: string, role: string, base?: string) {
  const [u, d] = await Promise.all([
    prisma.staffUser.findUnique({ where: { id: staffUserId }, select: { email: true, name: true, townId: true } }),
    prisma.capitalDepartment.findUnique({ where: { id: departmentId }, select: { name: true } }),
  ]);
  if (!u || !d) return;
  const c = await ctx(u.townId, base);
  const para = role === "viewer" ? `You can now view ${d.name}'s operating budget request.` : `You can now prepare ${d.name}'s operating budget request: review each account line, explain changes, and submit it for review.`;
  const e = renderEmail({ townName: c.townName, color: c.color, heading: `Budget access: ${d.name}`, paragraphs: [`Hello ${u.name}, ${para}`], button: { label: "Open budget requests", url: `${c.base}/staff/budget` } });
  await sendEmail({ to: u.email, subject: `You've been added to the ${d.name} budget`, html: e.html, text: e.text, kind: "budget_assigned", townId: u.townId });
}

export async function notifySubmitted(submissionId: string, by: string, base?: string) {
  const s = await load(submissionId); if (!s) return;
  const c = await ctx(s.department.townId, base);
  const req = s.lines.reduce((t, l) => t + l.requestedAmount, 0), baseAmt = s.lines.reduce((t, l) => t + l.baselineAmount, 0);
  const e = renderEmail({ townName: c.townName, color: c.color, heading: `Budget request submitted: ${s.department.name}`, paragraphs: [`${by} submitted the FY${s.cycle.fiscalYear} operating budget request for ${s.department.name}.`], details: [{ label: "Requested", value: money(req) }, { label: "Change from adopted", value: `${money(req - baseAmt)}` }], button: { label: "Review the request", url: `${c.base}/admin/budget/${s.id}` } });
  await sendEmail({ to: await adminEmails(), subject: `Budget request submitted: ${s.department.name}`, html: e.html, text: e.text, kind: "budget_submitted", townId: s.department.townId });
  const mine = (await preparers(s.department.id)).filter(p => p.name !== by);
  if (mine.length) {
    const t = renderEmail({ townName: c.townName, color: c.color, heading: `Submitted: ${s.department.name} budget`, paragraphs: [`${by} submitted the FY${s.cycle.fiscalYear} budget request for ${s.department.name}. The Town Manager's office will review it and let you know if anything needs to change.`], button: { label: "Open the request", url: `${c.base}/staff/budget/${s.id}` } });
    await sendEmail({ to: mine.map(m => m.email), subject: `Submitted: ${s.department.name} budget`, html: t.html, text: t.text, kind: "budget_submitted_copy", townId: s.department.townId });
  }
}

export async function notifyDecision(submissionId: string, outcome: "returned" | "recommended", base?: string) {
  const s = await load(submissionId); if (!s) return;
  const people = await preparers(s.department.id); if (!people.length) return;
  const c = await ctx(s.department.townId, base);
  const copy = outcome === "returned"
    ? { h: `Changes requested: ${s.department.name} budget`, p: [`Your FY${s.cycle.fiscalYear} budget request was returned for changes.`, ...(s.adminNote ? [`“${s.adminNote.slice(0, 600)}”`] : []), "Please update it and submit it again."] }
    : { h: `Recommended: ${s.department.name} budget`, p: [`The Town Manager has recommended the FY${s.cycle.fiscalYear} budget for ${s.department.name}. It is now locked while the budget moves forward. Contact the Town Manager's office if something needs to change.`] };
  const e = renderEmail({ townName: c.townName, color: c.color, heading: copy.h, paragraphs: copy.p, button: { label: "Open the request", url: `${c.base}/staff/budget/${s.id}` } });
  await sendEmail({ to: people.map(p => p.email), subject: copy.h, html: e.html, text: e.text, kind: `budget_${outcome}`, townId: s.department.townId });
}

/** Admin-triggered: tell every preparer the cycle is open. */
export async function sendBudgetCallout(townId: string, cycleId: string, note?: string) {
  const cycle = await prisma.budgetCycle.findFirst({ where: { id: cycleId, townId } }); if (!cycle) return { recipients: 0, sent: 0 };
  const c = await ctx(townId);
  const people = await prisma.budgetDepartmentMember.findMany({ where: { role: "preparer", department: { townId, budgetSubmissions: { some: { cycleId } } } }, select: { staffUser: { select: { email: true, name: true } }, department: { select: { name: true } } } });
  const by = new Map<string, { name: string; depts: string[] }>();
  for (const p of people) { const k = p.staffUser.email.toLowerCase(); const cur = by.get(k) ?? { name: p.staffUser.name, depts: [] }; cur.depts.push(p.department.name); by.set(k, { ...cur, name: p.staffUser.name }); }
  const due = cycle.deadline ? new Date(cycle.deadline + "T12:00:00").toLocaleDateString("en-US", { dateStyle: "long" }) : null;
  let sent = 0;
  for (const [email, v] of by) {
    const e = renderEmail({ townName: c.townName, color: c.color, heading: `FY${cycle.fiscalYear} budget requests are open`, paragraphs: [`Hello ${v.name}, the FY${cycle.fiscalYear} operating budget is open for ${v.depts.join(", ")}. Your request starts from the adopted FY${cycle.baselineYear} budget: adjust each account line and explain larger changes.${due ? ` Please submit by ${due}.` : ""}`, ...(note ? [note.slice(0, 800)] : [])], button: { label: "Start your budget request", url: `${c.base}/staff/budget` } });
    const r = await sendEmail({ to: email, subject: `FY${cycle.fiscalYear} budget requests are open`, html: e.html, text: e.text, kind: "budget_open", townId });
    if (r.status === "sent") sent++;
  }
  return { recipients: by.size, sent };
}
