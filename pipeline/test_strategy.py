import tempfile, unittest, json
from pathlib import Path
from datetime import date,timedelta
from urllib.error import HTTPError
from strategy_market import refresh, wiki_rows, news_rows, week_stats
from import_reviews import evaluate, validate
import importlib.util

class StrategyTests(unittest.TestCase):
    def test_fails_preserve_last_good_never_fabricate(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'strategy.json'
            def good(u):
                if 'wikimedia' in u:
                    topic=u.split('/')[-4]
                    return {'items':[{'article':topic,'project':'en.wikipedia','timestamp':'2026120800','views':12}]}
                return {'timeline':[{'series':'Article Count','data':[{'date':'20261208T000000Z','value':2}]}]}
            r=refresh(p,good,lambda _:None,date(2026,12,9))
            self.assertTrue(all(v['rows'] for v in r['series'].values()))
            calls=[]
            def fail(u):calls.append(u);raise HTTPError(u,429,'limit',{},None)
            r2=refresh(p,fail,lambda _:None,date(2026,12,9))
            self.assertEqual(r2['status'],'ALL_FAILED')
            for k,v in r2['series'].items():
                self.assertEqual(v['rows'],r['series'][k]['rows']);self.assertIsNone(v['week'])
            # After GDELT says 429, nothing more is sent to it in the same run.
            self.assertEqual(sum('gdeltproject' in u for u in calls),1)
            self.assertEqual([v['status'] for k,v in r2['series'].items() if k.startswith('news/')],['RATE_LIMITED','SKIPPED','SKIPPED'])
    def test_no_matching_articles_is_not_a_failure_or_zero(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'strategy.json'
            def empty(u):
                if 'wikimedia' in u: raise HTTPError(u,500,'x',{},None)
                return {}
            r=refresh(p,empty,lambda _:None,date(2026,12,9))
            for k,v in r['series'].items():
                if k.startswith('news/'): self.assertEqual((v['status'],v['rows'],v['week']),('NO_MATCHES',[],None))
            with self.assertRaises(ValueError): news_rows('US',date(2026,12,1),date(2026,12,8),lambda u:[1,2])
    def test_week_ends_on_the_newest_observed_day(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'strategy.json'
            today=date(2026,12,10);last=today-timedelta(days=2)  # yesterday's counts not out yet
            def lagging(u):
                if 'wikimedia' in u:
                    topic=u.split('/')[-4]
                    return {'items':[{'article':topic,'project':'en.wikipedia','timestamp':(last-timedelta(days=i)).strftime('%Y%m%d00'),'views':10 if i<7 else 5} for i in range(29)]}
                return {}
            v=refresh(p,lagging,lambda _:None,today)['series']['wiki/Calcium']
            self.assertEqual((v['status'],v['through'],v['week']['change_pct']),('OK',last.isoformat(),100.0))
    def test_complete_week_required(self):
        end=date(2026,12,8);rows=[dict(day=(end-timedelta(days=i)).isoformat(),value=1 if i<7 else 2) for i in range(14)]
        self.assertEqual(week_stats(rows,end)['change_pct'],-50.0)
        self.assertIsNone(week_stats(rows[:-1],end))
    def test_import_server_returns_only_metrics_with_mock(self):
        rows=[dict(market='US',channel='TEST',product='Test',review_date='2025-01-01',text='Good texture',rating=5,label='긍정')]
        def mock(inputs,provider,budget_usd):
            self.assertNotIn('label',inputs[0]);self.assertEqual(budget_usd,.2)
            return ([dict(id='1',status='OK',sentiment='긍정',aspects=[],flags=[])],dict(cost_usd=.001))
        d=evaluate(rows,mock);self.assertEqual(d['label_accuracy'],1);self.assertNotIn('Good texture',json.dumps(d))
        with self.assertRaises(ValueError):validate([{**rows[0],'email':'example@example.com'}])
class SitePage(unittest.TestCase):
    def test_ingredient_page_follows_newer_daily_signals(self):
        spec=importlib.util.spec_from_file_location('site_build',Path(__file__).resolve().parent.parent/'site/build.py')
        build=importlib.util.module_from_spec(spec);spec.loader.exec_module(build)
        live={'topics':{'A':'가'},'published_at':'2026-12-22T00:00:00','operations':{'wiki/A':{'fetched_at':'2026-12-22T00:00:00'}},
              'ingredient_daily':[{'topic':'A','day':'2026-12-20','views':10}]}
        def signals(day): return {'series':{'wiki/A':{'provider':'WIKIMEDIA','target':'A','last_success_at':'2026-12-23T00:00:00','rows':[{'day':'2026-12-20','value':99},{'day':day,'value':14}]}}}
        self.assertIs(build.with_signals(live,signals('2026-12-19')),live)
        out=build.with_signals(live,signals('2026-12-21'))
        self.assertEqual([(r['day'],r['views']) for r in out['ingredient_daily']],[('2026-12-20',10),('2026-12-21',14)])
        self.assertEqual((out['ingredient_daily'][1]['change_d1'],out['ingredient_daily'][1]['change_d7']),(4,None))
        self.assertEqual(out['published_at'],'2026-12-23T00:00:00')
        self.assertEqual(out['operations'],{'wiki/A':{'fetched_at':'2026-12-23T00:00:00'}})

if __name__=='__main__':unittest.main()
