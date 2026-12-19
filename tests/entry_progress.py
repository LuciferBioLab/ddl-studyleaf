"""Local book and migration UI tests. Browsers receive only synthetic data over intercepted requests."""
import sys, json, datetime, subprocess, tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from publish import ROOT, browser_env, test_local
from course import prepare,encode,read_input,KEYS
from entries import book_url,entry
from samples import build

def rehearse():
    if sys.flags.optimize:raise SystemExit('请启用校验')
    inputs={}
    for s,backup in build().items():
        raw=read_input(backup);files,m=prepare(s,raw)
        test_local(s,files)
        with tempfile.TemporaryDirectory() as tmp:
            html=Path(tmp)/'revision.html'
            html.write_bytes(raw['index.html'].replace(b'</head>',b'<meta name="revision-test" content="2"><style>h1{letter-spacing:.01em}</style></head>'))
            updated,new=prepare(s,read_input(html,files),m)
            assert new['questions']==m['questions'] and [k for k,v in new['files'].items() if v!=m['files'][k]]==['index.html']
        inputs[s]=dict(key=KEYS[s],url=book_url(s),count=len(m['questions']),entry=entry(s).decode(),
                       study=files['index.html'].decode(),updated=updated['index.html'].decode())
    runs=json.loads(subprocess.check_output(['node','tests/entry-progress.cjs'],cwd=ROOT,env=browser_env(),input=encode(inputs),timeout=90))
    assert len(runs)==4 and all(r['progressUnchanged'] and r['rollback'] for r in runs)
    print('本机 4 组导出、导入、关闭、换 HTML 和回滚通过，进度保持一致。')
if __name__=='__main__':rehearse()
