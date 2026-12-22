"""Windows CurrentUser data protection. No service keys in the web project or chat."""
import ctypes as ct
from ctypes import wintypes as w
import os, json, secrets, time, hashlib, hmac
from pathlib import Path
from settings import PROFILE

from cloud import ENV

# Do not reuse another project or deployment's local keys.
HOME = PROFILE/'vault'/ENV

class Blob(ct.Structure):
    _fields_=[('size',w.DWORD),('data',ct.POINTER(ct.c_ubyte))]

def protect(data, encrypt):
    buf=(ct.c_ubyte*len(data)).from_buffer_copy(data)
    source=Blob(len(data),buf); out=Blob()
    crypt=ct.WinDLL('crypt32',use_last_error=True)
    method=crypt.CryptProtectData if encrypt else crypt.CryptUnprotectData
    if not method(ct.byref(source),None,None,None,None,1,ct.byref(out)):
        raise ct.WinError(ct.get_last_error())
    try:return ct.string_at(out.data,out.size)
    finally:ct.windll.kernel32.LocalFree(out.data)

def save(name, data):
    HOME.mkdir(exist_ok=True,parents=True)
    with (HOME/(name+'.dpapi')).open('xb') as f:f.write(protect(data,True))

def load(name):return protect((HOME/(name+'.dpapi')).read_bytes(),False)

def master():return load('review-lab-v1')

def ticket():
    x=str(int(time.time()//120)); nonce=secrets.token_hex(4).upper()
    mac=hmac.new(master(),('admin:'+x+':'+nonce).encode(),hashlib.sha256).hexdigest()[:12].upper()
    return nonce+'-'+mac

if __name__=='__main__':
    if not (HOME/'review-lab-v1.dpapi').exists():
        if input('仅限全新空环境；已有系统必须恢复原密钥。输入 NEW '+ENV+' 确认：')!='NEW '+ENV:raise SystemExit(1)
        save('review-lab-v1',secrets.token_bytes(32))
    assert len(master())==32 and ticket()!=ticket()
    print('本机账户加密保护已验证。')
