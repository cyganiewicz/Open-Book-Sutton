import {parseModuleSettings,applyModuleChanges} from "../src/lib/modules/registry";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,validateWorkspace,debtSchedule,debtSnapshot,readWorkspace,scheduleOpeningDate,type Issue} from '../src/lib/finance-workspace';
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

test('incomplete debt issue persists alongside completed issues but cannot publish',()=>{
 const draft={...issue,id:'draft',name:'New debt',asOf:'',original:'',balance:'',payments:[]};
 const saved=validateWorkspace({...blank(),issues:[issue,draft]},true);
 assert.deepEqual(readWorkspace(JSON.stringify(saved)),saved);
 assert.throws(()=>debtSnapshot(saved.issues),/New debt/);
});
test('unreconciled imported schedule can be saved privately but cannot publish',()=>{
 const draft={...issue,balance:'90'};
 const saved=validateWorkspace({...blank(),issues:[draft]},true);
 assert.equal(readWorkspace(JSON.stringify(saved)).issues[0].payments.length,2);
 assert.throws(()=>debtSnapshot(saved.issues),/exceeds outstanding/);
});

test('remaining schedule can publish without original principal or manually entered balance',()=>{
 const remaining={...issue,original:'',balance:'',issued:'',maturity:'',source:''};
 const persisted=readWorkspace(JSON.stringify(validateWorkspace({...blank(),issues:[remaining]},true)));
 assert.equal(persisted.issues[0].payments.length,2);
 assert.equal(debtSnapshot(persisted.issues)['debt-inventory'].rows[0][1],'100.00');
 assert.match(debtSnapshot(persisted.issues)['debt-inventory'].rows[0][3],/calculated/);
});
test('known original principal remains a validation constraint when provided',()=>{
 assert.throws(()=>debtSnapshot([{...issue,original:'90',balance:''}]),/exceeds original/);
});

test('suggested balance date precedes first scheduled fiscal year',()=>{assert.equal(scheduleOpeningDate([{date:'2027-02-15',principal:'250000',interest:'0'}],7),'2026-06-30');assert.equal(scheduleOpeningDate([{date:'',fiscalYear:'2027',principal:'10',interest:'0'}],1),'2026-12-31');});
