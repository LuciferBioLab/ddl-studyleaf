'use strict';
// Local-only: use a fresh in-memory database and key on each run. No cloud login.
const { PGlite } = require('@electric-sql/pglite');
const { randomBytes, createHmac } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { once } = require('node:events');
const { makeServer, routine } = require('../functions/review-lab/index');
const manifest = require('../functions/review-lab/manifest.json');
const migrations = [
  '01-init', '01b-swaps', '02-api', '03-slots', '04-admin',
  '05-assist', '06-gyn2', '07-catalog', '08-subjects'
];

async function startDemo(lessons=[]) {
  const objects=new Map();
  async function install({code,name,html}) {
    if(!/^d[a-f0-9]{12}$/.test(code)||!/^[一-鿿A-Za-z][一-鿿A-Za-z0-9]{0,20}$/.test(name))throw Error('无效科目');
    const {hash}=require('../functions/review-lab/core');
    const bytes=Buffer.from(html),digest=hash(bytes);
    const index=Buffer.from(JSON.stringify({subject:code,format:'offline-v1',files:{'index.html':digest}}));
    const version=hash(index);
    objects.set(`books/${code}/objects/${digest}`,bytes);objects.set(`books/${code}/manifests/${version}`,index);
    await pg.transaction(async tx=>{
      await tx.query('set local role none');
      await tx.query('insert into rev_lab.subject_catalog(code,name) values ($1,$2) on conflict(code) do nothing',[code,name]);
      await tx.query('update rev_lab.releases set active=false where subject=$1',[code]);
      await tx.query('insert into rev_lab.releases(subject,version,active) values ($1,$2,true) on conflict(subject,version) do update set active=true',[code,version]);
    });
    return version;
  }
  const pg = new PGlite();
  const key = randomBytes(32);
  function ticket() {
    const nonce = randomBytes(4).toString('hex').toUpperCase();
    const bucket = Math.floor(Date.now() / 120000);
    const proof = createHmac('sha256', key).update(`admin:${bucket}:${nonce}`)
      .digest('hex').slice(0, 12).toUpperCase();
    return `${nonce}-${proof}`;
  }
  // SQL function names are selected by the server's own router, never by clients.
  async function rpc(name, op, arg) {
    const result = await pg.query(`select public.${name}($1, $2::jsonb) as data`,
      [op, JSON.stringify(arg)]);
    return result.rows[0].data;
  }
  const server = makeServer({
    key, localDemo: true,
    catalog: () => rpc('review_lab_catalog', 'catalog', {}),
    db: (op, arg) => rpc(routine(op), op, arg),
    load: async name => {
      if(objects.has(name))return objects.get(name);
      if (!Object.hasOwn(manifest.files, name)) throw Error('Not a fixture');
      return readFile(join(__dirname, '../fixtures', name));
    }
  });
  async function close() {
    if (server.listening) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await pg.close();
  }
  try {
    // Stand in for the empty CloudBase roles and bucket metadata, not the authorization logic.
    await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema storage; create table storage.buckets(
        id text, name text, public boolean, created_at timestamptz, updated_at timestamptz);`);
    for (const name of migrations) {
      await pg.exec(await readFile(join(__dirname, '../db', name + '.sql'), 'utf8'));
    }
    await pg.exec('set role service_role');
    for(const lesson of lessons)await install(lesson);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}/review-lab/`;
    return { base, ticket, close, install };
  } catch (err) {
    await close();
    throw err;
  }
}

if (require.main === module) {
  const fs=require('node:fs'), dir=process.argv[2];
  const lessons=dir?fs.readdirSync(dir).filter(f=>/^d[a-f0-9]{12}\.json$/.test(f)).map(f=>{
    const {code,name}=JSON.parse(fs.readFileSync(join(dir,f)));
    if(f!==code+'.json')throw Error('清单不一致');
    return {code,name,html:fs.readFileSync(join(dir,code+'.html'),'utf8')};
  }):[];
  lessons.unshift({code:'d000000000001',name:'统计自习室',html:fs.readFileSync(join(__dirname,'../apps/study/index.html'),'utf8')});
  startDemo(lessons).then(demo => {
    console.log('本机演示 · 仅使用虚构信息，停止后数据和密钥会丢弃。');
    console.log('管理后台：' + demo.base + 'admin');
    console.log('学生入口：' + demo.base);
    console.log('协管工作台：' + demo.base + 'assist');
    const printTicket = () => console.log('本次演示的一次性管理口令：' + demo.ticket());
    printTicket();
    console.log('在本终端按回车获取新口令，按 Ctrl+C 停止。');
    const input = require('node:readline').createInterface({input: process.stdin});
    input.on('line', printTicket);
    const stop = async () => { input.close(); await demo.close(); };
    input.once('SIGINT', stop);
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  }).catch(err => { console.error('启动失败：', err.message); process.exitCode = 1; });
}
module.exports = { startDemo };
