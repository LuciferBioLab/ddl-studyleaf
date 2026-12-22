"""Windows operator workflow. Local steps need neither account credentials nor a remote endpoint."""
import json, os, sys, shutil, secrets
from pathlib import Path
from dataclasses import asdict
from zipfile import ZipFile, ZIP_DEFLATED
from settings import PROFILE, CONFIG_FILE, ROOT, read_config
from subjects import SUBJECTS, Subject, REGISTRY, LINKS, links, catalog, drop_url, BLOCKED
from offline import bundle

PREVIEW = PROFILE / 'preview'

def confirm(message):
    print(message)
    return input('输入 YES 确认；其他键取消：').strip() == 'YES'

def write(file, data, replace=False):
    file.parent.mkdir(parents=True,exist_ok=True)
    if not isinstance(data,bytes):data=json.dumps(data,ensure_ascii=False,indent=2).encode()
    if replace:
        tmp=file.with_suffix('.'+secrets.token_hex(5)+'.part')
        write(tmp,data);tmp.replace(file)
    else:
        with file.open('xb') as fd:fd.write(data)

def init():
    print('私有资料位置：',PROFILE)
    for name in ['preview','courses','subjects','versions','exports']:(PROFILE/name).mkdir(parents=True,exist_ok=True)
    if not CONFIG_FILE.exists():write(CONFIG_FILE,(ROOT/'cloudbaserc.example.json').read_bytes())
    print('未覆盖已有配置。演示不用填写；云端需编辑',CONFIG_FILE)

def pick():
    import tkinter as tk
    from tkinter import filedialog
    root=tk.Tk();root.withdraw();root.attributes('-topmost',True)
    try:
        if input('输入 D 选择文件夹；回车选 HTML 或 ZIP：').strip().upper()=='D':return filedialog.askdirectory(parent=root)
        return filedialog.askopenfilename(parent=root,filetypes=[('离线资料','*.html *.htm *.zip')])
    finally:root.destroy()

def select(show_only=False):
    for code,p in SUBJECTS.items():print(code,p.name,p.layout,'已关联' if p.drop else '未关联')
    if show_only:return
    code=input('输入已有科目标识：').strip()
    if code not in SUBJECTS:raise ValueError('未登记的科目')
    return SUBJECTS[code]

def stage(name, data, url='', approve=confirm):
    p=next((v for v in SUBJECTS.values() if v.name==name),None)
    if p and p.layout!='html':raise ValueError('旧格式请使用菜单 11，不能直接改变资料格式')
    if p and url and p.drop!=url:raise ValueError('请先核对原科目并使用入口映射功能')
    if name in ('统计自习室','全部科目','原双科','all','admin','api'):raise ValueError('保留名称')
    if not p:
        code='d'+secrets.token_hex(6)
        p=Subject(code,name,url,code+'.progress.v1','html');catalog([*SUBJECTS.values(),p])
    dest=PREVIEW/(p.code+'.html')
    if not approve(f'仅在本机保存：{name} / {p.code} / {len(data)} 字节。已有预览会先备份再覆盖，不发布。'):return
    if dest.exists():write(PROFILE/'previous'/(p.code+'-'+secrets.token_hex(6)+'.html'),dest.read_bytes())
    if p.code not in SUBJECTS:write(REGISTRY/(p.code+'.json'),asdict(p))
    write(dest,data,True);write(dest.with_suffix('.json'),asdict(p),True)
    print('已保存。菜单 04 预览，11 确认发布。仅可使用本人有权使用、已审核的可信 HTML。')
    return p

def prepare_local():
    name=input('科目名（同名更新本机预览）：').strip()
    source=pick()
    if source:stage(name,bundle(source))

def fetch_page():
    from onboard import detail,home_bytes
    url=drop_url(input('本人名下的 Drop 网址：').strip());name=input('科目名：').strip()
    if url.rsplit('/',1)[-1] in BLOCKED:raise ValueError('该链接已停用')
    if not confirm('只核验本人账号和读取首页，不修改原站。若为拆分资料请用模板接入。'):return
    detail(url);page=home_bytes(url,120)
    if b'/review-lab/book/' in page:raise ValueError('该地址已是入口。请关联原科目，不要当资料导入。')
    target=PROFILE/'connections'/('download-'+secrets.token_hex(6)+'.html');write(target,page)
    stage(name,bundle(target),url)
    print('原公开页仍然可访问！确认私有发布后请另行停用原公开资料或改为仅入口。')

def link():
    from dataclasses import replace
    p=select();url=drop_url(input('新的 Drop 网址：').strip())
    if url.rsplit('/',1)[-1] in BLOCKED:raise ValueError('该链接已停用')
    catalog([replace(s,drop=url) if s==p else s for s in SUBJECTS.values()])
    if not confirm(f'仅修改本机映射 {p.code}：{p.drop or "无"} → {url}，不覆盖网站，不改变授权。'):return
    new=dict(links);new[p.code]=url
    if p.drop and p.drop!=url:new['retired']=sorted(BLOCKED|{p.drop.rsplit('/',1)[-1]})
    if LINKS.exists():write(PROFILE/'previous'/('links-'+secrets.token_hex(5)+'.json'),LINKS.read_bytes())
    write(LINKS,new,True)

def gate():
    from entries import entry,book_url
    p=select();data=entry(p.code)
    if book_url(p.code).encode() not in data:raise ValueError('请核对配置')
    target=PROFILE/'exports'/(p.code+'-'+secrets.token_hex(4)+'.zip');target.parent.mkdir(parents=True,exist_ok=True)
    with ZipFile(target,'x',ZIP_DEFLATED) as z:z.writestr('index.html',data)
    print('只生成入口包，未上传：',target,'\n学生直达：',book_url(p.code))

def publish_preview():
    p=select();src=PREVIEW/(p.code+'.html')
    if p.layout!='html' or not src.is_file():raise ValueError('请先导入通用 HTML')
    from publish import Library,active,history
    if not confirm('目标：'+read_config()['envId']+' / '+p.code+'。将读取云端并准备发布本机预览；新科目会写入目录。继续？'):return
    lib=Library(p.code,first_registration=not active(history(p.code)))
    try:
        if lib.publish(source=src,confirm=confirm):print('可用菜单 06 导出仅入口 ZIP。')
    finally:lib.close()

def status():
    from database import sql,check
    check()
    row=sql("select to_regclass('rev_lab.subject_catalog') is not null as catalog,to_regclass('rev_lab.card_subjects') is not null as memberships")[0]
    print('环境和用量检查通过。动态目录 / 多科关系：',row['catalog'],row['memberships'],'；不会自动迁移。')

def main():
    {'init':init,'list':lambda:select(True),'link':link,'html':prepare_local,'fetch':fetch_page,'publish':publish_preview,'gate':gate,'status':status}[sys.argv[1]]()
if __name__=='__main__':
    try:main()
    except (ValueError,RuntimeError) as e:print('已停止：',str(e)[:160]);sys.exit(1)
    except Exception:print('未完成。请检查配置、文件、依赖和账号；原始响应不写入日志。');sys.exit(1)
