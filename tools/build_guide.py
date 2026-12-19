"""从仓库根目录运行，生成带目录、截图和自习室下载入口的单文件手册。"""
import subprocess,base64,re
from pathlib import Path
docs=['README.md']+['docs/'+s+'.md' for s in 'study html publish retrospective architecture deployment materials operations testing source public-scope'.split()]+[s+'.md' for s in 'SECURITY THIRD_PARTY CONTRIBUTING CHANGELOG'.split()]
labels='从这里开始 七天复习计划 从笔记到网页 发布自习室 开发复盘 架构与接口 云端部署 资料与回滚 管理员手册 测试与证据 项目来源 公开范围 安全说明 第三方组件 参与贡献 版本记录'.split()
def resource(f,mime):
    return 'data:'+mime+';base64,'+base64.b64encode(Path(f).read_bytes()).decode()
def link(m):
    href,name=m.groups()
    if href.startswith(('http','#','mailto:','data:')):return m[0]
    path=(Path(file).parent/href).resolve().relative_to(Path.cwd()).as_posix()
    if path in docs:return f'<a href="#c{docs.index(path)}">{name}</a>'
    if path=='study/index.html':return f'<a href="#practice">{name}</a>'
    return f'{name} <code>{path}</code>'
css="""*{box-sizing:border-box}body{background:#f6f6ef;color:#213e36;font:17px/1.9 system-ui,sans-serif;margin:0}aside{background:#103e36;color:white;position:fixed;inset:0 auto 0 0;width:250px;padding:28px;overflow-y:auto}aside a{display:block;color:#e6f7de;text-decoration:none;padding:5px;font-size:15px}aside a:hover{background:#21584a}aside b{font-size:21px;color:#e2f5af}main{max-width:1040px;margin-left:250px;padding:35px 6%;overflow-wrap:anywhere}a{color:#126450;text-underline-offset:4px}h1,h2,h3{line-height:1.45;color:#0d453a}h1{font-size:clamp(26px,3vw,38px);margin-top:12px}h2{margin-top:40px;font-size:24px}section{padding:30px 0;border-top:1px solid #b3c7bd;margin:30px auto}pre{overflow:auto;background:#fff;border:1px solid #d4dcd1;border-radius:12px;padding:18px;line-height:1.55;font-size:15px}code{font-size:.9em;background:#e5ede3;padding:2px 4px;border-radius:5px}pre code{background:none;padding:0}img{max-width:100%;height:auto}.hero{display:block;width:100%;border-radius:17px;margin:0 0 20px}@media(max-width:860px){aside a{display:none!important}aside p{margin:0}aside:focus-within a,aside:target a{display:inline-block!important}aside:target a[href="#menu"]{display:none!important}aside a[href="#menu"]{display:inline-block!important;float:right}}@media(min-width:861px){aside a[href="#menu"]{display:none}}blockquote{margin:20px 0;padding:1px 20px;background:#e3eedd;border-left:4px solid #6e9678}table{display:block;overflow:auto;font-size:15px;border-collapse:collapse;background:#fff}th,td{min-width:100px;text-align:left;vertical-align:top;border:1px solid #d4dcd1;padding:10px}th{background:#dfebdf}small{font-weight:bold;color:#417260}.cta{display:inline-block;color:#e8f7cc;background:#146455;padding:10px 18px;border-radius:8px;text-decoration:none}figure{margin:12px 0}.kw,.cf,.dt,.im,.bu{color:#703599;font-weight:bold}.fu,.dv,.op,.at{color:#065eae}.st,.ss,.sc{color:#a43e19}.co{color:#4d755e}.ot,.tag{color:#0b7b64}@media(max-width:860px){aside{position:static;width:auto;padding:18px}aside a{display:inline-block;margin-right:10px;font-size:13px}aside b{display:block}main{margin:0;padding:20px}}@media print{aside,.cta{display:none}main{margin:0;padding:0}section{break-before:page}pre{white-space:pre-wrap}}"""
nav=''.join(f'<a href="#c{i}">{i+1:02}　{s}</a>' for i,s in enumerate(labels))
book='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DDL StudyLeaf · 期末复习与网页开发手册</title><style>'+css+'</style><body id="top"><aside id="menu"><a href="#menu">目录 ↓</a><b>DDL StudyLeaf</b><p>期末复习与网页开发手册</p>'+nav+'</aside><main>'
book+='<img class="hero" alt="DDL StudyLeaf · 把期末复习做成一张 HTML 网页" width="2042" height="770" src="'+resource('docs/images/ddl-studyleaf.webp','image/webp')+'">'
book+='<div id="practice" ><a class="cta" download="DDL-StudyLeaf.html" href="'+resource('study/index.html','text/html')+'">下载单页自习室 ↓</a><p>下载后用浏览器打开，选择考试日期即可练习。文中路径均相对于配套源码包根目录。</p></div>'
for i,file in enumerate(docs):
    md=Path(file).read_text(encoding='utf-8')
    if i==0:md=md[md.index('# DDL StudyLeaf'):]
    md=re.sub(r'^\[\*\*下载完整项目.*$', '', md, flags=re.M)
    md=re.sub(r'\x60\x60\x60mermaid\n(.*?)\x60\x60\x60',lambda m:'> **课程访问顺序**　学生打开课程 → 服务检查会话 → 未授权时展示激活页 → 授权后读取私有文件 → 后续请求先复核权限，再决定是否使用缓存。' if 'sequenceDiagram' in m[1] else '> **数据流向**　学生浏览器向授权服务请求文件。服务连接数据库和私有存储。管理员在独立入口发码，更新工具按科目切换版本，答题记录留在浏览器。',md,flags=re.S)
    page=subprocess.check_output(['pandoc','-f','gfm','-t','html5','--id-prefix',f's{i}-','--wrap=none'],input=md.encode()).decode()
    page=re.sub(r'<a href="([^"]+)">(.*?)</a>',link,page,flags=re.S)
    page=re.sub(r'src="(docs/images/[^"]+)"',lambda m:'src="'+resource(m[1],'image/png')+'"',page)
    book+=f'<section id="c{i}"><small>第 {i+1:02} 章　{labels[i]}</small>'+page+'<a href="#menu">返回目录 ↑</a></section>'
book+='</main></body></html>'
missing=set(re.findall('href="#([^"]+)"',book))-set(re.findall('id="([^"]+)"',book))
if missing:
    raise ValueError(f'缺少手册内的跳转目标 {missing}')
out = Path('docs/DDL-StudyLeaf-Guide.html')
out.write_text(book, encoding='utf-8', newline='\n')
print(f'已生成 {out}，共 {len(docs)} 章。')
