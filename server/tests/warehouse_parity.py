"""Independent DuckDB -> CSV -> HTTP API reconciliation for both native releases."""
import csv,datetime as dt,decimal,hashlib,json,urllib.request,urllib.parse
from pathlib import Path
import duckdb
ROOT=Path(__file__).resolve().parent.parent
STATE=ROOT/'data/native_release_snapshot'
BASE='http://127.0.0.1:4173'
def q(endpoint,**params):
    return json.load(urllib.request.urlopen(BASE+'/api/'+endpoint+'?'+urllib.parse.urlencode(params),timeout=10))
def norm(v):
    if isinstance(v,(dt.date,dt.datetime)):return str(v)
    if isinstance(v,decimal.Decimal):return float(v)
    return v
def cast(v,t):
    if v=='':return None
    if t=='BOOLEAN':return v.lower()=='true'
    if any(x in t for x in ('INT','DOUBLE','FLOAT','DECIMAL','HUGEINT')):return float(v) if any(x in t for x in ('DOUBLE','FLOAT','DECIMAL')) else int(v)
    return v
def main():
    reports=[];meta=q('meta')
    for release in meta['releases']:
        r=release['release_id'];d=STATE/'releases'/r;doc=json.loads((d/'release.json').read_text())
        assert hashlib.sha256((d/'warehouse.duckdb').read_bytes()).hexdigest()==doc['warehouse_sha256']
        counts={};total=0
        with duckdb.connect(str(d/'warehouse.duckdb'),read_only=True) as con:
            for file in sorted((d/'marts').glob('*.csv')):
                table=file.stem
                schema='bi' if table in {'mart_marketing_search','mart_sales_offer','mart_scm_observation','mart_internal_readiness'} else 'bi_fixture'
                c=con.execute(f'SELECT * FROM {schema}.{table}')
                cols=[x[0] for x in c.description];types=[str(x[1]) for x in c.description]
                actual=[tuple(norm(v) for v in row) for row in c.fetchall()]
                with file.open(newline='',encoding='utf-8') as f:
                    reader=csv.reader(f);assert next(reader)==cols;exported=[tuple(cast(v,t) for v,t in zip(row,types,strict=True)) for row in reader]
                assert sorted(actual,key=repr)==sorted(exported,key=repr),table
                counts[table]=len(actual);total+=len(actual)
            pub=q('public',release=r,window=7,snapshot='refreshed_1206')
            raw=con.execute("select group_id,change_pct from bi.mart_marketing_search where snapshot_id='refreshed_1206' and window_days=7").fetchall()
            assert {k:v for k,v in raw}=={x['group_id']:x['change_pct'] for x in pub['search']}
            fixture=q('fixture',release=r)
            sales=con.execute("select case when count(*)=count(net_sales_krw) then sum(net_sales_krw) else null end from bi_fixture.mart_commerce_daily").fetchone()[0]
            assert sales==fixture['summary']['net_sales_krw']
            daily=con.execute("select business_date,net_sales_krw,roas_pct,available_qty,contribution_proxy_krw from bi_fixture.mart_channel_daily order by business_date").fetchall()
            assert [(x['business_date'],x['net_sales_krw'],x['roas_pct'],x['available_qty'],x['contribution_proxy_krw']) for x in fixture['daily']]==[(str(d),s,r,a,c) for d,s,r,a,c in daily]
        reports.append({'release_id':r,'revision':release['fixture_revision'],'verified_tables':len(counts),'matched_rows':total,'table_counts':counts,'api_search_groups':len(pub['search']),'api_fixture_daily_rows':len(fixture['daily']),'api_fixture_net_sales_krw':sales})
    result={'status':'PASS','warehouse_parity':reports,'api_source_mode':meta['source_mode']}
    (ROOT/'output/warehouse_api_parity.json').write_text(json.dumps(result,ensure_ascii=False,indent=2,default=str)+'\n')
    print(json.dumps(result,ensure_ascii=False,indent=2,default=str))
if __name__=='__main__':main()
