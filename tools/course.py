"""The existing split books, validated without running their code or unpacking a ZIP."""
import io, re, json, html, hashlib
from pathlib import Path
from zipfile import ZipFile
from PIL import Image
from source_check import check_path, strict_json, unit_args
from materials import adapt_html
from subjects import SUBJECTS

KEYS={code:profile.storage for code,profile in SUBJECTS.items()}
def sha(b):return hashlib.sha256(b).hexdigest()
def encode(x):return json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
def require(ok,msg):
    if not ok:raise ValueError(msg)

def read_input(path,base=None):
    path=Path(path).resolve();out={};total=0
    def add(name,size,load):
        nonlocal total
        check_path(name);total+=size
        require(size>0 and len(out)<3000 and total<=300*1024**2 and name not in out,'资料包过大、空文件或重名')
        if name!='read.html':out[name]=load()
    if path.is_dir():
        for f in path.rglob('*'):
            require(not f.is_symlink() and not f.is_junction() and path in f.resolve().parents,'不支持目录链接')
            if f.is_file():add(f.relative_to(path).as_posix(),f.stat().st_size,f.read_bytes)
    elif path.suffix.lower()=='.zip':
        with ZipFile(path) as z:
            require(len(z.infolist())<=3002,'压缩包文件过多')
            for f in z.infolist():
                if f.is_dir() and f.filename in ['pages/','text/']:continue
                add(f.filename,f.file_size,lambda:z.read(f))
    elif path.suffix.lower()=='.html':
        require(base is not None,'单个 HTML 需已有同科配套资料，首次请选完整目录或 ZIP。')
        out={k:v for k,v in base.items() if k!='index.html'};add('index.html',path.stat().st_size,path.read_bytes)
    else:raise ValueError('请选择原格式 HTML、目录或 ZIP。')
    require('index.html' in out,'资料根目录中未找到 index.html');return out

def check_ids(now,old):
    prior=old.get('questions',{});retired=set(old.get('retired',[]))
    require(not retired.intersection(now),'已删除的题号不可再次使用，请为新题分配新 ID。')
    prior_values=set(prior.values());remaining={v for k,v in prior.items() if now.get(k)==v}
    for k,v in now.items():
        if prior.get(k)!=v and v in prior_values and v not in remaining:
            raise ValueError('检测到原题疑似改号：'+k+'。请保留题目原 ID，只改显示顺序。')
    return sorted(retired.union(prior.keys()-now.keys()))

# The app's clean() intentionally filters unknown IDs. Preserve them on disk and in exports,
# but don't include them in today's counts. An older open tab must not erase newer IDs either.
PROGRESS='''function rlProgress(value){
 const old=JSON.parse(localStorage.getItem(KEY)||'{}')||{},out={...value};
 for(const field of FIELDS){
  out[field]={...value[field]};
  for(const [k,v] of Object.entries(old[field]||{}))if(/^(Q)?[0-9]+$/.test(k)&&!Object.prototype.hasOwnProperty.call(Q,k))out[field][k]=v;
 }
 return out;
}
'''
def adapt_progress(raw,sub):
    text=adapt_html(raw).decode();profile=SUBJECTS[sub];gyn=profile.layout=='gyn'
    if gyn and not profile.dynamic:
        # Both source editions used the same storage key. Reject cross-edition updates
        # before adapting the declared key, including HTML-only replacements.
        second=bool(re.search(r'<title>[^<]*二次答疑修订版</title>',text))
        require(second==(sub=='gyn2'),'资料版本与所选科目不符，请区分妇产科学和妇科2。')
    if profile.original_storage:
        before,tag,tail=text.partition('<script>');source,end,after=tail.partition('</script>')
        if 'function rlProgress(value)' not in source:
            var='store' if gyn else 'storeKey'
            declaration=f"const {var}='{profile.source_key}',"
            require(source.count(declaration)==1,'原版学习记录键不符。')
            source=source.replace(declaration,f"const {var}='{profile.storage}',",1)
            if not gyn:source=source.replace("'im-final-ipad'",repr(profile.envelope))
        require(profile.source_key not in source,'学习记录仍引用旧版，已停止更新。')
        if profile.dynamic:
            before=re.sub(r'<title>[^<]*</title>',f'<title>{profile.name} · 期末复习</title>',before,count=1)
            source=source.replace('内科学复习进度-',profile.name+'复习进度-')
        else:before=before.replace('妇产科期末答疑',profile.name)
        source=source.replace('妇产科复习进度.json',profile.name+'复习进度.json')
        text=before+tag+source+end+after
    key,state,fields=('store','mem',['q']) if gyn else ('storeKey','S',['ans','hist','fav','master','later'])
    helper=PROGRESS.replace('KEY',key).replace('FIELDS',json.dumps(fields))
    # Inspect the app's script, not the title, question JSON or an obsolete comment in the page.
    script=text.partition('<script>')[2].partition('</script>')[0].replace('\r\n','\n')
    assignment=rf'''(?m)^\s*const\s+{key}\s*=\s*(['"]){re.escape(profile.storage)}\1\s*[,;]'''
    require(len(re.findall(assignment,script))==1 and f'localStorage.getItem({key})' in script,
            '学习记录键或读取方式变了。为保护原进度，已停止更新。')
    require(not re.search(r'\blocalStorage\s*(?:\.\s*(?:clear|removeItem)\b|\[)',script)
            and 'rl-browser-v1' not in script and len(re.findall(r'\blocalStorage\s*\.\s*setItem\b',script))==2,
            '检测到可能清除或覆盖浏览器学习记录的代码，已停止更新。')
    if not gyn:
        require(f"course:'{profile.envelope}',data:" in script and f"x.course!=='{profile.envelope}'" in script,
                '学习记录导出或恢复标识有变化，已停止更新。')
    if 'function rlProgress(value)' in script:
        require(helper in script and script.count(f'localStorage.setItem({key},JSON.stringify(rlProgress({state})))')==2,
                '学习记录保护逻辑已变化，已停止更新。')
        return text.encode()
    require(text.count('function clean(')==1 and text.count(f'localStorage.setItem({key},JSON.stringify({state}))')==2,'学习记录结构变化，未发布')
    text=text.replace('function clean(',helper+'function clean(').replace(f'JSON.stringify({state})',f'JSON.stringify(rlProgress({state}))')
    if not gyn:
        text=text.replace(f"course:'{profile.envelope}',data:S",f"course:'{profile.envelope}',data:rlProgress(S)")
        text=text.replace('l.list.length<=305','l.list.length<=ids.length').replace("qs+' / 305 已做'","qs+' / '+ids.length+' 已做'").replace("'305 道", "ids.length+' 道").replace("'/ 305'","'/ '+ids.length").replace('bar(attempts(ids),305)','bar(attempts(ids),ids.length)')
    return text.encode()

def prepare(sub,raw,previous=None):
    require(sub in KEYS,'科目无效');previous=previous or {};require(previous.get('subject',sub)==sub,'版本所属科目错误')
    files={k:b for k,b in raw.items() if k!='read.html'};files['index.html']=adapt_progress(files['index.html'],sub)
    h=files['index.html'].decode();tag=re.findall(r'<script\b(?=[^>]*\bid="data")(?=[^>]*\btype="application/json")[^>]*>(.*?)</script>',h,re.S)
    require(len(tag)==1 and len(re.findall(r'<script\b',h,re.I))==2 and "'text/" in h,'首页脚本结构不兼容')
    d=strict_json(tag[0]);q=d['q'];rev=d.get('rev');gyn=SUBJECTS[sub].layout=='gyn';units={};images=set();img_refs=set();images_in=[];ids={};lookup=[]
    require(q and isinstance(q,dict),'题库为空')
    if gyn:require(re.fullmatch('[a-z0-9_-]+',rev or ''),'缺少妇产科版本号')
    for k,b in files.items():
        check_path(k)
        if k.startswith('pages/'):
            if previous.get('files',{}).get(k)!=sha(b):
                with Image.open(io.BytesIO(b)) as img:
                    require(img.format.lower()==Path(k).suffix[1:] and 0<img.width*img.height<=32_000_000,'图片格式错误：'+k);img.load()
            images.add(k);continue
        if not k.startswith('text/'):continue
        text=b.decode('utf-8-sig');args=unit_args(text,sub,Path(k).stem,rev);name=args[1] if gyn else args[0];unit=units[name]=args[-1]
        if 'pages/' in text:images_in.append(k);img_refs.update(re.findall(r'pages/[a-z0-9_-]+\.(?:webp|png)',text))
        if name=='find':
            lookup=[r[1] for r in unit if r[0]=='原题与答案'] if gyn else [r[0][1:] for r in unit if re.fullmatch('q[0-9]+',r[0]) and r[1]=='IMQ-'+r[0][1:].zfill(5)]
            continue
        if not re.fullmatch('[abc][0-9]+' if gyn else '[0-9]+',name):continue
        for node,body in unit.items():
            if not gyn and not node.startswith('q'):continue
            i=node if gyn else node[1:];require(i in q and i not in ids and re.fullmatch('Q[0-9]{3,}' if gyn else '[1-9][0-9]*',i),'题目编号缺失或重复：'+i)
            item=q[i];chapter=str(item['c']);require(chapter in d['c'] and name==(item['tier'].lower()+chapter if gyn else chapter),'题目分章错误：'+i)
            require((f'id="{i}"' if gyn else f'data-q="{i}"') in body,'正文题号错误：'+i)
            stem=re.search(r'class="stem">(.*?)</div>',body,re.S)
            answer=re.search(r'class="answerline"><small>.*?</small><b>([A-G])' if gyn else r'class="key">(?:题库|分章)?答案\s*([A-E])',body)
            options=re.findall(r'data-o="([A-G])"' if gyn else r'data-pick="([A-E])"',body)
            require(stem and answer and answer[1]==item['a'] and answer[1] in options and len(set(options))==len(options),'答案、选项或解析不一致：'+i)
            if gyn:require(''.join(options)==d['opt'].get(i,'ABCDE') and item['g'] in d['g'] and all(j in d['s'] and (i in d['s'][j]['ids'] or (item['tier']=='C' and not d['s'][j]['ids'])) for j in item['s']),'知识点或选项关联错误：'+i)
            else:require(int(i) in d['n'][str(item['i'])]['qs'] and int(i) in d['c'][chapter]['qs'],'章节关联错误：'+i)
            ids[i]=sha(re.sub(r'\s+','',html.unescape(re.sub('<[^>]+>','',stem[1]))).encode())
    require(q.keys()==ids.keys() and len(lookup)==len(q) and set(lookup)==q.keys(),'题目、正文或搜索索引缺失/重复')
    if gyn:
        # A note may point to related (C-tier) questions despite having no direct questions.
        source_ids=set()
        for name,unit in units.items():
            if not re.fullmatch('s[0-9]+',name):continue
            for anchor in unit:
                match=re.fullmatch(r'source-(Q[0-9]+)-[0-9]+',anchor)
                require(match and match[1] in q and name=='s'+q[match[1]]['c'],'题源关联无效：'+anchor[:32]);source_ids.add(match[1])
        require(source_ids==q.keys(),'缺少题源关联')
        need={'titles','find','images','guide','leaves','omitted','refs'}|{prefix+c for prefix in 'ns' for c in d['c']}
        require(need<=units.keys() and units['titles'].keys()==q.keys(),'资料脚本或题目标题缺失')
        require(all(len(s['ids'])==len(set(s['ids'])) and all(i in q and k in q[i]['s'] for i in s['ids']) for k,s in d['s'].items()),'知识点存在失效题号')
    else:
        img_refs={'pages/'+k+'.webp' for k in d['p']}
        require({'guide','find',*d['c']}<=units.keys(),'资料脚本缺失')
        require(all(str(i) in q for group in ['n','p','c'] for x in d[group].values() for i in x.get('qs',[])) and all(x['rep'] in x['qs'] for x in d['n'].values()),'章节或图片存在失效题号')
    require(images and img_refs==images,'图片清单与引用不一致，请检查缺失或多余的文件。')
    m=dict(subject=sub,files={k:sha(b) for k,b in files.items()},questions=ids,retired=check_ids(ids,previous),imagesIn=sorted(images_in))
    return files,m
