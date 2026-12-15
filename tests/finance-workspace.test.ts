import {parseModuleSettings,applyModuleChanges} from "../src/lib/modules/registry";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,validateWorkspace,debtSchedule,debtSnapshot,type Issue} from '../src/lib/finance-workspace';
const issue:Issue={id:'a',name:'School bond',purpose:'School',instrument:'Bond',issued:'2020-01-01',maturity:'2028-07-01',original:'200',balance:'100',asOf:'2026-06-30',source:'Official schedule',projects:['p1','p2'],payments:[{date:'2027-06-30',principal:'40',interest:'5'},{date:'2027-07-01',principal:'60',interest:'3'}]};
test('July fiscal year boundary and single counting of multiple project links',()=>{validateWorkspace({...blank(),issues:[issue]});assert.deepEqual(debtSchedule([issue]),[[2027,{principal:40,interest:5}],[2028,{principal:60,interest:3}]]);assert.equal(debtSnapshot([issue])['debt-inventory'].rows[0][1],'100');});
test('reject overpayment and incomplete publication',()=>{assert.throws(()=>validateWorkspace({...blank(),issues:[{...issue,balance:'90'}]}));assert.throws(()=>debtSnapshot([{...issue,payments:issue.payments.slice(0,1)}]));});
test('reject mixed balance dates and invalid payment dates',()=>{assert.throws(()=>debtSnapshot([issue,{...issue,id:'b',asOf:'2026-07-01'}]));assert.throws(()=>validateWorkspace({...blank(),issues:[{...issue,payments:[{date:'2027-02-30',principal:'100',interest:'0'}]}]}));});

test('public debt publication produces both disclosures and preserves unrelated feature settings',()=>{
 const snapshots=debtSnapshot([issue]);
 assert.equal(snapshots['debt-inventory'].rows[0][1],'100');
 assert.equal(snapshots.debt.rows[0][1],'40.00');
 assert.equal(snapshots.debt.rows[0][2],'5.00');
 const settings=parseModuleSettings(applyModuleChanges(JSON.stringify({capital:'off',policies:'admin'}),{debt:'on','debt-inventory':'on'}));
 assert.equal(settings.debt,'on');assert.equal(settings['debt-inventory'],'on');assert.equal(settings.capital,'off');assert.equal(settings.policies,'admin');
});
