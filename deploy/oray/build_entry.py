"""Build an offline launcher, not a book. This tool never calls the hosting provider."""
import argparse, os, re, tempfile
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from deploy.oray.entries import entry, book_url
from tools.shared.subjects import SUBJECTS

OUT = Path(__file__).resolve().parents[2]/'.private'/'entries'

def build(sub, folder=OUT):
    target=book_url(sub)
    data=entry(sub)
    html=data.decode('utf8')
    if (re.findall(r'<a\b[^>]*?href="([^"]+)"',html)!=[target] or html.count('https://')!=1 or
        re.search(r'location\s*[.=]|refresh|<(?:form|input|iframe|img)\b|<script[^>]*\bsrc=|fetch\(|xmlhttprequest|setInterval|id="data"|read\.html|pages/|text/|/api/|rlLearn',html,re.I)):
        raise ValueError('入口应仅含同窗口学习链接和本机进度导出，请检查模板。')
    folder.mkdir(parents=True,exist_ok=True)
    result=folder/(sub+'-entry.zip')
    with tempfile.NamedTemporaryFile(dir=folder,delete=False) as f: temp=Path(f.name)
    try:
        with ZipFile(temp,'w',compression=ZIP_DEFLATED) as z:z.writestr('index.html',data)
        with ZipFile(temp) as z:
            if z.namelist()!=['index.html'] or z.read('index.html')!=data:raise ValueError('入口归档异常')
        os.replace(temp,result)
    finally:temp.unlink(missing_ok=True)
    return result

if __name__=='__main__':
    cli=argparse.ArgumentParser(description='只生成本机入口 ZIP，不上传，不包含任何学习资料。')
    cli.add_argument('subject',choices=sorted(SUBJECTS))
    sub=cli.parse_args().subject
    print('已生成：',build(sub));print('目标：',book_url(sub))
    if '.invalid/' in book_url(sub): print('这是不可用的占位域名，请勿发布。')
