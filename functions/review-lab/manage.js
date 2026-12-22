'use strict';
// Only the admin branch calls this module. No plaintext goes to SQL or the audit log.
const crypto=require('node:crypto');
const {fail,fields,lookup,open,seal}=require('./core');
function routine(op){
 if(op.startsWith('team_')||op.startsWith('assist_'))return 'review_lab_assist';
 return ['lookup','bulk','reveal','issue','list'].includes(op)?'review_lab_manage':'review_lab_api'}
function id(s){if(typeof s!=='string'||!/^[A-F0-9]{12}$/.test(s))fail('input');return s}
function group(v){if(!Array.isArray(v)||!v.length||v.length>100)fail('group');return v}
function unique(items){if(new Set(items).size!==items.length)fail('input');return items}
function digest(code){const value=lookup(code);if(!value)fail('input');return value}
function canonical(code){return code.toUpperCase().replace(/[\s-]/g,'').match(/.{6}/g).join('-')}
function patch(data){
 if(!data||Array.isArray(data)||typeof data!=='object'||!Object.keys(data).length)fail('input');
 const result={};
 for(const [k,v] of Object.entries(data)){
   if(!['subject','slots','until','note','swaps_left'].includes(k))fail('input');
   if(k==='swaps_left'){
     if(!Number.isInteger(v)||v<0||v>99)fail('input');result[k]=v;
   }else result[k]=fields({subject:'im',[k]:v})[k];
 }
 return result;
}
function manager(key,rpc){
 const codeKey=crypto.createHmac('sha256',key).update('review-lab/admin-codes/v1').digest();
 const box=(id,code)=>seal({id,code:canonical(code)},codeKey);
 return {
   archive(batch){return batch.rows.map((r,i)=>({...r,sealed_code:box(r.id,batch.codes[i].code)}))},
   async lookup(sk,v){
     const digests=unique(group(v.codes).map(digest));
     return rpc('lookup',{sk,digests});
   },
   async reveal(sk,v){
     const ids=unique(group(v.ids).map(id));
     const {entries}=await rpc('reveal',{sk,ids});
     return {codes:this.openEntries(ids,entries)};
   },
   openEntries(ids,entries){
     return entries.map(r=>{
       let item;try{item=open(r.box,codeKey)}catch{fail('archive',503)}
       if(!item||!ids.includes(r.id)||item.id!==r.id||!r.digest||lookup(item.code)!==r.digest)fail('archive',503);
       return {id:r.id,code:item.code};
     });
   },
   async bulk(sk,v){
     const {action}=v;
     if(!['edit','freeze','unfreeze','revoke','remember'].includes(action))fail('input');
     const targets=group(v.targets).map(x=>{
       if(!x||!['active','frozen','revoked'].includes(x.state))fail('input');
       const row={id:id(x.id),digest:digest(x.code),state:x.state};
       if(action==='remember')row.sealed_code=box(row.id,x.code);
       return row;
     });
     unique(targets.map(x=>x.id));unique(targets.map(x=>x.digest));
     const args={sk,action,targets};
     if(action==='edit')args.patch=patch(v.patch);else if(v.patch!==undefined)fail('input');
     return rpc('bulk',args);
   }
 };
}
module.exports={routine,manager};
