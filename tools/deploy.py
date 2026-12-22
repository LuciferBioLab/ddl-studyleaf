"""Deploy only the isolated review-lab function; fixtures only, never original books."""
import os, sys, shutil, json, tempfile, hashlib, concurrent.futures, getpass
from database import check, sql
from cloud import ROOT, CONFIG, ENV, tcb, invoke
from vault import master,HOME,load
from settings import PROFILE
import datetime,time
from pathlib import Path
LAB='review-lab'; BUCKET='review-lab-private'; PREFIX='sample-v1'; BASE='/review-lab'
SRC=ROOT/'functions'/LAB
ORIGIN=CONFIG['functions'][0]['envVariables']['LAB_ORIGIN']
FIXTURES=[k+'/'+n for k in ('im','gyn','gyn2') for n in ('index.html','text/1.js','pages/demo.png')]

def inventory():
    return {name:hashlib.sha256((ROOT/'fixtures'/name).read_bytes()).hexdigest() for name in FIXTURES}

def fixtures():
    check()
    if sql("select public from storage.buckets where id='review-lab-private'")!=[{'public':'false'}] or sql("select count(*) as n from pg_policies where schemaname='storage' and tablename='objects'")[0]['n']!='0':
        raise RuntimeError('请先检查存储桶的私有访问策略。')
    installed={i['name'] for i in sql("select name from storage.objects where bucket_id='review-lab-private'")}
    def one(path):
        obj=PREFIX+'/'+path
        if obj not in installed:
            tcb('storage','objects','upload',str(ROOT/'fixtures'/path),obj,'--bucket',BUCKET,'--cache-control','no-store','--content-type','application/octet-stream')
        return path
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        for result in pool.map(one,FIXTURES):print('private:',result)
    print('示例文件上传流程结束；源码清单未修改。')

def key():
    # Never put a server credential in cloudbaserc.json or on the command line.
    value = os.environ.get('LAB_SERVER_KEY', '').strip()
    for name in ('review-lab-server-v2','review-lab-server'):
        if not value and (HOME/(name+'.dpapi')).is_file():
            record=json.loads(load(name))
            if datetime.datetime.fromisoformat(record['expiry']).timestamp() < time.time()+1800:
                raise RuntimeError('服务端凭证即将失效，请先更新')
            value=record['key']
    if not value and sys.stdin.isatty():
        value = getpass.getpass('当前环境的服务端 API Key（不回显）：').strip()
    if not value:
        raise RuntimeError('未提供服务端凭据。请在本人终端运行，或通过安全的环境变量注入。')
    return value

def verify_existing():
    # Read-only preflight, including the exact legacy scope of all and the RLS boundary.
    from publish import check_private
    check_private()
    row=sql("""select not exists(select 1 from rev_lab.cards c where
       (select array_agg(s.subject order by s.subject) from rev_lab.card_subjects s where s.card=c.id) is distinct from
       array(select b from unnest(case when c.subject='all' then array['im','gyn'] else string_to_array(c.subject,'+') end) b order by b)) as exact,
       not has_table_privilege('anon','rev_lab.card_subjects','select') and not has_table_privilege('authenticated','rev_lab.card_subjects','select') as locked,
       has_table_privilege('service_role','rev_lab.card_subjects','select,insert,delete') as authorized,
       (select relrowsecurity from pg_class where oid='rev_lab.card_subjects'::regclass) as rls,
       position('card_subjects' in pg_get_functiondef('public.review_lab_api(text,jsonb)'::regprocedure))>0 as current_api""")[0]
    if len(row)!=5 or set(row.values())!={'true'}:raise RuntimeError('版本或权限不符合预期，停止更新')
    return sql('select subject,version from rev_lab.releases where active order by subject')

def deploy(update=False):
    check()
    if CONFIG['envId']!=ENV or CONFIG['functions'][0]['name']!=LAB or CONFIG['functions'][0]['memorySize']!=1024: raise ValueError('config')
    if json.loads((SRC/'manifest.json').read_text())!={'prefix':PREFIX,'files':inventory()}:raise ValueError('fixture checksum')
    existing=tcb('fn','list')['Functions']; found=any(e.get('FunctionName')==LAB for e in existing)
    if found!=update:raise ValueError('仅首次允许新增；只能定向更新已有的 review-lab。')
    sdk = SRC/'node_modules/@cloudbase/node-sdk'
    if not (sdk/'dist/index.js').is_file() or json.loads((sdk/'package.json').read_bytes())['version'] != json.loads((SRC/'package.json').read_bytes())['dependencies']['@cloudbase/node-sdk']:
        raise ValueError('请先运行 npm ci --prefix functions/review-lab')
    with tempfile.TemporaryDirectory(prefix='review-lab-') as tmp:
        root=Path(tmp);dst=root/'functions'/LAB;dst.mkdir(parents=True)
        for file in ['offline.js','core.js','sessions.js','manage.js','assist.js','assist-ui.js','team.html','assist.html','index.js','package.json','package-lock.json','manifest.json','scf_bootstrap','student.html','admin.html','reader.js','reader.css','ui.css','csv.js']:
            shutil.copyfile(SRC/file,dst/file)
        (dst/'scf_bootstrap').chmod(0o755)
        shutil.copytree(SRC/'node_modules',dst/'node_modules')
        cfg=json.loads(json.dumps(CONFIG))
        if update:
            cfg['functions'][0].pop('envVariables');cfg['functions'][0]['handler']='scf_bootstrap'
        (root/'cloudbaserc.json').write_text(json.dumps(cfg),encoding='utf8')
        if update:
            fallback=PROFILE/('fallback-'+ENV+'.json')
            if fallback.is_file():
                m=json.loads(fallback.read_bytes())
                if m.get('prefix')!=PREFIX or not m.get('files') or any(k not in FIXTURES or not __import__('re').fullmatch('[a-f0-9]{64}',v) for k,v in m['files'].items()):
                    raise ValueError('旧版演示清单格式异常')
                (dst/'manifest.json').write_text(json.dumps({'prefix':PREFIX,'files':m['files']}),encoding='utf8')
            before=verify_existing()
            args=['fn','code','update',LAB,'--dir',str(dst),'--deployMode','cos','-e',ENV,'--json','--yes']
            p=invoke(args,cwd=root,timeout=240)
            if p.returncode or before!=verify_existing():raise RuntimeError('提交后需人工复核。请勿重复发布')
            print('代码更新命令已完成；未修改密钥、路由或数据库。请复核云端版本和入口。')
            return
        env=os.environ.copy();env.update(LAB_SERVER_KEY=key(),LAB_SEAL_KEY=master().hex())
        args=['fn','deploy',LAB,'--httpFn','--install-dependency','false','--runtime','Nodejs24.11','-e',ENV,'--json','--yes']
        p=invoke(args,cwd=root,timeout=240,env=env)
        if p.returncode:
            raise RuntimeError('部署未通过；为保护凭据，不在终端回显 CLI 原始响应。')
        print('Function command completed')

def route():
    check()
    paths=tcb('gateway','route','list');domains=tcb('gateway','domain','list')
    if paths or not any('https://'+d['Domain']==ORIGIN and d['IsDefault'] for d in domains):raise ValueError('网关已有路由或地址改变，暂停以防覆盖。')
    tcb('gateway','route','add','--path',BASE,'--target','function:'+LAB,'--yes'); print(ORIGIN+BASE+'/')
if __name__=='__main__':
    op=sys.argv[1]
    print('目标：',ENV,ORIGIN,LAB,{'update':'只替换现有云函数代码','fixtures':'向新环境私有桶上传示例','create':'创建函数并设置环境变量','route':'添加网关路由'}[op])
    if input('请先备份，输入目标环境 ID 确认：')!=ENV:sys.exit(1)
    {'fixtures':fixtures,'create':deploy,'update':lambda:deploy(True),'route':route}[sys.argv[1]]()
