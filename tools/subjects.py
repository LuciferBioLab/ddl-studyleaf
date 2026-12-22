"""Reviewed course profiles. Resolving a Drop link is local and never authorizes a deployment."""
from dataclasses import dataclass
import re,json,hashlib
from pathlib import Path
from settings import PROFILE

@dataclass(frozen=True)
class Subject:
    code: str
    name: str
    drop: str
    storage: str
    layout: str  # The book/export format, independent of the subject code.
    envelope: str = ''
    # Only used on the original Drop origin and when adapting a reviewed source ZIP.
    original_storage: str = ''

    @property
    def dynamic(self):
        return bool(re.fullmatch('d[a-f0-9]{12}',self.code))

    @property
    def source_key(self):
        return self.original_storage or self.storage


def drop_url(url):
    if not isinstance(url, str) or not re.fullmatch(r'https://gicp\.fun/s/[a-z0-9]{6,32}/?', url):
        raise ValueError('请只提供完整的花生壳 Drop 链接，链接后不要附带文字。')
    return url.removesuffix('/')


def catalog(profiles):
    result = {}
    for p in profiles:
        if (not re.fullmatch(r'[a-z][a-z0-9_]{1,23}', p.code) or p.code in ('all','admin','api')
                or not re.fullmatch(r'[\u4e00-\u9fffA-Za-z][\u4e00-\u9fffA-Za-z0-9]{0,20}', p.name)
                or not re.fullmatch(r'[a-zA-Z0-9._-]{1,80}', p.storage) or p.storage.startswith('rl-')
                or not re.fullmatch(r'[a-zA-Z0-9._-]{1,80}',p.source_key) or p.source_key.startswith('rl-')
                or p.layout not in ('im','gyn','html') or (p.layout=='gyn' and p.envelope)
                or (p.layout=='im' and not re.fullmatch(r'[a-zA-Z0-9._-]{1,60}',p.envelope))):
            raise ValueError('科目标识、名称、学习记录键或资料格式无效。')
        address = drop_url(p.drop) if p.drop else ''
        if any(p.code==old.code or p.name==old.name or (address and old.drop and address==drop_url(old.drop))
               or p.storage==old.storage or (p.envelope and p.envelope==old.envelope) for old in result.values()):
            raise ValueError('科目、原网址、学习记录键和导出标记必须独立。')
        result[p.code] = p
    return result


REGISTRY = PROFILE/'subjects'
LINKS=PROFILE/'links.json'
links=json.loads(LINKS.read_bytes()) if LINKS.exists() else {}
BLOCKED=set(links.get('retired',[]))  # Optional local block list of retired Drop slugs.
def code_for(url):
    return 'd'+hashlib.sha256(drop_url(url).encode()).hexdigest()[:12]

def registered():
    for file in sorted(REGISTRY.glob('d*.json')):
        p=Subject(**json.loads(file.read_bytes()))
        if not p.dynamic or p.code!=file.stem:
            raise ValueError('本机接入记录异常，请核对 '+file.name)
        yield p

# Only register after verifying the source, ownership, backup and server allowlist.
_defaults = catalog([
    Subject('gyn','妇产科学','','gyn.final.expanded.v1','gyn'),
    Subject('gyn2','妇科2','','gyn2.final.expanded.v1','gyn',original_storage='gyn.final.expanded.v1'),
    Subject('im','内科学','','im-final-ipad-v1','im','im-final-ipad'),
    *registered(),
])


from dataclasses import replace
if set(links)-set(_defaults)-{'retired'}:raise ValueError('入口映射含未知科目')
SUBJECTS=catalog([replace(p,drop=links.get(p.code,p.drop)) for p in _defaults.values()])

if any(p.drop and p.drop.rsplit('/',1)[-1] in BLOCKED for p in SUBJECTS.values()):raise ValueError('链接已停用')

def by_drop(url):
    address = drop_url(url)
    for profile in SUBJECTS.values():
        if profile.drop and drop_url(profile.drop)==address:
            return profile
    raise ValueError('未登记的科目地址。先核对原资料和学习记录格式，不能自动接入。')
