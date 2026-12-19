"""Check the files listed in a release snapshot. No network and no third-party imports.

Run `python -B tools/verify_package.py` immediately after extracting the ZIP.
An integrity list is not a digital signature. Extra files are not authenticated.
"""
import hashlib
import re
from pathlib import Path, PurePosixPath

ROOT=Path(__file__).resolve().parents[1]

def check():
    seen=set()
    manifest=ROOT/'SHA256SUMS'
    if not manifest.is_file() or manifest.is_symlink():
        raise ValueError('SHA256SUMS missing: extract the full original release first')
    for item in manifest.read_text(encoding='utf8').splitlines():
        m=re.fullmatch(r'([0-9a-f]{64})  (.+)',item)
        if not m:raise ValueError('invalid checksum row')
        digest,name=m.groups();rel=PurePosixPath(name)
        if (name in seen or not rel.parts or name!=rel.as_posix() or rel.is_absolute() or
                '..' in rel.parts or '\\' in name or ':' in name):
            raise ValueError('unsafe or duplicate path')
        p=ROOT/rel
        if not p.is_file() or p.is_symlink() or ROOT not in p.resolve().parents:
            raise ValueError('missing or invalid: '+name)
        if hashlib.sha256(p.read_bytes()).hexdigest()!=digest:raise ValueError('changed: '+name)
        seen.add(name)
    if not {'README.md','package.json','demo/server.cjs','LICENSE','tools/verify_package.py'}<=seen:
        raise ValueError('incomplete manifest')
    print('OK:',len(seen),'listed files verified; extra files not covered.')

if __name__=='__main__':
    try:check()
    except (OSError,ValueError) as error:raise SystemExit(str(error))
