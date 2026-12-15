export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/staff-auth";
import { getModuleModes } from "@/lib/modules/server";
import { prisma } from "@/lib/db";
export default async function StaffHome() {
  const staff=await getCurrentStaff();
  if(!staff) redirect("/staff/login");
  const modes=await getModuleModes(staff.townId);
  const budgetOn=modes.budget==="on", capitalOn=modes.capital==="on", deptOn=modes.departments==="on";
  const cycle=budgetOn?await prisma.budgetCycle.findFirst({where:{townId:staff.townId},orderBy:{fiscalYear:"desc"}}):null;
  const requests=cycle?await prisma.budgetSubmission.findMany({where:{cycleId:cycle.id,department:{budgetMembers:{some:{staffUserId:staff.id}}}},select:{id:true,status:true,department:{select:{name:true}}}}):[];
  return <div className="space-y-6"><header className="ob-work-hero"><p className="ob-eyebrow">Department workspace</p><h1 className="text-3xl font-semibold">Welcome back, {staff.name.split(" ")[0]}</h1><p className="text-gray-600 mt-2">{staff.town.name} · {staff.department || "Staff"}</p></header><div className="ob-work-kpis">{budgetOn&&<Link href="/staff/budget" className="ob-work-kpi"><span>Operating budget</span><strong>{requests.length}</strong><small>{cycle?`FY${cycle.fiscalYear} assigned requests`:"No cycle started"}</small></Link>}{capitalOn&&<Link href="/staff/capital" className="ob-work-kpi"><span>Capital planning</span><strong>Projects</strong><small>Prepare requests and track funded work</small></Link>}{deptOn&&<Link href="/staff/departments" className="ob-work-kpi"><span>Department reporting</span><strong>Profiles</strong><small>Maintain services, goals and performance</small></Link>}</div>{budgetOn&&<section className="ob-work-panel"><div className="ob-work-section-heading"><div><h2>My budget assignments</h2><p>{cycle?.deadline?`Submission deadline: ${cycle.deadline}`:"No submission deadline set"}</p></div><Link href="/staff/budget" className="ob-work-link">Open budget →</Link></div>{requests.length?requests.map(r=><Link className="ob-work-task" href={`/staff/budget/${r.id}`} key={r.id}><strong>{r.department.name}</strong><span>{r.status} →</span></Link>):<p className="text-sm text-gray-600">No assigned requests in the current cycle.</p>}</section>}</div>;
}
