"""Run the shared-network SQL test with two versioned synthetic home pages."""
import base64,sys,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[2]
from tools.materials.course import encode,prepare,read_input
from tools.materials.samples import build

def run():
    payload={}
    for sub,archive in build().items():
        files,manifest=prepare(sub,read_input(archive))
        payload[sub]={'manifest':base64.b64encode(encode(manifest)).decode('ascii'),
                      'html':base64.b64encode(files['index.html']).decode('ascii')}
    subprocess.run(['node','tests/integration/campus.cjs','--examples'],cwd=root,input=encode(payload),check=True,timeout=120)

if __name__=='__main__':run()
