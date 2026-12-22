import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {query,stateRoot,sourceMode,ApiError} from './data-service.mjs';
const ROOT=path.dirname(fileURLToPath(import.meta.url));
// API keys live outside the repository in a private file (KEY=value lines). The environment wins; values are never logged.
const SECRETS=process.env.KBEAUTY_SECRETS||path.join(process.env.HOME||'','.config','kbeauty-insight','secrets.env');
try{for(const line of fs.readFileSync(SECRETS,'utf8').split(/\r?\n/)){const m=line.match(/^\s*(?:export\s+)?(YOUTUBE_API_KEY|ANTHROPIC_API_KEY)\s*=\s*['"]?([^'"\s#]*)['"]?/);if(m&&m[2]&&!process.env[m[1]])process.env[m[1]]=m[2];}}catch{}
// The site is seven static pages plus shared assets, built by site/build.py into dist/site.
const SITE=path.join(ROOT,'dist','site');
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
const sitePath=p=>{if(p==='/')p='/index.html';if(!/^\/(?:[a-z-]+\.html|assets\/(?:site\.(?:css|js)|review-import\.js|strategy-ui\.js|fx\.js|islands\.(?:js|css)|vendor-licenses\.txt|fonts\/[a-zA-Z0-9.-]+\.(?:woff2|txt)))$/.test(p))return null;const f=path.join(SITE,p);return fs.existsSync(f)?f:null;};
const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",'Cache-Control':'no-store'};
// Refresh button: runs the same collector and dbt build as the scheduled job, on this machine only.
// One run at a time, at least 60 s apart, same-origin requests from a loopback host only.
let importBusy=false;
const LIVE=path.resolve(ROOT,'../pipeline'),STATE=path.resolve(ROOT,'../state/live');
// A fresh clone has no local run yet: read and start from the last committed collection.
const SEED=path.join(LIVE,'evidence','run');
const liveFile=name=>{const f=path.join(STATE,name);return fs.existsSync(f)?f:fs.existsSync(path.join(SEED,name))?path.join(SEED,name):null;};
const seedState=()=>{if(fs.existsSync(path.join(STATE,'release.json'))||!fs.existsSync(path.join(SEED,'release.json')))return;fs.mkdirSync(STATE,{recursive:true});fs.cpSync(SEED,STATE,{recursive:true,filter:s=>!s.endsWith('.log')});};
const job={status:'idle',started_at:null,finished_at:null,message:null};
let child=null;
const refresh=()=>{
  if(job.status==='running')return {code:409,body:{...job,error:'이미 최신화가 진행 중입니다'}};
  if(job.finished_at&&Date.now()-Date.parse(job.finished_at)<60000)return {code:429,body:{...job,error:'1분 뒤에 다시 시도해 주세요'}};
  fs.mkdirSync(STATE,{recursive:true});seedState();
  Object.assign(job,{status:'running',started_at:new Date().toISOString(),finished_at:null,message:null});
  const py=process.env.REFRESH_PYTHON||'python3',runId='button_'+Date.now();
  let log='';
  child=spawn(py,['pipeline.py','run',STATE,runId],{cwd:LIVE,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
  const keep=d=>{log=(log+d).slice(-2000);};
  child.stdout.on('data',keep);child.stderr.on('data',keep);
  child.on('error',e=>{Object.assign(job,{status:'failed',finished_at:new Date().toISOString(),message:'파이썬을 실행하지 못했습니다: '+e.code});child=null;});
  child.on('close',code=>{if(job.status==='running')Object.assign(job,code===0?{status:'done',message:'최신화를 마쳤습니다'}:{status:'failed',message:code===2?'모든 원천이 실패해 이전 발행을 유지합니다':'수집 또는 검증에 실패해 이전 발행을 유지합니다 (종료 코드 '+code+')'},{finished_at:new Date().toISOString()});child=null;});
  return {code:202,body:{...job}};
};
const loopback=h=>/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(h||'');
const readJSON=f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):null;
// Weekly briefing: cards from the pipeline, decisions from people. decisions.jsonl is append-only;
// the latest line per card wins, so a mistaken decision is corrected by deciding again.
const briefingDir=()=>process.env.BRIEFING_STATE||path.join(STATE,'briefing');
const DECIDE={approve:'승인',hold:'보류',reject:'반려',pending:'검토 대기'};
function decisions(dir){
  const f=path.join(dir,'decisions.jsonl'),out={};
  if(fs.existsSync(f))for(const line of fs.readFileSync(f,'utf8').split('\n'))if(line.trim()){const d=JSON.parse(line);out[d.card_id]=d;}
  return out;
}
function briefing(){
  const dir=briefingDir(),b=readJSON(path.join(dir,'briefing.json'))??readJSON(path.join(LIVE,'evidence','briefing','briefing.json'));
  if(b?.origin!=='WEEKLY_BRIEFING')return null;
  const ds=decisions(dir),health=readJSON(path.join(dir,'health.json'));
  b.cards=b.cards.map(c=>{const d=ds[c.id];return {...c,decision:d&&d.decision!=='pending'?{decision:d.decision,label:DECIDE[d.decision],note:d.note,at:d.at,changed_since:d.facts_hash!==c.facts_hash}:null};});
  return {...b,health:health&&health.checked_at>b.generated_at?health:null};
}
// Same-origin requests from a loopback host only: the decision buttons work on this machine, never on a public copy.
const localOnly=req=>{try{const origin=req.headers.origin;return loopback(req.headers.host)&&(!origin||new URL(origin).host===req.headers.host);}catch{return false;}};
const strategyDir=()=>process.env.STRATEGY_STATE||STATE;
const strategyRead=()=>readJSON(path.join(strategyDir(),'strategy-live.json'))??readJSON(path.resolve(ROOT,'../site/data/strategy-live.json'));
function strategyAlerts(d){
  return Object.entries(d?.series||{}).filter(([k,v])=>v.status==='OK'&&v.week&&v.week.prior>0&&Math.abs(v.week.change_pct||0)>=(k.startsWith('news/')?50:25)&&(!k.startsWith('news/')||Math.max(v.week.current,v.week.prior)>=5))
    .map(([key,v])=>({id:key+'|'+v.rows.at(-1).day+'|'+v.week.current+'|'+v.week.prior,key,week:v.week}));
}
function strategyDecisions(){
  const f=path.join(strategyDir(),'strategy-decisions.jsonl');
  return fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x)):[];
}
const body=(req,limit=8192)=>new Promise((ok,bad)=>{let n=0,parts=[];req.on('data',c=>{n+=c.length;if(n>limit){bad(new ApiError(413,'요청이 너무 큽니다'));req.destroy();}else parts.push(c);});req.on('end',()=>{try{ok(JSON.parse(Buffer.concat(parts).toString('utf8')||'{}'));}catch{bad(new ApiError(400,'JSON 형식이 아닙니다'));}});req.on('error',bad);});
export function createServer(root=stateRoot){return http.createServer((req,res)=>{
  const json=(status,body)=>{res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));};
  const u0=new URL(req.url,'http://localhost');
  if(req.method==='POST'&&u0.pathname==='/api/strategy/decision'){
    if(!localOnly(req))return json(403,{error:'이 컴퓨터에서만 판단을 남길 수 있습니다'});
    return body(req).then(d=>{
      const a=strategyAlerts(strategyRead()).find(x=>x.id===d.id);
      if(!a||!['approve','hold','reject'].includes(d.decision))return json(400,{error:'현재 실제 신호와 판단을 확인하세요'});
      const note=String(d.note||'').trim().slice(0,500);
      if(d.decision==='reject'&&!note)return json(400,{error:'반려 사유가 필요합니다'});
      const record={id:a.id,key:a.key,week:a.week,decision:d.decision,note,at:new Date().toISOString()};
      fs.mkdirSync(strategyDir(),{recursive:true});
      fs.appendFileSync(path.join(strategyDir(),'strategy-decisions.jsonl'),JSON.stringify(record)+'\n',{mode:0o600});
      return json(200,record);
    }).catch(e=>json(e.status??500,{error:e instanceof ApiError?e.message:'판단 저장 실패'}));
  }
  if(req.method==='POST'&&u0.pathname==='/api/import/evaluate'){
    if(!localOnly(req))return json(403,{error:'로컬 화면에서만 실행할 수 있습니다'});
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return json(400,{error:'JSON 요청이 필요합니다'});
    return body(req,1024*1024).then(d=>{
      if(d.approved!==true||!Array.isArray(d.rows)||!d.rows.length||d.rows.length>500)return json(400,{error:'분석 권한 확인과 유효한 리뷰 입력이 필요합니다'});
      if(importBusy)return json(409,{error:'이미 다른 파일의 모델 검증 중입니다'});
      importBusy=true;
      const task=spawn(process.env.REFRESH_PYTHON||'python3',['import_reviews.py'],{cwd:LIVE,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},stdio:['pipe','pipe','ignore']});
      let out='',finished=false;
      const finish=(code,msg)=>{if(finished)return;finished=true;importBusy=false;clearTimeout(timer);json(code,msg);};
      const timer=setTimeout(()=>{task.kill();finish(504,{error:'분석 시간 제한을 초과했습니다'});},180000);
      task.stdout.on('data',c=>{out+=c;if(out.length>1024*1024){task.kill();finish(500,{error:'분석 응답이 너무 큽니다'});}});
      task.on('error',()=>finish(500,{error:'Python 실행 실패'}));
      task.stdin.on('error',()=>finish(500,{error:'분석 입력 실패'}));
      task.on('close',code=>{if(finished)return;try{const r=JSON.parse(out);finish(code===0?200:400,r);}catch{finish(500,{error:'분석 실패'});}});
      task.stdin.end(JSON.stringify(d));
    }).catch(e=>json(e.status??500,{error:e instanceof ApiError?e.message:'파일 분석 실패'}));
  }
  if(req.method==='POST'&&u0.pathname==='/api/refresh'){
    const origin=req.headers.origin;
    if(!loopback(req.headers.host)||(origin&&new URL(origin).host!==req.headers.host))return json(403,{error:'같은 컴퓨터의 화면에서만 실행할 수 있습니다'});
    const r=refresh();return json(r.code,r.body);
  }
  if(req.method==='POST'&&u0.pathname==='/api/briefing/decision'){
    if(!localOnly(req))return json(403,{error:'같은 컴퓨터의 화면에서만 판단을 남길 수 있습니다'});
    return body(req).then(d=>{
      const b=briefing(),c=b?.cards.find(x=>x.id===d.card_id);
      if(!c)return json(404,{error:'없는 카드입니다'});
      if(!(d.decision in DECIDE))return json(400,{error:'승인, 보류, 반려 중 하나를 골라 주세요'});
      const note=String(d.note??'').trim().slice(0,500);
      if(d.decision==='reject'&&!note)return json(400,{error:'반려 사유를 적어 주세요. 다음 브리핑을 쓸 때 참고합니다'});
      const line={card_id:c.id,decision:d.decision,note,title:c.title,facts_hash:c.facts_hash,at:new Date().toISOString()};
      fs.mkdirSync(briefingDir(),{recursive:true});fs.appendFileSync(path.join(briefingDir(),'decisions.jsonl'),JSON.stringify(line)+'\n');
      return json(200,briefing().cards.find(x=>x.id===c.id));
    }).catch(e=>json(e.status??500,{error:e instanceof ApiError?e.message:'판단을 저장하지 못했습니다'}));
  }
  if(req.method==='POST'&&u0.pathname==='/api/youtube/video'){
    if(!localOnly(req))return json(403,{error:'같은 컴퓨터의 화면에서만 영상을 고를 수 있습니다'});
    return body(req).then(d=>{
      if(!/^[A-Za-z0-9_-]{11}$/.test(d.video_id||'')||!['follow','drop'].includes(d.decision))return json(400,{error:'영상 번호나 선택이 올바르지 않습니다'});
      const dir=process.env.YOUTUBE_STATE||path.join(STATE,'youtube');
      // The pipeline's own check decides: only a proposed candidate can be followed.
      const r=spawnSync(process.env.REFRESH_PYTHON||'python3',['youtube_comments.py',d.decision,dir,d.video_id],{cwd:LIVE,timeout:15000,encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
      if(r.status!==0)return json(400,{error:'후보 목록에 없는 영상입니다'});
      return json(200,JSON.parse(r.stdout));
    }).catch(e=>json(e.status??500,{error:e instanceof ApiError?e.message:'저장하지 못했습니다'}));
  }
  if(req.method!=='GET'){res.setHeader('Allow','GET');return json(405,{error:'Read-only service'});}
  try{
    const u=new URL(req.url,'http://localhost');
    if(u.pathname==='/api/strategy'){
      return json(200,strategyRead());
    }
    if(u.pathname==='/api/strategy/decisions'){
      if(!localOnly(req))return json(403,{error:'로컬 판단 데이터'});
      return json(200,{origin:'LOCAL_STRATEGY_DECISIONS',decisions:strategyDecisions().slice(-100)});
    }
    if(u.pathname==='/api/refresh-status')return json(200,job);
    if(['/api/open-market','/api/open-market-health'].includes(u.pathname)){
      const file=liveFile(u.pathname.endsWith('-health')?'health.json':'release.json');
      return file?json(200,JSON.parse(fs.readFileSync(file,'utf8'))):json(404,{error:'No live release'});
    }
    if(u.pathname==='/api/own-reviews'){
      // Counts from the Dr. Melaxin store reviews kept on this machine; review text never leaves state/.
      const dir=process.env.OWN_REVIEWS_STATE||path.join(STATE,'reviews');
      const read=f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):null;
      const summary=read(path.join(dir,'summary.json'))??read(path.join(LIVE,'evidence','reviews','summary.json'));
      const health=read(path.join(dir,'health.json'));
      if(summary?.origin!=='OWN_STORE_REVIEWS')return json(404,{error:'No review summary'});
      return json(200,{...summary,health:health&&health.checked_at>summary.generated_at?health:null});
    }
    if(u.pathname==='/api/briefing'){const b=briefing();return b?json(200,b):json(404,{error:'No briefing'});}
    if(u.pathname==='/api/youtube'){
      // Counts and approved-video titles only; comment text stays in state/ and leaves after 30 days.
      const s=readJSON(path.join(process.env.YOUTUBE_STATE||path.join(STATE,'youtube'),'summary.json'));
      // No run yet: say what it waits for (a key, or the first refresh) instead of failing.
      return json(200,process.env.KBEAUTY_YOUTUBE_APPROVED==='1'&&s?.origin==='YOUTUBE_COMMENTS'?s:{origin:'YOUTUBE_COMMENTS',status:'POLICY_PENDING',generated_at:null});
    }
    if(u.pathname==='/api/browser-market'){
      const state=process.env.BROWSER_MARKET_STATE||path.resolve(ROOT,'../state/browser-market');
      const check=process.env.BROWSER_RENDER_STATE||path.resolve(ROOT,'../state/browser-render-check');
      const read=(dir,name)=>{const f=path.join(dir,name);return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):null;};
      const health=read(state,'health.json'),release=read(state,'published/market.json');
      // Synthetic Selenium checks are returned separately and never as an observed release.
      const vHealth=read(check,'health.json'),vRelease=read(check,'published/market.json');
      const verification=vHealth?.origin==='SYNTHETIC_BROWSER_RENDERED'?{health:vHealth,release:vRelease?.origin==='SYNTHETIC_BROWSER_RENDERED'?vRelease:null}:null;
      return json(200,{health:health?.origin==='APPROVED_BROWSER_SNAPSHOT'?health:{status:'AWAITING_AUTHORIZATION'},release:release?.origin==='APPROVED_BROWSER_SNAPSHOT'?release:null,verification});
    }
    if(u.pathname==='/api/market-daily'){
      const warehouse=process.env.MARKET_STATE||path.resolve(ROOT,'../state/monitor');
      const file=path.join(warehouse,'published','market.json');
      let data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{origin:'WAITING',operations:[]};
      const ledger=path.join(warehouse,'ledger.sqlite');
      if(fs.existsSync(ledger)){
        const db=new DatabaseSync(ledger,{readOnly:true});
        try{data.operations=db.prepare('select channel,day,status,rows_seen as rows,inserted as added,duration_ms as ms,at from operations order by id desc limit 100').all()}finally{db.close()}
      }
      return json(200,data);
    }
    if(u.pathname.startsWith('/api/'))return json(200,query(u.pathname.slice(5),u.searchParams,root));
    const file=sitePath(u.pathname);
    if(file){res.writeHead(200,{...headers,'Content-Type':MIME[path.extname(file)]});return res.end(fs.readFileSync(file));}
    return json(404,{error:'Not found'});
  }catch(e){if(!(e instanceof ApiError))console.error(e);return json(e.status??500,{error:e instanceof ApiError?e.message:'Data service error'});}
});}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT??4173);
  createServer().listen(port,'127.0.0.1',()=>console.log('K-Beauty Insight http://127.0.0.1:'+port+' ['+sourceMode+']'));
}
