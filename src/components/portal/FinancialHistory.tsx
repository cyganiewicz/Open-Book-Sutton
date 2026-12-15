import {prisma} from '@/lib/db';
import FinanceChart from './FinanceChart';
import {formatCurrency} from '@/lib/format';
export default async function FinancialHistory({townId}:{townId:string}){
 const rows=await prisma.budgetRow.findMany({where:{townId,amountType:'actual',dataCategory:{in:['revenues','expenses']}},select:{fiscalYear:true,amount:true,dataCategory:true}});
 const years=[...new Set(rows.map(r=>r.fiscalYear))].sort();
 if(!years.length)return null;
 const values=(category:string)=>years.map(year=>{const matching=rows.filter(r=>r.fiscalYear===year&&r.dataCategory===category);return matching.length?matching.reduce((sum,r)=>sum+r.amount,0):null});
 const revenue=values('revenues'),expense=values('expenses');
 return <section className="ob-story-chart"><p className="ob-eyebrow">From published financial records</p><h2>Historical financial results</h2><p className="text-sm text-gray-600 mt-2">Reported actual amounts from the revenue and expenditure datasets, shown separately from projections. Reporting scopes may differ; these totals do not establish an audited surplus or deficit.</p><FinanceChart labels={years.map(y=>`FY${y}`)} series={[{label:'Actual revenue',values:revenue},{label:'Actual expenditure',values:expense}]} kind="bar" embedded/><details className="ob-data-details"><summary>View exact historical amounts</summary><div className="overflow-x-auto"><table className="w-full"><thead><tr><th scope="col">Fiscal year</th><th scope="col">Revenue</th><th scope="col">Expenditure</th></tr></thead><tbody>{years.map((y,i)=><tr key={y}><th scope="row">FY{y}</th><td>{revenue[i]===null?'Not published':formatCurrency(revenue[i]!)}</td><td>{expense[i]===null?'Not published':formatCurrency(expense[i]!)}</td></tr>)}</tbody></table></div></details></section>;
}
