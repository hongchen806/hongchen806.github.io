const $ = id => document.getElementById(id)
const live = document.body.dataset.backend === 'spring'
const actions = {
 GET:['查询采样','station','limit'], POST:['新增采样','station','ts','temp'],
 PUT:['修改水温','id','rev','temp'], DELETE:['删除采样','id']
}
const inputs={station:['点位编号',1],limit:['最多几条',10],ts:['采样时间 (毫秒)',1700000900000],
  temp:['水温 (℃)',22],id:['记录 ID',3],rev:['版本号',0]}
const examples={
  '各点平均水温':`SELECT s.name, COUNT(r.id) AS 次数,
       ROUND(AVG(r.temp), 2) AS 平均水温
FROM station s LEFT JOIN reading r ON r.station_id=s.id
GROUP BY s.id, s.name ORDER BY s.id;`,
  '全部采样记录':'SELECT * FROM reading ORDER BY ts DESC, id DESC;',
  '事务回滚':`BEGIN;
UPDATE reading SET temp=25 WHERE id=2;
SELECT '回滚前' AS 阶段,temp FROM reading WHERE id=2;
ROLLBACK;
SELECT '回滚后' AS 阶段,temp FROM reading WHERE id=2;`,
  '每个点最新一条':`SELECT station_id, id, temp FROM (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY station_id ORDER BY ts DESC,id DESC
  ) AS rn FROM reading
) WHERE rn=1 ORDER BY station_id;`
}
let sql=false,worker,busy=false,timer
const pick=$('example'), query=$('query'), fields=$('fields')
function changeMode(isSQL) {
  sql=isSQL
  $('api').setAttribute('aria-pressed',!sql)
  $('sql').setAttribute('aria-pressed',sql)
  $('preview').hidden=!sql?false:true
  query.hidden=!sql
  $('send').textContent=sql?'运行 SQL':'发送请求'
  pick.replaceChildren()
  for(const k of Object.keys(sql?examples:actions)) pick.add(new Option(sql?k:k+'   '+actions[k][0],k))
  choose()
}
function choose(){
  fields.replaceChildren()
  $('msg').textContent=''
  $('results').replaceChildren()
  $('note').textContent=sql?'可编辑多条 SQLite 语句，每组最多显示 100 行。':'点位编号 1、2、3 分别对应 A、B、C。'
  if(sql){query.value=examples[pick.value];return}
  for(const key of actions[pick.value].slice(1)){
    const label=document.createElement('label'), input=document.createElement('input')
    label.textContent=inputs[key][0]
    input.type='number';input.required=true;input.name=key
    input.value=inputs[key][1]
    if(key==='temp'){input.step='0.01';input.min=-999.99;input.max=999.99}
    if(key==='ts')label.style.gridColumn='span 2'
    label.append(input);fields.append(label)
  }
  preview()
}
function preview(){
  const data={method:pick.value}
  for(const el of fields.querySelectorAll('input')) data[el.name]=el.valueAsNumber
  const {method,station,limit,ts,temp,rev,id}=data
  let path='/readings',body
  if(method==='GET') path+='?station='+station+'&limit='+limit
  if(method==='POST') body={station,ts,temp}
  if(method==='PUT'){path+='/'+id+'/temperature';body={rev,temp}}
  if(method==='DELETE')path+='/'+id
  $('preview').textContent=method+' '+path+(body?'\n'+JSON.stringify(body):'')
  return {data,path,body}
}
function lock(on){
  busy=on
  for(const el of document.querySelectorAll('button:not(#reset),select,input,textarea'))el.disabled=on
}
function finish({sets=[],status,info='',error}){
  clearTimeout(timer);lock(false)
  const result=$('results')
  result.replaceChildren()
  $('msg').className=error||status>=400?'bad':''
  $('msg').textContent=error||[status,info||(!sets.length?'没有匹配的记录':'查询成功')].filter(Boolean).join(' · ')
  for(const {columns,values} of sets){
    const table=document.createElement('table')
    for(const [i,row] of [columns,...values].entries()){
      const tr=table.insertRow()
      for(const value of row){
        const cell=document.createElement(i?'td':'th')
        cell.textContent=value===null?'NULL':String(value).slice(0,500)
        tr.append(cell)
      }
    }
    result.append(table)
  }
  if(!sql && pick.value!=='GET' && sets.length)
    $('note').textContent=live?'操作后重新查询了 A、B、C 三个点位。':'下表为操作后数据库快照，最多 50 条。'
}
async function java({data,path,body}){
  const res=await fetch(path,{method:data.method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const rows=data.method==='GET'?(res.ok?await res.json():[]):(await Promise.all([1,2,3].map(async n=>
    (await fetch('/readings?station='+n+'&limit=100')).json()))).flat()
  const columns=['id','name','ts','temp','rev']
  finish({status:res.status,info:res.ok?(data.method==='GET'?'':'操作成功'):'请求失败，请检查参数或版本号',
    sets:rows.length?[{columns,values:rows.map(r=>columns.map(k=>r[k]))}]:[]})
}
function send(){
  if(busy)return
  const task=sql?{sql:query.value.trim()}:preview()
  if(sql&&!task.sql)return finish({error:'请先输入 SQL'})
  if(!sql&&Object.keys(task.data).some(k=>!['method','temp'].includes(k)&&!Number.isSafeInteger(task.data[k])))
    return finish({error:'请输入有效整数'})
  if(live && task.data.method!=='GET'&&!confirm('将修改当前 Spring Boot 数据库，确认执行？'))return
  lock(true);$('msg').textContent='执行中…'
  if(live)return java(task).catch(e=>finish({error:e.message}))
  timer=setTimeout(()=>{worker.terminate();finish({error:'执行超时，请点重置恢复练习库'});lock(true)},10000)
  worker.postMessage(sql?task:task.data)
}
$('reset').onclick=()=>location.reload()
$('api').onclick=()=>changeMode(false)
$('sql').onclick=()=>changeMode(true)
pick.onchange=choose
fields.oninput=preview
$('editor').onsubmit=e=>{e.preventDefault();send()}
$('mode').textContent=live?'Spring Boot · 本机数据库':'SQLite · 浏览器模拟接口'
if(live){$('sql').hidden=true;$('reset').hidden=true}
else{
  worker=new Worker('db.js')
  worker.onmessage=e=>finish(e.data)
  worker.onerror=()=>finish({error:'数据库加载失败，请重置重试'})
}
changeMode(false)
send()
