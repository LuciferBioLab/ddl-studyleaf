"""Pack a trusted self-contained HTML or a small static directory without extracting ZIP paths."""
from pathlib import Path, PurePosixPath
from zipfile import ZipFile
from urllib.parse import unquote
from html import unescape
import base64, re, posixpath, hashlib

LIMIT = 120 * 1024**2
TYPES = {'png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg','webp':'image/webp','gif':'image/gif',
         'js':'text/javascript','css':'text/css','woff2':'font/woff2','mp3':'audio/mpeg','svg':'image/svg+xml'}

def bundle(source):
    path = Path(source)
    files = {}
    total = 0
    def add(key, size, read):
        nonlocal total
        total += size
        if (total > LIMIT or len(files) >= 3000 or key in files or '\\' in key or ':' in key
                or any(p in ('','.','..') for p in key.split('/'))):
            raise ValueError('文件过大、过多、路径不安全或重名')
        files[key] = read()
    if path.is_dir():
        for f in path.rglob('*'):
            if f.is_symlink() or f.is_junction() or not f.resolve().is_relative_to(path.resolve()):
                raise ValueError('不支持目录链接')
            if f.is_file(): add(f.relative_to(path).as_posix(),f.stat().st_size,f.read_bytes)
    elif path.suffix.lower()=='.zip':
        with ZipFile(path) as z:
            for item in z.infolist():
                if not item.is_dir(): add(item.filename,item.file_size,lambda:z.read(item))
    elif path.suffix.lower() in ('.html','.htm'):
        add('index.html',path.stat().st_size,path.read_bytes)
    if 'index.html' not in files: raise ValueError('请提供单个 HTML 或根目录含 index.html 的完整包')
    text = files['index.html'].decode('utf-8-sig')
    if not re.search(r'<(?:html|body|head|title|!doctype)\b',text,re.I) or 'rl-browser-v1' in text:
        raise ValueError('不是独立学习页，或已是激活入口')
    used = 0
    def uri(raw, base='', nested=False):
        nonlocal used
        if raw.lower().startswith(('data:','#')):return raw
        key=posixpath.normpath(posixpath.join(base,unquote(unescape(raw)).split('?')[0]))
        ext=PurePosixPath(key).suffix[1:].lower()
        if key not in files or ext not in TYPES:raise ValueError('包含外部或缺失资源；请提供离线完整包')
        data=files[key]
        if nested and ext=='css':raise ValueError('不支持嵌套样式表')
        if ext=='css':data=css(data.decode('utf-8-sig'),posixpath.dirname(key)).encode()
        used+=len(data)
        if used>LIMIT:raise ValueError('内嵌资源超限')
        return 'data:'+TYPES[ext]+';base64,'+base64.b64encode(data).decode()
    def css(s,base):
        if re.search(r'@import|url\([^)]*\.css',s,re.I):raise ValueError('请先合并多层 CSS')
        return re.sub(r'''url\(\s*['"]?([^'"\s)]+)['"]?\s*\)''',lambda m:'url("'+uri(m[1],base,True)+'")',s,flags=re.I)
    if re.search(r'<(?:iframe|object|embed|base)\b|<meta\s+http-equiv=["\']?refresh|\bsrcset\s*=',text,re.I):
        raise ValueError('包含嵌套页面、重定向或多分辨率图片，请先转为独立 HTML')
    def tag(m):
        return re.sub(r'''(\s(?:src|href|poster)\s*=\s*)(["'])(.*?)\2''',lambda t:t[1]+t[2]+uri(t[3])+t[2],m[0],flags=re.I|re.S)
    text=re.sub(r'<(?:script|img|link|audio|video|source)\b[^>]*>',tag,text,flags=re.I)
    text=re.sub(r'(<style\b[^>]*>)(.*?)(</style>)',lambda m:m[1]+css(m[2],'')+m[3],text,flags=re.I|re.S)
    data=text.encode()
    if len(data)>LIMIT:raise ValueError('离线页打包后超过 120 MiB')
    return data

def prepare_html(code,data):
    if not data or len(data)>LIMIT:raise ValueError('离线页大小超限')
    return {'index.html':data},dict(subject=code,format='offline-v1',files={'index.html':hashlib.sha256(data).hexdigest()},questions={},retired=[],imagesIn=[])
