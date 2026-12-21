// Copies the built site (npm run build) into the GitHub Pages working copy.
// Usage: node export-pages.mjs <out dir>   (required, so it can never overwrite another project's site)
import fs from 'node:fs';
import path from 'node:path';
if(!process.argv[2])throw new Error('Pass the output folder');
const out=path.resolve(process.argv[2]),src=path.resolve('dist/site');
if(!fs.existsSync(path.join(src,'index.html')))throw new Error('Run npm run build first');
// strategy-live.json in the Pages repository is refreshed daily by its own GitHub Actions run: keep the newer copy.
const live=path.join(out,'strategy-live.json'),stamp=f=>{try{return JSON.parse(fs.readFileSync(f,'utf8')).checked_at||'';}catch{return '';}};
const keep=fs.existsSync(live)&&stamp(live)>stamp(path.join(src,'strategy-live.json'))?fs.readFileSync(live):null;
fs.cpSync(src,out,{recursive:true});
if(keep){fs.writeFileSync(live,keep);console.log('kept the newer strategy-live.json from',out);}
console.log('exported site to',out);
