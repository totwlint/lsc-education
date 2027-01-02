"""Maintenance checks for original-source lookup and retry behaviour. No network."""
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase, main
from unittest.mock import patch
import runpy

here = Path(__file__).resolve().parent
read = runpy.run_path(str(here / 'read-v3.py'))
collect = runpy.run_path(str(here / 'collect-v3.py'))


class SourceTests(TestCase):
    def test_assessments(self):
        notes = list(read['rows'](here / 'paper-notes-v3.jsonl'))
        self.assertEqual(len(notes), 47)
        for row in notes:
            result = read['lookup'](row['id'])
            self.assertEqual(result['id'], row['loc'].split()[0])
            self.assertTrue(0 < len(result['text']) <= 480)

    def test_short_extracts(self):
        for key in ('CN24', 'EN25', 'GZ23', 'P9', 'M9A', 'M9B', 'EN9B'):
            self.assertEqual(read['lookup'](key)['id'], key)
        for key in ('../school.sqlite', 'view-2025-4', 'EN25/../EN25'):
            with self.assertRaises(ValueError):
                read['lookup'](key)

    def test_cache_and_tampering(self):
        source = next(x for x in collect['sources'] if x[0] == 'M9A')
        page = ('<html><title>九年级</title><body><p>九年级数学</p><p>' +
                '模拟数据' * 60 + '</p></body></html>200').encode()
        with TemporaryDirectory() as tmp, patch('subprocess.run') as curl:
            with patch.dict(collect['load'].__globals__, folder=Path(tmp)), \
                 patch.dict(read['lookup'].__globals__, cache=Path(tmp)):
                curl.return_value = SimpleNamespace(stdout=page, returncode=0)
                self.assertIsInstance(collect['load'](source)[1], int)
                self.assertEqual(collect['load'](source)[1], 'verified')
                self.assertEqual(read['lookup']('M9A', 'L1')['text'], '九年级数学')
                (Path(tmp) / 'M9A.jsonl').write_bytes(b'changed')
                with self.assertRaises(ValueError):
                    read['lookup']('M9A', 'L1')
                self.assertEqual(collect['attempt'](source)[1], 'check source or cache')
                curl.assert_called_once()

    def test_access_barriers(self):
        with TemporaryDirectory() as tmp, patch('subprocess.run') as curl:
            with patch.dict(collect['load'].__globals__, folder=Path(tmp)):
                row = collect['sources'][0]
                curl.return_value = SimpleNamespace(stdout=b'000', returncode=28)
                self.assertEqual(collect['load'](row)[1], 'failed')
                curl.return_value = SimpleNamespace(stdout='<title>登录</title>200'.encode(), returncode=0)
                self.assertEqual(collect['load'](row)[1], 'blocked')
                self.assertEqual(list(Path(tmp).iterdir()), [])


if __name__ == '__main__':
    main()
