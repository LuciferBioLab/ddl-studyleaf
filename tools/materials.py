"""Build a private release inventory in memory. Never unpack into the public Drop directory."""
from hashlib import sha256
import json, re

def adapt_html(b):
    s=b.decode('utf-8-sig')
    if not (s.count('<script>')==s.count('</body>')==s.count('</head>')==1) or '%%NONCE%%' in s:raise ValueError('首页脚本结构变化')
    s=re.sub(r'href="read\.html">打开(?:内科学)?静态阅读版</a>', 'href="/review-lab/">返回授权入口</a>',s)
    s=s.replace('，查看全部题解与教材图片。','，验证学习权限。').replace('静态阅读版','学习入口')
    if 'read.html' in s or re.search(r'(?:src|href)=["\']https?://',s):raise ValueError('必须先审核外部入口')
    b=s.encode('utf8')
    return b

def release(files):
    hashes={name:sha256(raw).hexdigest() for name,raw in files.items()}
    material=json.dumps(hashes,sort_keys=True,separators=(',',':')).encode()
    return {'prefix':'books-'+sha256(material).hexdigest()[:16],'files':hashes,'mode':'books'}
