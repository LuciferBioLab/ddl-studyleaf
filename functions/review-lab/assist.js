'use strict';
// Two separate callers: a verified owner session may maintain the roster; helpers never
// get a staff token. Neither credentials nor unfiltered request objects are passed to SQL.
const {random,hash,lookup,issue,fail}=require('./core');
const teamOps=['team_list','team_create','team_update','team_rotate','team_disable'];
const rights=['issue','reveal','freeze','unbind','extend'];
const {validSubject}=require('./core');
const messages={assist:'协管登录已失效或权限已变更，请重新登录。',assist_login:'账号或专用登录码无效，或授权已停用、到期。',denied:'超出协管权限、发码额度或授权有效期。',duplicate:'该账号已存在，请换个名称。',quota:'发码总额不能低于已发数量。',renew:'请先修改协管有效期，再重置登录码。'};
const status={assist:401,assist_login:401,denied:403,duplicate:409,quota:409,renew:409};
const accountName=x=>typeof x==='string'&&/^[\p{Script=Han}a-zA-Z0-9_-]{1,24}$/u.test(x);
function checkId(x){if(typeof x!=='string'||!/^[A-F0-9]{12}$/.test(x))fail('input');return x}
function uuid(x){if(typeof x!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x))fail('input');return x}
function deadline(x){
 if(typeof x!=='string'||!Number.isFinite(Date.parse(x))||new Date(x).toISOString()!==x||Date.parse(x)<=Date.now())fail('input');
 return x;
}
function select(items,allowed){
 if(!Array.isArray(items)||items.length>allowed.length||!items.every(x=>allowed.includes(x))||new Set(items).size!==items.length)fail('input');
 return items;
}
function config(v){
 const subjects=v.subjects,perms=select(v.rights,rights),{quota}=v,expires=deadline(v.expires);
 if(!Array.isArray(subjects)||subjects.length>100||!subjects.every(validSubject)||new Set(subjects).size!==subjects.length||!subjects.length||Date.parse(expires)>Date.now()+366*86400000||!Number.isInteger(quota)||quota<0||quota>500||perms.includes('issue')!==(quota>0))fail('input');
 return {subjects,rights:perms,quota,expires};
}
// The dedicated secret is a generated 256-bit bearer credential, not a user-chosen password.
const proof=secret=>hash('review-lab/assist/credential/v1:'+secret);
const session=token=>hash('review-lab/assist/session/v1:'+token);
async function team(rpc,op,sk,v){
 if(!teamOps.includes(op))fail('missing',404);
 const arg={sk};
 if(op==='team_list')return rpc(op,arg);
 if(op==='team_create'){
  if(!accountName(v.name))fail('input');arg.name=v.name;
 }else{
  arg.id=uuid(v.id); if(!Number.isSafeInteger(v.revision)||v.revision<1)fail('input');arg.revision=v.revision;
 }
 if(op==='team_create'||op==='team_update')Object.assign(arg,config(v));
 if(op!=='team_create'&&op!=='team_rotate')return rpc(op,arg);
 const secret='AS-'+random();arg.proof=proof(secret);
 const r=await rpc(op,arg);
 if(!r.member?.id)fail('offline',503);
 return {member:r.member,secret};
}
async function assistant({rpc,manage,readCookie,write,lim,limited},op,v){
 const cookie=(val,seconds)=>write('rlAssist',val,seconds,'/api/assist/');
 if(op==='login'){
  limited('assist:'+lim,16);
  if(!accountName(v.name)||typeof v.secret!=='string'||!/^AS-[a-f0-9]{64}$/.test(v.secret))fail('assist_login',401);
  const token=random();
  const r=await rpc('assist_login',{name:v.name,proof:proof(v.secret),sk:session(token),lim});
  if(!Number.isFinite(r.ttl)||r.ttl<=0)fail('assist_login',401);
  cookie(token,Math.min(7200,Math.ceil(r.ttl/1000)));return r;
 }
 const token=readCookie('rlAssist');
 if(!/^[0-9a-f]{64}$/.test(token))fail('assist',401);
 const sk=session(token);limited(sk,60);
 const call=arg=>rpc('assist_'+op,{sk,...arg});
 switch(op){
  case 'bye':cookie('',0);return call({});
  case 'me':return call({});
  case 'find':{
   if(typeof v.query!=='string'||v.query.length>50)fail('input');
   const x=v.query.trim().toUpperCase();
   if(/^[A-F0-9]{12}$/.test(x))return call({id:x});
   const digest=lookup(x);if(!digest)fail('input');return call({digest});
  }
  case 'issue':{
   if(!validSubject(v.subject))fail('input');
   const batch=issue([{subject:v.subject,until:deadline(v.until)}]);
   const r=await call({row:manage.archive(batch)[0]});
   if(r.ok!==true)fail('offline',503);
   return {id:batch.codes[0].id,code:batch.codes[0].code};
  }
  case 'reveal':{
   const id=checkId(v.id),result=await call({id});
   if(!Array.isArray(result.entries)||result.entries.length!==1)fail('archive',503);
   return manage.openEntries([id],result.entries)[0];
  }
  case 'extend':return call({id:checkId(v.id),until:deadline(v.until)});
  case 'unbind':return call({id:checkId(v.id),device:uuid(v.device)});
  case 'reset':case 'freeze':case 'unfreeze':return call({id:checkId(v.id)});
  default:fail('missing',404);
 }
}
module.exports={team,assistant,teamOps,messages,status};
