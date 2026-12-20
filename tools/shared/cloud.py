"""Narrow local launcher: use the official CLI, no shell and no credential files in the project."""
from pathlib import Path
import os, subprocess, json, sys, shutil, concurrent.futures
ROOT = Path(__file__).resolve().parents[2]
from tools.shared.settings import ENV, ORIGIN, require_cloud

def invoke(args, cwd=ROOT, timeout=110, env=None):
    require_cloud()
    entry = os.environ.get('REVIEW_GATE_TCB_JS')
    if entry:
        cmd = [shutil.which('node') or 'node',str(Path(entry).resolve(strict=True))]
    else:
        exe = shutil.which('tcb')
        if not exe or (os.name == 'nt' and exe.lower().endswith(('.bat','.cmd'))):
            raise RuntimeError('请指定已安装的官方 CLI 入口 REVIEW_GATE_TCB_JS（不是 .cmd）。')
        cmd = [exe]
    p = subprocess.run([*cmd, *args], cwd=cwd, timeout=timeout, env=env,capture_output=True,encoding='utf-8',errors='replace')
    return p

def tcb(*args, cwd=ROOT, timeout=110):
    p=invoke([*args,'--env-id',ENV,'--json'],cwd,timeout)
    try: r=json.loads(p.stdout)
    except ValueError: raise RuntimeError('CLI 没有返回预期的结构化结果，请先确认登录和网络连接。') from None
    if p.returncode or r.get('error'):
        err=r.get('error') or r
        raise RuntimeError(str(err.get('code','CLI_ERROR') if isinstance(err,dict) else 'CLI_ERROR'))
    return r.get('data',r)

def verify():
    r=tcb('env','detail'); b=r['BillingInfo']; u=tcb('env','usage')
    if not (r['EnvId']==ENV and r['Status']=='NORMAL' and r['PackageId']==b['PackageId']=='baas_trial'
        and b['IsAutoRenew'] is False and b['EnableOverrun'] is False and r['PostgreSQL']
        and r['Functions'][0]['Backend']=='cbf' and r['Region']=='ap-shanghai'):
        raise RuntimeError('环境、免费套餐、续费选项或数据库/云函数配置有变化，停止部署。')
    return {'env': ENV, 'region':r['Region'], 'type':r['PackageId'], 'expires':b['ExpireTime'],
            'autoRenew':b['IsAutoRenew'],'overrun':b['EnableOverrun'], 'summary':u['summary'], 'cycle':u['billingCycle']}

if __name__=='__main__':
    print(json.dumps(verify(),ensure_ascii=False,indent=2))
