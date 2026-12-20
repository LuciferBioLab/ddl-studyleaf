'use strict';
const crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const random=()=>crypto.randomBytes(32).toString('hex');
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
class Problem extends Error { constructor(code,status=400){super(code);this.code=code;this.status=status} }
function fail(code,status){throw new Problem(code,status)}
function lookup(s){
 if(typeof s!=='string'||s.length>50)return null;
 s=s.trim().toUpperCase().replace(/[\s-]/g,'');
 return /^[A-HJ-NP-Z2-9]{24}$/.test(s)?hash('review-lab/v1/code/'+s):null;
}
function fields(v){
 if(!v||!['im','gyn','all'].includes(v.subject))fail('input');
 const {subject,slots=3,until=null,note=''}=v;
 if(!Number.isInteger(slots)||slots<1||slots>99||typeof note!=='string'||note.length>64||/[\x00-\x1f\x7f]/.test(note))fail('input');
 if(until!==null && (typeof until!=='string'|| !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(until)||!Number.isFinite(Date.parse(until))))fail('input');
 return {subject,slots,until,note:note.trim()};
}
function issue(items){
 if(!Array.isArray(items)||!items.length||items.length>50)fail('count');
 const codes=[], rows=[];
 for(const v of items){
  const row=fields(v), id=crypto.randomBytes(6).toString('hex').toUpperCase();
  const code=Array.from(crypto.randomBytes(24),b=>alphabet[b&31]).join('').match(/.{6}/g).join('-');
  rows.push({...row,id,digest:lookup(code)}); codes.push({id,code,...row});
 }
 return {rows,codes};
}
function asset(s){
 const m=/^(im|gyn)\/(index\.html|text\/[a-z0-9_-]+\.js|pages\/[a-z0-9_-]+\.(webp|png))$/.exec(s);
 if(!m||m[0]!==s)return null;
 return {subject:m[1],key:s,type:m[2]==='index.html'?'text/html; charset=utf-8':m[3]?'image/'+m[3]:'text/javascript; charset=utf-8'};
}
function seal(obj,key){
 const nonce=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,nonce);
 cipher.setAAD(Buffer.from('review-lab-v1'));
 const data=Buffer.concat([cipher.update(JSON.stringify(obj),'utf8'),cipher.final()]);
 return 'RL1.'+Buffer.concat([nonce,cipher.getAuthTag(),data]).toString('base64url');
}
function open(text,key){
 try{
  if(typeof text!=='string'||!/^RL1\.[\w-]+$/.test(text))fail('backup');
  const a=Buffer.from(text.slice(4),'base64url');if(a.toString('base64url')!==text.slice(4))fail('backup');
  const d=crypto.createDecipheriv('aes-256-gcm',key,a.subarray(0,12));d.setAAD(Buffer.from('review-lab-v1'));d.setAuthTag(a.subarray(12,28));
  return JSON.parse(Buffer.concat([d.update(a.subarray(28)),d.final()]).toString());
 }catch{fail('backup')}
}
module.exports={hash,random,Problem,fail,lookup,fields,issue,asset,seal,open};
