// Offline only: node tests/integration/campus.cjs or python tests/integration/campus_examples.py.
// Optional test-only @electric-sql/pglite 0.6.3. No real codes, cookies or cloud clients.
'use strict';
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {makeServer}=require('../../functions/review-lab/index'),{hash,random,lookup}=require('../../functions/review-lab/core');
const root=path.resolve(__dirname,'../..'),subjects=['gyn','im'],people=300,origin='https://campus.invalid';
async function run(){
 const pg=new PGlite(),key=crypto.randomBytes(32),objects=new Map(),books={};let server;
 const rpc=async(op,arg)=>(await pg.query(`select public.${require('../../functions/review-lab/index').routine(op)}($1,$2::jsonb) as r`,[op,JSON.stringify(arg)])).rows[0].r;
 try{
  await pg.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema storage;create table storage.buckets(id text,name text,public boolean,created_at timestamptz,updated_at timestamptz)');
  for(const n of ['01-init','01b-swaps','02-api','03-slots','04-admin','05-assist','06-gyn2','07-catalog','08-subjects'])await pg.exec(fs.readFileSync(path.join(root,'db',n+'.sql'),'utf8'));
  if(process.argv[2] && process.argv[2]!=='--examples')throw Error('Unexpected argument');
  const inputs=process.argv[2]?JSON.parse(fs.readFileSync(0,'utf8')):null;
  if(inputs)for(const sub of subjects){
   const m=Buffer.from(inputs[sub].manifest,'base64'),v=hash(m);
   const manifest=JSON.parse(m);assert.equal(manifest.subject,sub);
   const home=Buffer.from(inputs[sub].html,'base64');
   assert.equal(hash(home),manifest.files['index.html']);
   objects.set(`books/${sub}/manifests/${v}`,m);objects.set(`books/${sub}/objects/${hash(home)}`,home);
   books[sub]={version:v,questions:Object.keys(manifest.questions).length};
   await pg.query('insert into rev_lab.releases(subject,version,active) values ($1,$2,true)',[sub,v]);
  }
  await pg.exec('set role service_role');
  server=makeServer({key,origin,db:rpc,load:async k=>objects.get(k)||fs.readFileSync(path.join(root,'fixtures',k))});
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  const base='http://127.0.0.1:'+server.address().port+'/review-lab/';
  const call=(route,data,cookie='')=>fetch(base+route,{method:data?'POST':'GET',redirect:'error',headers:{origin,cookie,'content-type':'application/json'},body:data?JSON.stringify(data):undefined});
  const getCookie=r=>r.headers.get('set-cookie').split(';')[0];
  const staff=random();assert.ok((await rpc('login',{approved:'yes',lim:'local',ticket:random(),sk:hash(staff)})).ok);
  async function admin(op,data={}){const r=await call('api/admin/'+op,data,'rlStaff='+staff);assert.equal(r.status,200,op);return r.json()}
  const codes={gyn:[],im:[]},unique=new Set();
  for(const sub of subjects)for(let i=0;i<people;i+=50){
   const batch=await admin('issue',{rows:Array.from({length:50},()=>({subject:sub}))});
   for(const c of batch.codes){assert.equal(c.subject,sub);assert.equal(c.slots,3);unique.add(lookup(c.code));codes[sub].push(c)}
  }
  assert.equal(unique.size,2*people);
  const activate=(subject,code,device)=>call('api/activate',{subject,code,device,nickname:'23临床示例'});
  const page=(sub,cookie)=>call('book/'+sub+'/index.html',null,cookie);
  let reads=0,activations=0;const sessions=[];
  for(let i=0;i<people;i++){
   const device=random(),jar=[];
   for(const sub of subjects){
    const r=await activate(sub,codes[sub][i].code,device);
    assert.equal(r.status,200,`activation #${activations+1} returned HTTP ${r.status}`);
    const data=await r.json();assert.equal(data.subject,sub);assert.equal(data.slots,3);assert.ok(!('swaps_left' in data));
    assert.match(r.headers.get('set-cookie'),/HttpOnly; Secure;.*Max-Age=31536000/);jar.push(getCookie(r));activations++;
   }
   sessions.push(jar.join('; '));
  }
  for(const cookie of sessions)for(const sub of subjects){
   const r=await page(sub,cookie);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);
   const html=await r.text();if(books[sub]){
    assert.equal(r.headers.get('x-book-version'),books[sub].version);
    const data=JSON.parse(/<script\b[^>]*\bid="data"[^>]*>([\s\S]*?)<\/script>/.exec(html)[1]);assert.equal(Object.keys(data.q).length,books[sub].questions);
   }else assert.match(html,/演示/);
   reads++;
  }
  const summary=await admin('list');assert.equal(summary.total,600);assert.equal(summary.devices,600);
  const results={};
  for(const sub of subjects){
   const other=sub==='gyn'?'im':'gyn', {code,id}=codes[sub][0];
   assert.equal((await page(sub,'')).status,401);
   assert.equal((await activate(other,code,random())).status,403);
   for(const expected of [200,200,403])assert.equal((await activate(sub,code,random())).status,expected);
   const record=async()=>(await admin('list',{query:id})).rows[0];const row=await record();assert.equal(row.swaps_left,2);assert.equal(row.devices.length,3);
   for(let i=0;i<2;i++)await admin('unbind',{id,device:row.devices[i].id});
   const third=await call('api/admin/unbind',{id,device:row.devices[2].id},'rlStaff='+staff);
   assert.equal((await third.json()).error,'exhausted');assert.equal((await record()).swaps_left,0);
   await admin('revoke',{id:codes[sub][1].id});const revoked=await page(sub,sessions[1]);assert.equal(revoked.status,401);assert.ok(!(await revoked.text()).includes('id="data"'));
   assert.equal((await page(other,sessions[2])).status,200);
   results[sub]={codes:codes[sub].length,anonymousDenied:true,crossSubjectDenied:true,browserSlots:3,fourthDenied:true,swaps:2,thirdSwapDenied:true,revocationDenied:true};
  }
  for(let i=1;i<=37;i++)assert.equal((await activate('gyn','A'.repeat(24),random())).status,i<=36?401:429);
  assert.equal((await activate('im',codes.im[3].code,random())).status,200);
  console.log(JSON.stringify({time:new Date().toISOString(),mode:'local, sequential, in-memory PostgreSQL, single loopback IP',remoteRequests:0,people,uniqueCodes:unique.size,activations,returnPages:reads,subjects:results,books,wrongCode37thDenied:true,otherValidCodeAllowed:true},null,2));
 }finally{if(server){server.closeAllConnections();server.close()}await pg.close()}
}
run().catch(e=>{console.error(e.message,e.stack.split('\n').filter(x=>x.includes('campus.cjs')).join(';'),e.where||'');process.exitCode=1});
