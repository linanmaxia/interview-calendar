const $=id=>document.getElementById(id), pad=n=>String(n).padStart(2,'0')
const bj=()=>new Date(Date.now()+28800000).toISOString(),today=()=>bj().slice(0,10)
const add=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)
const weekday=d=>(new Date(d).getUTCDay()+6)%7, monday=d=>add(d,-weekday(d))
const dayLabel=d=>'周'+'一二三四五六日'[weekday(d)],md=d=>+d.slice(5,7)+'月'+ +d.slice(8)+'日'
const minute=t=>+t.slice(0,2)*60+ +t.slice(3,5)
const items=d=>events.filter(e=>e.date===d), overlap=(a,b)=>a!==b&&a.date===b.date&&a.start<b.end&&b.start<a.end
const conflicts=e=>events.filter(x=>overlap(e,x)),past=e=>e.date+'T'+e.end<=bj()
const color=e=>past(e)?'past':conflicts(e).length?'risk':e.hold?'hold':(e.kind||e.role)==='笔试'?'exam':''
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const storeKey='schedule-v1-'+document.documentElement.dataset.edition
let snapshot=null,changes={},blocked=false
const baseEvents=events.map((e,i)=>({...e,id:e.id||'seed-'+i}))
function loadEntries(){
 const map=new Map(baseEvents.map(e=>[e.id,e]))
 for(const [id,e] of Object.entries(changes)){
  if(e===null)map.delete(id)
  else map.set(id,{...map.get(id),...e,id})
 }
 events.splice(0,events.length,...map.values())
}
try{
 snapshot=localStorage.getItem(storeKey)
 changes=JSON.parse(snapshot||'{}')
 loadEntries()
}catch{blocked=true}
function commit(id,value){
 const next={...changes,[id]:value}
 const raw=JSON.stringify(next)
 try{
  if(blocked)throw Error()
  if(localStorage.getItem(storeKey)!==snapshot){
   alert('另一个页面已修改日程，请刷新后再编辑。');return false
  }
  localStorage.setItem(storeKey,raw)
 }catch{alert('无法写入浏览器本地存储。请允许本地存储或释放空间，修改尚未保存。');return false}
 snapshot=raw;changes=next;loadEntries();return true
}
let timer
function notice(msg,undo){
 const bar=$('notice')
 clearTimeout(timer)
 bar.textContent=msg
 if(undo){
  const btn=document.createElement('button')
  btn.textContent='撤销删除';btn.onclick=undo;bar.append(btn)
 }
 bar.hidden=false;timer=setTimeout(()=>bar.hidden=true,undo?12000:2800)
}
function askRemove(i){
 const e=events[i]
 show(`<h2>删除这条日程？</h2><p>${esc(e.name)} · ${e.date}　${e.start}–${e.end}</p><p class="muted">仅从本地日历移除，不会通知对方或取消原会议。</p><div class="actions"><button onclick="detail(${i})">取消</button><button class="danger" onclick="removeEntry(${i})">确认删除</button></div>`)
}
function removeEntry(i){
 const e=events[i],old=changes[e.id]
 if(!commit(e.id,null))return
 $('dlg').close();render()
 notice('已删除日程',()=>{if(commit(e.id,old)){go(e.date);notice('已恢复日程')}})
}
function openEditor(i=-1,date=cursor,start='10:00'){
 const e=events[i]||{date,start,end:start==='23:00'?'23:59':pad(+start.slice(0,2)+1)+':00'}
 const input=(name,label,type='text',attr='')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(e[name])}" ${attr}></label>`
 show(`<h2>${i<0?'新建':'编辑'}日程</h2>
 <form id="editor">
 ${input('name','公司或日程名称','text','required maxlength="70" placeholder="填写名称"')}
 <div class="pair"><label>类型<select name="kind"><option>面试</option><option>笔试</option></select></label>
 <label>状态<select name="state"><option>已确认</option><option>待确认</option><option>改期中</option></select></label></div>
 ${input('role','岗位与轮次','text','placeholder="如 服务端架构师 · 二面"')}
 ${input('date','日期 · 北京时间','date','required min="1900-01-01" max="9998-12-31"')}
 <div class="pair">${input('start','开始','time','required')}${input('end','结束','time','required')}</div>
 <div id="warning" role="status"></div>
 ${input('platform','会议平台','text','placeholder="飞书、腾讯会议、现场等"')}
 ${input('url','会议或笔试链接','url','placeholder="https://"')}
 <label>备注<textarea name="note" rows="2" placeholder="会议号、设备要求等">${esc(e.note)}</textarea></label>
 <small>仅保存在当前浏览器，清除网站数据会丢失修改。</small>
 <div class="actions"><button type="button" onclick="${i<0?"$('dlg').close()":'detail('+i+')'}">取消</button><button class="primary" type="submit">保存日程</button></div></form>`)
 const f=$('editor')
 f.elements.kind.value=e.kind||(e.role==='笔试'?'笔试':'面试')
 f.elements.state.value=e.hold?'待确认':e.moving?'改期中':'已确认'
 function validate(){
  const v=Object.fromEntries(new FormData(f))
  for(const k in v)v[k]=v[k].trim()
  const clash=events.filter(x=>x.id!==e.id&&overlap(x,v))
  $('warning').textContent=clash.length?'与 '+clash.map(x=>x.name).join('、')+' 时间冲突，仍可保存':''
  f.elements.end.setCustomValidity(v.end<=v.start?'结束时间须晚于当天开始时间':'')
  f.elements.namedItem('name').setCustomValidity(v.name?'':'请输入名称')
  f.elements.url.setCustomValidity(v.url&&!/^https?:\/\//i.test(v.url)?'请输入以 http:// 或 https:// 开头的链接':'')
  return v
 }
 f.oninput=validate
 f.onsubmit=ev=>{
  ev.preventDefault()
  const v=validate()
  if(!f.reportValidity())return
  v.hold=v.state==='待确认';v.moving=v.state==='改期中'
  v.platform=v.platform||'平台待定'
  v.role=v.role&&v.role!==e.kind&&!(e.role==='笔试'&&v.role==='笔试')?v.role:v.kind
  const id=e.id||'user-'+crypto.randomUUID()
  const base=baseEvents.find(x=>x.id===id)
  const patch=Object.fromEntries(Object.entries(v).filter(([k,x])=>!base||base[k]!==x))
  if(!commit(id,patch))return
  $('dlg').close();go(v.date);notice('日程已保存')
 }
 validate();$('dlg').scrollTop=0;f.elements.namedItem('name').focus()
}
function slot(ev,d,start,total){
 if(!ev.target.classList.contains('col'))return
 const h=Math.min(23,Math.floor((start+total*ev.offsetY/ev.target.clientHeight)/60))
 openEditor(-1,d,pad(h)+':00')
}

let cursor=events.filter(e=>!past(e)).map(e=>e.date).sort()[0]||today(),month=cursor.slice(0,7),mode=weekday(cursor)>4?2:1
function go(d,m=mode){cursor=d;month=d.slice(0,7);mode=m===1&&weekday(d)>4?2:m;render()}
function monthAdd(ym,n){return new Date(Date.UTC(+ym.slice(0,4),+ym.slice(5)-1+n,1)).toISOString().slice(0,7)}
function shift(n){go(mode===3?monthAdd(monthOf(),n)+'-01':add(cursor,n*(mode===0?1:7)))}
function monthOf(){return cursor.slice(0,7)}
function browse(n){month=monthAdd(month,n);mini()}
function dates(ym){let first=monday(ym+'-01'),end=monthAdd(ym,1)+'-01';return Array.from({length:42},(_,i)=>add(first,i)).filter((d,i)=>add(d,-i%7)<end)}
const idx=e=>events.indexOf(e), title=e=>esc(e.name)+' '+e.start+'–'+e.end
function chip(e){return `<button class="chip ${color(e)}" title="${title(e)}" onclick="detail(${idx(e)})">${e.start} ${esc(e.name)}${e.moving?'·改期中':''}</button>`}
function grid(ym,big){
 return '<div class="grid '+(big?'month':'')+'">'+Array.from('一二三四五六日',w=>'<small>周'+w+'</small>').join('')+dates(ym).map(d=>{
 const list=items(d),cl=[d.startsWith(ym)?'':'outside',d===today()?'current':'',d===cursor?'focus':'',!big&&list.length?'has':'',list.some(e=>color(e)==='risk')?'clash':'',!big&&visible().includes(d)?'sel':''].join(' ')
 const btn=`<button aria-label="${d}" class="${cl}" onclick="go('${d}',${big?0:mode})">${+d.slice(8)}</button>`
 return big?'<div class="day">'+btn+list.map(chip).join('')+'</div>':btn
 }).join('')+'</div>'
}
function mini(){$('mini').innerHTML=`<div class="row"><h3>${month.slice(0,4)}年${+month.slice(5)}月</h3><div class="space"></div><button class="arrow" aria-label="上月" onclick="browse(-1)">‹</button><button class="arrow" aria-label="下月" onclick="browse(1)">›</button></div>`+grid(month,false)}
function visible(){return mode===3?dates(monthOf()).filter(d=>d.startsWith(monthOf())):mode===0?[cursor]:Array.from({length:mode===1?5:7},(_,i)=>add(monday(cursor),i))}
function column(d,start,total){
 const list=items(d).sort((a,b)=>a.start.localeCompare(b.start)), lanes=[],groups=[]
 for(const e of list){
 let g=groups.at(-1)
 if(!g||g.end<=e.start){g={end:e.end,ends:[],cards:[]};groups.push(g)}
 if(e.end>g.end)g.end=e.end
 let l=g.ends.findIndex(x=>x<=e.start);if(l<0)l=g.ends.length
 g.ends[l]=e.end;g.cards.push([e,l])
 }
 const cards=groups.map(g=>g.cards.map(([e,l])=>{
 const w=100/g.ends.length,top=(minute(e.start)-start)*100/total,height=(minute(e.end)-minute(e.start))*100/total
 return `<button class="event ${height*total<2700?"short":""} ${color(e)} ${w<100?'narrow':''}" style="left:calc(${w*l}% + 2px);width:calc(${w}% - 4px);top:calc(${top}% + 2px);height:calc(${height}% - 4px)" title="${title(e)}" onclick="detail(${idx(e)})"><b>${esc(e.name)}</b><span>${e.moving?'改期中':w<100||mode===2?e.start:e.start+'–'+e.end}</span>${height*total>=5400||!mode?'<span>'+e.platform+'</span>':''}</button>`
 }).join('')).join('')
 const pos=(minute(bj().slice(11,16))-start)/total*100
 return `<div onclick="slot(event,'${d}',${start},${total})" class="col `+(d===today()?'current':'')+'">'+cards+(d===today()&&pos>=0&&pos<100?'<div class="now" style="top:'+pos+'%"></div>':'')+'</div>'
}
function render(){
 const ds=visible(),list=events.filter(e=>ds.includes(e.date)),count=list.filter(e=>(e.kind||e.role)!=='笔试'&&!e.hold).length,holds=list.filter(e=>e.hold).length,tests=list.length-count-holds
 $('summary').textContent='当前视图 · '+count+' 场面试'+(holds?' · '+holds+' 个待确认时段':'')+(tests?' · '+tests+' 场笔试':'')
 $('range').textContent=cursor.slice(0,4)+'年'+(mode===3?+cursor.slice(5,7)+'月':md(ds[0])+(mode?' – '+(ds[0].slice(0,7)===ds.at(-1).slice(0,7)?+ds.at(-1).slice(8)+'日':md(ds.at(-1))):''))
 $('tabs').innerHTML=['日','工作周','周','月'].map((t,i)=>`<button class="${mode===i?'active':''}" onclick="go('${i===1?monday(cursor):cursor}',${i})">${t}</button>`).join('')
 const start=Math.min(9,...list.map(e=>+e.start.slice(0,2))),hours=Math.max(21,...list.map(e=>Math.ceil(minute(e.end)/60)))-start
 $('board').innerHTML=mode===3?grid(monthOf(),true):`<div class="week" style="--hours:${hours};--n:${ds.length};--min:${mode?ds.length*122+62:280}px"><div class="head">时间</div>`+ds.map(d=>`<button class="head ${d===today()?'current':''}" onclick="go('${d}',0)">${dayLabel(d)}<b>${+d.slice(8)}</b></button>`).join('')+`<div class="hours" style="height:calc(${hours} * var(--hr))">`+seq(hours,i=>'<span>'+pad(i+start)+':00</span>')+'</div>'+ds.map(d=>column(d,start*60,hours*60)).join('')+'</div>'
 mini()
 $('alert').innerHTML=events.map((e,i)=>{const other=conflicts(e).filter(x=>idx(x)>i);return !other.length||past(e)?'':`<button onclick="go('${e.date}',0)"><b>时间冲突 · ${md(e.date)} ${e.start}</b><br><small>${[e,...other].map(x=>esc(x.name)+(x.moving?'（改期中）':'')).join(' / ')}　查看 →</small></button>`}).join('')
 todo()
}
const fixedTasks=tasks.filter(([n,t,d])=>!baseEvents.some(e=>e.role==='笔试'&&e.date===d&&e.name===n))
function syncExams(){
 const exams=events.filter(e=>(e.kind||e.role)==='笔试').map(e=>[e.name,'笔试',e.date,e.start+' 开考',e.note,e.url,e])
 tasks.splice(0,tasks.length,...[...fixedTasks,...exams].sort((a,b)=>a[2].localeCompare(b[2])))
}
const key=i=>'demo-interview-'+(tasks[i][6]?.id||tasks[i][0]+tasks[i][2]),mem={}
function done(i){try{return localStorage.getItem(key(i))==='1'}catch{return mem[i]}}
function toggle(i,v){mem[i]=v;try{localStorage.setItem(key(i),v?'1':'0')}catch{$('save').textContent='浏览器限制存储，本页临时保存'}todo()}
function todo(){
 syncExams()
 $('todo').innerHTML='<div class="row"><h3>笔试与测评</h3><span class="badge">'+tasks.filter((_,i)=>!done(i)).length+' 待核</span></div>'+tasks.map(([n,t,d,s],i)=>{
 let diff=(Date.parse(d)-Date.parse(today()))/86400000
 let left=diff<0?'日期已过':diff===0?'今天':diff===1?'明天':diff+' 天后'
 
 return `<div class="task"><input type="checkbox" aria-label="标记${esc(n)}已完成" onchange="toggle(${i},this.checked)" ${done(i)?'checked':''}><button onclick="task(${i})" class="${done(i)?'done':''}"><b>${esc(n)} · ${t}</b><small>${md(d)} ${s}</small></button><small>${done(i)?'完成':left}</small></div>`
 }).join('')+'<small id="save">勾选仅记录在当前浏览器</small>'
}
function show(html){$('body').innerHTML=html;if(!$('dlg').open)$('dlg').showModal()}
function link(url,label,primary=false){return url?`<a class="${primary?'primary':''}" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${label} ↗</a>`:'<span class="badge">入口待补</span>'}
function detail(i){
 const e=events[i],c=conflicts(e)
 show(`<span class="badge">${esc(e.platform)}</span><h2>${esc(e.name)}${e.moving?' · 改期中':e.hold?' · 待确认':''}</h2><div>${esc(e.role)}</div><p>${md(e.date)} ${dayLabel(e.date)}　${e.start}–${e.end} · 北京时间</p>${c.map(x=>`<button class="risk" onclick="detail(${idx(x)})">与${esc(x.name)}时间冲突 →</button>`).join('')}<p class="muted">${esc(e.note)}</p>${link(e.url,e.moving?'查看原入口':(e.kind||e.role)==='笔试'?'进入笔试':'进入面试',true)}<button onclick="prep(${i})">面试资料</button><div class="actions"><button class="danger" onclick="askRemove(${i})">删除</button><button onclick="openEditor(${i})">编辑日程</button></div>`)
}
function task(i){if(tasks[i][6])return detail(idx(tasks[i][6]));
 const [n,t,d,s,note,url]=tasks[i]
 show(`<span class="badge">笔试与测评</span><h2>${n} · ${t}</h2><p>${md(d)} ${s}</p><p>${note}</p>${link(url,'前往测评')}`)
}
function prep(i){
 show('<h2>面试准备清单</h2><p>提前 15 分钟检查网络、麦克风、摄像头和屏幕共享。</p><p>准备一分钟自我介绍、一个项目案例和两个想问面试官的问题。</p><p>结束后记录追问、反馈与下一步时间。</p>'+(i!=null?'<button onclick="detail('+i+')">返回面试</button>':''))
}
$('dlg').onclick=e=>{if(e.target===$('dlg'))$('dlg').close()}
render()
setInterval(render,60000)
