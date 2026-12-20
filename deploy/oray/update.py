"""Rebuild one safe launcher and preview the update by default."""
import argparse
import re
import shutil
import subprocess
from pathlib import Path
from deploy.oray.build_entry import build
from deploy.oray.entries import book_url
from tools.shared.subjects import SUBJECTS


def command(subject, resource, apply=False):
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,100}', resource) or resource.startswith('-'):
        raise ValueError('只接受资源 ID，不能填 URL 或选项')
    if '.invalid/' in book_url(subject):
        raise ValueError('先设置 REVIEW_GATE_ORIGIN 为已核对的学习来源')
    cli = shutil.which('hsk-cli')
    if not cli:
        raise RuntimeError('请先安装 @aweray/hsk-cli')
    if cli.lower().endswith(('.bat', '.cmd')):
        # Use the npm-installed JS entry directly, without a shell wrapper.
        js = Path(cli).parent / 'node_modules/@aweray/hsk-cli/bin/hsk-cli.js'
        prefix = ['node', str(js.resolve(strict=True))]
    else:
        prefix = [cli]
    archive = build(subject)
    return [*prefix, 'file-hosting', 'update', str(archive), '--resource-id', resource,
            *([] if apply else ['--dry-run'])]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('subject', choices=sorted(SUBJECTS))
    parser.add_argument('--resource-id', required=True)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    cmd = command(args.subject, args.resource_id, args.apply)
    print('目标科目', args.subject, book_url(args.subject), '资源', args.resource_id)
    if args.apply and input('核对账户、科目、资源和备份后，再输入资源 ID 确认更新：') != args.resource_id:
        raise SystemExit('取消更新')
    subprocess.run(cmd, check=True)
