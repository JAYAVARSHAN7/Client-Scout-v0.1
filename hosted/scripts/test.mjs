import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import worker from '../dist/server/index.js';
function env(){
 const db=new DatabaseSync(':memory:');
 db.exec(fs.readFileSync('drizzle/0000_outreach.sql','utf8').replaceAll('--> statement-breakpoint',''));
 const wrap=(sql,args=[])=>({bind:(...x)=>wrap(sql,x),all:async()=>({results:db.prepare(sql).all(...args)}),first:async()=>db.prepare(sql).get(...args),run:async()=>db.prepare(sql).run(...args)});
 return {DB:{prepare:wrap,batch:async stmts=>{for(const s of stmts)await s.run()}}};
}
const origin='https://test.example',a='user-a',b='user-b';
const call=(e,path,u,body,extra={})=>worker.fetch(new Request(origin+path,{method:body===undefined?'GET':'POST',headers:{...(u?{'oai-authenticated-user-id':u}:{}),Origin:origin,...extra},body:body===undefined?undefined:JSON.stringify(body)}),e);
const sample={name:'Fictional Prospect',stage:'Research',quote:2999,received:0,follow_up:'2027-01-03'};
test('no identity denied; public landing provides sign-in',async()=>{const e=env();assert.equal((await call(e,'/api/dashboard')).status,401);assert.match(await (await call(e,'/')).text(),/Sign in with ChatGPT/)});
test('lead CRUD isolated; ignores client owner',async()=>{const e=env(),r=await call(e,'/api/leads',a,{...sample,owner:b});assert.equal(r.status,201);const {id}=await r.json();assert.equal((await (await call(e,'/api/dashboard',a)).json()).leads[0].quote,299900);assert.equal((await (await call(e,'/api/dashboard',b)).json()).leads.length,0);assert.equal((await call(e,'/api/leads/'+id,b,sample)).status,404);assert.equal((await call(e,'/api/leads/'+id+'/delete',b,{})).status,404);assert.equal((await call(e,'/api/leads/'+id+'/activity',b,{channel:'Call',outcome:'Connected'})).status,404);assert.equal((await call(e,'/api/leads/'+id,a,{...sample,name:'Updated'})).status,200);assert.equal((await call(e,'/api/leads/'+id+'/delete',a,{})).status,200)});
test('outreach log; decline blocks future email/calls and clears followups',async()=>{const e=env(),{id}=await(await call(e,'/api/leads',a,sample)).json();const path='/api/leads/'+id+'/activity';assert.equal((await call(e,path,a,{channel:'Email draft',outcome:'Draft',body:'Draft only'})).status,200);assert.equal((await call(e,path,a,{channel:'Call',outcome:'Not interested',body:'No thanks'})).status,200);const d=await(await call(e,'/api/dashboard',a)).json();assert.equal(d.activity.length,2);assert.equal(d.leads[0].stage,'Declined');assert.equal(d.leads[0].follow_up,'');assert.equal((await call(e,path,a,{channel:'Email sent manually',outcome:'Sent'})).status,409);assert.equal((await(await call(e,'/api/dashboard',b)).json()).activity.length,0)});
test('invalid contact URL, negative money, CSRF are rejected',async()=>{const e=env();assert.equal((await call(e,'/api/leads',a,{...sample,source:'javascript:alert(1)'})).status,400);assert.equal((await call(e,'/api/leads',a,{...sample,quote:-1})).status,400);assert.equal((await call(e,'/api/leads',a,sample,{Origin:'https://evil.example'})).status,403)});
