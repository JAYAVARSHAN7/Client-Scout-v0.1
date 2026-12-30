const STAGES=['Research','Contacted','Replied','Qualified','Proposal','Won','Declined','Dormant'];
const CHANNELS=['Email draft','Email sent manually','Call','Meeting','Note'];
const OUTCOMES=['Draft','Sent','No answer','Connected','Interested','Not interested','Do not contact','Follow-up','Completed'];
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error=(s,n=400)=>json({error:s},n);
function str(v,max=3000){return typeof v==='string'?v.trim().slice(0,max):''}
function leadFields(v){
 const name=str(v.name,160),stage=str(v.stage,30)||'Research';
 if(!name||!STAGES.includes(stage)) throw Error('Name and valid stage required.');
 const money=n=>{if(n===''||n==null)return 0; const x=Number(n); if(!Number.isFinite(x)||x<0||x>100000000||Math.round(x*100)/100!==x)throw Error('Invalid amount.');return Math.round(x*100)};
 let follow=str(v.follow_up,10); if(follow&&!/^\d{4}-\d{2}-\d{2}$/.test(follow))throw Error('Invalid follow-up date');
 const stop=!!v.do_not_contact;
 if(stop||stage==='Declined'||stage==='Dormant'||stage==='Won')follow='';
 const email=str(v.contact_email,254);if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Invalid email');
 const source=str(v.source,500);if(source){try{if(!['https:','http:'].includes(new URL(source).protocol))throw Error()}catch{throw Error('Source must be a web URL')}}
 return [name,str(v.company,160),str(v.service,160),email,str(v.contact_phone,60),source,str(v.need),stage,follow,v.disclosed?1:0,stop?1:0,money(v.quote),money(v.received),str(v.notes,5000),new Date().toISOString()];
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function handle(req,env){
 const url=new URL(req.url),p=url.pathname,user=req.headers.get('oai-authenticated-user-id');
 if(p==='/mcp'&&req.method==='POST')return mcp(req,env,user);
 if(p==='/'){
  let html=UI.replace('<!--IDENTITY-->',user?'<span>Signed in</span><a href="/signout-with-chatgpt?return_to=/" target="_top">Sign out</a>':'<a href="/signin-with-chatgpt?return_to=/" target="_top">Sign in with ChatGPT</a>');
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
 }
 if(!p.startsWith('/api/'))return error('Not found',404);
 if(!user)return error('Sign in first',401);
 if(req.method!=='GET' && req.headers.get('Origin')!==url.origin)return error('Invalid origin',403);
 const db=env.DB;
 if(p==='/api/dashboard'&&req.method==='GET'){
  const [leads,activity]=await Promise.all([db.prepare('SELECT id,name,company,service,contact_email,contact_phone,source,need,stage,follow_up,disclosed,do_not_contact,quote,received,notes,updated FROM leads WHERE owner=? ORDER BY updated DESC').bind(user).all(),db.prepare('SELECT id,lead_id,channel,outcome,subject,body,created FROM activity WHERE owner=? ORDER BY created DESC').bind(user).all()]);
  return json({leads:leads.results,activity:activity.results});
 }
 if(req.method!=='POST')return error('Not found',404);
 const raw=await req.text();if(raw.length>40000)return error('Request too large',413);
 let v;try{v=JSON.parse(raw)}catch{return error('Invalid JSON')};if(!v||typeof v!=='object'||Array.isArray(v))return error('Invalid data');
 try{
 if(p==='/api/leads'){
  const f=leadFields(v),id=crypto.randomUUID();
  await db.prepare('INSERT INTO leads(id,owner,name,company,service,contact_email,contact_phone,source,need,stage,follow_up,disclosed,do_not_contact,quote,received,notes,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,user,...f).run();
  return json({id},201);
 }
 const match=p.match(/^\/api\/leads\/([a-f0-9-]{36})(?:\/(activity|delete))?$/);
 if(!match)return error('Not found',404);
 const id=match[1],action=match[2];
 const lead=await db.prepare('SELECT id,stage,do_not_contact FROM leads WHERE id=? AND owner=?').bind(id,user).first();
 if(!lead)return error('Not found',404);
 if(action==='delete'){
  await db.batch([db.prepare('DELETE FROM activity WHERE lead_id=? AND owner=?').bind(id,user),db.prepare('DELETE FROM leads WHERE id=? AND owner=?').bind(id,user)]);return json({ok:true});
 }
 if(action==='activity'){
  const channel=str(v.channel,40),outcome=str(v.outcome,40);
  if(!CHANNELS.includes(channel)||!OUTCOMES.includes(outcome))return error('Invalid activity');
  if((lead.do_not_contact||lead.stage==='Declined')&&channel!=='Note')return error('This prospect is closed to outreach',409);
  const statements=[db.prepare('INSERT INTO activity(id,owner,lead_id,channel,outcome,subject,body,created) VALUES(?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),user,id,channel,outcome,str(v.subject,200),str(v.body,5000),new Date().toISOString())];
  if(outcome==='Do not contact'||outcome==='Not interested')statements.push(db.prepare("UPDATE leads SET stage='Declined',do_not_contact=1,follow_up='',updated=? WHERE id=? AND owner=?").bind(new Date().toISOString(),id,user));
  else if(channel==='Email sent manually'||channel==='Call')statements.push(db.prepare("UPDATE leads SET stage=CASE WHEN stage='Research' THEN 'Contacted' ELSE stage END,updated=? WHERE id=? AND owner=?").bind(new Date().toISOString(),id,user));
  await db.batch(statements);return json({ok:true});
 }
 await db.prepare('UPDATE leads SET name=?,company=?,service=?,contact_email=?,contact_phone=?,source=?,need=?,stage=?,follow_up=?,disclosed=?,do_not_contact=?,quote=?,received=?,notes=?,updated=? WHERE id=? AND owner=?').bind(...leadFields(v),id,user).run();return json({ok:true});
 }catch(e){if(e.message?.match(/required|Invalid|Source must/))return error(e.message); throw e;}
}
export default {async fetch(req,env){try{return await handle(req,env)}catch(e){console.error('Client Scout request failed',e?.name);return error('Unable to complete request',500)}}};

const string={type:'string'},number={type:'number',minimum:0},boolean={type:'boolean'};
const leadProps={name:string,company:string,service:string,contact_email:string,contact_phone:string,source:string,need:string,stage:{type:'string',enum:STAGES},follow_up:string,disclosed:boolean,do_not_contact:boolean,quote:number,received:number,notes:string};
const schema=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const tool=(name,description,inputSchema,readOnlyHint)=>({name,description,inputSchema,annotations:{readOnlyHint,destructiveHint:false,openWorldHint:false}});
const TOOLS=[
 tool('list_outreach_leads','List prospects in the signed-in individual workspace. Amounts are integer INR paise. Optional stage and page limit; do not conflate drafts with sent messages.',schema({stage:{type:'string',enum:STAGES},limit:{type:'integer',minimum:1,maximum:100},offset:{type:'integer',minimum:0}}),true),
 tool('get_outreach_lead','Retrieve one owned lead and its recent outreach activity. Amounts in paise.',schema({id:string},['id']),true),
 tool('list_due_followups','List due or overdue open prospects at a supplied local date YYYY-MM-DD, excluding opted-out and closed leads.',schema({date:string},['date']),true),
 tool('add_outreach_lead','Create a prospect from verified or user-supplied facts. Only add relevant business contact info; no external outreach. Amounts in INR, not paise.',schema(leadProps,['name']),false),
 tool('update_outreach_lead','Update specified fields on an owned lead; missing fields remain unchanged. Amounts provided in INR. Do not reopen an opted-out or declined lead unless explicitly directed by the user.',schema({id:string,...leadProps},['id']),false),
 tool('log_outreach_activity','Save a draft or log an actual user-reported email, call, note or meeting. Does NOT send or dial. Declines and opt-outs stop follow-ups.',schema({id:string,channel:{type:'string',enum:CHANNELS},outcome:{type:'string',enum:OUTCOMES},subject:string,body:string},['id','channel','outcome']),false),
 tool('record_verified_email_reply','Record a verified Gmail message for an existing owned prospect, by immutable provider message ID. Store only a short business summary; deduplicates. Declines stop outreach; bounces close the email follow-up. No sending.',schema({id:string,message_id:string,summary:string,outcome:{type:'string',enum:['reply','declined','bounce','opt_out']}},['id','message_id','summary','outcome']),false)
];
const mcpSuccess=value=>({content:[{type:'text',text:JSON.stringify(value)}]});
const mcpFailure=message=>({isError:true,content:[{type:'text',text:message}]});
async function mcp(req,env,user){
 let j;try{const text=await req.text();if(text.length>50000)return error('Request too large',413);j=JSON.parse(text)}catch{return error('Invalid JSON',400)}
 if(!j||typeof j!=='object'||Array.isArray(j))return error('Invalid request');
 const rpc=result=>json({jsonrpc:'2.0',id:j.id??null,result});
 const rpcError=(code,message)=>json({jsonrpc:'2.0',id:j.id??null,error:{code,message}});
 if(j.method==='server/discover')return rpc({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
 if(j.method==='initialize')return rpc({protocolVersion:j.params?.protocolVersion||'2026-07-28',capabilities:{tools:{}},serverInfo:{name:'Client Scout Outreach',version:'0.2.0'}});
 if(j.method==='notifications/initialized')return new Response(null,{status:202});
 if(j.method==='ping')return rpc({});
 if(j.method==='tools/list')return rpc({tools:TOOLS});
 if(j.method!=='tools/call')return rpcError(-32601,'Method not found');
 if(!user)return rpc(mcpFailure('Sign in to your own Client Scout workspace first.'));
 const {name,arguments:args={}}=j.params||{},db=env.DB;
 if(!TOOLS.some(t=>t.name===name)||!args||typeof args!=='object'||Array.isArray(args))return rpc(mcpFailure('Invalid tool or arguments'));
 const lookup=async id=>db.prepare('SELECT * FROM leads WHERE id=? AND owner=?').bind(str(id,36),user).first();
 const publicLead=l=>{if(!l)return null;const {owner,...publicFields}=l;return publicFields};
 const invoke=async(path,payload)=>{const origin=new URL(req.url).origin;const r=await handle(new Request(origin+path,{method:'POST',headers:{'Content-Type':'application/json','Origin':origin,'oai-authenticated-user-id':user},body:JSON.stringify(payload)}),env);const v=await r.json();return r.ok?mcpSuccess(v):mcpFailure(v.error||'Request failed')};
 try{
 if(name==='list_outreach_leads'){
  const limit=Math.max(1,Math.min(100,Number.isInteger(args.limit)?args.limit:50)),offset=Math.max(0,Math.min(100000,Number.isInteger(args.offset)?args.offset:0));
  const stage=STAGES.includes(args.stage)?args.stage:null;
  const q=stage?db.prepare('SELECT * FROM leads WHERE owner=? AND stage=? ORDER BY updated DESC LIMIT ? OFFSET ?').bind(user,stage,limit,offset):db.prepare('SELECT * FROM leads WHERE owner=? ORDER BY updated DESC LIMIT ? OFFSET ?').bind(user,limit,offset);
  const records=(await q.all()).results.map(publicLead);return rpc(mcpSuccess({records,next_offset:records.length===limit?offset+limit:null}));
 }
 if(name==='list_due_followups'){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(args.date||''))return rpc(mcpFailure('Provide local date YYYY-MM-DD.'));
  const records=(await db.prepare("SELECT * FROM leads WHERE owner=? AND follow_up!='' AND follow_up<=? AND do_not_contact=0 AND stage NOT IN ('Won','Declined','Dormant') ORDER BY follow_up LIMIT 100").bind(user,args.date).all()).results.map(publicLead);return rpc(mcpSuccess({records}));
 }
 if(name==='add_outreach_lead'){
  const email=str(args.contact_email,254).toLowerCase(),n=str(args.name,160).toLowerCase(),c=str(args.company,160).toLowerCase();
  if(!n)return rpc(mcpFailure('Name is required.'));
  const existing=await db.prepare("SELECT * FROM leads WHERE owner=? AND ((?!='' AND lower(contact_email)=?) OR (lower(name)=? AND lower(company)=?)) LIMIT 1").bind(user,email,email,n,c).first();
  if(existing)return rpc(mcpSuccess({existing:true,record:publicLead(existing)}));
  return rpc(await invoke('/api/leads',args));
 }
 const l=await lookup(args.id);if(!l)return rpc(mcpFailure('Lead not found in your workspace.'));
 if(name==='get_outreach_lead'){
  const activity=(await db.prepare('SELECT id,lead_id,channel,outcome,subject,body,created FROM activity WHERE owner=? AND lead_id=? ORDER BY created DESC LIMIT 100').bind(user,l.id).all()).results;
  return rpc(mcpSuccess({record:publicLead(l),activity}));
 }
 if(name==='update_outreach_lead'){
  const payload={...l,quote:l.quote/100,received:l.received/100,disclosed:!!l.disclosed,do_not_contact:!!l.do_not_contact};
  for(const k of Object.keys(leadProps))if(Object.hasOwn(args,k))payload[k]=args[k];
  return rpc(await invoke('/api/leads/'+l.id,payload));
 }
 if(name==='log_outreach_activity')return rpc(await invoke('/api/leads/'+l.id+'/activity',args));
 if(name==='record_verified_email_reply'){
  const mid=str(args.message_id,160),summary=str(args.summary,500);
  if(!mid||!summary||!['reply','declined','bounce','opt_out'].includes(args.outcome))return rpc(mcpFailure('Verified message ID, summary and outcome required.'));
  const subject='Gmail message '+mid;
  const existing=await db.prepare('SELECT id FROM activity WHERE owner=? AND lead_id=? AND subject=? LIMIT 1').bind(user,l.id,subject).first();
  if(existing)return rpc(mcpSuccess({duplicate:true,id:existing.id}));
  // Deterministic key prevents concurrent duplicate provider-message writes.
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(user+'|'+l.id+'|'+mid));
  const activityId=Array.from(new Uint8Array(hash)).map(x=>x.toString(16).padStart(2,'0')).join('');
  const stop=['declined','opt_out'].includes(args.outcome),bounce=args.outcome==='bounce';
  const statements=[db.prepare('INSERT OR IGNORE INTO activity(id,owner,lead_id,channel,outcome,subject,body,created) VALUES(?,?,?,?,?,?,?,?)').bind(activityId,user,l.id,'Note',stop?'Do not contact':bounce?'No answer':'Connected',subject,summary,new Date().toISOString())];
  statements.push(db.prepare("UPDATE leads SET stage=CASE WHEN ?=1 THEN 'Declined' WHEN ?=1 AND stage NOT IN ('Won','Declined') THEN 'Dormant' WHEN stage IN ('Research','Contacted') THEN 'Replied' ELSE stage END,do_not_contact=CASE WHEN ?=1 THEN 1 ELSE do_not_contact END,follow_up='',updated=? WHERE owner=? AND id=?").bind(stop?1:0,bounce?1:0,stop?1:0,new Date().toISOString(),user,l.id));
  await db.batch(statements);return rpc(mcpSuccess({recorded:true,id:activityId}));
 }
 return rpc(mcpFailure('Unsupported tool'));
 }catch(e){console.error('MCP operation failed',e?.name);return rpc(mcpFailure('Unable to complete operation. Check inputs and retry only after reading current state.'))}
}
