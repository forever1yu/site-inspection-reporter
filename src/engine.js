/* Deterministic business rules. No network or model calls. */
(function(root){
'use strict';
const FIELDS=['record_id','captured_at','branch_name','branch_status','site_name','site_status','issue_type','ai_confidence','manual_review','primary_owner','backup_owner','camera_id','snapshot_desc'];
const RED=['水电隐蔽不合格','现场抽烟'];
const TYPES=[...RED,'未戴安全帽','地面杂乱','摄像头离线'];
const clean=v=>String(v==null?'':v).trim();
function time(v){
 const s=clean(v),m=s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
 if(!m)return null;
 const [y,mo,d,h,mi,se]=m.slice(1).map(Number),sec=se||0;
 const date=new Date(Date.UTC(y,mo-1,d,h,mi,sec));
 if(date.getUTCFullYear()!==y||date.getUTCMonth()!==mo-1||date.getUTCDate()!==d||h>23||mi>59||sec>59)return null;
 return {ms:+date,label:`${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')} ${String(h).padStart(2,'0')}:${String(mi).padStart(2,'0')}`,day:date.toISOString().slice(0,10)};
}
function owner(r){
 const valid=v=>v&&!/离职|待补录|未填写|^空$|^null$|^undefined$|^[-—]+$/i.test(v);
 if(valid(r.primary_owner))return {name:r.primary_owner,backup:false};
 if(valid(r.backup_owner))return {name:r.backup_owner,backup:true};
 return {name:'',backup:false};
}
function process(input,options={}){
 const threshold=options.threshold??0.8,minutes=options.minutes??10;
 const overrides=options.overrides||Object.create(null);
 const seen=new Set(),audit=[],publicRows=[],pending=[],bad=[];
 const rows=input.map((raw,index)=>{
  const r=Object.fromEntries(FIELDS.map(k=>[k,clean(raw[k])]));
  r._index=index+2;r._time=time(r.captured_at);r._confidence=r.ai_confidence===''?NaN:Number(r.ai_confidence);
  r._review=(Object.hasOwn(overrides,r.record_id)?overrides[r.record_id]:r.manual_review);return r;
 });
 for(const r of rows){
  let status,reason;
  const duplicate=seen.has(r.record_id);seen.add(r.record_id);
  if(!r.record_id||duplicate||!r._time||!r.branch_name||!r.site_name||!r.camera_id||!TYPES.includes(r.issue_type)||!['已确认','AI误判','未复核'].includes(r._review)||!['正常营业','已闭店'].includes(r.branch_status)||!['在建','已竣工','已停工'].includes(r.site_status)||!Number.isFinite(r._confidence)||r._confidence<0||r._confidence>1){
   status='数据异常';reason=duplicate?'记录编号重复':'编号、时间、状态、类型或置信度无效';bad.push(r);
  }else if(r.branch_status!=='正常营业'||r.site_status!=='在建'){
   status='无效状态';reason=`${r.branch_status} / ${r.site_status}`;
  }else if(r._review==='AI误判'){
   status='AI误判';reason='人工结论优先';
  }else if(r._review!=='已确认'&&r._confidence<threshold){
   status='待复核';reason='低置信度且未经人工确认';pending.push(r);
  }else{status='可公开';reason=r._review==='已确认'?'人工已确认':'达到公开阈值';publicRows.push(r);}
  audit.push({id:r.record_id,row:r._index,status,reason});
 }
 const groups=new Map(),events=[];
 for(const r of publicRows.sort((a,b)=>a._time.ms-b._time.ms||a.record_id.localeCompare(b.record_id))){
  const key=JSON.stringify([r.branch_name,r.site_name,r.issue_type,r.camera_id,r._time.day]);
  let e=groups.get(key);
  if(!e||r._time.ms-e.first._time.ms>minutes*60000){
   e={first:r,records:[],red:RED.includes(r.issue_type)};groups.set(key,e);events.push(e);
  }
  e.records.push(r);
 }
 const previous=new Map();
 for(const e of events){
  const r=e.first,key=JSON.stringify([r.branch_name,r.site_name,r.issue_type]);
  e.recurrent=previous.has(key)&&previous.get(key)!==r._time.day;
  if(!previous.has(key))previous.set(key,r._time.day);
  e.owner=owner(r);e.id=r.record_id;
  e.ids=e.records.map(x=>x.record_id);
  e.last=e.records[e.records.length-1];
 }
 const branches=Object.create(null);for(const e of events)branches[e.first.branch_name]=(branches[e.first.branch_name]||0)+1;
 return {rows,audit,events,pending,bad,branches,stats:{total:rows.length,invalid:audit.filter(x=>x.status==='无效状态').length,falsePositive:audit.filter(x=>x.status==='AI误判').length,pending:pending.length,bad:bad.length,publicRaw:publicRows.length,merged:publicRows.length-events.length,public:events.length,red:events.filter(e=>e.red).length,general:events.filter(e=>!e.red).length}};
}
const API={FIELDS,RED,TYPES,time,owner,process};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.InspectionEngine=API;
})(typeof window==='undefined'?globalThis:window);
