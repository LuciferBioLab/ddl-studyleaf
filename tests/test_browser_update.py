"""Offline preflight for a new Drop site, and for HTML replacement of existing books."""
import sys, unittest, tempfile
from pathlib import Path
from zipfile import ZipFile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from course import adapt_progress, prepare, read_input, sources

class BrowserProgress(unittest.TestCase):
    def test_reject_changed_storage_even_if_old_key_in_comment(self):
        for sub,key in [('gyn','gyn.final.expanded.v1'),('im','im-final-ipad-v1')]:
            with ZipFile(sources()[sub]) as z: original=z.read('index.html')
            for raw in [original,adapt_progress(original,sub)]:
                changed=raw.replace(key.encode(),b'reset-the-key')+f'<!--{key}-->'.encode()
                with self.subTest(sub=sub,version='adapted' if b'function rlProgress' in raw else 'source'):
                    with self.assertRaisesRegex(ValueError,'学习记录'):adapt_progress(changed,sub)

    def test_stop_if_new_script_wipes_browser_data(self):
        with ZipFile(sources()['im']) as z: raw=adapt_progress(z.read('index.html'),'im')
        for action in [b'localStorage.clear();',b'window.localStorage.removeItem(storeKey);',b'localStorage.setItem(storeKey,"{}");',b'localStorage.setItem("rl-browser-v1","reset");']:
            with self.subTest(action=action),self.assertRaisesRegex(ValueError,'学习记录|浏览器'):
                adapt_progress(raw.replace(b'<script>',b'<script>'+action),'im')

    def test_windows_resave_of_protected_page_preserves_key_guard(self):
        with ZipFile(sources()['im']) as z: raw=adapt_progress(z.read('index.html'),'im')
        crlf=raw.replace(b'\r\n',b'\n').replace(b'\n',b'\r\n')
        self.assertEqual(adapt_progress(crlf,'im'),crlf)

    def test_style_only_uses_current_assets_and_preserves_ids(self):
        with tempfile.TemporaryDirectory() as tmp:
            file=Path(tmp)/'修改后的页面.html'
            for sub in ('im','gyn'):
                raw=read_input(sources()[sub]);current,old=prepare(sub,raw)
                file.write_bytes(raw['index.html'].replace(b'</head>',b'<style>h1{letter-spacing:.01em}</style></head>'))
                _,new=prepare(sub,read_input(file,current),old)
                self.assertEqual([k for k in new['files'] if new['files'][k]!=old['files'][k]],['index.html'])
                self.assertEqual(old['questions'],new['questions'])
                self.assertEqual(old['retired'],new['retired'])

class CourseProfiles(unittest.TestCase):
    def test_no_network_or_implicit_registration(self):
        from subjects import by_drop, SUBJECTS
        for sub,slug in [('gyn','demogyn'),('im','demoim')]:
            self.assertIs(by_drop('https://share.example.invalid/s/'+slug+'/'), SUBJECTS[sub])
        for url in ['https://share.example.invalid/s/unknown','https://share.example.invalid/s/sampleold','http://share.example.invalid/s/demogyn','https://share.example.invalid/s/demoim?next=bad','https://share.example.invalid.example/s/demoim','https://share.example.invalid/s/demoim内科']:
            with self.assertRaises(ValueError):by_drop(url)

    def test_new_course_template_is_local_only_and_cannot_collide(self):
        from dataclasses import replace
        from subjects import catalog,SUBJECTS
        from entries import render_entry,book_url
        im=SUBJECTS['im']
        candidate=replace(im,code='surgery',name='外科学',storage='surgery-final-v1',drop='https://share.example.invalid/s/abc123',envelope='surgery-final')
        group=catalog([*SUBJECTS.values(),candidate]);self.assertEqual(len(group),3)
        html=render_entry(candidate).decode()
        for term in ['外科学','/book/surgery/index.html','surgery-final-v1',"course:'surgery-final'"]:self.assertIn(term,html)
        for term in ['im-final-ipad','内科学','gyn.final','abc123','id="data"']:self.assertNotIn(term,html)
        with self.assertRaises(ValueError):book_url(candidate.code)
        for prop in [dict(storage=im.storage),dict(drop=im.drop+'/'),dict(code='all'),dict(code='../admin'),dict(code=im.code),dict(storage='rl-browser-v1'),dict(layout='unknown'),dict(envelope=im.envelope)]:
            with self.subTest(prop=prop),self.assertRaises(ValueError):catalog([im,replace(candidate,**prop)])
