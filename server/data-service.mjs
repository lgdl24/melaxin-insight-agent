import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const live=path.join(ROOT,'../state/airflow');
const snapshot=path.join(ROOT,'data/native_release_snapshot');
export const stateRoot=process.env.BI_STATE?path.resolve(process.env.BI_STATE):
  fs.existsSync(path.join(live,'CURRENT.json'))?live:snapshot;
export const sourceMode=stateRoot===live?'LIVE_AIRFLOW_RELEASE':stateRoot===snapshot?'VERIFIED_AIRFLOW_SNAPSHOT':'CONFIGURED_RELEASE_ROOT';
export const datasets=['dim_fixture_scope','fact_ads_daily','fact_finance_daily','fact_inventory_daily','fact_sales_daily','fact_source_coverage','mart_channel_daily','mart_commerce_daily','mart_internal_readiness','mart_marketing_search','mart_quality_issues','mart_sales_offer','mart_scm_observation'];
const publicNames=new Set(['mart_marketing_search','mart_sales_offer','mart_scm_observation']);
const numeric=new Set('source_row window_days sep_observed_days dec_observed_days sep_avg dec_avg change_pct displayed_price_krw main_ml evidence_count displayed_krw_per_10ml announced_or_displayed_price_krw received_rows declared_rows actual_rows observed_warehouses expected_warehouses on_hand_qty reserved_qty available_qty order_line_count ordered_qty cancelled_qty returned_qty net_units gross_krw discount_krw cancelled_net_krw refund_net_krw net_sales_krw impressions clicks spend_krw attributed_revenue_krw ctr_pct cpc_krw roas_pct settled_net_krw cogs_krw channel_fee_krw fulfillment_krw oms_erp_gap_krw contribution_proxy_krw expected_offers sales_complete_offers ads_complete_offers inventory_complete_offers finance_complete_offers'.split(' '));
export class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
const readJSON=(p)=>JSON.parse(fs.readFileSync(p,'utf8'));
const sha=(b)=>createHash('sha256').update(b).digest('hex');
const safeId=(id)=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
export function parseCsv(source,{typed=true}={}){
  let rows=[],row=[],cell='',inQuote=false;
  source=source.replace(/^\uFEFF/,'');
  const endCell=()=>{row.push(cell);cell='';};
  const endRow=()=>{endCell();rows.push(row);row=[];};
  for(let i=0;i<source.length;i++){
    const ch=source[i];
    if(inQuote){if(ch==='"'){if(source[i+1]==='"'){cell+='"';i++;}else inQuote=false;}else cell+=ch;}
    else if(ch==='"'){if(cell!=='')throw new Error('CSV quote in unquoted field');inQuote=true;}
    else if(ch===',')endCell();
    else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&source[i+1]==='\n')i++;endRow();}
    else cell+=ch;
  }
  if(inQuote)throw new Error('CSV unterminated quote');
  if(cell!==''||row.length)endRow();
  const header=rows.shift();if(!header||new Set(header).size!==header.length||header.some(x=>!x))throw new Error('Invalid CSV header');
  return rows.filter(r=>!(r.length===1&&r[0]==='')).map(r=>{
    if(r.length!==header.length)throw new Error('CSV width mismatch');
    return Object.fromEntries(header.map((k,i)=>{
      let v=r[i];if(v==='')return[k,null];
      if(typed&&numeric.has(k)){const n=Number(v);if(!Number.isFinite(n))throw new Error('invalid number in '+k);v=n;}
      if(typed&&k==='usable'){if(!['True','False','true','false'].includes(v))throw new Error('invalid boolean');v=v.toLowerCase()==='true';}
      return[k,v];
    }));
  });
}
function current(root){
  try{const c=readJSON(path.join(root,'CURRENT.json'));if(!safeId(c.release_id)||c.origin!=='PUBLIC_ARCHIVE_AND_SYNTHETIC_FIXTURE')throw Error('invalid release pointer');return c;}
  catch{throw new ApiError(503,'No valid published release');}
}
function releaseDirs(root){return fs.readdirSync(path.join(root,'releases'),{withFileTypes:true}).filter(d=>d.isDirectory()&&safeId(d.name)).map(d=>d.name);}
function releaseInfo(root,id){
  if(!safeId(id)||!releaseDirs(root).includes(id))throw new ApiError(404,'Unknown release');
  const base=path.join(root,'releases',id);const r=readJSON(path.join(base,'release.json'));
  if(r.release_id!==id||r.origin!=='PUBLIC_ARCHIVE_AND_SYNTHETIC_FIXTURE')throw new ApiError(409,'Release identity or provenance mismatch');
  return r;
}
export function loadRelease(root=stateRoot,selected=null){
  const pointer=current(root),id=selected??pointer.release_id;
  const manifest=releaseInfo(root,id);
  if(id===pointer.release_id&&(manifest.warehouse_sha256!==pointer.warehouse_sha256||Object.keys(pointer.mart_sha256).some(k=>pointer.mart_sha256[k]!==manifest.mart_sha256[k])))throw new ApiError(409,'Current pointer does not match release manifest');
  const data={};
  for(const name of datasets){
    const filename=name+'.csv';const content=fs.readFileSync(path.join(root,'releases',id,'marts',filename));
    if(sha(content)!==manifest.mart_sha256[filename])throw new ApiError(409,'Mart integrity check failed: '+name);
    const rows=parseCsv(content.toString('utf8'));
    const expected=publicNames.has(name)?'PUBLIC_OBSERVATION':name==='mart_internal_readiness'?'INTERNAL_NOT_CONNECTED':'SYNTHETIC_FIXTURE';
    if(rows.some(r=>r.data_origin!==expected))throw new ApiError(409,'Data-origin mismatch: '+name);
    data[name]=rows;
  }
  return {pointer,manifest,data,verifiedMartCount:datasets.length};
}
const uniq=(rows,key)=>[...new Set(rows.map(r=>r[key]))].filter(v=>v!==null).sort();
const param=(p,key,allowed,def)=>{
  const v=p.get(key)??def;
  if(!allowed.includes(v))throw new ApiError(400,'Invalid '+key);return v;
};
const date=(x)=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export function strictSum(rows,key){return rows.length&&rows.every(r=>typeof r[key]==='number'&&Number.isFinite(r[key]))?rows.reduce((s,r)=>s+r[key],0):null;}
const ratio=(num,den,m=1)=>num!==null&&den!==null&&den!==0?m*num/den:null;
function serializeRelease(r){return {release_id:r.release_id,fixture_revision:r.fixture_revision,as_of_kst:r.as_of_kst,snapshot_date:r.snapshot_date,published_at_utc:r.published_at_utc,previous_release_id:r.previous_release_id,warehouse_sha256:r.warehouse_sha256,origin:r.origin};}
function aggregate(rows){
  const sum=k=>strictSum(rows,k);
  const s={net_sales_krw:sum('net_sales_krw'),net_units:sum('net_units'),spend_krw:sum('spend_krw'),impressions:sum('impressions'),clicks:sum('clicks'),attributed_revenue_krw:sum('attributed_revenue_krw'),contribution_proxy_krw:sum('contribution_proxy_krw')};
  s.ctr_pct=ratio(s.clicks,s.impressions,100);s.cpc_krw=ratio(s.spend_krw,s.clicks);s.roas_pct=ratio(s.attributed_revenue_krw,s.spend_krw,100);
  return s;
}
function operations(root,status='ALL'){
  const db=new DatabaseSync(path.join(root,'operations.sqlite'),{readOnly:true,timeout:5000});
  try{
    const all=db.prepare('select run_id,batch,revision,started_at_utc,ended_at_utc,status,release_id,detail from runs order by started_at_utc desc').all();
    const attempts=db.prepare('select run_id,task_id,attempt,status,started_at_utc,ended_at_utc,duration_seconds,detail from attempts order by started_at_utc asc').all();
    const failureTests=(a)=>{
      if(a.status!=='FAILED'||!safeId(a.run_id)||!safeId(a.task_id)||!Number.isInteger(a.attempt))return [];
      const f=path.join(root,'runs',a.run_id,'logs',a.task_id+'_'+a.attempt+'.log');
      if(!fs.existsSync(f))return [];
      const text=fs.readFileSync(f,'utf8').replace(/\x1b\[[0-9;]*m/g,'');
      return [...text.matchAll(/\bFAIL\s+(\d+)\s+([A-Za-z0-9_]+)\s+\.{2,}/g)].map(m=>({test:m[2],failures:Number(m[1])}));
    };
    const summary=Object.fromEntries([...new Set(all.map(r=>r.status))].sort().map(s=>[s,all.filter(r=>r.status===s).length]));
    if(status!=='ALL'&&!Object.hasOwn(summary,status))throw new ApiError(400,'Invalid operation status');
    const runs=status==='ALL'?all:all.filter(r=>r.status===status);
    const ids=new Set(runs.map(r=>r.run_id));
    const vfile=path.join(root,'verification/native_airflow_verification.json');const native=fs.existsSync(vfile)?readJSON(vfile):null;
    const native_task_states={};
    for(const scenario of native?.dag_states??[]){
      const id='airflow_'+sha(scenario.dag_run_id).slice(0,24);
      if(!ids.has(id)||!safeId(scenario.scenario))continue;
      const f=path.join(root,'verification',scenario.scenario+'_task_states.json');
      if(fs.existsSync(f))native_task_states[id]=readJSON(f).map(t=>({task_id:t.task_id,state:t.state,start_date:t.start_date,end_date:t.end_date}));
    }
    return {runs,attempts:attempts.filter(r=>ids.has(r.run_id)).map(a=>({...a,failure_tests:failureTests(a)})),summary,run_count:all.length,native_verification:native,native_task_states,origin:'REAL_AIRFLOW_OPERATION_LOG'};
  }finally{db.close();}
}
export function query(endpoint,p,root=stateRoot){
  const r=loadRelease(root,p.get('release'));
  const d=r.data,context={release:serializeRelease(r.manifest),current_release_id:r.pointer.release_id,source_mode:root===live?'LIVE_AIRFLOW_RELEASE':root===snapshot?'VERIFIED_AIRFLOW_SNAPSHOT':'CONFIGURED_RELEASE_ROOT',verified_mart_count:r.verifiedMartCount};
  if(endpoint==='meta'){
    const releases=releaseDirs(root).map(id=>serializeRelease(releaseInfo(root,id))).sort((a,b)=>b.fixture_revision-a.fixture_revision);
    return {...context,releases,public_snapshot_options:uniq(d.mart_marketing_search,'snapshot_id'),window_options:[4,7],event_options:uniq(d.mart_sales_offer,'event_id'),brand_options:uniq(d.mart_sales_offer,'brand'),offer_options:uniq(d.mart_commerce_daily,'offer_id'),date_options:uniq(d.mart_commerce_daily,'business_date'),dataset_counts:Object.fromEntries(datasets.map(k=>[k,d[k].length])),origins:['PUBLIC_OBSERVATION','INTERNAL_NOT_CONNECTED','SYNTHETIC_FIXTURE']};
  }
  if(endpoint==='public'){
    const snapshot=param(p,'snapshot',uniq(d.mart_marketing_search,'snapshot_id'),'refreshed_1206');
    const win=Number(param(p,'window',['4','7'],'7'));
    const event=param(p,'event',['ALL',...uniq(d.mart_sales_offer,'event_id')],'DEC26');
    const brand=param(p,'brand',['ALL',...uniq(d.mart_sales_offer,'brand')],'ALL');
    const search=d.mart_marketing_search.filter(x=>x.snapshot_id===snapshot&&x.window_days===win);
    const offers=d.mart_sales_offer.filter(x=>(event==='ALL'||x.event_id===event)&&(brand==='ALL'||x.brand===brand));
    const scm=d.mart_scm_observation.filter(x=>(event==='ALL'||x.event_id===event)&&(brand==='ALL'||brand==='ANUA'));
    return {...context,origin:'PUBLIC_OBSERVATION',filters:{snapshot,window:win,event,brand},search,offers,scm,coverage:{complete:search.filter(x=>x.comparison_status==='COMPARABLE').length,total:search.length},warning:'정규화된 검색 관심 지수이며 실제 매출 또는 검색량이 아님. 가격은 공개 표시가, 배송일은 공지값.'};
  }
  if(endpoint==='fixture'){
    const offers=uniq(d.mart_commerce_daily,'offer_id'),dates=uniq(d.mart_commerce_daily,'business_date');
    const offer=param(p,'offer',['ALL',...offers],'ALL');
    const from=p.get('from')??dates[0],to=p.get('to')??dates.at(-1);
    if(!date(from)||!date(to)||from>to||from<dates[0]||to>dates.at(-1))throw new ApiError(400,'Invalid fixture date range');
    const match=x=>x.business_date>=from&&x.business_date<=to&&(offer==='ALL'||x.offer_id===offer);
    const rows=d.mart_commerce_daily.filter(match);
    const expected=(offer==='ALL'?offers.length:1)*dates.filter(x=>x>=from&&x<=to).length;
    if(rows.length!==expected)throw new ApiError(409,'Unexpected fixture scope coverage');
    const daily=dates.filter(x=>x>=from&&x<=to).map(business_date=>{const part=rows.filter(x=>x.business_date===business_date);return {business_date,...aggregate(part),available_qty:strictSum(part,'available_qty'),expected_offers:part.length,sales_complete:part.filter(x=>x.net_sales_krw!==null).length};});
    const last=daily.at(-1);
    return {...context,origin:'SYNTHETIC_FIXTURE',filters:{offer,from,to},summary:{...aggregate(rows),available_qty:last?.available_qty??null,inventory_as_of:last?.business_date??null},daily,rows,source_coverage:d.fact_source_coverage.filter(match),issues:d.mart_quality_issues.filter(match),warning:'시뮬레이션 검증 자료이며 아누아 실제 내부 판매·광고·재고·정산 데이터가 아님. 미수신은 0으로 대체하지 않음.'};
  }
  if(endpoint==='readiness'){
    const owners=uniq(d.mart_internal_readiness,'owner');const owner=param(p,'owner',['ALL',...owners],'ALL');
    const rows=d.mart_internal_readiness.filter(x=>owner==='ALL'||x.owner===owner);
    return {...context,origin:'INTERNAL_NOT_CONNECTED',owner,owners,rows,summary:owners.map(o=>({owner:o,expected:d.mart_internal_readiness.filter(x=>x.owner===o).length,usable:d.mart_internal_readiness.filter(x=>x.owner===o&&x.usable===true).length})),metric_dictionary:parseCsv(fs.readFileSync(path.join(ROOT,'data/metric_dictionary.csv'),'utf8'),{typed:false}),warning:'실제 사내 시스템 연동은 수행하지 않았으며, 기대 파티션·담당자 계약만 정의함.'};
  }
  if(endpoint==='ops')return {...context,...operations(root,p.get('status')??'ALL')};
  throw new ApiError(404,'Unknown endpoint');
}
