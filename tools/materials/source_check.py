"""Read-only inventory for the two existing Drop archives. Never unpack or execute them."""
from __future__ import annotations
import hashlib
import json
from pathlib import Path
import re
from zipfile import ZipFile
from tools.shared.subjects import SUBJECTS

ROOT = Path(__file__).resolve().parents[2]
# Only synthetic input is used by tests. Real releases take an explicit local path.
def sources():
    from tools.materials.samples import build
    return build()

def check_path(name):
    if not re.fullmatch(r'(?:(?:index|read)\.html|text/[a-z0-9_-]+\.js|pages/[a-z0-9_-]+\.(?:webp|png))', name):
        raise ValueError('不支持的资料路径')

def strict_json(text):
    def unique(pairs):
        d={}
        for k,v in pairs:
            if k in d or k in ('__proto__','constructor','prototype'):raise ValueError('重复或不安全的键：'+k[:36])
            d[k]=v
        return d
    return json.loads(text,object_pairs_hook=unique)

def unit_args(raw, subject, stem, rev):
    if subject not in SUBJECTS:raise ValueError('未登记科目')
    layout = SUBJECTS[subject].layout
    callback = {'im': 'imStudyUnit', 'gyn': 'gynPart'}[layout]
    match = re.fullmatch(r'window\.' + callback + r'\((.*)\);?', raw.strip(), re.S)
    if not match:
        raise ValueError('不是预期的资料单元')
    a = strict_json('[' + match[1] + ']')
    if layout == 'im':
        valid = len(a) == 2 and a[0] == stem
    else:
        valid = len(a) == 4 and a[0] == rev and stem == f'{rev}-{a[1]}' and a[2] in ('body','lookup')
    if not valid or not isinstance(a[-1], (list, dict)):
        raise ValueError('资料单元与版本或名称不一致: ' + stem)
    return a

def inspect_book(path: Path, subject: str):
    with path.open('rb') as f:
        sha256 = hashlib.file_digest(f, 'sha256').hexdigest()
    with ZipFile(path) as z:
        items = z.infolist()
        if len(items) > 3000 or sum(i.file_size for i in items) > 300 * 1024**2:
            raise ValueError('资料包超出预期大小')
        names = {i.filename for i in items}
        if len(items) != len(names) or not {'index.html', 'read.html'} <= names:
            raise ValueError('资料包结构不匹配')
        for name in names:
            check_path(name)
        if z.testzip() is not None:
            raise ValueError('资料包校验失败')
        html = z.read('index.html').decode('utf-8-sig')
        data_tag = re.search(r'<script\b(?=[^>]*\bid="data")(?=[^>]*\btype="application/json")[^>]*>(.*?)</script>',html,re.S)
        if not data_tag or 'read.html' not in html:
            raise ValueError('旧版网页格式有变，需要复核')
        data = json.loads(data_tag[1])
        units = sorted(n for n in names if n.startswith('text/'))
        images = sorted(n for n in names if n.startswith('pages/'))
        for n in units:
            unit_args(z.read(n).decode('utf-8-sig'), subject, Path(n).stem, data.get('rev'))
        if not images or not units or not data['q']:
            raise ValueError('缺少题目、图像或章节数据')
        return dict(subject=subject, source=path.name, sha256=sha256, archive_bytes=path.stat().st_size,
                    questions=len(data['q']), units=len(units), images=len(images),
                    embedded_data=True, static_fallback=True,
                    image_bytes=sum(z.getinfo(n).file_size for n in images),
                    largest_image_bytes=max(z.getinfo(n).file_size for n in images),
                    largest_unit_bytes=max(z.getinfo(n).file_size for n in units))

if __name__ == '__main__':
    print(json.dumps([inspect_book(path, subject) for subject, path in sources().items()],
                     ensure_ascii=False, indent=2))
