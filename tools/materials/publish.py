"""Immutable private objects + one transactional per-course version pointer. No deploy or card writes."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import os,datetime,subprocess,base64,re,httpx,time,json
from tools.materials.course import sha,encode,read_input,prepare,require,check_path,KEYS
from deploy.cloudbase.deploy import ORIGIN,ENV,BASE,BUCKET,ROOT,key,check,sql
from tools.materials.materials import release
from tools.shared.vault import ticket

VAULT=ROOT/'.private'/'versions'/ENV
REPORTS=ROOT/'.private'/'reports'
STORE=f'https://{ENV}.api.tcloudbasegateway.com/v1/storages/object/{BUCKET}/books/'
def digest(v):
    require(isinstance(v,str) and re.fullmatch('[0-9a-f]{64}',v),'版本号无效');return v

def browser_env():
    return os.environ.copy()

def test_local(sub,files):
    entries={sub+'/'+k:b for k,b in files.items()}
    env=browser_env();env['CANDIDATE']='1'
    with subprocess.Popen(['node','tests/browser/whole.cjs'],cwd=ROOT,env=env,stdin=subprocess.PIPE) as proc:
        proc.stdin.write(encode(release(entries))+b'\n')
        for k,b in entries.items():proc.stdin.write(k.encode()+b' '+base64.b64encode(b)+b'\n')
        proc.stdin.close();require(proc.wait(timeout=120)==0,'匿名、跨科或浏览器自测失败，已停止。')

def check_private():
    r=sql("""select (not b.public and not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects')
        and (select relrowsecurity from pg_class where oid='storage.objects'::regclass)) as private
        from storage.buckets b where id='review-lab-private'""")
    require(r==[{'private':'true'}],'私有存储权限未通过，请先检查。')

def history(sub):
    require(sub in KEYS,'科目无效')
    return sql(f"select version,active,published from rev_lab.releases where subject='{sub}' and available order by published desc")

def active(rows):return next((digest(r['version']) for r in rows if r['active']=='true'),'')

def switch(sub,old,new,disable=False):
    require(sub in KEYS and new!=old,'未变化或科目不符')
    if old:digest(old)
    if new:digest(new)
    # Two publishers cannot overwrite one another or roll back a third party's release.
    q=f"""begin;select pg_advisory_xact_lock(hashtext('rev_lab:{sub}'));
    do $cas$ begin
      if coalesce((select version from rev_lab.releases where subject='{sub}' and active),'')<>'{old}' then
        raise exception 'version conflict'; end if;
      update rev_lab.releases set active=false,available={'false' if disable else 'true'} where subject='{sub}' and active;
    end; $cas$;"""
    if new:q+=f"""insert into rev_lab.releases(subject,version,active) values('{sub}','{new}',true)
        on conflict(subject,version) do update set active=true,available=true,published=now();"""
    sql(q+'commit;')

class Library:
    def __init__(self,sub,*,initialize_im_test=False):
        require(sub in KEYS,'科目无效');self.sub=sub
        check();check_private();REPORTS.mkdir(parents=True,exist_ok=True);self.rows=history(sub);self.old=active(self.rows)
        if initialize_im_test:
            require(sub=='im' and not self.rows and BASE=='/review-lab' and BUCKET=='review-lab-private',
                    '仅允许在空的内科私有测试库首次导入。')
        else:
            require(sub=='gyn' or self.old,'请先完成内科私有测试库首次导入。')
        self.path=VAULT/sub;self.path.mkdir(parents=True,exist_ok=True)
        self.client=httpx.Client(base_url=STORE+sub+'/',headers={'Authorization':'Bearer '+key()},timeout=25,follow_redirects=False)
        self.anonymous=httpx.Client(base_url=STORE+sub+'/',timeout=15,follow_redirects=False)
    def close(self):self.client.close();self.anonymous.close()
    def remote(self,name,upload=None):
        target=digest(name.split('/')[-1]);require(name in ('objects/'+target,'manifests/'+target),'私有路径错误')
        for turn in range(3):
            try:
                if upload is not None:
                    require(sha(upload)==target,'上传前摘要错误')
                    r=self.client.post(name,content=upload,headers={'Content-Type':'application/octet-stream','Cache-Control':'no-store','x-upsert':'false'})
                    if r.status_code not in [200,201,409]:r.raise_for_status()
                r=self.client.get(name);r.raise_for_status();require(sha(r.content)==target,'云文件摘要校验失败');return r.content
            except httpx.HTTPError:
                if turn==2:raise RuntimeError('云存储读写失败：'+name[:21]) from None
                time.sleep(turn+0.5)
    def manifest(self,v):
        digest(v);p=self.path/(v+'.json')
        raw=p.read_bytes() if p.exists() else self.remote('manifests/'+v)
        require(sha(raw)==v,'本机版本摘要异常');m=json.loads(raw);require(m['subject']==self.sub,'清单科目异常')
        if not p.exists():p.write_bytes(raw)
        return m
    def snapshot(self,v):
        if not v:return {},{}
        m=self.manifest(v);p=self.path/(v+'.zip')
        if not p.is_file():
            def get(k):check_path(k);return k,self.remote('objects/'+digest(m['files'][k]))
            with ThreadPoolExecutor(4) as pool:self.backup(dict(pool.map(get,m['files'])),m)
        files=read_input(p);require({k:sha(b) for k,b in files.items()}==m['files'],'本机版本备份损坏，请先修复。');return files,m
    def backup(self,files,m):
        v=sha(encode(m));target=self.path/(v+'.zip');temp=target.with_suffix('.partial-'+os.urandom(4).hex())
        if not target.exists():
            with ZipFile(temp,'x',compression=ZIP_DEFLATED,compresslevel=1) as z:
                for k,b in files.items():check_path(k);z.writestr(k,b)
            with ZipFile(temp) as z:require(z.testzip() is None and {k:sha(z.read(k)) for k in z.namelist()}==m['files'],'备份损坏')
            temp.replace(target)
        p=self.path/(v+'.json');p.write_bytes(encode(m));return v
    def stage(self,files,m,oldm):
        v=self.backup(files,m);self.snapshot(v)
        existing=set(oldm.get('files',{}).values());todo={m['files'][k]:b for k,b in files.items() if m['files'][k] not in existing}
        def send(h):self.remote('objects/'+h,todo[h]);return h
        with ThreadPoolExecutor(4) as pool:
            for i,_ in enumerate(pool.map(send,todo),1):
                if i%100==0:print('已上传并回读校验',i,'/',len(todo),flush=True)
        self.remote('manifests/'+v,encode(m));return v,len(todo)
    def permissions(self,m,v):
        check_private()
        required=['index.html',*(next(k for k in m['files'] if k.startswith(prefix)) for prefix in ['text/','pages/'])]
        for name in ['manifests/'+v,*['objects/'+m['files'][k] for k in required]]:
            r=self.anonymous.get(name);require(r.status_code in (401,403,404),'云文件匿名检查失败')
        with httpx.Client(base_url=ORIGIN+BASE+'/book/'+self.sub+'/',timeout=15) as c:
            for k in required:
                r=c.get(k);require(r.status_code==401 and b'id="data"' not in r.content and 'no-store' in r.headers.get('cache-control',''),'未授权响应错误')
            require(c.get('read.html').status_code==404,'静态版未隔离')
    def probe(self,v,count):
        with httpx.Client(base_url=ORIGIN+BASE+'/api/admin/',headers={'Origin':ORIGIN},timeout=15) as c:
            c.post('login',json={'ticket':ticket()}).raise_for_status()
            try:
                r=c.post('probe',json={'subject':self.sub})
                require(r.status_code==200 and r.json()=={'version':v,'count':count},'云端版本读取失败')
            finally:c.post('bye',json={})
    def publish(self,source=None,rollback=None,confirm=lambda text:True,after=None):
        current,prev=self.snapshot(self.old)
        if rollback:
            require(rollback in {r['version'] for r in self.rows} and rollback!=self.old,'回滚版本不可用')
            files,m=self.snapshot(rollback);v=rollback
            require(prepare(self.sub,files,m)[1]==m,'历史备份核对失败')
        else:
            # Include retired IDs across branch changes and rollbacks, not just the last active manifest.
            seen=set()
            for r in self.rows:
                h=self.manifest(r['version']);seen.update(h['questions']);seen.update(h['retired'])
            prev={**prev,'retired':sorted(seen-set(prev.get('questions',{})))}
            files,m=prepare(self.sub,read_input(source,current or None),prev);v=sha(encode(m))
        old=prev.get('files',{});n=sum(old.get(k)!=h for k,h in m['files'].items());oldq=prev.get('questions',{});q=m['questions']
        if self.old==v:print('文件无变化，无需发布。');return v
        if not confirm(f"{'回滚' if rollback else '发布'}至 {v[:12]}\n{len(files)} 个私有文件，新增或修改 {n} 个，移除 {len(old.keys()-files.keys())} 个\n共 {len(q)} 题，新增 {len(q.keys()-oldq.keys())} 题，删除 {len(oldq.keys()-q.keys())} 题。\n确认开始自测并切换？"):return None
        test_local(self.sub,files);uploaded=0
        if not rollback:v,uploaded=self.stage(files,m,prev)
        self.permissions(m,v);check()
        report=dict(at=datetime.datetime.now().astimezone().isoformat(),subject=self.sub,version=v,previous=self.old,questions=len(q),uploaded=uploaded,files=len(files),rollback=bool(rollback),localTests=True,anonymousDenied=True)
        try:
            switch(self.sub,self.old,v)
            self.probe(v,len(files));self.permissions(m,v)
            if after:after()
            report['passed']=True
        except BaseException:
            report['passed']=False
            if active(history(self.sub))==v:
                switch(self.sub,v,self.old,disable=not any(r['version']==v for r in self.rows));require(active(history(self.sub))==self.old,'回滚状态须人工核对');report['restored']=True
                if self.old:self.probe(self.old,len(current))
            raise
        finally:
            stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
            (REPORTS/f'资料切换-{self.sub}-{stamp}.json').write_text(json.dumps(report,indent=2),encoding='utf8')
        print('完成',v[:12],len(files),'文件，上传',uploaded,flush=True);return v
