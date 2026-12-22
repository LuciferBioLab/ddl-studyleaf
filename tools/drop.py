"""Optional login helper for an owner-operated Drop site. No bundled target."""
import json, sys, subprocess, webbrowser
from settings import TOOL_MODULES
from course import require
CLI=TOOL_MODULES/'@aweray/hsk-cli/bin/hsk-cli.js'

def command(*args):
    p=subprocess.run(['node',str(CLI),*args,'--format','json'],capture_output=True,encoding='utf8',errors='replace',timeout=65)
    require(p.returncode==0,'花生壳命令未完成，请检查本机登录状态和网络。');return json.loads(p.stdout)

def logged_in():return command('auth','status').get('authenticated') is True

def login():
    if logged_in():print('本机已登录。');return
    result=command('auth','login','--method','qr','--no-wait');url=result.get('handoff_url','')
    require(url.startswith('https://console-hsk-ng.oray.com/device/verify?'),'未获取官方设备授权页，请核实工具版本。')
    print('请在打开的贝锐官方页面完成授权。完成后可返回接入工具。');webbrowser.open(url)

if __name__=='__main__':
    if sys.argv[1:] != ['login']: raise SystemExit('Usage: drop.py login')
    login()
