import http from 'node:http';
import {Duplex} from 'node:stream';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {makeApp} from './app.js';

// Drive Node's real HTTP parser over a memory stream, without binding a port.
const store = { list: async () => [], get: async () => null, remove: async () => false,
  create: async fields => ({id:randomUUID(),ownerLogin:'test',done:false,...fields}),
  update: async () => null };
function request(method, path, body, auth=true, db=store) {
  const app = makeApp({login:'test',fullName:'Тест',token:'testing',store:db});
  const server = http.createServer(app);
  const chunks = [];
  const socket = new Duplex({read(){},write(data,_enc,cb){chunks.push(Buffer.from(data));cb();}});
  const result = new Promise((resolve,reject) => {
    socket.on('error',reject);
    socket.on('finish',() => {
      const [head,...parts] = Buffer.concat(chunks).toString().split('\r\n\r\n');
      resolve({status:Number(head.split(' ')[1]),head,body:parts.join('\r\n\r\n')});
    });
  });
  const payload = typeof body === 'string' ? body : JSON.stringify(body) || '';
  server.emit('connection',socket);
  socket.push(Buffer.from([method+' '+path+' HTTP/1.1','Host: localhost','Connection: close',
    ...(auth?['Authorization: Bearer testing']:[]),'Content-Type: application/json',
    'Content-Length: '+Buffer.byteLength(payload),'',payload].join('\r\n')));
  return result;
}
const tasks='/api/tasks/', item=tasks+randomUUID()+'/';
test('login and authentication order',async () => {
  const login=await request('GET','/login/',undefined,false);
  assert.equal(login.body,'test'); assert.match(login.head,/text\/plain/i);
  assert.equal((await request('POST',tasks,'{',false)).status,401);
  assert.deepEqual(JSON.parse((await request('GET','/api/author/')).body),{login:'test',fullName:'Тест'});
});
test('validation',async () => {
  for (const bad of ['{',[],{}, {title:' ',runId:'ok'},{title:'x',runId:'bad '},
    {title:'x',runId:'a\n'},{title:'x',runId:'ok',ownerLogin:'other'},
    {title:'x'.repeat(201),runId:'ok'}])
    assert.equal((await request('POST',tasks,bad)).status,400);
  for (const bad of [{},{done:1},{done:'false'},{id:'x'},{title:null}])
    assert.equal((await request('PATCH',item,bad)).status,400);
  for (const path of [tasks,tasks+'?runId=a&runId=b',tasks+'invalid/'])
    assert.equal((await request('GET',path)).status,400);
});
test('routes, trimming, missing rows and unavailable database',async () => {
  const created=await request('POST',tasks,{title:'  Дело  ',runId:'manual'});
  assert.equal(created.status,201); assert.equal(JSON.parse(created.body).title,'Дело');
  assert.equal((await request('GET',tasks+'?runId=empty')).body,'[]');
  for(const method of ['GET','PATCH','DELETE'])
    assert.equal((await request(method,item,method==='PATCH'?{done:false}:undefined)).status,404);
  const removed=await request('DELETE',item,undefined,true,{remove:async()=>true});
  assert.equal(removed.status,204); assert.equal(removed.body,'');
  const fail=await request('GET',item,undefined,true,{get:async()=>{throw Error();}});
  assert.equal(fail.status,503); assert.ok(JSON.parse(fail.body).error);
});
