"""Offline Windows master key portability. Never rotates credentials."""
from settings import ROOT,PROFILE
from pathlib import Path
import base64,getpass,json,subprocess,sys,datetime

def transfer(action,value,password,env):
    raw=json.dumps(dict(action=action,value=base64.b64encode(value).decode(),password=password,env=env)).encode()
    result=subprocess.run(['node',str(ROOT/'scripts/portable.cjs')],input=raw,capture_output=True,timeout=30)
    if result.returncode:raise ValueError('密码、环境或文件不匹配')
    return base64.b64decode(result.stdout,validate=True)

def run(action):
    from vault import master,save,ENV,HOME
    if not sys.stdin.isatty() or action not in ('export','import'):raise ValueError()
    print('绑定环境：',ENV,'。仅处理主管密钥，不含服务器 API Key 或题库。')
    if action=='export':
        path=PROFILE/('master-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.leafkey')
        pw=getpass.getpass('设置不少于 14 个字符的独立备份密码：')
        if len(pw)<14 or getpass.getpass('再输入一次：')!=pw:raise ValueError()
        source=master();blob=transfer(action,source,pw,ENV)
        if transfer('import',blob,pw,ENV)!=source:raise ValueError()
        with path.open('xb') as f:f.write(blob)
        print('已加密并试解密核对：',path)
    else:
        if (HOME/'review-lab-v1.dpapi').exists():raise ValueError()
        path=Path(input('加密备份路径：').strip().strip('"')).resolve()
        if path.stat().st_size!=76 or ROOT in path.parents:raise ValueError()
        value=transfer(action,path.read_bytes(),getpass.getpass('备份密码：'),ENV)
        if input('将写入当前账户专属密钥，输入环境 ID 确认：')==ENV:
            save('review-lab-v1',value);print('已恢复到本机，未操作云端。')
if __name__=='__main__':
    try:run(sys.argv[1])
    except Exception:print('未完成。请确认旧密钥可用、备份密码与环境正确、目标尚无密钥。');sys.exit(1)
