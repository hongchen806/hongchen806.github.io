importScripts('sql-wasm.js')
const ready = initSqlJs().then(SQL => {
  const db = new SQL.Database()
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE station(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE);
    CREATE TABLE reading(id INTEGER PRIMARY KEY AUTOINCREMENT,station_id INTEGER NOT NULL REFERENCES station(id),
      ts INTEGER NOT NULL,temp NUMERIC NOT NULL,rev INTEGER NOT NULL DEFAULT 0,UNIQUE(station_id,ts));
    INSERT INTO station VALUES(1,'A'),(2,'B'),(3,'C');
    INSERT INTO reading(station_id,ts,temp) VALUES(2,1700000000000,18),(1,1700000300000,20),(1,1700000600000,21);`)
  return db
})
function request(db,{method,station,limit,id,rev,temp,ts}) {
  const all = 'SELECT r.id,s.name,r.ts,r.temp,r.rev FROM reading r JOIN station s ON s.id=r.station_id'
  const order = ' ORDER BY r.ts DESC,r.id DESC LIMIT ?'
  const reply = (status,info) => ({status,info,sets:db.exec(all+order,[50])})
  if(method==='GET'){
    if(limit<1 || limit>100) return reply(400,'条数应为 1 到 100')
    return {status:200,sets:db.exec(all+' WHERE station_id=?'+order,[station,limit])}
  }
  if(method==='POST'){
    if(ts<=0) return reply(400,'时间应为正数')
    if(!db.exec('SELECT 1 FROM station WHERE id=?',[station]).length) return reply(404,'点位不存在')
    try{ db.run('INSERT INTO reading(station_id,ts,temp) VALUES(?,?,?)',[station,ts,temp]) }
    catch(e){if(e.message.includes('UNIQUE'))return reply(409,'这个点位在同一时刻已有记录'); throw e}
    return reply(201,'新增成功')
  }
  if(method==='PUT'){
    db.run('UPDATE reading SET temp=?, rev=rev+1 WHERE id=? AND rev=?',[temp,id,rev])
    return db.getRowsModified()?reply(204,'修改成功'):reply(409,'版本已变化或记录不存在')
  }
  db.run('DELETE FROM reading WHERE id=?',[id])
  return db.getRowsModified()?reply(204,'已删除'):reply(404,'记录不存在')
}
onmessage=async ({data})=>{
  try{
    const db=await ready
    if(!data.sql) return postMessage(request(db,data))
    const sets=db.exec(data.sql)
    postMessage({sets:sets.slice(0,8).map(({columns,values})=>({columns,values:values.slice(0,100)})),info:'执行成功'})
  }catch(e){postMessage({error:e.message})}
}
