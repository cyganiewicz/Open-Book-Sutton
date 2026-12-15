/** Choose one reporting basis per reserve fund and year; never add budget and actual balances together. */
export function reserveSnapshotRows<T extends {fiscalYear:string;amountType:string;lineItem:string|null;fundName:string|null;department:string|null}>(rows:T[]):T[]{
 const key=(r:T)=>JSON.stringify([r.fiscalYear,r.lineItem||r.fundName||r.department||'Unnamed Fund']);
 const actual=new Set(rows.filter(r=>r.amountType==='actual').map(key));
 return rows.filter(r=>r.amountType==='actual'||(!actual.has(key(r))&&r.amountType==='budget'));
}
export function revenueShares(items:{label:string;amount:number}[]){
 const total=items.reduce((s,r)=>s+r.amount,0);
 if(total<=0||items.some(r=>r.amount<0||!Number.isFinite(r.amount)))return null;
 return items.map(r=>({...r,share:r.amount/total*100})).sort((a,b)=>b.amount-a.amount);
}
