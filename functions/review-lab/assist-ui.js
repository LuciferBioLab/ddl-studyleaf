// Shared by the two management pages. No credential or session material goes into web storage.
const $=id=>document.getElementById(id);
const courses={im:'内科学',gyn:'妇产科学',gyn2:'妇科2'/*EXTRA_SUBJECTS*/};
const grants={issue:'发码',reveal:'查看原码',freeze:'冻结与解冻',unbind:'解绑与重置',extend:'延长有效期'};
const words=(list,map)=>list.map(k=>map[k]).join('、');
const pad=n=>String(n).padStart(2,'0');
const isoDate=time=>new Date(new Date(time).getTime()+28800000).toISOString().slice(0,10);
const today=()=>isoDate(Date.now());
const deadline=value=>new Date(value+'T23:59:59.999+08:00').toISOString();
const fmt=value=>{const d=new Date(Date.parse(value)+28800000);return `${isoDate(value)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`};
function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el}
function button(title,action,fn,cls=''){
 const el=node('button',title,cls);el.type='button';el.dataset.action=action;el.onclick=()=>run(fn);return el;
}
function message(text='',error=false){$('message').textContent=text;$('message').className='notice'+(error?' danger':'')}
let busy=false,epoch=0,timer=0,expiry=0;
function lock(){clearTimeout(timer);expiry=0;epoch++;wipe();message();$('desk').hidden=$('bye').hidden=true;$('locked').hidden=false}
function checkTime(){if(expiry&&Date.now()>=expiry)lock()}
function unlock(ttl){
 if(!Number.isFinite(ttl)||ttl<=0){lock();throw Error('登录已到期，请重新登录。')}
 clearTimeout(timer);expiry=Date.now()+ttl;timer=setTimeout(lock,ttl);$('locked').hidden=true;$('desk').hidden=$('bye').hidden=false;
}
async function api(op,data={}){
 const start=epoch;let result;
 try{
  const r=await fetch(endpoint+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',credentials:'same-origin'});
  result=await r.json();if(!r.ok&&!result.error)throw Error();
 }catch{throw Error('网络异常，请刷新核对结果后再操作，避免重复提交。')}
 checkTime();if(start!==epoch)throw Error('会话已结束。');
 if(result.error){if(['admin','assist'].includes(result.error))lock();throw Error(result.message||'操作未完成。')}
 return result;
}
async function run(fn){
 if(busy)return;busy=true;message();document.body.setAttribute('aria-busy','true');
 try{await fn()}catch(e){message(e.message,true)}finally{busy=false;document.body.removeAttribute('aria-busy')}
}
function bind(id,fn){const el=$(id);el[el.tagName==='FORM'?'onsubmit':'onclick']=e=>{e.preventDefault();run(fn)}}
async function copyText(el){
 try{await navigator.clipboard.writeText(el.value);message('已复制，请只发给本人，使用后清空剪贴板。')}
 catch{el.focus();el.select();message('请手动复制选中的内容。')}
}
function init(){
 bind('bye',async()=>{if(!confirm('确认退出？本页临时显示的内容将被清空。'))return;try{await api('bye')}finally{lock()}});
 addEventListener('pagehide',lock);addEventListener('pageshow',e=>{if(e.persisted)run(load)});
 addEventListener('focus',checkTime);document.addEventListener('visibilitychange',checkTime);
 run(load);
}
