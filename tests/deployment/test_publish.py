import unittest
from unittest.mock import patch
from deploy.oray import update
from deploy.cloudbase import deploy
from tools.shared import cloud


class PublishTests(unittest.TestCase):
    def test_drop_rejects_demo_and_untrusted_id(self):
        with self.assertRaises(ValueError):
            update.command('im', '--help')
        with patch.object(update, 'book_url', return_value='https://host.invalid/book'):
            with self.assertRaises(ValueError):
                update.command('im', '123')

    def test_drop_defaults_to_preview(self):
        with (patch.object(update, 'book_url', return_value='https://example.org/book'),
              patch.object(update.shutil, 'which', return_value='/bin/hsk-cli'),
              patch.object(update, 'build', return_value='one.zip')):
            preview = update.command('gyn', '123')
            self.assertEqual(preview, ['/bin/hsk-cli', 'file-hosting', 'update', 'one.zip',
                                      '--resource-id', '123', '--dry-run'])
            self.assertEqual(update.command('gyn', '123', True), preview[:-1])

    def test_sample_manifest(self):
        import json
        self.assertEqual(json.loads((deploy.SRC / 'manifest.json').read_text())['files'],
                         deploy.inventory())

    def test_cloud_rejects_overrun(self):
        env = dict(EnvId=cloud.ENV, Status='NORMAL', PackageId='baas_trial',
                   BillingInfo=dict(PackageId='baas_trial', IsAutoRenew=False, EnableOverrun=True))
        with patch.object(cloud, 'tcb', side_effect=[env, {}]):
            with self.assertRaises(RuntimeError):
                cloud.verify()
