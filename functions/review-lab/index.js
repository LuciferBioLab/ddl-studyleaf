'use strict';
const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const lib=require('./core'),{hash,fail}=lib,manifest=require('./manifest.json');
const {manager,routine}=require('./manage');
const assist=require('./assist');
const BASE='/review-lab';
const gzip=require('node:util').promisify(require('node:zlib').gzip);
const messages={...assist.messages,english:'请使用中文填写专业和姓名，不要输入英文字母。',nickname:'请按年级＋专业＋中文姓名填写，例如：23临床张三。',rename_required:'请填写年级、专业和中文姓名，例如：23临床张三。',profile_required:'请补充姓名。',not_pending:'此授权已无需重填，请重新进入。',group:'请一次选择 1 至 100 个激活码。',archive:'激活码密文校验失败，请核对当前环境。',stale:'记录已变化或状态不匹配，本批未修改。请重新查询。',input:'请检查输入的内容。',count:'每次可生成 1 到 50 个激活码。',code:'激活码不正确，请检查后重试。',login:'管理口令无效、过期或已使用，请重新获取。',admin:'请先验证管理员身份。',session:'请重新输入激活码。',expired:'授权已过期，请联系管理员。',revoked:'授权已撤销，请联系管理员。',frozen:'授权已冻结，请联系管理员。',full:'设备授权已达上限，请联系管理员',subject:'当前激活码未开通该科目。',limit:'操作过于频繁，请稍后再试。',missing:'记录不存在或已被处理。',exhausted:'备用次数不足，请审核后调整。',bound:'已绑定数量超过新名额，请先审核并解绑。',backup:'备份文件无效，或不属于本环境。',large:'文件或记录过多，请分批操作或联系维护人。',offline:'服务暂时不可用，请稍后再试。',origin:'请从原页面操作。'};
const status={...assist.status,profile_required:403,not_pending:409,stale:409,archive:503,code:401,session:401,admin:401,login:401,full:403,subject:403,expired:403,revoked:403,frozen:403,limit:429,missing:404,offline:503,origin:403};
const file=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const mac=(key,text)=>crypto.createHmac('sha256',key).update(text).digest('hex');
function verifyTicket(value,key,bucket=Math.floor(Date.now()/120000)){
 if(typeof value!=='string'||!/^[A-F0-9]{8}-[A-F0-9]{12}$/.test(value))return false;
 const [nonce,proof]=value.split('-');return [bucket,bucket-1].some(i=>crypto.timingSafeEqual(Buffer.from(proof,'hex'),Buffer.from(mac(key,`admin:${i}:${nonce}`).slice(0,12),'hex')));
}
// Treat a self-entered nickname as untrusted plain text, never as a device label or identity proof.
function activationNickname(raw=''){
 if(typeof raw!=='string'||raw.length>32||/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(raw))fail('nickname');
 const name=raw.replace(/[ \u3000]/g,'');
 if(!/[^\s\p{Cf}]/u.test(name))fail('rename_required');
 if(/[a-z]/i.test(name.normalize('NFKC')))fail('english');
 const rest=name.replace(/^(?:20\d{2}|\d{2})级?/,'');
 if(rest===name||!/^\p{Script=Han}{4,}(?:·\p{Script=Han}+)*$/u.test(rest))fail('nickname');
 return name;
}
function label(ua=''){
 const os=/iPad|Macintosh.*Mobile/.test(ua)?'iPad':/iPhone/.test(ua)?'iPhone':/Android/.test(ua)?'安卓':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'Mac':'其他';
 return os+' · '+(/MicroMessenger/i.test(ua)?'微信':/Edg\//.test(ua)?'Edge':/Chrome|CriOS/.test(ua)?'Chrome':/Firefox|FxiOS/.test(ua)?'Firefox':/Safari/.test(ua)?'Safari':'浏览器');
}
async function body(req,max){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))fail('input',415);
 let n=0,buf=[];for await(const part of req){n+=part.length;if(n>max)fail('large',413);buf.push(part)}
 let value;try{value=JSON.parse(Buffer.concat(buf).toString())}catch{fail('input')}
 if(!value||typeof value!=='object'||Array.isArray(value))fail('input');return value;
}
function makeServer({key,origin,db,load,localDemo=false,inventory=manifest,catalog=async()=>({subjects:{}})}){
 const books=inventory.mode==='books';
 if(!Buffer.isBuffer(key)||key.length!==32||(localDemo!==true&&!origin?.startsWith('https://')))throw Error('server configuration');
 const cached=new Map(), budgets=new Map(),backupKey=Buffer.from(mac(key,'backup/v1'),'hex');let size=0;
 function limited(id,max){const now=Date.now();let b=budgets.get(id);if(!b||now>b.until){if(budgets.size>=4096)budgets.delete(budgets.keys().next().value);b={n:0,until:now+60000};budgets.set(id,b)}if(++b.n>max)fail('limit',429)}
 async function rpc(op,arg){const data=await db(op,arg);if(!data||typeof data!=='object'||Array.isArray(data))fail('offline',503);if(data.error)fail(data.error,status[data.error]||400);return data}
 const manage=manager(key,rpc);
 const indexes=new Map();
 async function content(k,expected){
  if(!/^[0-9a-f]{64}$/.test(expected))fail('offline',503);
  if(cached.has(k)){const hit=cached.get(k);cached.delete(k);cached.set(k,hit);return hit}
  const bytes=await load(k);if(hash(bytes)!==expected)fail('offline',503);
  if(bytes.length<=12*1024*1024&&!cached.has(k)){
   while(size+bytes.length>12*1024*1024){const first=cached.keys().next().value;size-=cached.get(first).length;cached.delete(first)}
   cached.set(k,bytes);size+=bytes.length;
  }
  return bytes;
 }
 async function book(subject,version){
  if(!version)return inventory;
  if(!/^[0-9a-f]{64}$/.test(version))fail('offline',503);
  const k=`books/${subject}/manifests/${version}`;
  if(!indexes.has(k)){
   const m=JSON.parse((await content(k,version)).toString('utf8'));
   if(m.subject!==subject||!m.files)fail('offline',503);
   if(indexes.size>=8)indexes.delete(indexes.keys().next().value);indexes.set(k,m);
  }
  return indexes.get(k);
 }
 const template=name=>file(name).replace('/*UI*/',()=>file('ui.css')).replace('/*CSV*/',()=>file('csv.js'));
 const shared=file('assist-ui.js');
 const workspace=name=>template(name).replace('/*ASSIST_UI*/',()=>shared);
 const teamPage=workspace('team.html'),assistPage=workspace('assist.html');
 const home=template('student.html').replace('此信息仅用于核对授权。请按课程管理员的要求填写。',localDemo?'本机演示请使用虚构信息，例如「23临床张三」。':'此信息仅用于核对授权。请按课程管理员的要求填写。'),staff=template('admin.html'),reader=file('reader.js'),css=file('reader.css');
 // Fetch names only for menus and new-course login walls, never for protected assets.
 async function extraSubjects(){
  const {subjects}=await catalog();
  if(!subjects||Array.isArray(subjects)||typeof subjects!=='object')fail('offline',503);
  for(const [id,name] of Object.entries(subjects)){
   if(!lib.dynamicSubject(id)||typeof name!=='string'||!/^[一-鿿A-Za-z][一-鿿A-Za-z0-9]{0,20}$/.test(name))fail('offline',503);
  }
  return subjects;
 }
 async function menu(page){
  const extras=await extraSubjects(),rows=Object.entries(extras);
  return page.replaceAll('/*EXTRA_SUBJECTS*/',()=>rows.length?','+JSON.stringify(extras).slice(1,-1):'')
   .replaceAll('<!--SUBJECT_OPTIONS-->',()=>rows.map(([k,n])=>`<option value="${k}">${n}</option>`).join(''))
   .replace('<!--SUBJECT_CHECKS-->',()=>rows.map(([k,n])=>`<label><input name="subject" value="${k}" id="${k}" type="checkbox">${n}</label>`).join(''))
   .replace('<!--SUBJECT_LINKS-->',()=>rows.map(([k,n])=>`<a id="${k}" class="btn primary wide" href="${BASE}/book/${k}/index.html">${n}<span>进入复习　→</span></a>`).join(''));
 }
 function gate(sub,code,failure,title=lib.subjects[sub]){
  return home.replace('data-subject=""',`data-subject="${sub}"`)
    .replace('data-name-only=""',`data-name-only="${code==='profile_required'?'yes':''}"`)
    .replace('data-error=""',`data-error="${code==='session'||code==='profile_required'?'':messages[code]}"`)
    .replace('data-transient=""',`data-transient="${failure>=500?'auto':failure===429?'manual':''}"`)
    .replace('内科学　·　妇产科学　·　妇科2',title)
    .replace(/<div id="portal".*?<\/div><\/div>/,'');
 }
 return http.createServer(async(req,res)=>{
  // Optional, in-memory demo only. The cloud entry point never enables this flag.
  const localHost=`127.0.0.1:${req.socket.localPort}`;
  if(localDemo===true && (req.socket.localAddress!=='127.0.0.1' || req.headers.host!==localHost)){
   res.writeHead(403);return res.end();
  }
  const expectedOrigin=localDemo===true?'http://'+localHost:origin;
  const nonce=crypto.randomBytes(16).toString('base64');
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
  res.setHeader('Content-Security-Policy',`default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; script-src 'self' 'nonce-${nonce}'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`);
  res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  const send=(content,type='application/json; charset=utf-8',code=200)=>{res.statusCode=code;res.setHeader('Content-Type',type);res.end(typeof content==='string'||Buffer.isBuffer(content)?content:JSON.stringify(content))};
  const html=(s,code=200)=>send(s.replaceAll('%%NONCE%%',nonce),'text/html; charset=utf-8',code);
  const readCookie=k=>((req.headers.cookie||'').split(/;\s*/).find(x=>x.startsWith(k+'='))||'').slice(k.length+1);
  const write=(name,val,ttl,scope)=>res.setHeader('Set-Cookie',`${name}=${val}; HttpOnly;${localDemo===true?'':' Secure;'} SameSite=${name==='rlStaff'||name==='rlAssist'?'Strict':'Lax'}; Path=${BASE}${scope}; Max-Age=${ttl}`);
  const extras=(req.headers.cookie||'').split(/;\s*/).map(x=>x.split('=')[0]).filter(x=>/^rlLearn_(?:d[a-f0-9]{12}|set_[A-F0-9]{12})$/.test(x)).slice(0,24);
  const student=require('./sessions')(key,readCookie,write,rpc,extras);
  const teacher=()=>{const id=readCookie('rlStaff');if(!/^[a-f0-9]{64}$/.test(id))fail('admin',401);return hash(id)};
  const view=({subject,until,slots,label})=>({subject,until,slots,label});
  const route=req.url.split('?')[0].replace(/^\/review-lab(?=\/|$)/,'')||'/';
  try{
   if(req.method==='GET'){
    if(route==='/')return html(await menu(home));
    if(route==='/admin'||route==='/admin/')return html(await menu(staff));
    if(route==='/admin/team'||route==='/admin/team/')return html(await menu(teamPage));
    if(route==='/assist'||route==='/assist/')return html(await menu(assistPage));
    if(!route.startsWith('/book/'))fail('missing',404);
    const rel=route.slice(6),pinned=/^([a-z][a-z0-9_]{1,23})\/v\/([a-f0-9]{64})\/((?:pages|text)\/.+)$/.exec(rel);
    const a=lib.asset(pinned?pinned[1]+'/'+pinned[3]:rel);if(!a)fail('missing',404);
    const isPage=a.type.startsWith('text/html'),name=a.key.slice(a.subject.length+1);
    const s=await student.check(a.subject,{count:isPage?'yes':'no',version:pinned?.[2]});
    if(!lib.covers(s.subject,a.subject))fail('subject',403);
    if(pinned&&pinned[2]!==s.version)fail('missing',404);
    const m=await book(a.subject,s.version),id=s.version?name:a.key;
    if(!Object.hasOwn(m.files,id))fail('missing',404);
    const digest=m.files[id],object=s.version?`books/${a.subject}/objects/${digest}`:a.key;
    const prefix=s.version?`v/${s.version}/`:'';
    if(!isPage){
     const rewrite=!!prefix&&m.imagesIn?.includes(name);
     const compress=a.type.startsWith('text/javascript')&&/(^|,\s*)gzip\s*(,|$)/i.test(req.headers['accept-encoding']||'');
     if(a.type.startsWith('text/javascript'))res.setHeader('Vary','Accept-Encoding');
     const tag='"'+(rewrite?hash(digest+prefix):digest)+(compress?'-gz':'')+'"';
     const cachedHeaders=()=>{res.setHeader('ETag',tag);res.setHeader('Cache-Control','private, no-cache, must-revalidate')};
     if((req.headers['if-none-match']||'').split(/,\s*/).some(t=>t===tag||t==='W/'+tag)){
      cachedHeaders();res.writeHead(304);return res.end();
     }
     let data=await content(object,digest);
     if(rewrite)data=Buffer.from(data.toString().replaceAll('pages/',prefix+'pages/'));
     if(compress){data=await gzip(data,{level:3});res.setHeader('Content-Encoding','gzip')}
     cachedHeaders();return send(data,a.type);
    }
    const data=await content(object,digest);let source=data.toString('utf8');
    if(s.version&&m.format==='offline-v1')return require('./offline')(res,source,a.subject,s.version,send);
    if(books||s.version){
     if(source.includes('read.html')||source.split('<script>').length!==2||source.includes('%%NONCE%%'))fail('offline',503);
     source=source.replaceAll("'text/","'"+prefix+'text/').replaceAll("'pages/","'"+prefix+'pages/');
     if(s.version)res.setHeader('X-Book-Version',s.version);
     return html(source.replace('<script>','<script nonce="%%NONCE%%">').replace('</head>',()=>`<script nonce="%%NONCE%%">${reader}</script></head>`));
    }
    return html(source.replace('</head>',()=>`<style>${css}</style></head>`));
   }
   if(req.method!=='POST'||!route.startsWith('/api/'))fail('missing',404);
   if(req.headers.origin!==expectedOrigin)fail('origin',403);
   const admin=route.startsWith('/api/admin/'),op=route.slice(admin?11:5);
   const ip=(req.headers['x-real-ip']||req.headers['x-forwarded-for']?.split(',').at(-1)||req.socket.remoteAddress||'').trim();
   const lim=mac(key,'rate:'+ip);
   // One shared network: 300 learners x 2 subjects plus retry headroom.
   // Manual entry and name-only confirmation each have their own budget.
   if(!admin&&(op==='activate'||op==='name'))limited(op+':'+lim,720);
   else limited(lim,250);
   const sk=admin&&op!=='login'?teacher():null;
   const v=await body(req,admin&&op==='restore'?2500000:admin&&op==='issue'?98304:admin?32768:1024);
   if(!admin&&op.startsWith('assist/'))return send(await assist.assistant({rpc,manage,readCookie,write,lim,limited},op.slice(7),v));
   if(!admin){
    if(v.subject!==undefined&&!lib.validSubject(v.subject))fail('input');
    if(op==='activate'){
     const digest=lib.lookup(v.code);if(!digest)fail('code',401);
     if(typeof v.device!=='string'||!/^[0-9a-f]{64}$/.test(v.device))fail('input');
     const token=lib.random();const r=await rpc('activate',{lim,subject:v.subject,sk:hash(token),mk:hash(v.device),digest,label:label(req.headers['user-agent']),nickname:activationNickname(v.nickname)});
     if(v.subject&&!lib.covers(r.subject,v.subject))fail('subject',403);
     // A set uses one session for all its books; never create a cookie per checked item.
     const cookie=!v.subject?'rlLearn':r.subject.includes('+')?'rlLearn_set_'+r.card:'rlLearn_'+r.subject;
     student.remember(cookie,token+'.'+v.device,r.card);return send(view(r));
    }
    if(op==='name'){await student.check(v.subject,{nickname:activationNickname(v.nickname)},'name');return send({ok:true})}
    if(op==='check')return send(view(await student.check(v.subject)));
    if(op==='logout'){const r=await student.check(v.subject,{},'logout');return send({ok:r.ok})}
    fail('missing',404);
   }
   if(op==='login'){
    const token=lib.random(),valid=verifyTicket(v.ticket,key);const r=await rpc('login',{lim,approved:valid?'yes':'no',ticket:hash(valid?v.ticket:''),sk:hash(token)});
    if(!r.ok)fail('login',401);write('rlStaff',token,7200,'/api/admin/');return send({ok:true});
   }
   limited(sk,80);
   const requested=(op==='issue'&&Array.isArray(v.rows)?v.rows.map(r=>r?.subject):[v.subject,v.patch?.subject])
    .filter(k=>k!==undefined).flatMap(lib.grantBooks);
   if(requested.some(lib.dynamicSubject)){
    const known=await extraSubjects();if(requested.some(k=>lib.dynamicSubject(k)&&!Object.hasOwn(known,k)))fail('input');
   }
   if(assist.teamOps.includes(op))return send(await assist.team(rpc,op,sk,v));
   if(op==='bye'){const r=await rpc(op,{sk});write('rlStaff','',0,'/api/admin/');return send(r)}
   if(op==='list'){
    const {skip=0,query='',bindingOrder='all'}=v;
    if(!Number.isInteger(skip)||skip<0||skip>100000||typeof query!=='string'||query.length>64||!['all','newest','oldest'].includes(bindingOrder))fail('input');
    return send(await rpc(op,{sk,skip,query,bindingOrder}));
   }
   if(['lookup','reveal','bulk'].includes(op))return send(await manage[op](sk,v));
   if(op==='request_name'){
    const ids=v.ids;
    if(!Array.isArray(ids)||!ids.length||ids.length>500||ids.some(x=>typeof x!=='string'||!/^[A-F0-9]{12}$/.test(x))||new Set(ids).size!==ids.length)fail('input');
    return send(await rpc(op,{sk,ids}));
   }
   if(op==='export')return send(await rpc(op,{sk}));
   if(op==='issue'){const batch=lib.issue(v.rows);const r=await rpc(op,{sk,rows:manage.archive(batch)});if(!r.ok)fail('offline',503);return send({codes:batch.codes})}
   // Deployment smoke check. No issuance of real or synthetic student codes on updates.
   if(op==='probe'){
    if(!lib.validSubject(v.subject))fail('input');
    const {version}=await rpc('probe',{sk,subject:v.subject});if(!version)fail('missing',404);
    const m=await book(v.subject,version);
    const paths=m.format==='offline-v1'?['index.html']:['index.html',...['text/','pages/'].map(pref=>Object.keys(m.files).find(k=>k.startsWith(pref)))];
    await Promise.all(paths.map(name=>content(`books/${v.subject}/objects/${m.files[name]}`,m.files[name])));
    return send({version,count:Object.keys(m.files).length});
   }
   if(op==='backup')return send({file:lib.seal(await rpc(op,{sk}),backupKey)});
   if(op==='restore'){await rpc('staff_check',{sk});return send(await rpc(op,{sk,data:lib.open(v.file,backupKey)}))}
   if(!['edit','unbind','review','reset','freeze','unfreeze','revoke'].includes(op))fail('missing',404);
   if(typeof v.id!=='string'||!/^[A-F0-9]{12}$/.test(v.id))fail('input');const arg={sk,id:v.id};
   if(op==='edit')Object.assign(arg,lib.fields(v));
   if(op==='review'){if(!Number.isInteger(v.allowance)||v.allowance<0||v.allowance>99)fail('input');arg.allowance=v.allowance}
   if(op==='unbind'){if(typeof v.device!=='string'||!/^\w{8}(?:-\w{4}){3}-\w{12}$/.test(v.device)||/[^a-f\d-]/i.test(v.device))fail('input');arg.device=v.device}
   return send(await rpc(op,arg));
  }catch(e){
   const known=e instanceof lib.Problem&&Object.hasOwn(messages,e.code);const code=known?e.code:'offline',failure=known?e.status:503;
   if(!known)console.warn('review-lab: dependency failure');
   const sub=route.startsWith('/book/')&&route.endsWith('/index.html')?lib.asset(route.slice(6))?.subject:null;
   if(req.method==='GET'&&sub){
    let title=lib.subjects[sub];
    if(!title){
     try{title=(await extraSubjects())[sub]}catch{return send({error:'offline'},'application/json',503)}
     if(!title)return send({error:'missing'},'application/json',404);
    }
    return html(gate(sub,code,failure,title),failure);
   }
   return send({error:code,message:messages[code]},'application/json; charset=utf-8',failure);
  }
 });
}
if(require.main===module){
 const tcb=require('@cloudbase/node-sdk');const app=tcb.init({env:tcb.SYMBOL_CURRENT_ENV});
 const check=(r,service)=>{if(r.error||!r.data){const code=String(r.error?.code||r.status||'');console.warn(service,/^[\dA-Z_]{1,16}$/.test(code)?code:'failed');fail('offline',503)}return r.data};
 makeServer({origin:process.env.LAB_ORIGIN,key:Buffer.from(process.env.LAB_SEAL||'','hex'),
  catalog:async()=>check(await app.rdb().rpc('review_lab_catalog',{op:'catalog',arg:{}}),'database'),
  db:async(op,arg)=>check(await app.rdb().rpc(routine(op),{op,arg}),'database'),
  load:async name=>{const data=check(await app.storage.from('review-lab-private').download(name.startsWith('books/')?name:manifest.prefix+'/'+name),'storage');return Buffer.isBuffer(data)?data:Buffer.from(await data.arrayBuffer())}
 }).listen(9000,'0.0.0.0');
}
module.exports={makeServer,verifyTicket,routine};
