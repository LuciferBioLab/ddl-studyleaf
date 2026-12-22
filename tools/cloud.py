"""Narrow local launcher: use the official CLI, no shell and no credential files in the project."""
import json, subprocess
from settings import ROOT, TOOL_MODULES, read_config
CONFIG = read_config()
ENV = CONFIG['envId']
# Approved, already provisioned plans only. Never enable metered overrun or renewal.
PLAN_CREDITS = {'baas_trial':3000,'baas_personal':40000}
CLI = TOOL_MODULES / '@cloudbase/cli/bin/tcb'

def invoke(args, cwd=ROOT, timeout=110, env=None):
    if not CLI.is_file():
        raise RuntimeError('请按部署说明安装本项目专用的 CloudBase CLI。')
    cmd = ['node', str(CLI)]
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
    if not (r['EnvId']==ENV and r['Status']=='NORMAL' and r['PackageId']==b['PackageId'] and r['PackageId'] in PLAN_CREDITS
        and b['IsAutoRenew'] is False and b['EnableOverrun'] is False and r['PostgreSQL']
        and r['Functions'][0]['Backend']=='cbf' and r['Region']==CONFIG['region']):
        raise RuntimeError('环境、套餐、续费选项或数据库/云函数配置有变化，停止部署。')
    return {'env': ENV, 'region':r['Region'], 'type':r['PackageId'], 'expires':b['ExpireTime'],
            'autoRenew':b['IsAutoRenew'],'overrun':b['EnableOverrun'], 'summary':u['summary'], 'cycle':u['billingCycle']}

if __name__=='__main__':
    print(json.dumps(verify(),ensure_ascii=False,indent=2))
