"""Check the reproducible offline bundle and synthetic fixture consistency."""
from pathlib import Path
from html.parser import HTMLParser
import csv
import hashlib
import json
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]

class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.external = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'script' and attrs.get('src'):
            self.external.append(attrs['src'])
        if tag == 'link' and attrs.get('rel') == 'stylesheet':
            self.external.append(attrs.get('href'))

class DistributionTests(unittest.TestCase):
    def test_build_is_reproducible(self):
        target = ROOT / 'dist/site-inspection-reporter.html'
        before = target.read_bytes()
        subprocess.run([sys.executable, str(ROOT / 'scripts/build.py')], check=True,
                       stdout=subprocess.DEVNULL)
        self.assertEqual(before, target.read_bytes())

    def test_offline_bundle(self):
        text = (ROOT / 'dist/site-inspection-reporter.html').read_text(encoding='utf-8')
        parser = Assets()
        parser.feed(text)
        self.assertEqual(parser.external, [])
        self.assertIn('载入抓拍表', text)
        self.assertNotIn('const DEMO=', text)
        for marker in ('STYLE', 'ENGINE', 'APP', 'XLSX'):
            self.assertNotIn('/*' + marker + '*/', text)

    def test_vendor_checksum(self):
        actual = hashlib.sha256((ROOT / 'vendor/xlsx.full.min.js').read_bytes()).hexdigest()
        self.assertEqual(actual, 'cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41')

    def test_csv_and_json_examples_match(self):
        expected = json.loads((ROOT / 'examples/site_inspections.json').read_text(encoding='utf-8'))
        with (ROOT / 'examples/site_inspections.csv').open(encoding='utf-8-sig', newline='') as stream:
            actual = list(csv.DictReader(stream))
        for row in actual:
            row['ai_confidence'] = float(row['ai_confidence'])
        self.assertEqual(actual, expected)
        self.assertTrue(all(row['record_id'].startswith('SAMPLE-') for row in actual))

if __name__ == '__main__':
    unittest.main()
