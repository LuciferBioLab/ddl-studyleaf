"""Build the release inventory from the reviewed Git index."""
import hashlib
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def manifest():
    for name in git('ls-files', '-z').decode('utf8').split('\0'):
        if not name or name == 'SHA256SUMS':
            continue
        if '\n' in name or '\r' in name:
            raise ValueError('Unsupported filename')
        data = git('show', ':' + name)
        if name.endswith('.cmd'):
            data = data.replace(b'\r\n', b'\n').replace(b'\n', b'\r\n')
        yield f'{hashlib.sha256(data).hexdigest()}  {name}\n'


if __name__ == '__main__':
    (ROOT / 'SHA256SUMS').write_bytes(''.join(manifest()).encode('utf8'))
