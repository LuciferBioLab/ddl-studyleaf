"""Deploy only the isolated review-lab function; fixtures only, never original books."""
import os,sys,shutil,json,secrets,tempfile,time,hashlib,datetime,concurrent.futures
from deploy.cloudbase.database import check,sql,sync
from tools.shared.cloud import ROOT,ENV,ORIGIN,tcb,invoke
from tools.shared.vault import master,load,save,HOME
from pathlib import Path
LAB='review-lab'; BUCKET='review-lab-private'; PREFIX='sample-v1'; BASE='/review-lab'
SDK=ROOT/'.private'/'sdk'
SRC=ROOT/'backend/functions'/LAB
CONFIG=json.loads((ROOT/'deploy/cloudbase/cloudbaserc.example.json').read_text('utf8'))
CONFIG['envId']=ENV
CONFIG['functions'][0]['envVariables']['LAB_ORIGIN']=ORIGIN
FIXTURES=[k+'/'+n for k in ('im','gyn') for n in ('index.html','text/1.js','pages/demo.png')]

def inventory():
    return {name:hashlib.sha256((ROOT/'examples/fixtures'/name).read_bytes()).hexdigest() for name in FIXTURES}

def fixtures():
    check()
    if sql("select public from storage.buckets where id='review-lab-private'")!=[{'public':'false'}] or sql("select count(*) as n from pg_policies where schemaname='storage' and tablename='objects'")[0]['n']!='0':
        raise RuntimeError('请先检查存储桶的私有访问策略。')
    installed={i['name'] for i in sql("select name from storage.objects where bucket_id='review-lab-private'")}
    def one(path):
        obj=PREFIX+'/'+path
        if obj not in installed:
            tcb('storage','objects','upload',str(ROOT/'examples/fixtures'/path),obj,'--bucket',BUCKET,'--cache-control','no-store','--content-type','application/octet-stream')
        return path
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        for result in pool.map(one,FIXTURES):print('private:',result)
    (SRC/'manifest.json').write_text(json.dumps({'prefix':PREFIX,'files':inventory()},indent=2),encoding='utf8')

def key():
    name='review-lab-server-v2' if (HOME/'review-lab-server-v2.dpapi').exists() else 'review-lab-server'
    data=json.loads(load(name))
    if datetime.datetime.fromisoformat(data['expiry']).timestamp()<time.time()+1800:
        raise RuntimeError('服务端凭证即将失效，请先轮换，不能继续发布。')
    return data['key']

def rotate_test_key():
    check()
    name='review-lab-server-v2'
    if (HOME/(name+'.dpapi')).exists():raise RuntimeError('已完成此轮换，不重复创建。')
    created=tcb('env','apikey','create','review-lab-reader-v2','--type','api_key','--expire',str(90*86400))
    data=dict(key=created['ApiKey'],expiry=created['ExpireAt'],keyId=created['KeyId'])
    save(name,json.dumps(data).encode());print('新测试凭证到期：',data['expiry'])

def deploy(update=False):
    check()
    if CONFIG['envId']!=ENV or CONFIG['functions'][0]['name']!=LAB or CONFIG['functions'][0]['memorySize']!=1024: raise ValueError('config')
    if json.loads((SRC/'manifest.json').read_text())!={'prefix':PREFIX,'files':inventory()}:raise ValueError('fixture checksum')
    existing=tcb('fn','list')['Functions']; found=any(e.get('FunctionName')==LAB for e in existing)
    if found!=update:raise ValueError('仅首次允许新增；只能定向更新已有的 review-lab。')
    if not (SDK/'node_modules/@cloudbase/node-sdk/dist/index.js').is_file():raise ValueError('请根据项目锁文件在指定工具目录安装依赖')
    if (SDK/'package-lock.json').read_bytes()!=(SRC/'package-lock.json').read_bytes():raise ValueError('模块清单不匹配')
    with tempfile.TemporaryDirectory(prefix='review-lab-') as tmp:
        root=Path(tmp);dst=root/'functions'/LAB;dst.mkdir(parents=True)
        for file in ['core.js','sessions.js','index.js','package.json','package-lock.json','manifest.json','scf_bootstrap','student.html','admin.html','reader.js','reader.css','ui.css','csv.js']:
            shutil.copyfile(SRC/file,dst/file)
        (dst/'scf_bootstrap').chmod(0o755)
        shutil.copytree(SDK/'node_modules',dst/'node_modules')
        (root/'cloudbaserc.json').write_text(json.dumps(CONFIG),encoding='utf8')
        env=os.environ.copy();env.update(LAB_SERVER_KEY=key(),LAB_SEAL_KEY=master().hex())
        args=['fn','deploy',LAB,'--httpFn','--install-dependency','false','--runtime','Nodejs24.11','-e',ENV,'--json','--yes']
        if update:args+=['--force']
        p=invoke(args,cwd=root,timeout=240,env=env)
        if p.returncode:
            raise RuntimeError('部署未通过。请在自己的控制台查看状态，勿粘贴含密钥的日志。')
        print('Function command completed')

def route():
    check()
    paths=tcb('gateway','route','list');domains=tcb('gateway','domain','list')
    if paths or not any('https://'+d['Domain']==ORIGIN and d['IsDefault'] for d in domains):raise ValueError('网关已有路由或地址改变，暂停以防覆盖。')
    tcb('gateway','route','add','--path',BASE,'--target','function:'+LAB,'--yes'); print(ORIGIN+BASE+'/')
if __name__=='__main__':
    {'rotate-test-key':rotate_test_key,'fixtures':fixtures,'create':deploy,'update':lambda:deploy(True),'route':route}[sys.argv[1]]()
