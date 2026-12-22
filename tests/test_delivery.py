import unittest,sys,os,secrets,subprocess,json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from offline import bundle,prepare_html
from transfer import transfer

class Delivery(unittest.TestCase):
    def test_static_html_directory_and_archive(self):
        with TemporaryDirectory() as tmp:
            folder=Path(tmp)/'lesson';folder.mkdir()
            doc=folder/'index.html';doc.write_text('<html><script src="quiz.js"></script><img src="x.png"></html>')
            (folder/'quiz.js').write_text('window.test=1');(folder/'x.png').write_bytes((ROOT/'fixtures/im/pages/demo.png').read_bytes())
            z=Path(tmp)/'lesson.zip'
            with ZipFile(z,'w') as archive:
                for f in folder.iterdir():archive.write(f,f.name)
            packed=bundle(folder);self.assertEqual(packed,bundle(z));self.assertIn(b'data:text/javascript',packed)
            self.assertEqual(prepare_html('d123456abcdef',packed)[1]['format'],'offline-v1')
            with ZipFile(z,'a') as archive:archive.writestr('../escape','x')
            with self.assertRaises(ValueError):bundle(z)
            with self.assertRaises(ValueError):bundle(doc)
            self.assertGreater(len(bundle(ROOT/'apps/study/index.html')),100)

    def test_transfer(self):
        key=secrets.token_bytes(32);pw=secrets.token_hex(15)
        encrypted=transfer('export',key,pw,'demo')
        self.assertEqual(transfer('import',encrypted,pw,'demo'),key)
        for pwd,env in [(pw,'other'),(pw+'x','demo')]:
            with self.assertRaises(ValueError):transfer('import',encrypted,pwd,env)

    def test_register_switch_link_entry(self):
        with TemporaryDirectory() as tmp:
            cfg=json.loads((ROOT/'cloudbaserc.example.json').read_bytes());cfg['envId']='demo-fake';cfg['functions'][0]['envVariables']['LAB_ORIGIN']='https://demo.test'
            (Path(tmp)/'cloudbaserc.json').write_text(json.dumps(cfg))
            def run(text):
                subprocess.run([sys.executable,'-B','-X','utf8','-c',text],cwd=ROOT/'tools',env={**os.environ,'STUDYLEAF_HOME':tmp},check=True)
            run("""from operator_console import *
p=stage('星空',b'<html>lesson</html>',approve=lambda _:True)
write(LINKS,{p.code:'https://'+'gicp.fun'+'/s/'+'sample01'})
""")
            run("""from operator_console import *
from entries import entry
from publish import Library
from unittest.mock import patch
p=next(p for p in SUBJECTS.values() if p.name=='星空');assert p.drop.endswith('sample01')
for s in SUBJECTS:assert ('/book/'+s+'/index.html').encode() in entry(s)
with patch('builtins.input',side_effect=[p.code,'https://'+'gicp.fun'+'/s/'+'sample02','YES']):link()
""")
            run("""from operator_console import *
p=next(p for p in SUBJECTS.values() if p.name=='星空');assert p.drop.endswith('sample02') and (PREVIEW/(p.code+'.html')).exists() and 'sample01' in BLOCKED
""")

    @unittest.skipUnless(os.name == "nt", "Windows DPAPI")
    def test_windows_vault(self):
        with TemporaryDirectory() as tmp:
            cfg = json.loads((ROOT / "cloudbaserc.example.json").read_bytes())
            cfg["envId"] = "demo-fake"
            cfg["functions"][0]["envVariables"]["LAB_ORIGIN"] = "https://demo.test"
            (Path(tmp) / "cloudbaserc.json").write_text(json.dumps(cfg))
            subprocess.run(
                [sys.executable, "-B", "-X", "utf8", "-c", """import os
from vault import save,master,ticket
k=os.urandom(32);save('review-lab-v1',k);assert master()==k and ticket()!=ticket()
"""],
                cwd=ROOT / "tools", env={**os.environ, "STUDYLEAF_HOME": tmp}, check=True
            )
