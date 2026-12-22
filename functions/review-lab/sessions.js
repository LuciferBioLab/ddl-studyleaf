// A credential and a 15-minute signed lookup hint share one HttpOnly cookie.
// The hint is never authority: every protected response still checks the current grant.
'use strict';
const crypto=require('node:crypto'),{hash,fail}=require('./core');
const YEAR=365*86400;
function sessions(key,read,write,rpc,extraCookies=[]){
 const sign=s=>crypto.createHmac('sha256',key).update('reader/v2:'+s).digest('hex');
 function remember(name,credential,card){
  let value=credential;
  if(/^[A-F0-9]{12}$/.test(card)){
   value+=`.${card}.${Math.floor(Date.now()/1000)+900}`;
   value+='.'+sign(value);
  }
  write(name,value,YEAR,'/');
 }
 function parse(raw){
  const match=/^([a-f0-9]{64})\.([a-f0-9]{64})(?:\.([A-F0-9]{12})\.(\d{10})\.([a-f0-9]{64}))?$/.exec(raw);
  if(!match)return;
  const [,id,device,card,until,sig]=match,credential=id+'.'+device;
  const args={sk:hash(id),mk:hash(device)};
  if(card&&Number(until)*1000>Date.now()&&crypto.timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(sign(raw.slice(0,-65)),'hex')))args.fast_card=card;
  return {credential,args};
 }
 async function check(subject,params={},op='check'){
  const names=subject?['rlLearn_'+subject,'rlLearn_all','rlLearn',...extraCookies.filter(name=>name.startsWith('rlLearn_set_'))]:['rlLearn','rlLearn_all','rlLearn_gyn','rlLearn_im','rlLearn_gyn2',...extraCookies];
  let denied;
  for(const name of names){
   const token=parse(read(name));if(!token)continue;
   try{
    const r=await rpc(op,{...token.args,subject,...params});
    if(op==='logout')write(name,'',0,'/');
    else if(!token.args.fast_card||params.count==='yes')remember(name,token.credential,r.card);
    return r;
   }catch(e){if(!['session','expired','subject','revoked','frozen'].includes(e.code))throw e;denied??=e}
  }
  if(denied)throw denied;fail('session',401);
 }
 return {check,remember};
}
module.exports=sessions;
