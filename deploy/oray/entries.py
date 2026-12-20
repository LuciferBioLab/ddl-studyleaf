"""Manual, internal test entries only. No hosting API or automatic redirects."""
from pathlib import Path
from tools.shared.subjects import SUBJECTS, catalog
from tools.shared.settings import ORIGIN
URL=ORIGIN+'/review-lab/'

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
    html=Path(__file__).with_name('entry-template.html').read_bytes().decode('utf8')
    replacements=[('https://study.example.invalid/review-lab/book/gyn/index.html',URL+'book/'+profile.code+'/index.html'),
                  ('妇产科',profile.name.removesuffix('学')),('gyn.final.expanded.v1',profile.storage)]
    if profile.layout=='im':
        replacements.extend([('我的 → 恢复记录','我的 → 导入进度'),('!value?.q||!value?.g','value?.v!==1||!value.ans'),
                             ('new Blob([text]',"new Blob([JSON.stringify({course:'"+profile.envelope+"',data:value})]")])
    for old,new in replacements:
        if old not in html:raise ValueError('测试入口模板已改变，需要重新核对。')
        html=html.replace(old,new)
    return html.encode('utf8')
