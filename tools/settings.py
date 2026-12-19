"""No implicit cloud target. The demo does not import this module."""
import os, re

ENV=os.environ.get('REVIEW_GATE_ENV','review-gate-unconfigured')
ORIGIN=os.environ.get('REVIEW_GATE_ORIGIN','https://study.example.invalid')
if not re.fullmatch(r'[a-z0-9][a-z0-9-]{2,79}',ENV):
    raise ValueError('请只填写云开发环境 ID')
if not re.fullmatch(r'https://(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}',ORIGIN):
    raise ValueError('请使用 HTTPS 域名，不含路径与尾斜杠')

def require_cloud():
    if (ENV=='review-gate-unconfigured' or ORIGIN.endswith('.invalid') or
            os.environ.get('REVIEW_GATE_CONFIRM')!=ENV):
        raise RuntimeError('未启用云操作。请阅读 docs/deployment.md；本机演示只需 npm start。')
