// Local demo only. No cloud SDK, account, database URL or permanent secret is read.
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {PGlite} = require('@electric-sql/pglite');
const {makeServer} = require('../../backend/functions/review-lab/index');
const lib = require('../../backend/functions/review-lab/core');
const root = path.resolve(__dirname,'../..');
const inventory = require('../../backend/functions/review-lab/manifest.json');
const prefix = '/review-lab/';

async function start(port=4173) {
  if (!Number.isInteger(port) || port<0 || port>65535) throw new Error('Invalid port');
  const pg = new PGlite();
  const key = crypto.randomBytes(32);
  let front;
  try {
    // Only the role names and the storage metadata table are stubbed. Grants use the real SQL.
    await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema storage; create table storage.buckets(
      id text,name text,public boolean,created_at timestamptz,updated_at timestamptz);`);
    for(const file of ['01-init','01b-swaps','02-api','03-slots'])
      await pg.exec(fs.readFileSync(path.join(root,'backend/database',file+'.sql'),'utf8'));
    await pg.exec('set role service_role');
    async function db(op,arg) {
      const {rows} = await pg.query('select public.review_lab_api($1, $2::jsonb) as result',[op,JSON.stringify(arg)]);
      return rows[0].result;
    }
    const load=async name=>{
      if(!Object.hasOwn(inventory.files,name) || !lib.asset(name)) throw Error('Unexpected demo file');
      return fs.promises.readFile(path.join(root,'examples/fixtures',name));
    };
    const ticket=()=>{
      const nonce=crypto.randomBytes(4).toString('hex').toUpperCase();
      const bucket=Math.floor(Date.now()/120000);
      const sig=crypto.createHmac('sha256',key).update(`admin:${bucket}:${nonce}`).digest('hex').slice(0,12).toUpperCase();
      return `${nonce}-${sig}`;
    };
    const sk=lib.random(), grant=await db('login',{approved:'yes',lim:'seed',ticket:lib.random(),sk});
    const {rows,codes}=lib.issue(['im','gyn'].map(subject=>({subject,note:'本机演示'})));
    if(!grant.ok || !(await db('issue',{sk,rows})).ok)throw Error('Demo initialization failed');
    await db('bye',{sk});
    // Never bind the production handler here. Translate strictly checked loopback requests only.
    const internal='https://demo.invalid';
    const app=makeServer({origin:internal,key,db,load,inventory});
    front=http.createServer((req,res)=>{
      const local=`127.0.0.1:${front.address().port}`;
      if(req.headers.host!==local || req.socket.remoteAddress!=='127.0.0.1' ||
         ((req.method==='POST'||req.headers.origin!==undefined) && req.headers.origin!==`http://${local}`)) {
        res.writeHead(403);return res.end();
      }
      if(req.url==='/'||req.url==='/review-lab'){res.writeHead(302,{Location:prefix});return res.end()}
      if(!req.url.startsWith(prefix)){res.writeHead(404);return res.end()}
      delete req.headers['x-real-ip'];delete req.headers['x-forwarded-for'];
      if(req.headers.origin) req.headers.origin=internal;
      // HTTP is allowed ONLY here on the loopback address. Keep HttpOnly, SameSite and scope.
      const set=res.setHeader.bind(res);
      res.setHeader=(name,v)=>set(name,name.toLowerCase()==='set-cookie'?v.replace('; Secure;',';'):v);
      app.emit('request',req,res);
    });
    await new Promise((resolve,reject)=>{front.once('error',reject);front.listen(port,'127.0.0.1',resolve)});
    return {origin:`http://127.0.0.1:${front.address().port}`,ticket,codes,
      async close(){front.closeAllConnections();await new Promise(done=>front.close(done));await pg.close()}};
  } catch(err) {if(front?.listening)front.close();await pg.close();throw err}
}
module.exports={start};
if(require.main===module) start(Number(process.env.REVIEW_GATE_PORT||4173)).then(demo=>{
  const base=demo.origin+prefix;
  console.log('\nReview Gate · 本机演示。仅限此进程，退出后清空模拟数据库。\n');
  for(const {subject,code} of demo.codes) console.log(subject==='im'?'内科示例':'妇产科示例',base+'book/'+subject+'/index.html','\n激活码：',code);
  console.log('\n管理页：',base+'admin','\n管理口令：',demo.ticket(),'\n口令一次有效。按回车重新生成，Ctrl+C 退出。');
  if(process.stdin.isTTY)require('node:readline').createInterface({input:process.stdin}).on('line',()=>console.log('新口令：',demo.ticket())).on('SIGINT',()=>process.emit('SIGINT'));
  let stopping=false;const stop=async()=>{if(stopping)return;stopping=true;await demo.close();process.exit(0)};
  process.once('SIGINT',stop);process.once('SIGTERM',stop);
}).catch(err=>{console.error('无法启动演示：',err.code==='EADDRINUSE'?'端口占用，请修改 REVIEW_GATE_PORT。':err.message);process.exitCode=1});
