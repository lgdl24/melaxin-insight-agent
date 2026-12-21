// Dumps the verified BI marts that the static site pages need (current release only).
// Usage: node export-site-data.mjs <out.json>
import fs from 'node:fs';
import {query,stateRoot} from './data-service.mjs';
const Q=(e,p)=>query(e,new URLSearchParams(p),stateRoot);
const meta=Q('meta',{}),release=meta.current_release_id,info=meta.releases.find(r=>r.release_id===release);
const strip=({release:_r,current_release_id:_c,source_mode:_s,verified_mart_count:_v,filters:_f,...rest})=>rest;
const search={};
for(const snapshot of meta.public_snapshot_options)for(const window of meta.window_options.map(String)){
  const p=Q('public',{release,snapshot,window,event:'ALL',brand:'ALL'});search[snapshot+'/'+window]={rows:p.search,coverage:p.coverage};
}
const pub=Q('public',{release,snapshot:meta.public_snapshot_options.at(-1),window:'7',event:'ALL',brand:'ALL'});
const dates=meta.date_options,offers=['ALL',...meta.offer_options],fixture={summary:{},detail:{}};
for(const offer of offers){
  fixture.detail[offer]=strip(Q('fixture',{release,offer,from:dates[0],to:dates.at(-1)}));delete fixture.detail[offer].summary;
  for(const from of dates)for(const to of dates)if(from<=to)fixture.summary[offer+'/'+from+'/'+to]=Q('fixture',{release,offer,from,to}).summary;
}
const out={release:{id:release,revision:info.fixture_revision,published_at_utc:info.published_at_utc,as_of_kst:info.as_of_kst,verified_mart_count:meta.verified_mart_count,source_mode:meta.source_mode},
  options:{snapshots:meta.public_snapshot_options,windows:meta.window_options,events:meta.event_options,brands:meta.brand_options,offers:meta.offer_options,dates},
  search,offers:pub.offers,public_warning:pub.warning,fixture,ops:strip(Q('ops',{release,status:'ALL'})),readiness:strip(Q('readiness',{release,owner:'ALL'}))};
fs.writeFileSync(process.argv[2],JSON.stringify(out));
console.log('site data',Buffer.byteLength(JSON.stringify(out)),'bytes');
