// Builds the static site into dist/site: current verified BI marts -> site/data/bi.json,
// then seven pages with the shared shell (site/build.py).
import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['export-site-data.mjs','../site/data/bi.json'],{stdio:'inherit'});
execFileSync('python3',['../site/build.py','dist/site'],{stdio:'inherit'});
