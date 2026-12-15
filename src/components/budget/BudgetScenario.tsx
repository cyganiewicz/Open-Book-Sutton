"use client";
import { useState } from "react";
const money = (n:number) => n.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
export default function BudgetScenario({baseline,requested,working}:{baseline:number;requested:number;working:number}) {
  const [revenue,setRevenue]=useState("");
  const [adjustment,setAdjustment]=useState("0");
  const [basis,setBasis]=useState<"requested"|"working">("working");
  const rev=Number(revenue), adj=Number(adjustment);
  const valid=revenue.trim()!==""&&Number.isFinite(rev)&&rev>=0&&adjustment.trim()!==""&&Number.isFinite(adj);
  const expense=(basis==="working"?working:requested)+adj;
  const balance=rev-expense;
  const max=Math.max(1,baseline,requested,working);
  return <section className="ob-work-panel">
    <div className="ob-work-section-heading"><div><p className="ob-eyebrow">Decision support</p><h2>Budget comparison & scenario</h2><p>Working recommendations use requested amounts wherever no recommendation has been entered. They are not adopted appropriations.</p></div></div>
    <div className="ob-work-comparison">{[{label:"Adopted baseline",value:baseline,color:"#a8b9b5"},{label:"Department requests",value:requested,color:"#3978a5"},{label:"Working recommendation",value:working,color:"#087f6b"}].map(x=><div key={x.label}><div><span>{x.label}</span><strong>{money(x.value)}</strong></div><div className="ob-work-track" aria-hidden="true"><span style={{width:`${Math.max(0,x.value)/max*100}%`,background:x.color}}/></div></div>)}</div>
    <details className="ob-work-scenario"><summary>Test a funding scenario</summary><p className="text-sm text-gray-600 mt-3">Enter available funding on the same scope and accounting basis as these department requests. This is a temporary worksheet; nothing is saved or published. Include other appropriations as an adjustment if needed.</p>
    <div className="ob-work-filters mt-4"><label>Available funding ($)<input type="number" min="0" className="ob-work-input" value={revenue} onChange={e=>setRevenue(e.target.value)} placeholder="Enter estimated funding"/></label><label>Expenditure basis<select className="ob-work-input" value={basis} onChange={e=>setBasis(e.target.value as "requested"|"working")}><option value="working">Working recommendation</option><option value="requested">Department requests</option></select></label><label>Expense adjustment ($)<input type="number" className="ob-work-input" value={adjustment} onChange={e=>setAdjustment(e.target.value)}/></label></div>
    {valid&&expense>=0&&Number.isFinite(expense)&&Number.isFinite(balance)?<div className="ob-work-scenario-result" aria-live="polite"><div><span>Scenario expenditure</span><strong>{money(expense)}</strong></div><div><span>{balance<0?"Funding gap":"Funding remaining"}</span><strong className={balance<0?"text-red-700":"text-emerald-800"}>{money(Math.abs(balance))}</strong></div></div>:<p className="text-sm text-gray-600 mt-3">Enter valid funding and adjustment amounts to calculate a balance.</p>}
    </details>
  </section>;
}
