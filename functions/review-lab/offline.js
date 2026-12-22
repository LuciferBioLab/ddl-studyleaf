'use strict';
// Opaque-origin iframe: no same-origin privilege, parent DOM, account cookies or cloud API.
function offline(res, source, subject, version, send) {
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-src 'self'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  res.setHeader('X-Book-Version',version);
  const payload=JSON.stringify(source).replaceAll('<','\\u003c');
  return send(`<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>StudyLeaf · 离线资料</title>
<style>body{margin:0}iframe{display:block;width:100%;height:100dvh;border:none}output{position:fixed;bottom:0;background:white;color:#913}</style>
<iframe sandbox="allow-scripts allow-downloads" title="学习资料"></iframe><output></output><script>
const frame=document.querySelector('iframe'), key='studyleaf.page.${subject}', warning=()=>document.querySelector('output').textContent='本机存储不可用，请及时导出进度';
let saved='{}';try{saved=localStorage.getItem(key)||'{}'}catch{warning()}
addEventListener('message',e=>{
 if(e.source!==frame.contentWindow||e.origin!=='null'||typeof e.data!=='string'||e.data.length>2000000)return;
 try{const data=JSON.parse(e.data);if(data&&typeof data==='object'&&!Array.isArray(data)&&Object.values(data).every(v=>typeof v==='string'))localStorage.setItem(key,e.data)}catch{warning()}
});
function bridge(saved){
 const state=new Map(Object.entries(JSON.parse(saved)));
 function sync(){parent.postMessage(JSON.stringify(Object.fromEntries(state)),'*')}
 const storage={get length(){return state.size},key:i=>[...state.keys()][i]??null,getItem:k=>state.get(String(k))??null,
 setItem(k,v){state.set(String(k),String(v));sync()},removeItem(k){state.delete(String(k));sync()},clear(){state.clear();sync()}};
 Object.defineProperty(window,'localStorage',{value:new Proxy(storage,{get:(s,k)=>k in s?s[k]:state.get(k),set(s,k,v){s.setItem(k,v);return true}})});
}
const init='<script>('+bridge.toString()+')('+JSON.stringify(saved).replaceAll('<','\\\\u003c')+')<\\/script>';
const page=${payload};frame.srcdoc=page.replace(/^(\\s*<!doctype[^>]*>)?/i,tag=>tag+init);
</script></html>`,'text/html; charset=utf-8');
}
module.exports=offline;
