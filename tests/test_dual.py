"""Local checks only: no paid services or visits to public shares."""
import sys, unittest, tempfile, re
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
import publish

class Dual(unittest.TestCase):
    def test_im_bootstrap_is_explicit_private_and_one_time(self):
        with (tempfile.TemporaryDirectory() as tmp, patch.object(publish,'VAULT',Path(tmp)),
              patch.object(publish,'check'),patch.object(publish,'check_private') as private,
              patch.object(publish,'history',return_value=[]) as rows,
              patch.object(publish,'key',return_value='test'),patch.object(publish.httpx,'Client')):
            with self.assertRaises(ValueError):publish.Library('im')
            publish.Library('im',initialize_im_test=True).close()
            private.assert_called()
            with patch.object(publish,'BUCKET','other'):
                with self.assertRaises(ValueError):publish.Library('im',initialize_im_test=True)
            rows.return_value=[{'version':'b'*64,'active':'true'}]
            with self.assertRaises(ValueError):publish.Library('im',initialize_im_test=True)
            self.assertEqual(publish.Library('im').old,'b'*64)
            self.assertEqual(publish.Library('gyn').old,'b'*64)

    def test_two_private_launchers_use_original_storage(self):
        from entries import entry
        from entries import book_url
        for sub,other in [('gyn','im'),('im','gyn')]:
            html=entry(sub).decode('utf8')
            self.assertEqual(re.findall(r'<a\b[^>]*?href="([^"]+)"',html),[book_url(sub)])
            self.assertEqual(book_url(sub),publish.ORIGIN+publish.BASE+'/book/'+sub+'/index.html')
            self.assertIn(publish.KEYS[sub],html)
            self.assertNotIn(publish.KEYS[other],html)
            self.assertIn('内部测试',html)
            self.assertEqual(html.count('https://'),1)
            self.assertNotRegex(html,r'(?i)location\s*[.=]|refresh|<form|<input|<iframe|<img|fetch\(|xmlhttprequest|setInterval|id="data"|read\.html|pages/|text/|/api/|rlLearn|demogyn|demoim|retiredsite')
        self.assertIn("course:'im-final-ipad',data:value",entry('im').decode())
        self.assertIn('我的 → 导入进度',entry('im').decode())
        self.assertIn(book_url('gyn').encode(), entry('gyn'))
        with self.assertRaises(ValueError):entry('all')
        with self.assertRaises(ValueError):book_url('../admin')
