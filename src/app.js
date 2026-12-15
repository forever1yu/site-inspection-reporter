'use strict';
const $=id=>document.getElementById(id),E=InspectionEngine;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let raw=[],result,overrides=Object.create(null),filename='',threshold=.8,minutes=10,tab='review',importSerial=0;
let toastTimer;
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
function message(s,error=false){$('message').textContent=s;$('message').hidden=!s;$('message').className='banner'+(error?' error':'');}
function resetFilters(){['branch','level','from','to'].forEach(id=>$(id).value='');}
function load(rows,name){raw=rows;overrides=Object.create(null);filename=name;resetFilters();calculate();message('已载入抓拍表，通报已更新。请核对整理结果和内部待复核项。');}
function calculate(){
 result=E.process(raw,{overrides,threshold,minutes});
 const selected=$('branch').value;
 const branches=[...new Set(result.rows.map(r=>r.branch_name).filter(Boolean))].sort();
 $('branch').innerHTML='<option value="">全部分公司</option>'+branches.map(b=>`<option value="${esc(b)}">${esc(b)}</option>`).join('');
 if(branches.includes(selected))$('branch').value=selected;
 $('filename').textContent=filename||'尚未载入抓拍表';
 $('saveReview').disabled=!raw.length;$('saveAudit').disabled=!raw.length;
 const s=result.stats;
 $('stats').innerHTML=[['公开事件',s.public,''],['红线问题',s.red,'red'],['一般问题',s.general,''],['内部待复核',s.pending,'amber'],['负责人待补录',result.events.filter(e=>!e.owner.name).length,'red'],['原始记录',s.total,'']].map(([l,n,c])=>`<div class="stat ${c}">${l}<strong>${n}</strong></div>`).join('');
 $('flow').textContent=raw.length?`${s.total} 条原始记录 − ${s.bad} 条数据异常 − ${s.invalid} 条无效状态 − ${s.falsePositive} 条 AI 误判 − ${s.pending} 条待复核 = ${s.publicRaw} 条可公开记录；合并 ${s.merged} 条连续抓拍，得到 ${s.public} 个公开事件。`:'载入抓拍表后，这里会显示整理结果。';
 $('pendingCount').textContent=result.pending.length;
 renderReview();renderAudit();renderPreview();
}
function renderReview(){
 $('review').innerHTML='<p class="sub">此区不进入公开文字和图片。核对原始抓拍后再作人工结论。</p>'+(result.pending.length?result.pending.map(r=>`<article class="review-card"><div class="row between"><strong>${esc(r.issue_type)}</strong><span class="pill">把握度 ${Math.round(r._confidence*100)}%</span></div><p>${esc(r.branch_name)} · ${esc(r.site_name)}</p><p>${esc(r.snapshot_desc)}</p><div class="meta">${esc(r._time.label)} · ${esc(r.record_id)} · ${esc(r.camera_id)}</div><div class="row review-actions" style="margin-top:10px"><button data-review="已确认" data-id="${esc(r.record_id)}">确认问题，进入通报</button><button class="reject" data-review="AI误判" data-id="${esc(r.record_id)}">判为误判，排除</button></div></article>`).join(''):'<div class="empty">没有待复核记录。</div>');
}
function renderAudit(){
 const eventOf=new Map(result.events.flatMap(e=>e.ids.map(id=>[id,e])));
 $('audit').innerHTML=result.audit.map(a=>{const e=eventOf.get(a.id);return `<div class="audit-row"><strong>${esc(a.id||'编号缺失')} · ${esc(a.status)}</strong><br>${esc(a.reason)}${e&&e.records.length>1?` · 合并事件 ${esc(e.id)}，共 ${e.records.length} 次抓拍`:''}<br><span class="sub">原表第 ${a.row} 行</span></div>`;}).join('')||'<div class="empty">尚无数据。</div>';
}
function visible(){
 const branch=$('branch').value,level=$('level').value,from=$('from').value,to=$('to').value;
 if(from&&to&&from>to)return [];
 return result.events.filter(e=>(!branch||e.first.branch_name===branch)&&(!level||(level==='red'?e.red:!e.red))&&(!from||e.first._time.day>=from)&&(!to||e.first._time.day<=to)).sort((a,b)=>Number(b.red)-Number(a.red)||a.first.branch_name.localeCompare(b.first.branch_name,'zh-CN')||a.first._time.ms-b.first._time.ms);
}
function period(events){
 if(!events.length)return '当前范围没有可公开事件';
 const days=events.map(e=>e.first._time.day).sort();return days[0]===days.at(-1)?days[0]:`${days[0]} 至 ${days.at(-1)}`;
}
function branchSummary(events){const counts=Object.create(null);for(const e of events)counts[e.first.branch_name]=(counts[e.first.branch_name]||0)+1;return Object.entries(counts).map(([b,n])=>`${b} ${n} 条`).join(' / ');}
function ownerText(e){return e.owner.name?`@${e.owner.name}${e.owner.backup?'（次负责人代管）':''}`:'⚠ 负责人待补录，请分公司经理认领';}
function eventHTML(e,i){const r=e.first;return `<article class="event ${e.red?'red':''}"><div class="row between"><span class="branch">${esc(r.branch_name)}</span>${e.recurrent?'<span class="repeat">跨日再次出现</span>':''}</div><div class="site">${i+1}. ${esc(r.site_name)}</div><div class="issue">${esc(r.issue_type)}</div><p class="desc">${esc(r.snapshot_desc)}</p><div class="owner ${e.owner.name?'':'missing'}">${esc(ownerText(e))}</div><div class="meta">${esc(r._time.label)}${e.records.length>1?` ～ ${esc(e.last._time.label.slice(11))} · 合并 ${e.records.length} 次抓拍`:''}<br>${esc(e.ids.join(' / '))} · ${esc(r.camera_id)}<br>${e.records.some(x=>x._review==='已确认')?'人工已确认':`AI 高置信度 ${Math.round(r._confidence*100)}% · 未人工复核`}</div></article>`;}
function renderPreview(){
 if(!raw.length){
  $('visibleCount').textContent='载入抓拍表后可按分公司、级别和日期筛选';
  $('preview').innerHTML='<div class="notice-top"><div class="eyebrow">工程巡检 / 异常通报</div><h2>施工群通报</h2></div><div class="empty">载入抓拍表后，自动生成通报预览。</div>';
  $('copy').disabled=true;$('showImages').disabled=true;$('pages').hidden=true;$('pages').innerHTML='';return;
 }
 const events=visible(),red=events.filter(e=>e.red),general=events.filter(e=>!e.red);
 const invalidRange=$('from').value&&$('to').value&&$('from').value>$('to').value;
 $('visibleCount').textContent=invalidRange?'开始日期不能晚于结束日期':`当前公开 ${events.length} 条；内部待复核不受此筛选影响`;
 $('preview').innerHTML=`<div class="notice-top"><div class="eyebrow">工程巡检 / 异常通报</div><h2>重点先看，责任到人。</h2><div class="period">${esc(period(events))}</div></div><div class="notice-summary"><div class="total">公开 <strong>${events.length}</strong> 条 · 红线 <strong>${red.length}</strong> 条 · 一般 ${general.length} 条</div><div class="branch-counts">${esc(branchSummary(events))}</div></div>`+(events.length?`<h3 class="section-title red"><span>红线问题 · 重点追责</span><span>${red.length} 条</span></h3>${red.length?red.map(e=>eventHTML(e,events.indexOf(e))).join(''):'<div class="empty">本范围无红线问题</div>'}<h3 class="section-title"><span>一般规范问题</span><span>${general.length} 条</span></h3>${general.length?general.map(e=>eventHTML(e,events.indexOf(e))).join(''):'<div class="empty">本范围无一般问题</div>'}`:'<div class="empty">当前范围没有可公开事件。<br>可调整筛选或处理内部待复核项。</div>')+`<div class="notice-footer">请对应负责人核查并反馈整改情况。跨日再次出现的记录已单独保留。<br>通报不含待复核、AI 误判及无效工地记录。@姓名为文字，发群时请手动选择对应成员。</div>`;
 $('copy').disabled=!events.length;$('showImages').disabled=!events.length;$('pages').hidden=true;$('pages').innerHTML='';
}
function noticeText(events=visible()){
 const red=events.filter(e=>e.red).length;
 let lines=[`【工程巡检异常通报】`,period(events),`公开 ${events.length} 条｜红线 ${red} 条｜一般 ${events.length-red} 条`,branchSummary(events)];
 for(const flag of [true,false]){const list=events.filter(e=>e.red===flag);lines.push('',flag?'【红线问题｜重点追责】':'【一般规范问题】');if(!list.length)lines.push('无');for(const e of list){const r=e.first;lines.push(`${events.indexOf(e)+1}. 【${r.branch_name}】${r.site_name}｜${r.issue_type}${e.recurrent?'【跨日再次出现】':''}`,`情况：${r.snapshot_desc}`,`责任人：${ownerText(e)}`,`时间：${r._time.label}${e.records.length>1?`；合并 ${e.records.length} 次抓拍`:''}`,`编号：${e.ids.join(' / ')}`,e.records.some(x=>x._review==='已确认')?'复核：人工已确认':`复核：未人工复核，AI 把握度 ${Math.round(r._confidence*100)}%`,'');}}
 lines.push('请对应负责人核查并反馈整改情况。跨日再次出现不代表已完成过整改。','本通报不含待复核、AI 误判及无效工地记录。@姓名为文字，发群时请手动选择成员。');return lines.join('\n');
}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function saveCSV(){
 const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const lines=[E.FIELDS.map(cell).join(','),...raw.map(r=>E.FIELDS.map(k=>{let v=k==='manual_review'?(overrides[String(r.record_id).trim()]||r[k]):r[k];if(typeof v==='string'&&/^[=+@\-\t\r]/.test(v))v="'"+v;return cell(v);}).join(','))];
 download(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),'工地抓拍_已保存复核.csv');toast('已保存复核表，可重新导入继续使用');
}
function exportImage(page){
 const all=visible(),events=all.slice(page*10,(page+1)*10),pages=Math.ceil(all.length/10);
 const canvas=document.createElement('canvas');canvas.width=900;canvas.height=16000;const ctx=canvas.getContext('2d');
 ctx.fillStyle='#ffffff';ctx.fillRect(0,0,900,16000);let y=0;
 function write(text,size=24,color='#183446',bold=false,max=790){ctx.font=`${bold?'bold ':''}${size}px "Microsoft YaHei", sans-serif`;ctx.fillStyle=color;let line='';for(const ch of String(text)){if(ctx.measureText(line+ch).width>max){ctx.fillText(line,55,y);y+=size*1.6;line='';}line+=ch;}ctx.fillText(line,55,y);y+=size*1.6;}
 ctx.fillStyle='#183446';ctx.fillRect(0,0,900,205);y=49;write('工程巡检 / 异常通报',20,'#c4dce6');y+=16;write('重点先看，责任到人。',38,'#ffffff',true);write(period(all),21,'#c4dce6');
 y=249;write(`共 ${all.length} 条 · 红线 ${all.filter(e=>e.red).length} 条 · 第 ${page+1}/${pages} 张`,26,'#183446',true);write(branchSummary(all),21,'#647987');
 let lastLevel;
 for(const e of events){
  if(lastLevel!==e.red){y+=12;ctx.fillStyle=e.red?'#fff3f1':'#f0f5f7';ctx.fillRect(35,y-25,830,51);write(e.red?'红线问题 · 重点追责':'一般规范问题',25,e.red?'#bc353d':'#183446',true);y+=15;lastLevel=e.red;}
  const r=e.first;write(`${all.indexOf(e)+1}. 【${r.branch_name}】${r.site_name}`,25,'#183446',true);
  write(`${r.issue_type}${e.recurrent?' · 跨日再次出现':''}`,25,e.red?'#bc353d':'#126c91',true);
  write(r.snapshot_desc,23);write(ownerText(e),23,e.owner.name?'#183446':'#bc353d',true);
  write(`${r._time.label}${e.records.length>1?` · 合并 ${e.records.length} 次抓拍`:''}`,19,'#647987');
  write(e.ids.join(' / '),18,'#647987');write(e.records.some(x=>x._review==='已确认')?'人工已确认':`AI 高置信度 ${Math.round(r._confidence*100)}% · 未人工复核`,18,'#647987');
  y+=10;ctx.strokeStyle='#dce5eb';ctx.beginPath();ctx.moveTo(45,y);ctx.lineTo(855,y);ctx.stroke();y+=35;
 }
 write('请对应负责人核查并反馈整改情况。',21);write('不含待复核、误判及无效工地记录。发群 @ 请手动选择成员。',19,'#647987');
 const cropped=document.createElement('canvas');cropped.width=900;cropped.height=Math.ceil(y+30);cropped.getContext('2d').drawImage(canvas,0,0);
 cropped.toBlob(blob=>{if(blob){download(blob,`工程巡检通报_${page+1}共${pages}张.png`);toast(`已导出第 ${page+1}/${pages} 张图片`);}else toast('图片生成失败，请改用复制文字');},'image/png');
}
async function importFile(file){
 if(!file)return;const serial=++importSerial;
 if(!/\.(xlsx|csv)$/i.test(file.name)){message('请选择 .xlsx 或 .csv 文件，当前数据未改变。',true);return;}
 if(file.size>15*1024*1024){message('文件超过 15 MB，请先拆分后导入，当前数据未改变。',true);return;}
 try{
  let wb;
  if(/\.csv$/i.test(file.name)){
   const bytes=new Uint8Array(await file.arrayBuffer());let text=new TextDecoder('utf-8').decode(bytes);
   if(text.includes('\ufffd'))text=new TextDecoder('gb18030').decode(bytes);
   wb=XLSX.read(text,{type:'string',raw:true});
  }else wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false});
  if(serial!==importSerial)return;
  let selected,header;
  for(const name of wb.SheetNames){const sheet=wb.Sheets[name],matrix=XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:true});const h=(matrix[0]||[]).map(v=>String(v).replace(/^\ufeff/,'').trim());if(E.FIELDS.every(k=>h.includes(k))){selected=matrix;header=h;break;}}
  if(!selected)throw new Error('未找到完整表头。请保留说明文档中的 13 列英文表头（如 record_id、captured_at、manual_review）。');
  if(new Set(header).size!==header.length)throw new Error('表头存在重复列名，请先修正。');
  const rows=selected.slice(1).filter(row=>row.some(v=>String(v).trim()!=='')).map(row=>Object.fromEntries(header.map((k,i)=>{
   let v=row[i]??'';
   if(k==='captured_at'&&typeof v==='number'){
    const d=XLSX.SSF.parse_date_code(v,{date1904:!!wb.Workbook?.WBProps?.date1904});
    if(d)v=`${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')} ${String(d.H).padStart(2,'0')}:${String(d.M).padStart(2,'0')}:${String(d.S).padStart(2,'0')}`;
   }
   return [k,v];
  })));
  if(!rows.length)throw new Error('表格没有数据行。');if(rows.length>10000)throw new Error('超过 10000 行，请按日期拆分后导入。');
  load(rows,file.name);
 }catch(e){if(serial===importSerial)message(`导入失败：${e.message} 当前数据未改变。`,true);}
}
$('file').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';importFile(file);});
for(const id of ['branch','level','from','to'])$(id).onchange=renderPreview;
$('reset').onclick=()=>{resetFilters();renderPreview();};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));for(const id of ['review','audit','rules'])$(id).hidden=id!==tab;});
$('review').onclick=e=>{const b=e.target.closest('[data-review]');if(!b)return;overrides[b.dataset.id]=b.dataset.review;calculate();toast(b.dataset.review==='已确认'?'已确认，公开通报已更新':'已判为误判，已从通报排除');};
$('applyRules').onclick=()=>{const t=Number($('threshold').value),m=Number($('minutes').value);if($('threshold').value===''||$('minutes').value===''||!Number.isInteger(t)||!Number.isInteger(m)||t<0||t>100||m<0||m>60){toast('阈值需为 0～100 的整数，时间窗需为 0～60 的整数');return;}threshold=t/100;minutes=m;calculate();toast('规则已应用，结果已重新计算');};
$('saveReview').onclick=saveCSV;
$('saveAudit').onclick=()=>download(new Blob([JSON.stringify({source:filename,rules:{threshold,minutes},stats:result.stats,audit:result.audit,mergedEvents:result.events.map(e=>({id:e.id,sourceIds:e.ids,recurrent:e.recurrent,owner:e.owner}))},null,2)],{type:'application/json'}),'工地通报_处理明细.json');
$('copy').onclick=async()=>{const text=noticeText();$('copyText').value=text;try{await navigator.clipboard.writeText(text);toast('已复制公开通报文字');}catch(e){$('copyDialog').showModal();$('copyText').focus();$('copyText').select();}};
$('closeDialog').onclick=()=>$('copyDialog').close();
$('showImages').onclick=()=>{const count=Math.ceil(visible().length/10);$('pages').innerHTML=Array.from({length:count},(_,i)=>`<button data-page="${i}">下载第 ${i+1}/${count} 张</button>`).join('');$('pages').hidden=false;};
$('pages').onclick=e=>{const b=e.target.closest('[data-page]');if(b)exportImage(Number(b.dataset.page));};
calculate();
