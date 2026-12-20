"""核对发布清单，兼容 Git 下载归档与 Windows 检出的命令脚本换行差异。"""
import hashlib
import re
from pathlib import Path, PurePosixPath

ROOT=Path(__file__).resolve().parents[2]

def check():
    seen=set()
    manifest=ROOT/'SHA256SUMS'
    if not manifest.is_file() or manifest.is_symlink():
        raise ValueError('缺少 SHA256SUMS，请先完整解压')
    for item in manifest.read_text(encoding='utf8').splitlines():
        m=re.fullmatch(r'([0-9a-f]{64})  (.+)',item)
        if not m:raise ValueError('清单行格式无效')
        digest,name=m.groups();rel=PurePosixPath(name)
        if (name in seen or not rel.parts or name!=rel.as_posix() or rel.is_absolute() or
                '..' in rel.parts or '\\' in name or ':' in name):
            raise ValueError('路径不安全或重复')
        p=ROOT/rel
        if not p.is_file() or p.is_symlink() or ROOT not in p.resolve().parents:
            raise ValueError('缺失或无效：'+name)
        raw=p.read_bytes()
        # GitHub 源码归档中命令脚本通常为 LF，工作区按 .gitattributes 检出为 CRLF。
        if name.endswith('.cmd'):
            raw=raw.replace(b'\r\n',b'\n').replace(b'\n',b'\r\n')
        if hashlib.sha256(raw).hexdigest()!=digest:raise ValueError('内容有变：'+name)
        seen.add(name)
    if not {'README.md','package.json','apps/demo/server.cjs','LICENSE','tools/verify/verify_package.py'}<=seen:
        raise ValueError('清单不完整')
    print('已核对',len(seen),'个文件，清单外文件不在核对范围内。')

if __name__=='__main__':
    try:check()
    except (OSError,ValueError) as error:raise SystemExit(str(error))
