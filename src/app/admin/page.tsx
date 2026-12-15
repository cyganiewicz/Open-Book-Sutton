export const dynamic = "force-dynamic";

import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { totals } from "@/lib/budget/core";
import { emailConfig } from "@/lib/email";
import { parseModuleSettings } from "@/lib/modules/registry";
import { parseCapitalSettings, planYears, submissionsOpenNow } from "@/lib/capital/constants";

const ago = (d: Date | null | undefined) => {
  if (!d) return "never";
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
};

export default async function AdminHome() {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  const town = await prisma.town.findFirst();
  if (!town) redirect("/admin/setup"); // first run only

  const modes = parseModuleSettings(town.moduleSettings);
  const capOn = modes.capital !== "off";
  const ckOn = modes.checkbook !== "off";
  const week = new Date(Date.now() - 7 * 86400000);
  const [lastUpload, uploadCount, ckPublished, ckHeld, ckVendors, ckBatch, capGroups, capChange, staffCount, invites, failedEmails, adminDeptless] = await Promise.all([
    prisma.upload.findFirst({ where: { townId: town.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true, dataCategory: true } }),
    prisma.upload.count({ where: { townId: town.id } }),
    prisma.checkbookPayment.count({ where: { townId: town.id, status: "published" } }),
    prisma.checkbookPayment.count({ where: { townId: town.id, status: "held" } }),
    prisma.checkbookVendor.count({ where: { townId: town.id, kind: "review" } }),
    prisma.checkbookBatch.findFirst({ where: { townId: town.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.capitalProject.groupBy({ by: ["requestStatus"], where: { townId: town.id }, _count: true }),
    prisma.capitalComment.count({ where: { kind: "change_request", resolved: false, project: { townId: town.id } } }),
    prisma.staffUser.count({ where: { townId: town.id } }),
    prisma.staffInvite.count({ where: { townId: town.id, used: false } }),
    prisma.emailLog.count({ where: { status: "failed", createdAt: { gte: week } } }),
    prisma.capitalDepartment.count({ where: { townId: town.id, members: { none: {} } } }),
  ]);

  const cap = Object.fromEntries(capGroups.map(g => [g.requestStatus, g._count])) as Record<string, number>;
  const capTotal = capGroups.reduce((s, g) => s + g._count, 0);
  const settings = parseCapitalSettings(town.capitalSettings);
  const years = planYears(settings);
  const open = submissionsOpenNow(settings);
  const awaiting = (cap.submitted ?? 0) + (cap.under_review ?? 0);
  const email = emailConfig();
  const cycle = modes.budget !== "off" ? await prisma.budgetCycle.findFirst({where:{townId:town.id},orderBy:{fiscalYear:"desc"},include:{submissions:{include:{lines:{select:{baselineAmount:true,requestedAmount:true,recommendedAmount:true}}}}}}) : null;
  const budget = cycle ? totals(cycle.submissions.flatMap(s=>s.lines)) : null;
  const submitted = cycle?.submissions.filter(s=>s.status === "submitted").length ?? 0;
  const recommended = cycle?.submissions.filter(s=>s.status === "recommended").length ?? 0;
  const cash = (n:number)=>n.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});

  const todo: { href: string; text: string; tone: "amber" | "blue" }[] = [];
  if (submitted) todo.push({href:"/admin/budget",text:`${submitted} operating budget requests awaiting review.`,tone:"blue"});
  if (!email.configured) todo.push({ href: "/admin/email", text: "Email isn't set up yet, so invitations and notices can't be sent.", tone: "amber" });
  if (failedEmails > 0) todo.push({ href: "/admin/email", text: `${failedEmails} email${failedEmails === 1 ? "" : "s"} failed to send in the last 7 days.`, tone: "amber" });
  if (capOn && capChange > 0) todo.push({ href: "/admin/capital", text: `${capChange} change request${capChange === 1 ? "" : "s"} from departments on funded projects.`, tone: "blue" });
  if (capOn && awaiting > 0) todo.push({ href: "/admin/capital", text: `${awaiting} capital request${awaiting === 1 ? "" : "s"} awaiting your review.`, tone: "blue" });
  if (ckOn && ckVendors > 0) todo.push({ href: "/admin/checkbook", text: `${ckVendors} checkbook vendor${ckVendors === 1 ? "" : "s"} need to be classified.`, tone: "amber" });
  if (ckOn && ckHeld > 0) todo.push({ href: "/admin/checkbook", text: `${ckHeld} checkbook payment${ckHeld === 1 ? " is" : "s are"} on hold for review.`, tone: "amber" });
  if (capOn && adminDeptless > 0 && capTotal > 0) todo.push({ href: "/admin/capital", text: `${adminDeptless} capital department${adminDeptless === 1 ? " has" : "s have"} no department head assigned yet.`, tone: "blue" });
  if (invites > 0) todo.push({ href: "/admin/users", text: `${invites} staff invitation${invites === 1 ? "" : "s"} not yet accepted.`, tone: "blue" });

  const Card = ({ href, title, lines, cta }: { href: string; title: string; lines: string[]; cta: string }) => (
    <Link href={href} className="block bg-white border border-gray-200 rounded-2xl p-5 hover:border-gray-300 hover:shadow-sm transition-all">
      <h2 className="font-semibold text-gray-900">{title}</h2>
      <ul className="mt-2 space-y-1 text-sm text-gray-600">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      <p className="mt-3 text-sm font-medium text-blue-600">{cta} →</p>
    </Link>
  );

  return (
    <div className="space-y-8">
      <div className="ob-work-hero">
        <p className="ob-eyebrow">Financial operations / Command center</p>
        <h1 className="text-4xl font-bold tracking-tight">Welcome back{user.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
        <p className="text-gray-500 mt-1 text-sm">{town.name} · what’s happening across OpenBook.</p>
      </div>

      <div className="ob-work-kpis">
        {modes.budget !== "off" && <Link href="/admin/budget" className="ob-work-kpi"><span>Operating budget {cycle ? `· FY${cycle.fiscalYear}` : ""}</span><strong>{budget ? cash(budget.requested) : "Not started"}</strong><small>{cycle ? `${recommended} of ${cycle.submissions.length} requests recommended` : "Create a budget cycle"}</small></Link>}
        {capOn && <Link href="/admin/capital" className="ob-work-kpi"><span>Capital planning</span><strong>{awaiting}</strong><small>Requests awaiting review</small></Link>}
        {ckOn && <Link href="/admin/checkbook" className="ob-work-kpi"><span>Checkbook</span><strong>{ckHeld.toLocaleString()}</strong><small>Payments held for review</small></Link>}
        <Link href="/admin/finance/publish" className="ob-work-kpi"><span>Public reporting</span><strong>Publish</strong><small>Manage financial disclosures</small></Link>
      </div>
      {budget && cycle && <section className="ob-work-panel"><div className="ob-work-section-heading"><div><h2>FY{cycle.fiscalYear} budget development</h2><p>Department requests only. Working recommendations include requests where no recommendation is entered.</p></div><Link href="/admin/budget" className="ob-work-link">Open budget →</Link></div><div className="ob-work-comparison">{[{label:"Adopted baseline",value:budget.baseline,color:"#a8b9b5"},{label:"Requested",value:budget.requested,color:"#3978a5"},{label:"Working recommendation",value:budget.recommended,color:"#087f6b"}].map(x=><div key={x.label}><div><span>{x.label}</span><strong>{cash(x.value)}</strong></div><div className="ob-work-track" aria-hidden="true"><span style={{width:`${Math.max(0,x.value)/Math.max(1,budget.baseline,budget.requested,budget.recommended)*100}%`,background:x.color}}/></div></div>)}</div></section>}
      <section aria-labelledby="todo-h">
        <h2 id="todo-h" className="text-sm font-semibold uppercase tracking-wide text-gray-400 mb-2">Needs your attention</h2>
        {todo.length === 0 ? (
          <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">You’re all caught up. Nothing is waiting on you.</p>
        ) : (
          <ul className="space-y-2">{todo.map((t, i) => (
            <li key={i}><Link href={t.href} className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm hover:shadow-sm ${t.tone === "amber" ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-blue-50 border-blue-200 text-blue-900"}`}><span>{t.text}</span><span aria-hidden="true">→</span></Link></li>
          ))}</ul>
        )}
      </section>

      <div className="grid md:grid-cols-2 gap-4">
        {modes.budget !== "off" && <Card href="/admin/budget" title="Operating budget development" cta="Open budget" lines={[cycle ? `FY${cycle.fiscalYear} · ${cycle.status}` : "No budget cycle yet", `${submitted} submitted · ${recommended} recommended`]} />}
        {modes.departments !== "off" && <Card href="/admin/departments" title="Department reporting" cta="Manage departments" lines={["Narratives, goals, staffing and performance measures", "Review public department profiles"]} />}
        {modes.budget !== "off" && modes.personnel !== "off" && <Card href="/admin/budget/personnel" title="Personnel budgeting" cta="Manage positions" lines={["Position-level staffing and compensation planning"]} />}
        <Card href="/admin/finance/publish" title="Public financial reporting" cta="Manage disclosures" lines={["Prepare drafts and publish approved financial information"]} />
        {capOn && <Card href="/admin/capital" title="Capital Improvement Program" cta="Open capital"
          lines={[`FY${years[0]}–FY${years[years.length - 1]} cycle · FY${settings.adoptedFY} adopted`, `${capTotal} projects: ${cap.approved ?? 0} funded, ${awaiting} awaiting review, ${cap.draft ?? 0} drafts`, open ? `Departments can edit${settings.submissionDeadline ? ` until ${new Date(settings.submissionDeadline.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { dateStyle: "medium" })}` : ""}` : "Editing is closed to departments"]} />}
        {ckOn && <Card href="/admin/checkbook" title="Open Checkbook" cta="Open checkbook"
          lines={[`${ckPublished.toLocaleString()} payments published`, `Last upload: ${ago(ckBatch?.createdAt)}`, ckHeld + ckVendors > 0 ? `${ckVendors} vendors and ${ckHeld} payments need review` : "Nothing waiting for review"]} />}
        <Card href="/admin/upload" title="Budget data" cta="Upload or review data"
          lines={[`${uploadCount} uploads`, lastUpload ? `Last upload: ${ago(lastUpload.createdAt)} (${lastUpload.dataCategory})` : "No uploads yet"]} />
        <Card href="/admin/users" title="People and email" cta="Manage users"
          lines={[`${staffCount} staff account${staffCount === 1 ? "" : "s"}, ${invites} pending invitation${invites === 1 ? "" : "s"}`, email.configured ? `Email sends from ${email.from.replace(/.*<|>.*/g, "")}` : "Email is not set up yet"]} />
      </div>

      <p className="text-sm text-gray-500">
        Looking for something else? <Link href="/admin/setup" className="text-blue-600 hover:underline">Site settings</Link> · <Link href="/admin/modules" className="text-blue-600 hover:underline">Features</Link> · <a href={`/${town.slug}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">View the public site ↗</a>
      </p>
    </div>
  );
}
