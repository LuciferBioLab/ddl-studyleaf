"""Offline-only checks: no account, external URL or cloud write."""
import sys, unittest, tempfile, json
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile
from tools.materials import publish
from tools.shared import settings
from tools.materials.course import prepare, read_input, sources, sha

class Release(unittest.TestCase):
    def test_offline_entry_contains_exactly_one_html(self):
        from deploy.oray import build_entry as entry
        from deploy.oray.entries import book_url
        with tempfile.TemporaryDirectory() as t:
            for sub in ['gyn','im']:
                with ZipFile(entry.build(sub,Path(t))) as z:
                    self.assertEqual(z.namelist(),['index.html'])
                    html=z.read('index.html').decode()
                    self.assertIn(book_url(sub),html)
                    self.assertNotIn('id="data"',html)
            with patch.object(entry,'entry',return_value=b'<script>fetch("/bad")</script>'):
                with self.assertRaises(ValueError):entry.build('gyn',Path(t))

    def test_default_cloud_is_disabled_even_if_confirmation_matches(self):
        with patch.object(settings,'ENV','review-gate-unconfigured'),patch.dict(settings.os.environ,REVIEW_GATE_CONFIRM='review-gate-unconfigured'):
            with self.assertRaises(RuntimeError):settings.require_cloud()

    def test_failed_post_check_restores_pointer_and_one_changed_file(self):
        with tempfile.TemporaryDirectory() as t:
            path=Path(t);lib=publish.Library.__new__(publish.Library);lib.path=path;lib.sub='gyn'
            raw=read_input(sources()['gyn']);files,m=prepare('gyn',raw)
            old=lib.old=lib.backup(files,m);lib.rows=[dict(active='true',version=old)]
            new_html=path/'new.html';new_html.write_bytes(raw['index.html'].replace(b'</title>',b' v2</title>'))
            objects={};changes=[];head=[old]
            def remote(name,upload=None):
                if upload is not None:
                    self.assertEqual(name.split('/')[-1],sha(upload));objects[name]=upload
                return objects[name]
            def switch(sub,prior,v,disable=False):
                self.assertEqual((sub,prior),('gyn',head[0]));changes.append((prior,v,disable));head[0]=v
            def fail(): raise RuntimeError('synthetic post-check failure')
            lib.remote=remote;lib.permissions=lambda *args:None;lib.probe=lambda *args:None
            with patch.multiple(publish,REPORTS=path,check=lambda:None,test_local=lambda *_:None,
                                history=lambda sub:[dict(active='true',version=head[0])],switch=switch):
                with self.assertRaisesRegex(RuntimeError,'synthetic post-check failure'):
                    lib.publish(new_html,after=fail)
            self.assertEqual(len([k for k in objects if k.startswith('objects/')]),1)
            self.assertEqual(len([k for k in objects if k.startswith('manifests/')]),1)
            self.assertEqual(len(changes),2);self.assertEqual(changes[1],(changes[0][1],old,True))
            self.assertEqual(head,[old]);self.assertEqual(lib.snapshot(old),(files,m))
            report=json.loads(next(path.glob('资料切换-*.json')).read_text('utf8'))
            self.assertTrue(report['restored']);self.assertFalse(report['passed'])
