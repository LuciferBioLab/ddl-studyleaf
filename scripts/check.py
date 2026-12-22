"""Review staged objects only. Never print a matching credential."""
import base64
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = re.compile(
    r'(^|/)(\.private|\.env(?!\.example$)[^/]*|cloudbaserc\.json|links\.json|'
    r'approved-templates\.json|node_modules|\.venv|__pycache__|logs|backups|versions|reports)(/|$)'
    r'|\.(csv|key|pem|leafkey|rlb|dpapi|zip|log|bak|dump)$', re.I)
SECRET = re.compile(
    rb'AKID[0-9A-Za-z]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY|https://(?:gicp|ficp)\.fun/s/[a-z0-9]{6,}'
    rb'|[a-z]:[\\/]+Users[\\/]|github_pat_[A-Za-z0-9_]{24,}|(?:[A-HJ-NP-Z2-9]{6}-){3}[A-HJ-NP-Z2-9]{6}'
    rb'|https://[a-z0-9-]+\.api\.tcloudbasegateway\.com\b', re.I)
EMBED = re.compile(rb'data:(?:image/(?:png|webp)|text/html);base64,([A-Za-z0-9+/]+=*)')


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def sensitive(data):
    # Search the decoded bytes, not arbitrary character sequences in Base64.
    return bool(SECRET.search(EMBED.sub(lambda m: base64.b64decode(m[1], validate=True), data)))


if __name__ == '__main__':
    paths = git('ls-files', '-z').decode().rstrip('\0').split('\0')
    issues = []
    for name in paths:
        data = git('show', ':' + name)
        if PRIVATE.search(name) or len(data) > 5 * 1024**2 or sensitive(data):
            issues.append(name)
    print('Index:', len(paths), 'files;', len(issues), 'require review')
    if issues:
        print(*issues, sep='\n')
        sys.exit(1)
