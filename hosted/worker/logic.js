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
