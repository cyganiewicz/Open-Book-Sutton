import {getCurrentUser} from '@/lib/auth';
import {moduleAllowed} from '@/lib/modules/server';
import {TRANSPARENCY,readEntries} from '@/lib/transparency';
import FinanceChart from './FinanceChart';

type Town = {id:string; transparencyPublished:string; transparencyDraft:string};
export default async function Disclosure({town,code}:{town:Town;code:string}) {
 const def=TRANSPARENCY.find(m=>m.key===code);
 if(!def || !(await moduleAllowed(code,town.id))) return null;
 const published=readEntries(town.transparencyPublished)[code];
 const draft=!published && await getCurrentUser()?readEntries(town.transparencyDraft)[code]:undefined;
 const entry=published??draft;
 if(!entry)return null;
 const money=(v:string)=>v===''?'Not published':Number(v).toLocaleString('en-US',{style:'currency',currency:'USD'});
 const debt=code==='debt';
 const schedule=code==='budget-process';
 const inventory=code==='debt-inventory';
 const inventoryComplete=inventory&&entry.rows.length>0&&entry.rows.every(r=>r[1]!=='');
 return <section className="ob-story-chart scroll-mt-28" id={code}>
 <p className="ob-eyebrow">{draft?'Administrator preview — not published':'Published financial disclosure'}</p>
 <h2>{code==='taxpayer'?'Property tax rates':entry.title||def.label}</h2>
 <p className="text-sm text-gray-600 mt-2">{entry.asOf?`Reporting period: ${entry.asOf}`:'Reporting period not specified'}</p>
 {entry.narrative&&code!=='taxpayer'&&<p className="whitespace-pre-wrap mt-4">{entry.narrative}</p>}
 {code==='taxpayer'&&<p className="mt-3">Tax rates are expressed per $1,000 of assessed value. Rates may differ by property class and year. A rate alone does not show how much of the municipal budget is supported by property taxes.</p>}
 {inventoryComplete&&<div className="ob-v4-metric"><p className="ob-eyebrow">Outstanding principal in published inventory</p><strong>{money(String(entry.rows.reduce((sum,r)=>sum+Number(r[1]),0)))}</strong><p className="text-sm text-gray-600">Total of listed borrowings only; may not include all municipal liabilities.</p></div>}
 {debt&&entry.rows.length>0&&<FinanceChart labels={entry.rows.map(r=>r[0])} series={[{label:'Principal',values:entry.rows.map(r=>r[1]===''?null:Number(r[1]))},{label:'Interest',values:entry.rows.map(r=>r[2]===''?null:Number(r[2]))}]} kind="bar" embedded stacked/>}
 {schedule?<ol className="ob-v4-timeline">{entry.rows.map((r,i)=><li key={i}><p className="ob-eyebrow">{r[0]}</p><h3>{r[1]}</h3><p>{r[2]}</p><p className="text-sm text-gray-600 whitespace-pre-wrap">{r[3]}</p></li>)}</ol>:<div className="overflow-x-auto mt-4"><table className="w-full text-sm"><thead><tr>{def.columns.map(c=><th key={c} scope="col" className="text-left p-3 border-b">{c}</th>)}{debt&&<th scope="col" className="text-left p-3 border-b">Total debt service</th>}</tr></thead><tbody>{entry.rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j} className="p-3 border-b">{(debt&&(j===1||j===2)||code==='debt-inventory'&&j===1)?money(v):v||'—'}</td>)}{debt&&<td className="p-3 border-b">{r[1]!==''&&r[2]!==''?money(String(Number(r[1])+Number(r[2]))):'Not available'}</td>}</tr>)}</tbody></table></div>}
 <p className="mt-4 text-sm text-gray-600 whitespace-pre-wrap">Source: {entry.source||'Not provided'}</p>
 </section>;
}
