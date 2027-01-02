"""Run with python -B -X utf8 school-agent/family/test_index_v3.py."""
import ast
import json
from pathlib import Path
import sqlite3
import unittest

if __package__:
    from .index_v3 import public_index, _tags
else:
    from index_v3 import public_index, _tags

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'school-agent/evidence'


class PublicIndex(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = public_index(ROOT)
        cls.db = sqlite3.connect((DATA / 'local/school.sqlite').as_uri() + '?mode=ro',uri=True)
        cls.addClassCleanup(cls.db.close)

    def test_no_page_text(self):
        self.assertEqual(set(self.index),set('课标 教材 章节 课例 评析 一模 实验 来源'.split()))
        sources = {r['id'] for r in self.index['来源']}
        self.assertTrue(all(set(r)=={'id','title','url','checked'} for r in self.index['来源']))
        for k, rows in self.index.items():
            self.assertEqual(len(rows),len({r['id'] for r in rows}))
            if k != '来源':
                self.assertTrue(all(r['sid'] in sources for r in rows))
        for k in ('课标','评析','一模','实验'):
            raw = dict(self.db.execute('SELECT id,body FROM entry WHERE kind=?',(k,)))
            for r in self.index[k]:
                self.assertNotEqual(raw[r['id']],r['body'])
                self.assertLess(max(len(tag) for tag in r['body'].split()),24)

    def test_reference_120(self):
        script = ROOT / 'school-agent/audit/million-verify.py'
        # Use the independent assessment's fixed vocabulary, not the production dictionary.
        terms = next(ast.literal_eval(n.value) for n in ast.parse(script.read_text(encoding='utf-8-sig')).body
                     if isinstance(n, ast.Assign) and getattr(n.targets[0],'id',None)=='terms')
        src = list(self.db.execute("SELECT id,subject,body FROM entry WHERE kind='课标'"))
        missing, count = set(), 0
        for subject, probes in terms.items():
            for term in probes.split():
                count += 1
                wanted = {i for i,s,b in src if s==subject and term in b}
                actual = {r['id'] for r in self.index['课标'] if r['subject']==subject and term in r['body'].split()}
                self.assertEqual(wanted, actual, subject+'/'+term)
                if not actual:
                    missing.add(term)
        self.assertEqual(count,120)
        self.assertEqual(missing,{'论证','语篇填词','季风','对照实验','变量'})
        self.assertNotIn('构图',_tags('艺术','结构图'))
        self.assertIn('构图',_tags('艺术','结构图与构图'))
        locations = [r for r in self.index['课标'] if '构图' in r['body'].split()]
        self.assertEqual(len(locations),6)
        for r in self.index['课标']:
            self.assertEqual(r['loc'],f"PDF第{r['page']}页")

    def test_stage_and_edition(self):
        candidates = [r for r in self.index['教材'] if r['subject']=='英语' and r['edition']=='沪教版'
                      and r['stage']=='初中' and r['grade']=='九年级' and r['volume']=='上册']
        self.assertEqual([r['system'] for r in candidates],['未标明','五四学制'])
        self.assertTrue(all(r['stage']=='初中' for r in self.index['教材']
                            if r['grade']=='六年级' and r['system']=='五四学制'))
        lessons = self.index['课例']
        self.assertEqual({r['stage'] for r in lessons if '欧姆定律' in r['label']+r['body']},{'初中','高中'})
        self.assertTrue(all(r['section']=='特教' for r in lessons if r['subject']=='英语' and r['grade']=='九年级'))
        self.assertFalse(any('主编' in r['body'] or '主编' in r['edition'] for r in lessons))

    def test_distinct_question_tags(self):
        rows = {r['id']:r for k in ('评析','一模') for r in self.index[k]}
        self.assertEqual(rows['GA25-L58']['numbers'],[20,22,23,24])
        self.assertIn('黄金矩形',rows['GA25-L58']['questionTags']['23'])
        self.assertIn('隧道限高',rows['GA25-L58']['questionTags']['24'])
        self.assertNotIn('隧道限高',rows['GA25-L58']['questionTags']['23'])
        self.assertNotIn(5,rows['GA24-L130']['numbers'])
        self.assertIn(7,rows['GA24-L69']['verifyNumbers'])
        known = [json.loads(line) for line in (DATA/'items.jsonl').read_text(encoding='utf-8').splitlines()]
        found = {(r['kind'],r['subject'],int(r['period']),n) for r in rows.values() for n in r['numbers']}
        self.assertTrue(all((x['kind'],x['subject'],x['year'],x['number']) in found for x in known))


if __name__=='__main__':
    unittest.main(verbosity=2)
