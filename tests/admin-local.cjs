'use strict';
// Real local SQL + HTTP; all codes and browser tokens are generated for this process only.
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {makeServer}=require('../functions/review-lab/index');
const lib=require('../functions/review-lab/core');
const origin='https://control.invalid';
async function start({load=async()=>{throw Error('unexpected asset')}}={}){
 const pg=new PGlite(),key=crypto.randomBytes(32);
 await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls;create schema storage;
 create table storage.buckets(id text,name text,public boolean,created_at timestamptz,updated_at timestamptz);`);
 for(const file of ['01-init','01b-swaps','02-api','03-slots'])await pg.exec(fs.readFileSync(path.join(__dirname,'../db',file+'.sql'),'utf8'));
 const rpc=async(op,arg,fn='review_lab_api')=>(await pg.query(`select public.${fn}($1, $2::jsonb) as result`,[op,JSON.stringify(arg)])).rows[0].result;
 await pg.exec('set role service_role');
 const staff=lib.random(),sk=lib.hash(staff),cookie='rlStaff='+staff;
 await rpc('login',{approved:'yes',lim:'local',sk,ticket:lib.random()});
 const legacy=lib.issue([{subject:'im',note:'历史样本'},{subject:'gyn'}]);
 await rpc('issue',{sk,rows:legacy.rows});
 const oldBackup=await rpc('backup',{sk});
 await pg.exec('reset role');
 for(const file of ['04-admin','05-assist','06-gyn2','07-catalog','08-subjects']){
   const sql=path.join(__dirname,'../db',file+'.sql');
   await pg.exec(fs.readFileSync(sql,'utf8'));
 }
 await pg.exec('set role service_role');
 const calls=[];
 const server=makeServer({key,origin,load,catalog:()=>rpc('catalog',{},'review_lab_catalog'),db:async(op,arg)=>{
   calls.push([op,arg]);const {routine}=require('../functions/review-lab/index');
   return rpc(op,arg,routine?.(op));
 }});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port+'/review-lab/';
 async function call(op,data={},auth=cookie,admin=true){
   const r=await fetch(base+'api/'+(admin?'admin/':'')+op,{method:'POST',headers:{origin,cookie:auth,'content-type':'application/json'},body:JSON.stringify(data)});
   return {status:r.status,data:await r.json(),headers:r.headers};
 }
 return {pg,legacy:legacy.codes,cookie,sk,key,calls,base,origin,call,rpc,oldBackup,
   async close(){server.closeAllConnections();await new Promise(done=>server.close(done));await pg.close()}};
}
module.exports={start};
