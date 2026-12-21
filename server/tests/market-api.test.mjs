import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from '../server.mjs';

test('market API follows published versions and retains the last good release on collection failure', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'anua-api-'));
  const previous = process.env.MARKET_STATE;
  process.env.MARKET_STATE = root;
  const server = createServer();
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const url = 'http://127.0.0.1:' + server.address().port + '/api/market-daily';
    const get = async () => (await fetch(url)).json();
    assert.equal((await get()).origin, 'WAITING');
    await mkdir(path.join(root, 'published'));
    const target = path.join(root, 'published', 'market.json');
    for (const day of ['2026-12-06', '2026-12-07']) {
      await writeFile(target, JSON.stringify({origin:'SYNTHETIC_FIXTURE', product_performance:[{day}]}));
      assert.equal((await get()).product_performance[0].day, day);
    }
    const db = new DatabaseSync(path.join(root, 'ledger.sqlite'));
    db.exec("create table operations(id integer,channel text,day text,status text,rows_seen int,inserted int,duration_ms real,at text); insert into operations values(1,'ANUA_KR','2026-12-08','MISSING',0,0,1,'2026-12-08')");
    db.close();
    const response = await get();
    assert.equal(response.product_performance[0].day, '2026-12-07');
    assert.equal(response.operations[0].status, 'MISSING');
  } finally {
    await new Promise(r => server.close(r));
    if (previous === undefined) delete process.env.MARKET_STATE;
    else process.env.MARKET_STATE = previous;
    await rm(root, {recursive:true,force:true});
  }
});

test('browser market exposes only approved observations and separate collection status', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'anua-browser-market-'));
  const check = await mkdtemp(path.join(tmpdir(), 'anua-browser-check-'));
  const previous = process.env.BROWSER_MARKET_STATE, previousCheck = process.env.BROWSER_RENDER_STATE;
  process.env.BROWSER_MARKET_STATE = root;
  process.env.BROWSER_RENDER_STATE = check;
  const server = createServer();
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const url = 'http://127.0.0.1:' + server.address().port + '/api/browser-market';
    const get = async () => (await fetch(url)).json();
    assert.deepEqual(await get(), {health:{status:'AWAITING_AUTHORIZATION'},release:null,verification:null});
    // A Selenium check on synthetic pages is reported apart from observations.
    await mkdir(path.join(check, 'published'));
    await writeFile(path.join(check, 'health.json'), JSON.stringify({origin:'SYNTHETIC_BROWSER_RENDERED',status:'PUBLISHED',acquisition:{browser:'chrome'}}));
    await writeFile(path.join(check, 'published', 'market.json'), JSON.stringify({origin:'SYNTHETIC_BROWSER_RENDERED',product_performance:[{price:4321}]}));
    let checked = await get();
    assert.equal(checked.release, null);
    assert.equal(checked.verification.health.acquisition.browser, 'chrome');
    assert.equal(checked.verification.release.product_performance[0].price, 4321);
    await writeFile(path.join(check, 'published', 'market.json'), JSON.stringify({origin:'APPROVED_BROWSER_SNAPSHOT',product_performance:[{price:1}]}));
    assert.equal((await get()).verification.release, null);
    await mkdir(path.join(root, 'published'));
    const file = path.join(root, 'published', 'market.json');
    await writeFile(file, JSON.stringify({origin:'SYNTHETIC_BROWSER_FIXTURE',product_performance:[{price:1234}]}));
    assert.equal((await get()).release, null);
    await writeFile(file, JSON.stringify({origin:'APPROVED_BROWSER_SNAPSHOT',product_performance:[{price:9999}]}));
    await writeFile(path.join(root,'health.json'), JSON.stringify({origin:'APPROVED_BROWSER_SNAPSHOT',status:'BLOCKED_ROBOTS'}));
    const result=await get();
    assert.equal(result.health.status,'BLOCKED_ROBOTS');
    assert.equal(result.release.product_performance[0].price,9999);
  } finally {
    await new Promise(r => server.close(r));
    if (previous === undefined) delete process.env.BROWSER_MARKET_STATE;
    else process.env.BROWSER_MARKET_STATE = previous;
    if (previousCheck === undefined) delete process.env.BROWSER_RENDER_STATE;
    else process.env.BROWSER_RENDER_STATE = previousCheck;
    await rm(root, {recursive:true,force:true});
    await rm(check, {recursive:true,force:true});
  }
});

test('own-store reviews serve counts and a newer failed run, never other origins', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'own-reviews-'));
  const previous = process.env.OWN_REVIEWS_STATE;
  process.env.OWN_REVIEWS_STATE = root;
  const server = createServer();
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const url = 'http://127.0.0.1:' + server.address().port + '/api/own-reviews';
    await writeFile(path.join(root, 'summary.json'), JSON.stringify({origin:'SYNTHETIC_FIXTURE', kept:1}));
    assert.equal((await fetch(url)).status, 404);
    await writeFile(path.join(root, 'summary.json'), JSON.stringify({origin:'OWN_STORE_REVIEWS', kept:3, generated_at:'2026-12-09T01:00:00Z'}));
    assert.deepEqual(await (await fetch(url)).json(), {origin:'OWN_STORE_REVIEWS', kept:3, generated_at:'2026-12-09T01:00:00Z', health:null});
    await writeFile(path.join(root, 'health.json'), JSON.stringify({status:'ERROR', checked_at:'2026-12-09T02:00:00Z'}));
    assert.equal((await (await fetch(url)).json()).health.status, 'ERROR');
  } finally {
    await new Promise(r => server.close(r));
    if (previous === undefined) delete process.env.OWN_REVIEWS_STATE;
    else process.env.OWN_REVIEWS_STATE = previous;
    await rm(root, {recursive:true,force:true});
  }
});

test('briefing decisions are saved from this machine only and the latest one per card wins', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'briefing-'));
  const previous = [process.env.BRIEFING_STATE, process.env.YOUTUBE_STATE];
  process.env.BRIEFING_STATE = root; process.env.YOUTUBE_STATE = root;
  const server = createServer();
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const base = 'http://127.0.0.1:' + server.address().port;
    const card = {id:'2026-W50:stock_change:melaxin-942', rule:'stock_change', title:'품절', facts:{product:'세럼'}, facts_hash:'aaa', evidence:[]};
    await writeFile(path.join(root, 'briefing.json'), JSON.stringify({origin:'WEEKLY_BRIEFING', generated_at:'2026-12-09T01:00:00Z', cards:[card]}));
    const post = (body, headers = {}) => fetch(base + '/api/briefing/decision', {method:'POST', headers:{'content-type':'application/json', ...headers}, body:JSON.stringify(body)});
    assert.equal((await (await fetch(base + '/api/briefing')).json()).cards[0].decision, null);
    assert.equal((await post({card_id:card.id, decision:'approve'}, {origin:'http://evil.example'})).status, 403);
    assert.equal((await post({card_id:'nope', decision:'approve'})).status, 404);
    assert.equal((await post({card_id:card.id, decision:'ship'})).status, 400);
    assert.equal((await post({card_id:card.id, decision:'reject', note:'  '})).status, 400);
    const rejected = await (await post({card_id:card.id, decision:'reject', note:'리뉴얼 교체였음'})).json();
    assert.deepEqual([rejected.decision.decision, rejected.decision.note, rejected.decision.changed_since], ['reject', '리뉴얼 교체였음', false]);
    await post({card_id:card.id, decision:'approve', note:'다시 보니 맞음'});
    const served = await (await fetch(base + '/api/briefing')).json();
    assert.equal(served.cards[0].decision.label, '승인');
    // The pipeline rewrote the card with new numbers after the decision.
    await writeFile(path.join(root, 'briefing.json'), JSON.stringify({origin:'WEEKLY_BRIEFING', generated_at:'2026-12-09T03:00:00Z', cards:[{...card, facts_hash:'bbb'}]}));
    assert.equal((await (await fetch(base + '/api/briefing')).json()).cards[0].decision.changed_since, true);
    assert.equal((await (await fetch(base + '/api/youtube')).json()).status, 'POLICY_PENDING');  // off until the API policy is confirmed
  } finally {
    await new Promise(r => server.close(r));
    ['BRIEFING_STATE', 'YOUTUBE_STATE'].forEach((k, i) => { if (previous[i] === undefined) delete process.env[k]; else process.env[k] = previous[i]; });
    await rm(root, {recursive:true,force:true});
  }
});
