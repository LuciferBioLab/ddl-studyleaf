'use strict';
// No password, credential or plaintext file in process arguments or on disk.
const c=require('node:crypto');
try{
 const {action,value,password,env}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
 if(password.length<14||!env)throw Error();
 const seal=action==='export',raw=Buffer.from(value,'base64');
 if(!seal&&(action!=='import'||raw.length!==76))throw Error();
 const salt=seal?c.randomBytes(16):raw.subarray(0,16),iv=seal?c.randomBytes(12):raw.subarray(16,28);
 const key=c.scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:256*1024*1024});
 const cipher=(seal?c.createCipheriv:c.createDecipheriv)('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from('studyleaf-key-v1:'+env));
 if(!seal)cipher.setAuthTag(raw.subarray(60));
 const data=Buffer.concat([cipher.update(seal?raw:raw.subarray(28,60)),cipher.final()]);
 if(data.length!==32)throw Error();
 process.stdout.write((seal?Buffer.concat([salt,iv,data,cipher.getAuthTag()]):data).toString('base64'));
}catch{process.exitCode=1}
