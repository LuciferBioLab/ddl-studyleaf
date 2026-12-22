// Only read the signed-in account's hosting metadata. Never contact a public share here.
'use strict';
const path=require('node:path');
const {listResources,detailResource}=require(path.join(__dirname,'../operators/node_modules/@aweray/hsk-cli/lib/commands/fileHosting.js'));
(async()=>{
 const [url,known]=process.argv.slice(2);
 if(!/^https:\/\/gicp\.fun\/s\/[a-z0-9]{6,32}$/.test(url))throw Error();
 const rows=known?[{resourceId:known}]:(await listResources({all:true})).items;
 for(const {resourceId} of rows){
  if(!resourceId)continue;
  const d=await detailResource({resourceId});
  if(d&&d.resourceId===resourceId&&d.publicUrl.replace(/\/$/,'')===url){
   const {publicUrl,status,fileName}=d;
   process.stdout.write(JSON.stringify({resourceId,publicUrl,status,fileName}));return;
  }
 }
 throw Error();
})().catch(()=>{process.exitCode=1});
