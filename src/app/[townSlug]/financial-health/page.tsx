import {notFound} from "next/navigation";
import {prisma} from "@/lib/db";
import {moduleAllowed} from "@/lib/modules/server";
import {readEntries} from "@/lib/transparency";
import {reserveSnapshotRows} from "@/lib/public-finance";
import {formatCurrency} from "@/lib/format";
import Disclosure from "@/components/portal/Disclosure";
import ReserveSection from "@/components/portal/ReserveSection";
export const dynamic = "force-dynamic";
export default async function FinancialHealth({params}:{params:Promise<{townSlug:string}>}) {
 const {townSlug}=await params;
 const town=await prisma.town.findUnique({where:{slug:townSlug}});
 if(!town?.published)return notFound();
 const [inventoryAllowed,debtAllowed,policiesAllowed]=await Promise.all(["debt-inventory","debt","policies"].map(key=>moduleAllowed(key,town.id)));
 const reserveRows=reserveSnapshotRows(await prisma.budgetRow.findMany({where:{townId:town.id,dataCategory:"reserves"}}));
 const reserveYear=[...new Set(reserveRows.map(r=>r.fiscalYear))].sort().at(-1);
 const reserveTotal=reserveRows.filter(r=>r.fiscalYear===reserveYear).reduce((s,r)=>s+r.amount,0);
 const entries=readEntries(town.transparencyPublished);
 const inventory=inventoryAllowed?entries["debt-inventory"]:undefined;
 const debt=debtAllowed?entries.debt:undefined;
 const policies=policiesAllowed?entries.policies:undefined;
 const complete=inventory?.rows.length&&inventory.rows.every(r=>r[1]!=="");
 const next=debt?.rows.find(r=>r[1]!==""&&r[2]!=="");
 return <div className="space-y-8 pb-12">
 <header className="ob-financial-hero"><p className="ob-eyebrow">OpenBook / Financial position</p><h1 className="text-4xl sm:text-5xl font-bold tracking-tight">Financial health</h1><p className="max-w-2xl mt-3 text-gray-600">Understand the community’s outstanding borrowing, scheduled repayments, reserve balances and financial policies.</p></header>
 <div className="grid gap-4 sm:grid-cols-3">
 <a href="#debt-inventory" className="ob-story-chart"><p className="ob-eyebrow">Outstanding debt</p><strong className="text-3xl tabular-nums">{complete?formatCurrency(inventory!.rows.reduce((s,r)=>s+Number(r[1]),0)):"Not published"}</strong><p className="text-sm text-gray-600">{inventory?`Listed issues · ${inventory.asOf}`:"Borrowing by issue and purpose"}</p></a>
 <a href="#debt" className="ob-story-chart"><p className="ob-eyebrow">{next?`FY${next[0].replace(/^FY/i,"")} scheduled debt service`:"Debt service"}</p><strong className="text-3xl tabular-nums">{next?formatCurrency(Number(next[1])+Number(next[2])):"Not published"}</strong><p className="text-sm text-gray-600">Principal and interest · scheduled, not actual</p></a>
 <a href="#reserves" className="ob-story-chart"><p className="ob-eyebrow">Reserve funds</p><strong className="text-3xl tabular-nums">{reserveYear?formatCurrency(reserveTotal):"Not published"}</strong><p className="text-sm text-gray-600">{reserveYear?`FY${reserveYear} · Reported balances`:"Balances and financial context"}</p></a>
 </div>
 <nav aria-label="Financial health sections" className="flex flex-wrap gap-3 text-sm font-semibold"><a href="#debt-inventory" className="underline">Outstanding debt</a><a href="#debt" className="underline">Debt service</a><a href="#reserves" className="underline">Reserves</a>{policies&&<a href="#policies" className="underline">Policies</a>}</nav>
 {inventory?<Disclosure town={town} code="debt-inventory"/>:<section id="debt-inventory" className="ob-story-chart scroll-mt-28"><h2>Outstanding debt</h2><p>Debt inventory has not yet been made available to this visitor.</p></section>}
 {debt?<Disclosure town={town} code="debt"/>:<section id="debt" className="ob-story-chart scroll-mt-28"><h2>Scheduled debt service</h2><p>Debt service information has not yet been made available to this visitor.</p></section>}
 <ReserveSection town={town}/>
 {policies&&<Disclosure town={town} code="policies"/>}
 </div>;
}
