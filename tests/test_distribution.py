"""Only local file/configuration checks. Never loads a personal configuration or calls a CLI."""
from pathlib import Path
import json
import sys
import unittest
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
import os,tempfile,uuid
os.environ['STUDYLEAF_HOME']=str(Path(tempfile.gettempdir())/('studyleaf-'+uuid.uuid4().hex))
sys.path.insert(0, str(ROOT / 'tools'))


class DistributionTests(unittest.TestCase):
    def test_windows_entry_points(self):
        self.assertEqual([p.name for p in ROOT.glob('*.cmd')], ['启动管理系统.cmd'])
        shortcuts = ROOT / 'scripts' / 'windows'
        self.assertEqual(len(list(shortcuts.glob('*.cmd'))), 7)
        for path in shortcuts.glob('*.cmd'):
            with self.subTest(script=path.name):
                script = path.read_text(encoding='utf8')
                self.assertIn(r'cd /d "%~dp0..\.."', script)
                if 'powershell.exe' in script:
                    self.assertIn(r'-File "%~dp0..\..\start.ps1"', script)
                for line in script.splitlines():
                    if line.startswith('call :py '):
                        self.assertTrue((ROOT / line.split()[2].replace('\\', '/')).is_file())

    def test_template_is_not_a_deployment(self):
        from settings import read_config
        with TemporaryDirectory() as tmp:
            file = Path(tmp) / 'cloudbaserc.json'
            with self.assertRaises(ValueError):
                read_config(file)
            cfg = json.loads((ROOT / 'cloudbaserc.example.json').read_bytes())
            file.write_text(json.dumps(cfg), encoding='utf8')
            with self.assertRaises(ValueError):
                read_config(file)
            cfg['envId'] = 'demo-check-123'
            env = cfg['functions'][0]['envVariables']
            for bad in ['http://demo.test', 'https://demo.test/page', 'https://u:p@demo.test', 'https://demo.test/']:
                env['LAB_ORIGIN'] = bad
                file.write_text(json.dumps(cfg), encoding='utf8')
                with self.assertRaises(ValueError):
                    read_config(file)
            env['LAB_ORIGIN'] = 'https://demo.test'
            file.write_text(json.dumps(cfg), encoding='utf8')
            self.assertEqual(read_config(file), cfg)

    def test_default_catalog_has_no_remote_personal_links(self):
        from subjects import SUBJECTS, catalog
        default = [SUBJECTS[k] for k in ('im', 'gyn', 'gyn2')]
        self.assertEqual(len(catalog(default)), 3)
        self.assertTrue(all(not p.drop for p in default))
        self.assertEqual(len({p.storage for p in default}), 3)

    def test_source_paths_and_duplicate_keys(self):
        from source_check import check_path, strict_json
        for path in ['../index.html', 'pages/../index.html', 'read.exe', 'text/1.js.bak']:
            with self.assertRaises(ValueError):
                check_path(path)
        with self.assertRaises(ValueError):
            strict_json('{"id": 1, "id": 2}')
        check_path('pages/demo.png')
        check_path('text/1.js')


if __name__ == '__main__':
    unittest.main()
