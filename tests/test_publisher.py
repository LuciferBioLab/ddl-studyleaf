import os,json,sys,unittest,subprocess,tempfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
class Publisher(unittest.TestCase):
    def test_immutable_objects_and_incremental_upload(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg=json.loads((root/'cloudbaserc.example.json').read_bytes())
            cfg['envId']='training-123';cfg['functions'][0]['envVariables']['LAB_ORIGIN']='https://demo.test'
            (Path(tmp)/'cloudbaserc.json').write_text(json.dumps(cfg))
            subprocess.run([sys.executable,'-B','-X','utf8','-c',"""
from publish import Library
from settings import PROFILE
from course import sha
from offline import prepare_html
from pathlib import Path
objects={}
def storage(key,data=None):
    if data is not None:
        assert sha(data)==key.split('/')[-1];objects[key]=data
    return objects[key]
lib=Library.__new__(Library);lib.remote=storage;lib.path=PROFILE;lib.sub='d123456abcdef';lib.progress=lambda _:None
files,m=prepare_html(lib.sub,b'<html>A</html>');a,n=lib.stage(files,m,{});assert n==1
assert lib.stage(files,m,m)==(a,0)
files2,m2=prepare_html(lib.sub,b'<html>B</html>');b,n=lib.stage(files2,m2,m);assert n==1 and a!=b
assert lib.snapshot(a)==(files,m);assert lib.snapshot(b)==(files2,m2)
lib.path=PROFILE/'recovery';lib.path.mkdir();assert lib.snapshot(a)==(files,m)
"""],cwd=root/'tools',env={**os.environ,'STUDYLEAF_HOME':tmp},check=True)
