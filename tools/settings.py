"""Read a deployment configuration only for the optional Windows tools."""
import json, os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOOL_MODULES = ROOT / 'operators' / 'node_modules'


PROFILE = Path(os.environ.get('STUDYLEAF_HOME') or Path(os.environ.get('LOCALAPPDATA',Path.home())) / 'DDL-StudyLeaf' / json.loads((ROOT/'package.json').read_bytes())['name']).resolve()
if PROFILE == ROOT or ROOT in PROFILE.parents:
    raise ValueError('私有配置必须存放在仓库外')
CONFIG_FILE = PROFILE / 'cloudbaserc.json'

def read_config(path=CONFIG_FILE):
    if not path.is_file():
        raise ValueError('请先将 cloudbaserc.example.json 复制为 cloudbaserc.json 并配置你自己的环境。')
    try:
        config = json.loads(path.read_text(encoding='utf-8-sig'))
        fn, = config['functions']
        env = fn['envVariables']
        origin = env['LAB_ORIGIN']
        if not (re.fullmatch(r'[a-z0-9][a-z0-9-]{1,62}', config['envId'])
                and re.fullmatch(r'[a-z]{2}-[a-z0-9-]+', config['region'])
                and set(config)=={'envId','region','functionRoot','functions'}
                and set(env)=={'LAB_ORIGIN','CLOUDBASE_APIKEY','LAB_SEAL'}
                and config['functionRoot'] == './functions'
                and fn['name'] == 'review-lab' and fn['type'] == 'HTTP'
                and env['CLOUDBASE_APIKEY'] == '{{env.LAB_SERVER_KEY}}'
                and env['LAB_SEAL'] == '{{env.LAB_SEAL_KEY}}'
                and re.fullmatch(r'https://[a-z0-9-]+(?:[.][a-z0-9-]+)+', origin)
                and not origin.endswith('.invalid')):
            raise ValueError()
    except (TypeError, KeyError, ValueError):
        raise ValueError('请核对环境 ID、区域、HTTPS 域名（不带路径）和原有凭据占位符。') from None
    return config
