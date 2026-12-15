const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const E=require('../src/engine.js');
const sample=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../examples/site_inspections.json'),'utf8'));
const row=(changes={})=>({...sample[0],...changes});

test('synthetic example conserves all record counts',()=>{
 assert.deepEqual(E.process(sample).stats,{total:20,invalid:3,falsePositive:2,pending:2,bad:0,publicRaw:13,merged:1,public:12,red:6,general:6});
});
test('empty input produces empty results',()=>assert.equal(E.process([]).stats.public,0));
test('human confirmation overrides low confidence',()=>assert.equal(E.process([row({ai_confidence:.01})]).stats.public,1));
test('human rejection overrides high confidence',()=>assert.equal(E.process([row({manual_review:'AI误判',ai_confidence:1})]).stats.falsePositive,1));
test('unreviewed confidence immediately below threshold stays internal',()=>assert.equal(E.process([row({manual_review:'未复核',ai_confidence:.799})]).stats.pending,1));
test('threshold equality is included',()=>assert.equal(E.process([row({manual_review:'未复核',ai_confidence:.8})]).stats.public,1));
test('review decisions are applied by record ID',()=>assert.equal(E.process([row({manual_review:'未复核',ai_confidence:.2})],{overrides:{'SAMPLE-001':'已确认'}}).stats.public,1));
for(const patch of [{branch_status:'已闭店'},{site_status:'已竣工'},{site_status:'已停工'}]){
 test('inactive status is excluded: '+JSON.stringify(patch),()=>assert.equal(E.process([row(patch)]).stats.invalid,1));
}
test('exactly ten minutes is merged',()=>assert.equal(E.process([row(),row({record_id:'OTHER',captured_at:'2025-01-06 09:10:00'})]).stats.public,1));
test('eleven minutes starts another event',()=>assert.equal(E.process([row(),row({record_id:'OTHER',captured_at:'2025-01-06 09:11:00'})]).stats.public,2));
test('merge window starts at first capture rather than chaining',()=>{
 const rows=['09:00','09:09','09:18'].map((time,i)=>row({record_id:'R'+i,captured_at:'2025-01-06 '+time}));
 assert.equal(E.process(rows).stats.public,2);
});
test('merge sorts unordered captures and retains every ID',()=>{
 const r=E.process([row({record_id:'SECOND',captured_at:'2025-01-06 09:04'}),row()]);
 assert.deepEqual(r.events[0].ids,['SAMPLE-001','SECOND']);
});
test('different cameras are separate',()=>assert.equal(E.process([row(),row({record_id:'OTHER',camera_id:'SECOND'})]).stats.public,2));
test('next-day recurrence remains a distinct event',()=>{
 const r=E.process([row(),row({record_id:'OTHER',captured_at:'2025-01-07 09:00'})]);
 assert.equal(r.stats.public,2);assert.equal(r.events[1].recurrent,true);
});
test('inactive owner falls back to backup',()=>assert.deepEqual(E.owner({primary_owner:'旧主责（已离职）',backup_owner:'次负责人'}),{name:'次负责人',backup:true}));
test('missing owners are flagged',()=>assert.equal(E.owner({primary_owner:'',backup_owner:'旧次责(已离职)'}).name,''));
for(const patch of [{captured_at:'2025-02-30 10:00'},{ai_confidence:''},{ai_confidence:1.01},{issue_type:'UNKNOWN'},{manual_review:'UNKNOWN'}]){
 test('malformed values are quarantined: '+JSON.stringify(patch),()=>assert.equal(E.process([row(patch)]).stats.bad,1));
}
test('later duplicate IDs are quarantined',()=>assert.equal(E.process([row(),row()]).stats.bad,1));
test('prototype property names do not become implicit review decisions',()=>assert.equal(E.process([row({record_id:'toString'})],{overrides:{}}).stats.public,1));
test('arbitrary branch names are counted safely',()=>{
 const r=E.process([row({branch_name:'__proto__'})]);assert.equal(r.branches['__proto__'],1);
});
test('inputs remain unchanged',()=>{const before=JSON.stringify(sample);E.process(sample);assert.equal(JSON.stringify(sample),before);});
