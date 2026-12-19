"""Read-only checks of the two synthetic layouts; no cloud credentials needed."""
import hashlib
import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from source_check import inspect_book, sources, check_path, unit_args


class SourceTests(unittest.TestCase):
    def test_existing_books_unchanged_and_all_units_parse(self):
        for subject, book in sources().items():
            with self.subTest(subject=subject):
                before = hashlib.sha256(book.read_bytes()).hexdigest()
                info = inspect_book(book, subject)
                self.assertEqual(info["sha256"], before)
                self.assertEqual(hashlib.sha256(book.read_bytes()).hexdigest(), before)
                expected = (2, 3, 1) if subject == "im" else (2, 13, 1)
                self.assertEqual((info["questions"], info["units"], info["images"]), expected)
                self.assertTrue(info["embedded_data"] and info["static_fallback"])
                self.assertNotIn("<script", json.dumps(info))

    def test_only_book_files_allowed(self):
        for name in ['../index.html', 'pages/../file.webp', 'read.html/other', 'text/a.js.txt',
                     'pages\\a.png', '/pages/a.png', 'text/%2e.js', 'text/a..b.js', '.env']:
            with self.subTest(name=name), self.assertRaises(ValueError):
                check_path(name)

    def test_input_scripts_are_parsed_as_data_not_executed(self):
        self.assertEqual(unit_args('window.imStudyUnit("1",{"k":"v"});', 'im', '1', None)[1]['k'], 'v')
        for body in ['window.imStudyUnit("1",{});alert(1);', 'window.imStudyUnit("2",{});',
                     'window.imStudyUnit("1",undefined);', 'window.someOtherFunction("1",{});']:
            with self.assertRaises(ValueError):
                unit_args(body, 'im', '1', None)
        with self.assertRaises(ValueError):
            unit_args('window.gynPart("abc","a01","body",{});', 'gyn', 'abc-a01', 'other')

    def test_unrecognized_archive_rejected(self):
        with TemporaryDirectory() as td:
            path = Path(td) / 'test.zip'
            with ZipFile(path, 'w') as f:
                f.writestr('index.html', '<p>test</p>')
            with self.assertRaises(ValueError):
                inspect_book(path, 'im')

if __name__ == '__main__':
    unittest.main()
