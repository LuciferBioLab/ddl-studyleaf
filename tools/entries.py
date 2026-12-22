"""Manual, internal test entries only. No hosting API or automatic redirects."""
import re
from pathlib import Path
from subjects import SUBJECTS, catalog
from cloud import CONFIG
URL=CONFIG['functions'][0]['envVariables']['LAB_ORIGIN']+'/review-lab/'

def book_url(sub):
    if sub not in SUBJECTS:raise ValueError('不支持该科目')
    return URL+'book/'+sub+'/index.html'


def entry(sub):
    if sub not in SUBJECTS:raise ValueError('不支持该科目')
    return render_entry(SUBJECTS[sub])


def render_entry(profile):
    """Offline preview. An unregistered profile does not enable logins or remote uploads."""
    if SUBJECTS.get(profile.code)!=profile:
        catalog([*SUBJECTS.values(),profile])
    if profile.layout=='html':
        return (f'<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{profile.name}</title><body style="text-align:center;padding:15vh 1rem;font:18px system-ui;background:#f1f6f3"><h1>{profile.name}</h1><a rel="noreferrer" href="{URL}book/{profile.code}/index.html">进入学习 →</a></body></html>').encode()
    html=Path(__file__).with_name('entry.html').read_bytes().decode('utf8').replace('{{LAB_BASE}}', URL)
    # Full labels and short labels are separate: 妇科2 must never become 妇科2学.
    html=re.sub('妇产科学?',lambda m:profile.name if m.group().endswith('学') else profile.name.removesuffix('学'),html)
    if profile.code=='gyn2':
        html=html.replace('请用之前答题的浏览器导出旧记录。','本站旧版妇产科和二次答疑曾共用学习记录。请用原浏览器导出，确认后再恢复到妇科2。')
    replacements=[(URL+'book/gyn/index.html',URL+'book/'+profile.code+'/index.html'),
                  ('gyn.final.expanded.v1',profile.source_key)]
    if profile.layout=='im':
        replacements.extend([('我的 → 恢复记录','我的 → 导入进度'),('!value?.q||!value?.g','value?.v!==1||!value.ans'),
                             ('new Blob([text]',"new Blob([JSON.stringify({course:'"+profile.envelope+"',data:value})]")])
    for old,new in replacements:
        if old not in html:raise ValueError('测试入口模板已改变，需要重新核对。')
        html=html.replace(old,new)
    return html.encode('utf8')
