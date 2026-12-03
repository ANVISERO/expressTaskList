import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { query } from './db.js';
const {REVIEW_DATABASE_URL: db, API_TOKEN: token, MOODLE_LOGIN: owner} = process.env;
if (!db || !token || !owner) throw new Error('Требуются REVIEW_DATABASE_URL, API_TOKEN и MOODLE_LOGIN');
const root = new URL('/api/tasks/', process.env.PUBLIC_URL || 'http://127.0.0.1:' + (process.env.PORT || 3000));
async function api(method, suffix, status, body) {
  const res = await fetch(new URL(root.href + suffix), {method,redirect:'error',headers:{
    Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal(res.status,status);
  if (status !== 204) return res.json();
  assert.equal(await res.text(),'');
}
const runId = 'verify-' + randomUUID();
const filter = `"ownerLogin"=:'owner' AND "runId"=:'runId'`;
const sql = (statement, params={}) => query(db,statement,{owner,runId,...params});
try {
  assert.equal(await sql('SELECT to_json(current_user::text);'),'todo_review');
  const row=await api('POST','',201,{title:'  Проверка  ',runId});
  const path=row.id+'/';
  assert.equal(row.ownerLogin,owner); assert.equal(row.done,false);
  assert.equal(row.title,'Проверка'); assert.equal(row.runId,runId);
  assert.ok(Number.isFinite(Date.parse(row.createdAt)));
  const select=`SELECT row_to_json(t) FROM todo.tasks t WHERE ${filter};`;
  assert.deepEqual(await sql(select),row);
  await api('PATCH',path,200,{title:'Из API',done:true});
  assert.equal((await sql(select)).done,true); assert.equal((await sql(select)).title,'Из API');
  await sql(`UPDATE todo.tasks SET title='Из SQL' WHERE ${filter};`);
  assert.equal((await api('GET',path,200)).title,'Из SQL');
  assert.equal((await api('GET','?runId='+runId,200))[0].title,'Из SQL');
  await api('DELETE',path,204); assert.equal(await sql(select),null);
  const id=await sql(`INSERT INTO todo.tasks ("ownerLogin",title,"runId")
    VALUES (:'owner','Из SQL',:'runId') RETURNING to_json(id);`);
  assert.equal((await api('GET',id+'/',200)).title,'Из SQL');
  await sql(`DELETE FROM todo.tasks WHERE ${filter};`);
  await api('GET',id+'/',404);
  assert.deepEqual(await api('GET','?runId='+runId,200),[]);
  console.log('Подтверждены чтение, изменение и удаление через API и независимое SQL-подключение.');
} finally { await sql(`DELETE FROM todo.tasks WHERE ${filter};`); }
