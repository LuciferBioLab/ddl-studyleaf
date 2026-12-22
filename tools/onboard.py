"""Local, owner-confirmed enrollment. Only the empty gate ZIP goes to Drop."""
import json,re,shutil,time,subprocess,datetime
from dataclasses import asdict
from pathlib import Path
from settings import PROFILE
from zipfile import ZipFile,ZIP_DEFLATED,BadZipFile
import httpx
import drop,publish
from course import sha,encode,KEYS,require,prepare,read_input
from entries import entry,book_url
from source_check import ROOT,inspect_book
from subjects import Subject,SUBJECTS,BLOCKED,REGISTRY,drop_url,catalog,code_for

WORK=PROFILE/'connections'
# There are no trusted private course scripts in the public distribution.
APPROVALS=PROFILE/'approved-templates.json'
SCRIPTS=json.loads(APPROVALS.read_bytes()) if APPROVALS.is_file() else {}
if not isinstance(SCRIPTS,dict) or not all(re.fullmatch('[0-9a-f]{64}',k) and v in ('gyn','im') for k,v in SCRIPTS.items()):
    raise ValueError('请按部署文档核对本机已审核模板清单。')

def target(url,name):
    url=drop_url(url)
    require(url.rsplit('/',1)[1] not in BLOCKED,'这是已有或暂停的入口，不能覆盖。')
    require(re.fullmatch(r'[一-鿿A-Za-z][一-鿿A-Za-z0-9]{0,20}',name) and name not in ('全部科目','原双科','all','admin','api'),'科目名请用中文或字母开头，只含中文、字母或数字，最多 21 字。')
    for p in SUBJECTS.values():
        if url==p.drop:
            require(p.name==name and p.dynamic,'此链接已登记，不能改作其他科目。')
            return p.code
        require(name!=p.name,'已有同名科目，请换一个名称。')
    code=code_for(url);require(code not in SUBJECTS,'科目标识冲突，已停止。');return code


def profile(url,name,home):
    url=drop_url(url);code=target(url,name)
    text=home.decode('utf-8-sig');script=text.partition('<script>')[2].partition('</script>')[0].replace('\r\n','\n')
    layout=SCRIPTS.get(sha(script.encode()))
    require(layout and len(re.findall(r'<script\b',text,re.I))==2,'不是已核验的刷题模板，不能自动接入。未修改原站。')
    candidate=Subject(code,name,url,code+'.progress.v1',layout,'review-'+code if layout=='im' else '',SUBJECTS[layout].storage)
    if code in SUBJECTS:require(SUBJECTS[code]==candidate,'本机已登记的资料模板不同，已停止。')
    else:catalog([*SUBJECTS.values(),candidate])
    return candidate


def detail(url,rid=None):
    args=['node',str(ROOT/'tools/owned-drop.cjs'),drop_url(url)]
    if rid:args.append(rid)
    p=subprocess.run(args,capture_output=True,timeout=100)
    require(p.returncode==0,'未在当前花生壳账号下找到该链接。请确认是本人账号和原链接。')
    data=json.loads(p.stdout);current=data.get('resourceId','')
    require(re.fullmatch('[A-Za-z0-9_.-]{1,128}',current) and (not rid or current==rid) and data.get('status')=='active' and drop_url(data['publicUrl'])==url,'资源不匹配、暂停或不可用，不会重新上传。')
    return data


def home_bytes(url,limit=8):
    with httpx.stream('GET',drop_url(url)+'/',headers={'Cache-Control':'no-cache'},timeout=18,follow_redirects=False) as r:
        require(r.status_code==200,'链接受限、暂停、重定向或不可用，不会上传。')
        b=bytearray()
        for chunk in r.iter_bytes(65536):
            b.extend(chunk);require(len(b)<=limit*1024**2,'首页超出自动接入范围。')
        return bytes(b)


def matches(path,home):
    try:
        if path.is_symlink() or not path.is_file() or path.stat().st_size>300*1024**2:return False
        with ZipFile(path) as z:return z.getinfo('index.html').file_size==len(home) and z.read('index.html')==home
    except (OSError,KeyError,BadZipFile,RuntimeError,ValueError):return False


def locate(home,filename,root=PROFILE/'courses'):
    if not root.is_dir() or root.is_symlink() or root.is_junction():return None
    # Never follow a remote file name as a path or scan the user's whole drive.
    dirs=[root]+[d for d in root.iterdir() if d.is_dir() and not d.name.startswith('.') and d!=ROOT and not d.is_symlink() and not d.is_junction()]
    candidates=[p for d in dirs for p in d.glob('*.zip') if p.name==filename or 'drop' in p.name.lower()]
    candidates.sort(key=lambda p:p.name!=filename)
    hits=[p for p in candidates if matches(p,home)]
    if len(hits)==1:return hits[0]
    if hits and len({sha(p.read_bytes()) for p in hits})==1:return hits[0]
    return None


def update_drop(rid,package):
    # A timeout can mean the remote write succeeded. Re-read; never automatically upload twice.
    try:
        return subprocess.run(['node',str(drop.CLI),'file-hosting','update',str(package),'--entry-file','index.html','--resource-id',rid,'--yes','--format','json'],capture_output=True,timeout=90).returncode
    except subprocess.TimeoutExpired:return -1


def replace_entry(p,rid,original,package):
    require(target(p.drop,p.name)==p.code and SUBJECTS.get(p.code)==p,'接入配置不符。')
    detail(p.drop,rid)
    require(home_bytes(p.drop)==original,'原链接内容已改变，已停止，未重传。')
    with ZipFile(package) as z:
        require(z.namelist()==['index.html'] and z.read('index.html')==entry(p.code),'入口包内容异常。')
    marker=package.parent/'submitted.json'
    require(not marker.exists(),'已有上传记录，未重复覆盖。请刷新原链接核对状态。')
    with marker.open('xb') as f:f.write(encode(dict(at=now(),resource=sha(rid.encode()),package=sha(package.read_bytes()))))
    result=update_drop(rid,package);time.sleep(1)
    detail(p.drop,rid)
    require(home_bytes(p.drop)==entry(p.code),'花生壳提交结果待核对。请稍后重新检查，不要重传原题库。')
    return result


def now():return datetime.datetime.now().astimezone().isoformat(timespec='seconds')


def run(url,name,*,progress,select_zip,confirm):
    url=drop_url(url.strip());name=name.strip();code=target(url,name);folder=WORK/code
    provisional=code not in SUBJECTS
    try:
        return _connect(url,name,code,folder,progress,select_zip,confirm)
    finally:
        # A cancelled preview must not reserve a course name or URL in the open window.
        if provisional and not (REGISTRY/(code+'.json')).exists():
            SUBJECTS.pop(code,None);KEYS.pop(code,None)


def _connect(url,name,code,folder,progress,select_zip,confirm):
    require(SCRIPTS,'请先按部署文档配置已审核的模板清单。')
    progress('正在核对花生壳账号和原链接…')
    require(drop.logged_in(),'请先登录花生壳。')
    info=detail(url);rid=info['resourceId'];home=home_bytes(url)
    resumed=code in SUBJECTS and home==entry(code)
    backup=folder/'source.zip';package=folder/(url.rsplit('/',1)[1]+'-entry.zip')
    if resumed:
        require(backup.is_file(),'此链接已是激活入口，无需再接入。')
        with ZipFile(backup) as z:home=z.read('index.html')
    p=profile(url,name,home)
    progress('正在匹配本机 ZIP 和线上首页…')
    src=backup if backup.is_file() else locate(home,info.get('fileName',''))
    if not src:
        file=select_zip();require(file,'未选择对应的原始 ZIP，未作更改。');src=Path(file)
    require(matches(src,home),'ZIP 首页与原链接不匹配，未上传。')
    if code not in SUBJECTS:SUBJECTS[code]=p;KEYS[code]=p.storage
    inv=inspect_book(src,code)
    if not resumed:
        require(not (folder/'submitted.json').exists(),'上次提交待核对，未重复覆盖。请先用浏览器刷新原链接。')
        if not confirm(f'科目：{name}　共 {inv["questions"]:,} 题\n原链接：{url}\n资料：{src.name}\n\n确认后会备份原包、检查私有题库，并将这个链接替换为激活入口。旧码不会自动开通，不自动发码。'):return None
    folder.mkdir(exist_ok=True,parents=True)
    if not backup.exists():
        with backup.open('xb') as f,src.open('rb') as source:shutil.copyfileobj(source,f)
    require(sha(backup.read_bytes())==inv['sha256'],'备份核对失败。')
    contents=entry(code)
    require(re.findall(rb'<a [^>]*href="([^"]+)"',contents)==[book_url(code).encode()] and not re.search(rb'id="data"|text/|pages/|read\.html|/api/|<form|<iframe|location\.',contents),'入口包含非预期内容。')
    if not package.exists():
        with ZipFile(package,'x',ZIP_DEFLATED) as z:z.writestr('index.html',contents)
    progress('正在核对云端额度、科目和访问权限…')
    current=publish.active(publish.history(code))
    require(p.dynamic,'只允许为新登记的自有科目接入入口。')
    lib=publish.Library(code,first_registration=not current,progress=progress)
    try:
        require(lib.old==current,'科目版本已变，请重新核对。')
        if current:
            progress('已有私有版本，正在核验，无需重新上传…')
            expected=sha(encode(prepare(code,read_input(backup))[1]))
            require(current==expected,'已有其他版本，不能用接入工具覆盖。请使用「更新复习资料」。')
            m=lib.manifest(current);lib.probe(current,len(m['files']));lib.permissions(m,current);v=current
        else:
            v=lib.publish(source=backup,confirm=confirm)
            if not v:return None
        if p.dynamic:
            REGISTRY.mkdir(parents=True,exist_ok=True);record=REGISTRY/(code+'.json')
            if not record.exists():
                with record.open('xb') as f:f.write(encode(asdict(p)))
            require(json.loads(record.read_bytes())==asdict(p),'登记记录冲突。')
        progress('正在确认激活页，原链接核对无误后才会切换…')
        gate=httpx.get(book_url(code),timeout=18,follow_redirects=False)
        require(gate.status_code==401 and f'data-subject="{code}"' in gate.text and f'>{name}</p>' in gate.text and 'id="data"' not in gate.text,'激活页未就绪，未更新花生壳。')
        require(publish.active(publish.history(code))==v,'私有版本已改变，已停止。')
        if not resumed:replace_entry(p,rid,home,package)
        progress('正在确认原链接和旧公开文件…')
        with ZipFile(backup) as z:samples=['read.html',*[next(k for k in z.namelist() if k.startswith(pref) and not k.endswith('/')) for pref in ['text/','pages/']]]
        checks={}
        for path in samples:
            with httpx.stream('GET',url+'/'+path,timeout=16,follow_redirects=False) as r:checks[path]=r.status_code
        ok=all(vv in (401,403,404) for vv in checks.values())
        report=dict(at=now(),url=url,subject=code,name=name,resource=sha(rid.encode()),version=v,questions=inv['questions'],original=inv['sha256'],entry=sha(contents),activation=401,samples=checks,passed=ok)
        (publish.REPORTS/f'原链接接入-{code}.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
        require(ok,'入口已切换，但旧公开路径抽检未通过。请先暂停分享并核对。')
        return f'{name} 已接入，共 {inv["questions"]:,} 题。\n{url}\n\n重新打开管理后台，在「批量生成激活码」选择「{name}」。'
    finally:lib.close()
