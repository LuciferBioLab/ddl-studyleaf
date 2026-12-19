"""Reviewed course profiles. Resolving a Drop link is local and never authorizes a deployment."""
from dataclasses import dataclass
import re

@dataclass(frozen=True)
class Subject:
    code: str
    name: str
    drop: str
    storage: str
    layout: str  # The book/export format, independent of the subject code.
    envelope: str = ''


def drop_url(url):
    if not isinstance(url, str) or not re.fullmatch(r'https://(?:share\.example\.invalid|gicp\.fun)/s/[a-z0-9]{6,32}/?', url):
        raise ValueError('请只提供完整的花生壳 Drop 链接，链接后不要附带文字。')
    return url.removesuffix('/')


def catalog(profiles):
    result = {}
    for p in profiles:
        if (not re.fullmatch(r'[a-z][a-z0-9_]{1,23}', p.code) or p.code in ('all','admin','api')
                or not re.fullmatch(r'[\u4e00-\u9fffA-Za-z0-9]{1,20}学', p.name)
                or not re.fullmatch(r'[a-zA-Z0-9._-]{1,80}', p.storage) or p.storage.startswith('rl-')
                or p.layout not in ('im','gyn') or (p.layout=='gyn' and p.envelope)
                or (p.layout=='im' and not re.fullmatch(r'[a-zA-Z0-9._-]{1,60}',p.envelope))):
            raise ValueError('科目标识、名称、学习记录键或资料格式无效。')
        address = drop_url(p.drop)
        if any(p.code==old.code or p.name==old.name or address==drop_url(old.drop)
               or p.storage==old.storage or (p.envelope and p.envelope==old.envelope) for old in result.values()):
            raise ValueError('科目、原网址、学习记录键和导出标记必须独立。')
        result[p.code] = p
    return result


# Only register after verifying the source, ownership, backup and server allowlist.
SUBJECTS = catalog([
    Subject('gyn','妇产科学','https://share.example.invalid/s/demogyn','gyn.final.expanded.v1','gyn'),
    Subject('im','内科学','https://share.example.invalid/s/demoim','im-final-ipad-v1','im','im-final-ipad'),
])


def by_drop(url):
    address = drop_url(url)
    for profile in SUBJECTS.values():
        if drop_url(profile.drop)==address:
            return profile
    raise ValueError('未登记的科目地址。先核对原资料和学习记录格式，不能自动接入。')
