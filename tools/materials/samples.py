"""Package the two public, synthetic layouts. There is no private archive fallback."""
import os, tempfile
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from tools.materials.source_check import ROOT, check_path, inspect_book

def build():
    folder = ROOT/'.private'/'synthetic'
    folder.mkdir(exist_ok=True,parents=True)
    out={}
    for sub in ('gyn','im'):
        src=ROOT/'examples/courses'/sub
        target=folder/(sub+'.zip')
        with tempfile.NamedTemporaryFile(dir=folder,delete=False) as f:
            temp=Path(f.name)
        try:
            with ZipFile(temp,'w',compression=ZIP_DEFLATED) as z:
                for p in sorted(src.rglob('*')):
                    if not p.is_file():continue
                    if p.is_symlink() or src.resolve() not in p.resolve().parents:raise ValueError('示例路径异常')
                    k=p.relative_to(src).as_posix();check_path(k);z.write(p,k)
            if not target.is_file() or target.read_bytes()!=temp.read_bytes():os.replace(temp,target)
        finally:temp.unlink(missing_ok=True)
        out[sub]=target
    return out

if __name__=='__main__':
    from tools.materials.course import prepare, read_input
    for sub,p in build().items():
        inspect_book(p,sub);files,m=prepare(sub,read_input(p));print(sub,p.relative_to(ROOT),len(m['questions']),'题，受保护文件',len(files))
