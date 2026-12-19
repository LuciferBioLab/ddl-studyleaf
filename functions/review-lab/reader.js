// Only a failed resource can initiate a retry; never poll on a timer or on app resume.
(()=>{
 const retried=new WeakSet();
 window.addEventListener('error',ev=>{
  const el=ev.target;
  if(!el?.matches?.('script[src],img[src]')||!el.src.startsWith(location.origin+'/review-lab/book/'))return;
  if(retried.has(el)){
   if(el.tagName==='IMG'){
    const button=document.createElement('button');button.textContent='图片未能加载，点此重试';
    button.onclick=()=>{button.remove();retried.delete(el);el.src=el.src};el.after(button);
   }
   return;
  }
  ev.stopImmediatePropagation();
  if(el.tagName==='IMG'){retried.add(el);el.src=el.src;return}
  const retry=el.cloneNode(false);retried.add(retry);
  retry.onload=()=>{retry.remove();el.onload?.()};retry.onerror=()=>{retry.remove();el.onerror?.()};
  el.after(retry);
 },true);
})();
