export const TRANSPARENCY = [
 {key:'outlook', label:'Financial outlook', description:'Multiyear revenue and expenditure projections, assumptions and fiscal risks.', columns:['Fiscal year','Projected revenue','Projected expenditure','Assumptions']},
 {key:'debt', label:'Debt & obligations', description:'Annual debt service by fiscal year, displayed in Financial health.', columns:['Fiscal year','Principal payment','Interest payment','Notes']},
 {key:'debt-inventory', label:'Outstanding debt inventory', description:'Optional published borrowing inventory within Financial health, with outstanding principal and maturity.', columns:['Borrowing / purpose','Outstanding principal','Maturity date','Notes / source']},
 {key:'taxpayer', label:'Property tax rates', description:'Optional published rate history displayed within Revenue & taxes; no calculator.', columns:['Fiscal year / property class','Tax rate per $1,000','Source / limitations','Notes']},
 {key:'policies', label:'Financial policies', description:'Financial policy targets and reported indicators displayed in Financial health.', columns:['Policy / indicator','Target','Reported value','Source / period']},
 {key:'budget-process', label:'Budget process', description:'Budget milestones, public participation and official decisions.', columns:['Date / period','Milestone','Status','Participation / details']},
] as const;
export type TransparencyEntry = {title:string; narrative:string; source:string; asOf:string; rows:string[][]};
export const emptyEntry = ():TransparencyEntry => ({title:'',narrative:'',source:'',asOf:'',rows:[]});
export function validateEntry(value:unknown,key:string):TransparencyEntry {
 if (!value || typeof value !== 'object') throw Error('Invalid content');
 const v=value as Record<string,unknown>;
 const get=(k:string,max:number)=>{const s=v[k];if(typeof s!=='string'||s.length>max)throw Error(`Invalid ${k}`);return s.trim()};
 const title=get('title',160), narrative=get('narrative',12000),source=get('source',2000),asOf=get('asOf',100);
 if(!Array.isArray(v.rows)||v.rows.length>150)throw Error('Use at most 150 rows');
 const rows=v.rows.map((r:unknown)=>{if(!Array.isArray(r)||r.length!==4||r.some(x=>typeof x!=='string'||x.length>2000))throw Error('Invalid row');return r.map(x=>x.trim()) as string[]});
 for(const r of rows){if(!r[0])throw Error('Each row needs a label');if(['outlook','debt'].includes(key)){for(const x of r.slice(1,3))if(x!==''&&(!/^-?\d+(\.\d+)?$/.test(x)||!Number.isFinite(Number(x))||(key==='debt'&&Number(x)<0)))throw Error('Enter plain numeric amounts or leave missing values blank');}if(key==='debt-inventory'&&r[1]!==''&&(!/^\d+(\.\d+)?$/.test(r[1])||!Number.isFinite(Number(r[1]))))throw Error('Enter a nonnegative outstanding principal or leave blank');if(key==='taxpayer'&&(!/^\d+(\.\d+)?$/.test(r[1])||!Number.isFinite(Number(r[1]))))throw Error('Enter a nonnegative numeric tax rate');}
 return {title,narrative,source,asOf,rows};
}
export function readEntries(raw:string):Record<string,TransparencyEntry>{try{const data=JSON.parse(raw);const result:Record<string,TransparencyEntry>={};for(const m of TRANSPARENCY)if(data[m.key])result[m.key]=validateEntry(data[m.key],m.key);return result}catch{return {}}}
