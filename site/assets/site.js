/* K-Beauty Insight site: shared helpers and one module per page (body[data-page]). */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const read = id => { const n = $(id); return n ? JSON.parse(n.textContent || 'null') : null; };
const fmt = n => n == null ? '데이터 부족' : Number(n).toLocaleString('ko-KR');
const num = (v, d = 0) => v == null ? '—' : Number(v).toLocaleString('ko-KR', {maximumFractionDigits: d, minimumFractionDigits: d});
const won = v => v == null ? '—' : num(v) + '원';
const pct = (v, signed = false) => v == null ? '—' : (signed && v > 0 ? '+' : '') + num(v, 1) + '%';
const time = x => x ? new Date(x).toLocaleString('ko-KR', {timeZone: 'Asia/Seoul'}) + ' KST' : '확인되지 않음';
const short = x => x ? new Date(x).toLocaleString('ko-KR', {timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false}) : '—';
const SVG = 'http://www.w3.org/2000/svg';
const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
// The public site is a snapshot built by GitHub Actions, so only the local server is asked for newer data.

function el(tag, text, cls) { const e = document.createElement(tag); if (text !== undefined && text !== null) e.textContent = text; if (cls) e.className = cls; return e; }
function svg(tag, attrs) { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1800); }
function dayOffset(day, n) { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function opt(id, values) { const node = $(id), selected = node.value; node.replaceChildren(...values.map(([v, t]) => { const o = el('option', t); o.value = v; return o; })); if (values.some(([v]) => v === selected)) node.value = selected; }
function pill(text, tone) { return el('span', text, 'pill ' + (tone || '')); }
function chip(state, text) { return el('span', text, 'st ' + state); }
function setChip(id, state, text) { const n = $(id); if (n) { n.className = 'st ' + state; n.textContent = text; } }
function metric(title, value, note, state, cls) { const d = el('div', undefined, 'fig' + (cls ? ' ' + cls : '')), dt = el('dt'); if (state) dt.append(el('i', undefined, 'dot ' + state)); dt.append(title); const dd = el('dd'); dd.append(el('b', value), el('small', note)); d.append(dt, dd); return d; }
function note(title, desc, cls) { const box = el('div', undefined, 'note' + (cls ? ' ' + cls : '')); box.append(el('h3', title), el('p', desc)); return box; }
function emptyBox(lead, text) { const d = el('div', undefined, 'empty'); d.append(el('b', lead), ': ' + text); return d; }
function inView(node, cls = 'in') { if (!motion) { node.classList.add(cls); return; } const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { node.classList.add(cls); io.disconnect(); } }, {threshold: .2}); io.observe(node); }

/* Tables: sortable headers, row count and CSV of what is on screen. */
const cellText = v => v instanceof Node ? v.textContent : (v ?? '—') + '';
function sortKey(v) { const s = cellText(v).replace(/[,%원건개회]/g, '').replace(/\s*\(.*\)$/, '').trim(); const n = Number(s.replace(/^\+/, '')); return s !== '' && s !== '—' && !isNaN(n) ? n : s; }
function table(id, head, rows, opts = {}) {
  const node = $(id); node._head = head; node._rows = rows; node._name = opts.name || id; node._wide = opts.wide || [];
  if (node._sort && node._sort.col >= head.length) node._sort = null;
  const thead = el('thead'), hr = el('tr');
  head.forEach((h, i) => { const th = el('th'); th.scope = 'col'; const b = el('button', h); b.type = 'button'; b.addEventListener('click', () => { const s = node._sort; node._sort = {col: i, dir: s && s.col === i && s.dir === 'ascending' ? 'descending' : 'ascending'}; paint(node, true); }); th.append(b); hr.append(th); });
  thead.append(hr); node.replaceChildren(thead, el('tbody')); paint(node, !!opts.fresh); bar(node, opts.empty);
}
function paint(node, fresh) {
  let rows = node._rows.slice(); const s = node._sort;
  if (s) rows.sort((a, b) => { const x = sortKey(a[s.col]), y = sortKey(b[s.col]); const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ko'); return s.dir === 'ascending' ? r : -r; });
  node.querySelectorAll('th').forEach((th, i) => th.setAttribute('aria-sort', s && s.col === i ? s.dir : 'none'));
  const body = el('tbody'); if (fresh && motion) body.className = 'fresh';
  for (const row of rows) { const tr = el('tr'); row.forEach((v, i) => { const cell = el('td'); if (node._wide.includes(i)) cell.className = 'wrap-cell'; if (v instanceof Node) cell.append(v); else cell.textContent = v ?? '—'; tr.append(cell); }); body.append(tr); }
  node.tBodies[0].replaceWith(body);
}
function bar(node, empty) {
  const wrap = node.closest('.scroll'); if (!wrap) return; let tb = wrap.previousElementSibling;
  if (!tb || !tb.classList.contains('tbar')) { tb = el('div', undefined, 'tbar'); const b = el('button', 'CSV 내려받기', 'ghost'); b.type = 'button'; b.addEventListener('click', () => csv(node)); tb.append(el('span'), b); wrap.before(tb); }
  tb.firstChild.textContent = node._rows.length ? node._rows.length + '행' : (empty || '해당 조건의 데이터가 없습니다');
  document.querySelectorAll(`[data-n="${node.id}"]`).forEach(n => { n.textContent = node._rows.length + '행'; });
}
function csvFile(name, head, rows) {
  const esc = v => '"' + cellText(v).replace(/"/g, '""') + '"';
  const lines = [head.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))];
  const a = el('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], {type: 'text/csv;charset=utf-8'})); a.download = 'kbeauty-' + name + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function csv(node) { csvFile(node._name, node._head, [...node.tBodies[0].rows].map(r => [...r.cells].map(c => c.textContent))); }
/* Every observed day of the brand stores, one row per store, product and day (long format). */
function ownAllDaysCsv(data) {
  const head = ['관측일', '구분', '브랜드', '상품군', '상품', '상품번호', '정가', '판매가', '할인율(%)', '정가 확인', '재고 표시', '표시 평점', '표시 리뷰 수', '주소'], stores = data.stores || {};
  csvFile('brand-stores-all-days', head, (data.ownstore_daily || []).slice().sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : (a.store + a.product_no).localeCompare(b.store + b.product_no)).map(r => [r.day, stores[r.store]?.role === 'own' ? '자사' : '경쟁', stores[r.store]?.label || r.store, r.kind, r.name, r.product_no, r.price, r.sale_price, r.list_price_known ? r.discount_pct : '', r.list_price_known ? '확인' : '확인 불가', r.in_stock ? '구매 가능' : '품절 표시', r.rating ?? '', r.review_count ?? '', r.url]));
}
function moveThumb(seg) { const t = seg.querySelector('.thumb'), b = seg.querySelector('[aria-selected="true"]'); if (!t || !b) return; t.style.width = b.offsetWidth + 'px'; t.style.transform = 'translateX(' + b.offsetLeft + 'px)'; }
function segment(id, onPick) {
  const seg = $(id); if (!seg) return;
  const pick = b => { seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', String(x === b))); moveThumb(seg); onPick(b.dataset.v); };
  seg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => pick(b)));
  seg.addEventListener('keydown', e => { if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return; const bs = [...seg.querySelectorAll('button')], i = bs.findIndex(b => b.getAttribute('aria-selected') === 'true'), n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; n.focus(); pick(n); });
  requestAnimationFrame(() => moveThumb(seg)); if (document.fonts) document.fonts.ready.then(() => moveThumb(seg));
  addEventListener('resize', () => moveThumb(seg));
  return {set: v => { const b = seg.querySelector(`[data-v="${v}"]`); if (b) pick(b); }};
}

/* Tabs: buttons carry data-v = the id of their panel. A link to the panel or to anything inside it opens that tab. */
function tabs(id, onShow) {
  const list = $(id); if (!list) return null;
  const btns = [...list.querySelectorAll('[data-v]')], panel = b => $(b.dataset.v), seg = list.classList.contains('seg');
  list.setAttribute('role', 'tablist');
  btns.forEach(b => { b.setAttribute('role', 'tab'); b.id = b.id || 'tab-' + b.dataset.v; b.setAttribute('aria-controls', b.dataset.v); const p = panel(b); p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', b.id); });
  const show = (b, how = {}) => {
    btns.forEach(x => { const on = x === b; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; panel(x).hidden = !on; });
    if (seg) moveThumb(list);
    if (how.focus) b.focus();
    if (how.remember) history.replaceState(null, '', '#' + b.dataset.v);
    if (onShow) onShow(b.dataset.v);
  };
  btns.forEach(b => b.addEventListener('click', () => show(b, {remember: true})));
  list.addEventListener('keydown', e => {
    const i = btns.indexOf(document.activeElement); if (i < 0) return;
    const j = {ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: btns.length - 1}[e.key]; if (j === undefined) return;
    e.preventDefault(); show(btns[(j + btns.length) % btns.length], {focus: true, remember: true});
  });
  const fromHash = () => {
    const h = decodeURIComponent(location.hash.slice(1)); if (!h) return false;
    const b = btns.find(x => x.dataset.v === h) || btns.find(x => panel(x).querySelector('#' + CSS.escape(h))); if (!b) return false;
    show(b); const target = b.dataset.v === h ? (panel(b).closest('.sec') || list) : $(h);
    requestAnimationFrame(() => target.scrollIntoView({block: 'start'}));
    return true;
  };
  addEventListener('hashchange', fromHash);
  if (!fromHash()) show(btns.find(b => b.getAttribute('aria-selected') === 'true') || btns[0]);
  if (seg) { requestAnimationFrame(() => moveThumb(list)); if (document.fonts) document.fonts.ready.then(() => moveThumb(list)); addEventListener('resize', () => moveThumb(list)); }
  return {show: v => { const b = btns.find(x => x.dataset.v === v); if (b) show(b); }, refresh: () => seg && moveThumb(list)};
}

/* Line chart: one series in focus (accent), the rest as grey context, crosshair tooltip. */
function lineChart(box, series, days, animate) {
  const focus = series.find(x => x.focus), W = Math.max(280, box.clientWidth), H = box.clientHeight || 260, L = 52, R = focus ? 96 : 14, T = 14, B = 28, pw = W - L - R, ph = H - T - B;
  const s = svg('svg', {viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true'}), vals = series.flatMap(x => x.values.filter(v => v != null)); box.replaceChildren(s);
  if (!days.length || !vals.length) { const t = svg('text', {x: L, y: 40}); t.textContent = '해당 기간의 관측값이 없습니다'; s.append(t); return; }
  const max = Math.max(1, ...vals), step = Math.pow(10, Math.floor(Math.log10(max))) / 2, ceil = Math.ceil(max / step) * step, X = j => L + pw * j / Math.max(1, days.length - 1), Y = v => T + ph * (1 - v / ceil);
  const g = svg('g', {class: 'grid'});
  for (let i = 0; i <= 4; i++) { const y = T + ph * (1 - i / 4); g.append(svg('line', {x1: L, x2: W - R, y1: y, y2: y})); const t = svg('text', {x: L - 8, y: y + 4, 'text-anchor': 'end'}); t.textContent = Math.round(ceil * i / 4).toLocaleString('ko-KR'); g.append(t); }
  for (const i of [...new Set([0, Math.round((days.length - 1) / 3), Math.round(2 * (days.length - 1) / 3), days.length - 1])]) { const t = svg('text', {x: X(i), y: H - 8, 'text-anchor': 'middle'}); t.textContent = days[i].slice(5); g.append(t); }
  s.append(g);
  for (const x of [...series.filter(x => !x.focus), ...(focus ? [focus] : [])]) {
    let d = '', on = false; x.values.forEach((v, j) => { if (v == null) { on = false; return; } d += (on ? 'L' : 'M') + X(j).toFixed(1) + ' ' + Y(v).toFixed(1); on = true; });
    const p = svg('path', {d, class: 'ln' + (x.focus ? ' focus' : ''), 'data-key': x.key}); s.append(p);
    if (!x.focus) continue;
    if (animate && motion) { if (window.Fx) Fx.draw([p], {duration: 800}); else { p.style.setProperty('--len', Math.ceil(p.getTotalLength())); p.style.animationDuration = '.7s'; p.classList.add('draw'); } }   // Anime.js
    let j = x.values.length - 1; while (j > 0 && x.values[j] == null) j--;
    if (x.values[j] != null) { const t = svg('text', {x: X(j) + 8, y: Y(x.values[j]) + 4, class: 'lbl'}); t.textContent = x.label; s.append(t); }
    if (days.length <= 14) x.values.forEach((v, k) => { if (v != null) s.append(svg('circle', {cx: X(k), cy: Y(v), r: 3, fill: '#1D5FD6'})); });
  }
  const cross = svg('line', {class: 'cross', y1: T, y2: T + ph, x1: L, x2: L}); s.append(cross);
  const tip = el('div', undefined, 'tip'); box.append(tip);
  const hit = svg('rect', {x: L, y: T, width: pw, height: ph, fill: 'transparent'}); s.append(hit);
  const move = e => {
    const r = s.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, j = Math.max(0, Math.min(days.length - 1, Math.round((px - L) / pw * (days.length - 1))));
    cross.setAttribute('x1', X(j)); cross.setAttribute('x2', X(j));
    const rows = series.slice().sort((a, b) => (b.focus - a.focus) || ((b.values[j] ?? -1) - (a.values[j] ?? -1)));
    tip.replaceChildren(el('b', days[j] + ' (UTC)'), ...rows.map(x => { const sp = el('span', undefined, x.focus ? 'on' : ''), k = el('span'); k.append(el('i'), x.label); sp.append(k, el('span', fmt(x.values[j]))); return sp; }));
    const left = (X(j) / W) * r.width; tip.style.left = Math.min(r.width - tip.offsetWidth - 4, Math.max(0, left + 12 > r.width - tip.offsetWidth ? left - tip.offsetWidth - 12 : left + 12)) + 'px'; box.classList.add('hover');
  };
  hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move); hit.addEventListener('pointerleave', () => box.classList.remove('hover'));
}
function countUp(node, to, fixed, signed) {
  const text = v => signed ? (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(fixed) + '%' : v.toFixed(fixed);
  if (!motion) { node.textContent = text(to); return; }
  if (window.Fx) { Fx.count(node, to, text); return; }   // Motion
  const t0 = performance.now(), d = 1100; const step = t => { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); node.textContent = text(to * e); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
}
/* Live open-market release: embedded copy first; this machine's server may have a newer one. The public
   site is a published snapshot (only strategy-live.json is refreshed there, by its own scheduled job). */
async function freshLive(current) {
  if (!local) return null;
  try { const r = await fetch('/api/open-market', {cache: 'no-store'}); if (!r.ok) { r.body?.cancel(); return null; } const d = await r.json(); return d?.origin === 'OPEN_PUBLIC_DATA' && d.published_at > (current?.published_at || '') ? d : null; } catch { return null; }
}
async function getJSON(localPath, file) {
  if (!local) return null;
  try { const r = await fetch(localPath, {cache: 'no-store'}); if (!r.ok) { r.body?.cancel(); return null; } return await r.json(); } catch { return null; }
}
let health = null;
function header(site) {
  const n = $('freshness'); if (!n || !site) return; header.site = site;
  let text = '공개 데이터 수집 ' + short(site.collected_at) + ', 발행 ' + short(site.published_at);
  if (health && health.checked_at >= site.published_at && ['ALL_FAILED', 'MODEL_FAILED', 'PARTIAL'].includes(health.status)) text += health.status === 'PARTIAL' ? ' · 최근 실행 일부 원천 실패' : ' · 최근 실행 실패, 이전 발행 유지';
  n.textContent = text;
}
getJSON('/api/open-market-health', 'live-health.json').then(h => { health = h; if (header.site) header(header.site); });
function liveHeader(site) { header(site); freshLive(site).then(d => { if (d) header({collected_at: Object.values(d.operations).map(v => v.fetched_at).sort().at(-1), published_at: d.published_at}); }); }
/* Refresh button. Runs the collector on this machine's server; static hosting cannot run it. */
function wireRefresh() {
  const btn = $('refreshBtn'); if (!btn) return;
  if(document.body.dataset.page==='market' && !local){btn.textContent='최신 데이터 보기';btn.addEventListener('click',()=>location.reload());return;}
  const done = (msg, ok) => { btn.disabled = false; btn.classList.remove('busy'); btn.textContent = '최신화'; toast(msg); if (ok) setTimeout(() => location.reload(), motion ? 900 : 300); };
  btn.addEventListener('click', async () => {
    if (!local) { toast('공개 페이지는 정적 호스팅이라 최신화할 수 없습니다. 내 컴퓨터에서 서버를 켜면 사용할 수 있습니다.'); return; }
    btn.disabled = true; btn.classList.add('busy'); btn.textContent = '수집 중';
    try {
      const r = await fetch('/api/refresh', {method: 'POST'}), j = await r.json();
      if (!r.ok && r.status !== 409) { done(j.error || '최신화를 시작하지 못했습니다', false); return; }
      for (let i = 0; i < 180; i++) {
        await new Promise(res => setTimeout(res, 2000));
        const s = await (await fetch('/api/refresh-status', {cache: 'no-store'})).json();
        if (s.status === 'done') { done('최신화를 마쳤습니다. 화면을 새로 불러옵니다', true); return; }
        if (s.status === 'failed') { done(s.message || '최신화에 실패했습니다', false); return; }
      }
      done('시간이 오래 걸리고 있습니다. 잠시 뒤 다시 확인해 주세요', false);
    } catch { done('서버에 연결하지 못했습니다', false); }
  });
}
function tabInView() { const t = document.querySelector('.tabs'), a = t && t.querySelector('[aria-current="page"]'); if (a && t.scrollWidth > t.clientWidth) t.scrollLeft = a.offsetLeft - (t.clientWidth - a.offsetWidth) / 2; }
function wireCopy() { document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => { const u = new URL(location.href); u.hash = b.dataset.copy; try { await navigator.clipboard.writeText(u.href); toast('이 섹션 링크를 복사했습니다'); } catch { toast(u.href); } })); }

// Ingredient labels; the release's own topics replace this default.
let labels = {Polydeoxyribonucleotide: 'PDRN', Panax_ginseng: '인삼·산삼', Hyaluronic_acid: '히알루론산', Hedera_helix: '서양송악', Tea_tree_oil: '티트리', Bakuchiol: '바쿠치올', Glutathione: '글루타치온'};
const tr = k => labels[k] || k;
const names = {ON_TIME: '정상 수신', LATE: '지연 수신', MISSING: '미수신', INCOMPLETE_WAREHOUSES: '창고 일부 누락', INCOMPLETE: '기간 미완료', COMPARABLE: '비교 가능', COMPLETE: '완료', RECONCILED: '대사 완료', UNAVAILABLE: '대사 불가', AWAITING_INTERNAL: '연동 대기', UNIT_PRICE_AVAILABLE: '단위가 확인', PUBLISHED: '발행 성공', FAILED: '실패 차단', SKIPPED_DUPLICATE: '중복 스킵', RETRY: '재시도', SUCCESS: '성공', BLOCK: '차단', SKIPPED: '스킵', WARN: '주의', SYNTHETIC_FIXTURE: '합성', PUBLIC_OBSERVATION: '공개 관측', INTERNAL_NOT_CONNECTED: '사내 미연동', FX_SERUM: '검증 세럼', FX_CREAM: '검증 크림', Marketing: '마케팅', Sales: '영업', SCM: 'SCM', Finance: '재무', ERROR: '오류', CRITICAL: '심각', INFO: '정보', success: '성공', failed: '실패'};
const trans = v => names[v] ?? v ?? '—';
const tone = v => ['COMPARABLE', 'COMPLETE', 'RECONCILED', 'ON_TIME', 'SUCCESS', 'PUBLISHED', 'UNIT_PRICE_AVAILABLE', 'success'].includes(v) ? '' : ['FAILED', 'MISSING', 'BLOCK', 'INCOMPLETE_WAREHOUSES', 'ERROR', 'CRITICAL', 'failed'].includes(v) ? 'bad' : ['LATE', 'WARN', 'RETRY', 'INCOMPLETE', 'UNAVAILABLE', 'AWAITING_INTERNAL'].includes(v) ? 'unknown' : 'neutral';
const badge = v => pill(trans(v), tone(v));

/* ---------------------------------------------------------------- 공식몰 공통 */
const KINDS = ['세럼·앰플', '크림', '토너·미스트', '마스크'];
const storeOf = (data, s) => (data.stores || {})[s] || {label: s, role: 'competitor'};
const isOwn = (data, r) => storeOf(data, r.store).role === 'own';
const ownDays = data => [...new Set((data.ownstore_daily || []).map(r => r.day))].sort();
const latest = data => { const last = ownDays(data).at(-1); return (data.ownstore_daily || []).filter(r => r.day === last); };
const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
const shortName = r => r.name.replace(/^(?:\s*(?:\[[^\]]*\]|★[^★]*★))+\s*/, '');
/* Average displayed discount of own and competitor products per product kind, only where both sides have a list price. */
function kindGaps(data) {
  const rows = latest(data).filter(r => r.list_price_known), out = [];
  for (const k of KINDS) {
    const own = rows.filter(r => r.kind === k && isOwn(data, r)), comp = rows.filter(r => r.kind === k && !isOwn(data, r));
    if (own.length && comp.length) out.push({kind: k, own: avg(own.map(r => r.discount_pct)), comp: avg(comp.map(r => r.discount_pct)), nOwn: own.length, nComp: comp.length});
  }
  return out;
}

/* ---------------------------------------------------------------- 시장 동향 */
function trendPage() {
  let data = read('d-live'), focusTopic = null, heroDone = false, introEnd = 0;
  const allDays = () => [...new Set(data.ingredient_daily.map(r => r.day))].sort();
  function movers() {
    const last = allDays().at(-1), out = []; if (!last) return out;
    for (const topic of Object.keys(labels)) { const rows = data.ingredient_daily.filter(r => r.topic === topic); const get = (a, b) => rows.filter(r => r.day >= a && r.day <= b); const recent = get(dayOffset(last, -6), last), previous = get(dayOffset(last, -13), dayOffset(last, -7)); if (recent.length !== 7 || previous.length !== 7) continue; const a = recent.reduce((s, r) => s + r.views, 0), b = previous.reduce((s, r) => s + r.views, 0); if (b >= 100) out.push({topic, a, b, pct: 100 * (a - b) / b, from: dayOffset(last, -6), to: last}); }
    return out.sort((x, y) => y.pct - x.pct);
  }
  const sgn = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%';
  const related = topic => (data.topic_products || {})[topic] || [];
  function hero() {
    const m = movers(); if (!m.length) return;
    const big = m.slice().sort((x, y) => Math.abs(y.pct) - Math.abs(x.pct))[0], h = $('heroTitle'), a = el('span', undefined, 'num');
    a.dataset.to = big.pct; a.textContent = motion && !heroDone ? '+0.0%' : sgn(big.pct);
    const lead = '닥터멜락신 대표 성분 중 ' + tr(big.topic) + ' 정보 탐색이 직전 7일 대비 ', tail = '로 가장 크게 움직였습니다';
    h.replaceChildren(lead, a, tail); h.setAttribute('aria-label', lead + sgn(big.pct) + tail);
    const rel = related(big.topic), lo = m.at(-1);
    $('heroLede').textContent = big.from + '부터 ' + big.to + '까지 7일의 영어 위키백과 조회 합계를 그 전 7일과 비교했습니다' + (rel.length ? '. 관련 상품은 ' + rel.join(', ') + '입니다' : '') + (lo !== big ? '. 가장 낮은 변화는 ' + tr(lo.topic) + ' ' + sgn(lo.pct) + '입니다' : '') + '. 성분 관심의 참고값이며 판매량이나 국내 검색량이 아닙니다.';
  }
  function playIntro() {
    if (heroDone) return; heroDone = true; if (!motion) return;
    document.querySelectorAll('#heroTitle .num').forEach(n => countUp(n, Number(n.dataset.to), 1, true));
    introEnd = performance.now() + 1300;
  }
  function setDates() { const days = allDays(); if (!days.length) return; $('to').value = days.at(-1); $('from').value = dayOffset(days.at(-1), 1 - Number($('range').value)); }
  function trend(animate) {
    const rows = data.ingredient_daily.filter(r => r.day >= $('from').value && r.day <= $('to').value && (!$('topic').value || r.topic === $('topic').value)), days = [];
    for (let d = $('from').value; d && d <= $('to').value && days.length < 1000; d = dayOffset(d, 1)) days.push(d);
    const topics = Object.keys(labels).filter(t => rows.some(r => r.topic === t)), only = topics.length === 1;
    const series = topics.map(t => ({key: t, label: tr(t), focus: only || t === focusTopic, values: days.map(d => rows.find(r => r.topic === t && r.day === d)?.views ?? null)}));
    lineChart($('trend'), series, days, animate);
    // Each ingredient is a tile: last 7 days against the 7 before, plus its Dr. Melaxin line. Clicking it highlights the line in the chart.
    const mv = movers();
    $('legend').replaceChildren(...series.map(x => {
      const b = el('button', undefined, 'ov'), m = mv.find(r => r.topic === x.key), rel = related(x.key), k = el('span', undefined, 'k');
      b.type = 'button'; b.setAttribute('aria-pressed', String(x.focus)); k.append(el('i'), el('span', x.label, 'nm'));
      b.append(k, el('b', m ? sgn(m.pct) : '비교 불가', m ? (m.pct >= 0 ? 'up' : 'down') : ''), el('small', m ? '최근 7일 ' + fmt(m.a) + '회 · 직전 ' + fmt(m.b) + '회' : '7일씩 관측이 모이지 않았습니다'));
      if (rel.length) { const r = el('small', rel.length === 1 ? rel[0] : rel[0] + ' 외 ' + (rel.length - 1) + '개', 'rel'); r.title = rel.join(', '); b.append(r); }
      b.addEventListener('click', () => { if (focusTopic === x.key && !only) return; focusTopic = x.key; trend(true); }); return b;
    }));
    $('trendDesc').textContent = series.length ? series.map(x => x.label + ' ' + fmt(x.values.filter(v => v != null).reduce((a, b) => a + b, 0)) + '회').join(', ') + '. ' + (days[0] || '') + '부터 ' + (days.at(-1) || '') + '까지 관측일만 합산했습니다.' : '해당 조건에서 조회할 관측이 없습니다.';
    table('trendTable', ['성분', '일자(UTC)', '조회', '전일 변화', '7일 전 대비', '30일 전 대비'], rows.slice().sort((a, b) => b.day.localeCompare(a.day) || a.topic.localeCompare(b.topic)).map(r => [tr(r.topic), r.day, fmt(r.views), r.change_d1 ?? '—', r.change_d7 ?? '—', r.change_d30 ?? '—']), {name: 'ingredient-views', fresh: animate});
  }
  function topicTable() {
    const m = movers();
    table('topicTable', ['성분', '위키백과 문서', '최근 7일 조회', '직전 7일 대비', '관련 닥터멜락신 라인'], Object.keys(labels).map(t => { const x = m.find(r => r.topic === t), a = el('a', t.replace(/_/g, ' ')); a.href = 'https://en.wikipedia.org/wiki/' + t; a.target = '_blank'; a.rel = 'noopener'; return [tr(t), a, x ? fmt(x.a) : '데이터 부족', x ? pct(x.pct, true) : '비교 불가', related(t).join(', ') || '—']; }), {name: 'ingredient-products', wide: [4]});
  }
  function signals() {
    const m = movers(), up = m[0], items = [], own = latest(data).filter(r => isOwn(data, r)), gaps = kindGaps(data);
    if (up && up.pct > 0) { const rel = related(up.topic); items.push(note('상품기획: ' + tr(up.topic) + ' 관심 증가', tr(up.topic) + ' 정보 탐색이 최근 7일 ' + pct(up.pct, true) + '입니다' + (rel.length ? '. 이 성분을 앞세운 상품은 ' + rel.join(', ') + '입니다' : '') + '. 영어 위키백과 조회라서 국내·일본 수요가 아니라 성분 관심 흐름으로만 봅니다. 상세 페이지 문구나 콘텐츠 후보를 검토할 때 참고합니다.')); }
    if (gaps.length) items.push(note('영업: 상품군별 표시 할인율', gaps.map(g => topic(g.kind) + ' 닥터멜락신 ' + pct(g.own) + ', 경쟁 ' + g.nComp + '개 상품 평균 ' + pct(g.comp)).join('. ') + '. 공식몰 표시가 기준이라 쿠폰, 적립금, 다른 채널 가격은 빠져 있습니다. 상세는 경쟁·가격 페이지에 있습니다.'));
    const thin = own.filter(r => r.review_count == null || r.review_count < 10);
    if (own.length) items.push(note('고객: 리뷰가 적은 상품 ' + thin.length + '개', thin.length ? topic(thin.map(shortName).join(', ')) + ' 표시 리뷰가 10개 미만이거나 없어 평점 해석을 보류합니다. 리뷰 본문 분석 결과는 고객 리뷰 페이지에 있습니다.' : '모든 모니터링 상품의 표시 리뷰가 10개 이상입니다.', thin.length ? 'warn' : ''));
    const out = own.filter(r => !r.in_stock);
    items.push(note('SCM: 공식몰 재고 표시만 확인 가능', (own.length ? own[0].day + ' 관측에서 닥터멜락신 모니터링 상품 ' + own.length + '개 중 품절 표시 ' + out.length + '개입니다. ' : '') + '실제 재고 수량과 물류 현황은 공개 페이지로 알 수 없어, 사내 재고·주문 데이터를 연결해야 판단할 수 있습니다.', 'warn'));
    $('signalList').replaceChildren(...items);
  }
  // Kokonut UI metric card: the five ingredients added up per day, with the period switch. Needs two of the longest period.
  function interest() {
    const topics = Object.keys(labels), by = {};
    for (const r of data.ingredient_daily) (by[r.day] ||= {})[r.topic] = r.views;
    const days = Object.keys(by).sort().filter(d => topics.every(t => by[d][t] != null)), ok = !!window.Islands && days.length >= 60;
    $('interestRow').hidden = !ok; if (!ok) return;
    Islands.interestCard($('interestCard'), {label: '성분 문서 조회', segments: topics.map(tr), data: days.map(d => ({date: d, parts: topics.map(t => by[d][t])})), periods: [7, 14, 30], defaultPeriod: 7});
  }
  function render() {
    if (data.topics) labels = data.topics;
    interest();
    hero(); if (!focusTopic || !labels[focusTopic]) { const m = movers(); focusTopic = m[0] ? m[0].topic : Object.keys(labels)[0]; }
    opt('topic', [['', '전체 성분'], ...Object.entries(labels)]); if (!$('to').value) setDates(); trend(false); topicTable(); signals();
    header({collected_at: Object.values(data.operations).map(v => v.fetched_at).sort().at(-1), published_at: data.published_at});
  }
  $('range').addEventListener('change', () => { if ($('range').value !== 'custom') setDates(); trend(true); });
  $('topic').addEventListener('change', () => trend(true));
  for (const id of ['from', 'to']) $(id).addEventListener('change', () => { $('range').value = 'custom'; trend(true); });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => trend(false), 150); });
  render();
  Promise.race([freshLive(data).then(d => { if (d) { data = d; if ($('range').value !== 'custom') setDates(); const w = introEnd - performance.now(); w > 0 ? setTimeout(render, w) : render(); } }), new Promise(r => setTimeout(r, 1200))]).then(playIntro);
}

/* ---------------------------------------------------------------- 경쟁·가격 */
function competitionPage() {
  let data = read('d-live');
  const hdr = () => header({collected_at: Object.values(data.operations).map(v => v.fetched_at).sort().at(-1), published_at: data.published_at});
  hdr();
  const order = r => (isOwn(data, r) ? 0 : 1) * 100 + Object.keys(data.stores || {}).indexOf(r.store) * 10 + KINDS.indexOf(r.kind);
  function ownStore(fresh) {
    const days = ownDays(data), last = days.at(-1), all = latest(data);
    if (!all.length) { setChip('st-own', 'none', '데이터 부족'); $('ownEmpty').hidden = false; return; }
    setChip('st-own', 'real', '실제 공개 데이터'); $('ownEmpty').hidden = true;
    const role = $('ownRole').value, rows = all.filter(r => role === 'ALL' || storeOf(data, r.store).role === role);
    const daysOf = mine => new Set((data.ownstore_daily || []).filter(r => isOwn(data, r) === mine).map(r => r.day)).size, ownN = daysOf(true), compN = daysOf(false);
    const own = all.filter(r => isOwn(data, r)), stock = all.filter(r => r.in_stock).length, disc = all.filter(r => r.list_price_known && r.discount_pct > 0), unknown = all.filter(r => !r.list_price_known);
    $('ownFigs').replaceChildren(metric('관측 상품', all.length + '개', '자사 ' + own.length + '개, 경쟁 ' + (all.length - own.length) + '개, ' + last + ' 관측', 'real', 'sm'), metric('재고 표시', stock + '/' + all.length + ' 구매 가능', '상품 페이지의 표시 상태', 'real', 'sm'), metric('할인 중', disc.length + '개', (disc.length ? '정가보다 표시 판매가가 낮은 상품' : '표시 판매가가 정가와 같습니다') + (unknown.length ? ', 정가를 읽지 못한 ' + unknown.length + '개는 제외' : ''), 'real', 'sm'), metric('관측 일수', '자사 ' + ownN + '일', '경쟁 ' + compN + '일. 같은 상품의 7일 안 이전 관측이 있어야 변화를 판정합니다', ownN < 7 ? 'pending' : 'real', 'sm'));
    const d = n => n == null ? '—' : (n > 0 ? '+' : '') + fmt(n);
    table('ownTable', ['구분', '브랜드', '상품군', '상품', '정가', '판매가', '할인율', '재고 표시', '표시 평점', '표시 리뷰 수', '전일 대비 판매가'], rows.sort((a, b) => order(a) - order(b) || (b.review_count ?? -1) - (a.review_count ?? -1)).map(r => { const a = el('a', shortName(r)); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; return [isOwn(data, r) ? pill('자사', '') : '경쟁', storeOf(data, r.store).label, r.kind, a, won(r.price), won(r.sale_price), r.list_price_known ? pct(r.discount_pct) : pill('확인 불가', 'unknown'), pill(r.in_stock ? '구매 가능' : '품절 표시', r.in_stock ? '' : 'bad'), r.rating == null ? '—' : r.rating.toFixed(1), r.review_count == null ? '—' : fmt(r.review_count), d(r.sale_price_change)]; }), {name: 'brand-official-store-products', wide: [3], fresh});
  }
  $('ownRole').addEventListener('change', () => ownStore(true));
  function groups() {
    const rows = latest(data), out = [];
    for (const k of KINDS) for (const s of Object.keys(data.stores || {})) {
      const g = rows.filter(r => r.kind === k && r.store === s); if (!g.length) continue;
      const known = g.filter(r => r.list_price_known), lo = Math.min(...g.map(r => r.sale_price)), hi = Math.max(...g.map(r => r.sale_price)), rated = g.filter(r => r.rating != null);
      out.push([k, storeOf(data, s).role === 'own' ? pill('자사', '') : '경쟁', storeOf(data, s).label, g.length, lo === hi ? won(lo) : won(lo) + ' ~ ' + won(hi), known.length ? pct(avg(known.map(r => r.discount_pct))) : '확인 불가', rated.length ? avg(rated.map(r => r.rating)).toFixed(2) : '—', g.filter(r => r.in_stock).length + '/' + g.length]);
    }
    table('groupTable', ['상품군', '구분', '브랜드', '상품 수', '판매가', '평균 할인율', '평균 표시 평점', '구매 가능'], out, {name: 'price-by-product-group', empty: '공식몰 관측이 없습니다'});
    setChip('st-groups', out.length ? 'real' : 'none', out.length ? '실제 공개 데이터' : '데이터 부족');
    const gaps = kindGaps(data), solo = KINDS.filter(k => rows.some(r => r.kind === k && isOwn(data, r)) && !rows.some(r => r.kind === k && !isOwn(data, r)));
    // One block per product group: a bar per brand for the average displayed discount, own brand first and in the accent colour.
    const stores = Object.keys(data.stores || {}), top = Math.max(10, ...rows.filter(r => r.list_price_known).map(r => r.discount_pct || 0));
    const blocks = [...gaps.map(g => g.kind), ...solo].map(k => {
      const box = el('div', undefined, 'kb'), h = el('div', undefined, 'kb-h'), g = gaps.find(x => x.kind === k);
      h.append(el('b', k), el('span', g ? '자사 ' + pct(g.own) + ' · 경쟁 평균 ' + pct(g.comp) + ' · 차이 ' + (g.own - g.comp >= 0 ? '+' : '−') + num(Math.abs(g.own - g.comp), 1) + '%p' : '경쟁 상품을 아직 넣지 않았습니다'));
      box.append(h);
      stores.filter(st => rows.some(r => r.kind === k && r.store === st)).sort((a, b) => (storeOf(data, a).role === 'own' ? 0 : 1) - (storeOf(data, b).role === 'own' ? 0 : 1)).forEach(st => {
        const gr = rows.filter(r => r.kind === k && r.store === st), known = gr.filter(r => r.list_price_known), v = known.length ? avg(known.map(r => r.discount_pct)) : null;
        const lo = Math.min(...gr.map(r => r.sale_price)), hi = Math.max(...gr.map(r => r.sale_price)), rated = gr.filter(r => r.rating != null);
        const row = el('div', undefined, 'kb-row' + (storeOf(data, st).role === 'own' ? ' own' : '')), track = el('span', undefined, 'kb-track'), fill = el('i');
        fill.style.width = v == null ? '0' : (100 * v / top).toFixed(1) + '%'; track.append(fill);
        track.setAttribute('role', 'img'); track.setAttribute('aria-label', storeOf(data, st).label + ' 평균 표시 할인율 ' + (v == null ? '확인 불가' : pct(v)));
        row.append(el('span', storeOf(data, st).label + ' ' + gr.length + '개', 'nm'), track, el('span', v == null ? '확인 불가' : pct(v), 'v'), el('small', (lo === hi ? won(lo) : won(lo) + '~' + won(hi)) + ' · 평점 ' + (rated.length ? avg(rated.map(r => r.rating)).toFixed(2) : '—') + ' · 구매 가능 ' + gr.filter(r => r.in_stock).length + '/' + gr.length));
        box.append(row);
      });
      return box;
    });
    const grid = el('div', undefined, 'kgrid'); grid.append(...blocks);
    $('groupInsight').replaceChildren(...(blocks.length ? [grid] : []));
    if (window.Fx) Fx.growOnView(grid, grid.querySelectorAll('.kb-track i'));   // Motion inView + Anime.js stagger
  }
  ownStore(false); groups();
  document.querySelectorAll('[data-allcsv]').forEach(b => b.addEventListener('click', () => ownAllDaysCsv(data)));
  freshLive(data).then(d => { if (d) { data = d; ownStore(false); groups(); hdr(); } });
}

/* ---------------------------------------------------------------- 고객 리뷰 */
// Dr. Melaxin channels without an open, permitted feed; review text arrives only as an approved export.
const FEEDS = ['TikTok Shop US 닥터멜락신', 'Amazon US 닥터멜락신', 'Target US 닥터멜락신'];
let liveData = null;
/* Reaction per product: one bar of review sentiment shares, then the most praised and the most criticised topic. */
const SENT = [['긍정', 'pos'], ['복합', 'mix'], ['중립', 'neu'], ['부정', 'neg']];
function sentBar(s) {
  const bar = el('span', undefined, 'sbar'), parts = SENT.map(([k, c]) => [k, c, (s || {})[k] || 0]), label = parts.map(([k, , v]) => k + ' ' + v + '건').join(', ');
  bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', label); bar.title = label;
  for (const [, c, v] of parts) if (v) { const i = el('i', undefined, c); i.style.flexGrow = v; bar.append(i); }
  return bar;
}
function reactList(box, rows, rest, restLabel) {
  const legend = el('div', undefined, 'react-legend'); SENT.forEach(([k, c]) => { const sp = el('span'); sp.append(el('i', undefined, c), k); legend.append(sp); });
  const head = el('div', undefined, 'react react-h'); ['상품', '리뷰 감성 비율', '분석 리뷰 · 별점', '많이 칭찬한 주제', '많이 지적한 주제'].forEach(t => head.append(el('span', t)));
  const line = r => {
    const d = el('div', undefined, 'react'), nm = el('span', r.name, 'nm'), sm = el('small', r.sub || ''); sm.title = r.sub || ''; sm.append(el('span', (r.sub ? ' · ' : '') + r.meta, 'mm')); nm.append(sm);
    const pr = el('span', undefined, 'pr'), cn = el('span', undefined, 'cn' + (r.hot ? ' hot' : '')); pr.append(el('span', '칭찬', 'lb'), r.praise); cn.append(el('span', '지적', 'lb'), r.complaint);
    d.append(nm, sentBar(r.s), el('span', r.meta, 'meta'), pr, cn); return d;
  };
  const list = el('div', undefined, 'reacts'); list.append(head, ...rows.map(line));
  const out = [legend, list];
  if (rest && rest.length) { const det = el('details', undefined, 'more'); det.append(el('summary', restLabel), ...rest.map(line)); out.push(det); }
  box.replaceChildren(...out);
}
/* Topics as diverging bars: negative mentions to the left of the centre line, positive to the right. */
function topicBars(box, topics) {
  const rows = (topics || []).filter(t => t.mentions > 0).slice().sort((a, b) => b.mentions - a.mentions), max = Math.max(1, ...rows.map(t => Math.max(t.positive, t.negative)));
  const wrap = el('div', undefined, 'div-bars topic-bars'), axis = el('div', undefined, 'div-axis'), mid = el('span');
  mid.append(el('span', '← 부정 언급'), el('span', '긍정 언급 →')); axis.append(el('span', '주제'), mid, el('span', '부정 · 긍정 / 전체 언급')); wrap.append(axis);
  for (const t of rows) {
    const r = el('div', undefined, 'div-row'), tr = el('div', undefined, 'div-track'), mi = el('i', undefined, 'div-bar minus'), pl = el('i', undefined, 'div-bar plus');
    mi.style.width = (50 * t.negative / max) + '%'; pl.style.width = (50 * t.positive / max) + '%'; tr.append(mi, pl);
    tr.title = t.label + ': 긍정 ' + t.positive + ', 부정 ' + t.negative + ', 중립 ' + t.neutral;
    const v = el('span', undefined, 'tv'); v.append(el('b', String(t.negative), 'n-neg'), ' · ', el('b', String(t.positive), 'n-pos'), ' / ' + t.mentions);
    r.append(el('span', t.label), tr, v); wrap.append(r);
  }
  box.replaceChildren(rows.length ? wrap : emptyBox('데이터 부족', '이 상품은 아직 주제로 나눈 리뷰가 없습니다.'));
  if (rows.length) { if (motion) requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('in'))); else wrap.classList.add('in'); }
}
function reviewsPage() {
  tabs('revTabs'); $('ovWait').textContent = 'YouTube · 판매 채널 ' + FEEDS.length + '곳';
  const site = read('d-site'), ev = read('d-eval'), ins = read('d-ins'), recheck = read('d-recheck'); liveHeader(site);
  const cur = () => liveData || read('d-live');
  function daily() {
    const data = cur(), own = (data.ownstore_daily || []).filter(r => isOwn(data, r)), days = [...new Set(own.map(r => r.day))].sort(), last = days.at(-1), prev = days.at(-2);
    if (!own.length) { $('dailyEmpty').hidden = false; setChip('st-daily', 'none', '데이터 부족'); return; }
    const at = (no, d) => own.find(r => r.product_no === no && r.day === d), today = own.filter(r => r.day === last);
    const rated = today.filter(r => r.rating != null && r.review_count >= 10), total = today.reduce((s, r) => s + (r.review_count || 0), 0);
    const both = prev ? today.filter(r => r.review_count != null && at(r.product_no, prev)?.review_count != null) : [], diff = both.reduce((s, r) => s + r.review_count - at(r.product_no, prev).review_count, 0);
    $('dailyFigs').replaceChildren(
      metric('모니터링 상품', today.length + '개', '닥터멜락신 공식몰, ' + last + ' 관측', 'real', 'sm'),
      metric('표시 리뷰 수 합계', fmt(total) + '개', both.length ? '전일 대비 표시 수 차이 ' + (diff > 0 ? '+' : '') + fmt(diff) + ' (' + both.length + '개 상품)' : '관측 ' + days.length + '일째, 비교는 다음 관측부터', 'real', 'sm'),
      metric('평점 해석 가능', rated.length + '/' + today.length + '개', '표시 리뷰 10개 이상인 상품', rated.length ? 'real' : 'pending', 'sm'),
      metric('관측 일수', days.length + '일', days[0] + '부터 ' + last, days.length < 7 ? 'pending' : 'real', 'sm'));
    const thin = today.filter(r => r.review_count == null || r.review_count < 10);
    $('dailyInsight').replaceChildren(...(thin.length ? [note('리뷰가 적어 평점 해석을 보류하는 상품 ' + thin.length + '개', thin.map(shortName).join(', ') + '. 한두 건으로 평균이 크게 바뀌는 구간이라 경쟁 상품과 평점을 직접 비교하지 않습니다.', 'warn')] : []));
    const ch = (a, b) => a == null || b == null ? '—' : (a - b > 0 ? '+' : '') + fmt(a - b);
    table('dailyTable', ['상품', '상품군', '표시 평점', '표시 리뷰 수', '전일 대비 표시 수', '해석', '관측일'], today.slice().sort((a, b) => (b.review_count ?? -1) - (a.review_count ?? -1)).map(r => { const p = prev && at(r.product_no, prev); return [shortName(r), r.kind, r.rating == null ? '—' : r.rating.toFixed(1), r.review_count == null ? '표시 없음' : fmt(r.review_count), ch(r.review_count, p?.review_count), r.review_count >= 10 ? '해석 가능' : pill('해석 보류', 'unknown'), r.day]; }), {name: 'official-store-rating-daily', wide: [0]});
  }
  daily();
  document.querySelectorAll('[data-allcsv]').forEach(b => b.addEventListener('click', () => { const d = cur(); ownAllDaysCsv({...d, ownstore_daily: (d.ownstore_daily || []).filter(r => isOwn(d, r))}); }));
  freshLive(read('d-live')).then(d => { if (d) { liveData = d; daily(); } });
  // Approved review feeds.
  $('feedFigs').replaceChildren(...FEEDS.map(ch => metric(ch, '대기', '승인된 리뷰 내보내기 파일 수신 전', 'pending', 'sm')));
  getJSON('/api/market-daily', 'market-release.json').then(d => {
    if (d?.origin !== 'APPROVED_EXPORT' || !d.customer_voice?.length) return;
    const by = d.customer_voice.reduce((a, r) => (a[r.channel] = (a[r.channel] || 0) + r.n, a), {});
    $('feedFigs').replaceChildren(...Object.entries(by).map(([ch, n]) => metric(ch, fmt(n) + '건 수신', '승인 내보내기, ' + short(d.published_at) + ' 발행', 'real', 'sm')));
  });
  // Where each review figure comes from.
  const src = (id, items) => { const n = $(id); if (!n) return; const dl = el('dl', undefined, 'srcs'); for (const [k, v] of items) { dl.append(el('dt', k)); const dd = el('dd'); if (v instanceof Node) dd.append(v); else dd.textContent = v; dl.append(dd); } n.replaceChildren(dl); };
  const link = (text, href) => { const a = el('a', text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
  const base = storeOf(cur(), 'melaxin').base || 'https://melaxin.com';
  src('srcDaily', [['출처', link('닥터멜락신 한국 공식몰 상품 페이지(' + base.replace('https://', '') + ')', base)], ['내용', '상품 페이지에 표시된 평균 평점과 리뷰 수. 리뷰 본문은 읽지 않습니다.'], ['갱신', '최신화 버튼을 누를 때마다, 같은 날은 마지막 값으로 덮어씁니다.']]);
  // Overseas reviews run through the adopted agent (counts only; the text stays local by licence).
  const pct = (v, d = 1) => v == null ? '—' : (v * 100).toFixed(d) + '%';
  const usd = v => v == null ? '—' : v === 0 ? '$0' : '$' + (v < 1 ? v.toFixed(3) : v.toFixed(2));
  const plabel = p => (ev.providers.find(r => r.provider === p) || {}).label || p;
  const sents = r => ['긍정', '복합', '부정', '중립'].map(k => (r.sentiments || {})[k] || 0);
  const top = (r, key) => { const t = (r.topics || []).filter(x => x[key] > 0).sort((a, b) => b[key] - a[key])[0]; return t ? t.label + ' ' + t[key] + '건' : '—'; };
  // Dr. Melaxin store reviews kept on this machine. Counts only; review text and quotes stay local.
  const ownView = o => {
    const has = !!(o && o.kept > 0);
    $('ownEmpty').hidden = has; if (!has) { setChip('st-own', 'none', '데이터 부족'); $('ovOwn').textContent = '데이터 부족'; return; }
    setChip('st-own', 'real', '실제 공개 리뷰');
    const model = (o.providers || []).map(plabel).join(', ') || plabel(ev.adopted);
    $('ownNote').textContent = '닥터멜락신 공식몰 리뷰 게시판에서 최신화할 때마다 새 리뷰만 모아, 아래 평가에서 채택한 ' + model + (o.analysed ? '로 감성과 주제를 나눈 집계입니다.' : '로 감성과 주제를 나눌 예정입니다. 아직 분석 전이라 건수와 별점만 보여 줍니다.') + ' 리뷰 원문과 근거 인용은 이 컴퓨터에만 두고 화면에는 숫자만 보여 줍니다.';
    const ch = o.channels || {};
    src('srcOwn', [['출처', link(o.store + '(' + o.source.replace('https://', '') + ')', o.source)], ['내용', '작성자가 고른 별점, 작성일, 상품, 리뷰 본문. 작성자 이름과 첨부 사진은 저장하지 않습니다. 네이버페이 구매평 ' + fmt(ch.naverpay || 0) + '건, 공식몰 직접 작성 ' + fmt(ch.store || 0) + '건.'], ['갱신', '최신화 버튼을 누를 때마다 새 리뷰만 추가하고, 이미 분석한 리뷰는 다시 분석하지 않습니다. 마지막 실행 ' + short(o.generated_at) + '.']]);
    const cover = o.monitored_board_total ? o.monitored_kept / o.monitored_board_total : null, q = o.review_queue;
    $('ownFigs').replaceChildren(
      metric('모은 리뷰', fmt(o.kept) + '건', o.first_day + '부터 ' + o.last_day + ' 작성, 최근 7일 ' + fmt(o.last_7_days) + '건', 'real', 'sm'),
      metric('모니터링 상품 확보율', cover == null ? '—' : pct(cover, 0), cover == null ? '게시판 표시 수 확인 전' : '게시판 표시 ' + fmt(o.monitored_board_total) + '건 중 ' + fmt(o.monitored_kept) + '건', cover != null && cover >= 0.95 ? 'real' : 'pending', 'sm'),
      metric('AI 분석 완료', fmt(o.analysed) + '/' + fmt(o.with_text) + '건', '대기 ' + fmt(o.waiting) + '건, 누적 비용 ' + usd(o.cost_usd), o.waiting ? 'pending' : 'real', 'sm'),
      metric('사람 검토 대기', fmt(q.n) + '건', q.n ? Object.entries(q.reasons).map(([k, v]) => k + ' ' + v).join(', ') : o.analysed ? '별점과 반대로 읽은 리뷰 없음' : 'AI 분석 뒤에 셉니다', q.n || !o.analysed ? 'pending' : 'real', 'sm'));
    // Bklit UI ring chart: one ring per sentiment, filled by its share of the analysed reviews, in the per-product bar colours.
    const sent = o.sentiments || {}, ring = [['긍정', 'var(--accent-mark)'], ['복합', 'var(--context)'], ['중립', 'var(--rule)'], ['부정', 'var(--coral)']].map(([label, color]) => ({label, color, value: sent[label] || 0}));
    $('ownRingBlock').hidden = !o.analysed;
    if (o.analysed) {
      $('ownRing').setAttribute('aria-label', 'AI 분석 ' + fmt(o.analysed) + '건 중 ' + ring.map(x => x.label + ' ' + fmt(x.value) + '건').join(', '));
      $('ownRingLegend').replaceChildren(...ring.map(x => { const li = el('li'), i = el('i'); i.style.background = x.color; li.append(i, el('span', x.label), el('b', fmt(x.value) + '건'), el('small', Math.round(100 * x.value / o.analysed) + '%')); return li; }));
      $('ownRingScope').textContent = '게시판 첫 페이지(상품마다 최신 리뷰 15건까지)에서 모은 리뷰의 비율입니다' + (o.monitored_board_total ? '. 게시판에 표시된 ' + fmt(o.monitored_board_total) + '건 전체의 비율과는 다를 수 있습니다.' : '.');
      if (window.Islands) Islands.sentimentRing($('ownRing'), {items: ring, total: o.analysed, label: '분석한 리뷰'});
    }
    const notes = [], partial = o.groups.filter(g => g.monitored && g.board_total > g.kept), k = o.korean_check, last = (o.runs || []).at(-1);
    if (o.health) notes.push(note('마지막 리뷰 수집이 실패해 이전 결과를 보여 줍니다', short(o.health.checked_at) + ' 실행: ' + o.health.error, 'bad'));
    const ranked = o.groups.filter(g => g.analysed).flatMap(g => g.topics.map(t => ({g, t}))).sort((a, b) => b.t.negative - a.t.negative || (b.t.negative - b.t.positive) - (a.t.negative - a.t.positive)), worst = ranked[0];
    const tied = worst ? ranked.slice(1).filter(x => x.t.negative === worst.t.negative) : [];
    if (worst && worst.t.negative >= 2) notes.push(note('불만이 가장 많이 모인 곳: ' + shortName(worst.g) + '의 ' + worst.t.label + ' ' + worst.t.negative + '건', '이 상품 리뷰 ' + worst.g.analysed + '건 중 ' + worst.t.mentions + '건이 이 주제를 다뤘고, 칭찬은 ' + worst.t.positive + '건입니다. 작성자 별점 평균은 ' + (worst.g.star_mean == null ? '—' : worst.g.star_mean.toFixed(1)) + '점입니다.' + (tied.length ? ' 지적 수가 같은 ' + tied.map(x => shortName(x.g) + '의 ' + x.t.label + '(칭찬 ' + x.t.positive + '건)').join(', ') + '보다 칭찬이 적어 먼저 적었습니다.' : '') + ' 원문은 이 컴퓨터의 리뷰 저장소에서 확인합니다.'));
    if (last && ['NO_PROVIDER', 'OFF', 'LOGIN_NEEDED', 'PROVIDER_ERROR'].includes(last.analysis) && o.waiting) notes.push(note('분석 대기 ' + o.waiting + '건', last.analysis === 'OFF' ? '분석이 꺼져 있습니다(REVIEW_PROVIDER=off). 리뷰는 계속 모읍니다.' : last.analysis === 'LOGIN_NEEDED' ? '이 컴퓨터의 Claude Code 로그인이 만료되어 리뷰만 모아 두었습니다. 다시 로그인한 뒤 최신화하면 이어서 분석합니다.' : last.analysis === 'PROVIDER_ERROR' ? '분석 모델이 응답하지 않아 리뷰만 모아 두었습니다. 다음 최신화 때 이어서 분석합니다.' : '이 컴퓨터에서 Claude Code를 찾지 못해 리뷰만 모아 두었습니다. 다음 최신화 때 이어서 분석합니다.', 'warn'));
    if (partial.length) notes.push(note('일부만 확보한 상품 ' + partial.length + '개', partial.map(g => shortName(g) + ' ' + g.board_total + '건 중 ' + g.kept + '건').join(', ') + '. 리뷰 목록의 다음 페이지는 robots.txt가 막고 있어 최신 15건만 읽었습니다. 앞으로 올라오는 리뷰는 최신화할 때마다 쌓이지만, 그 사이 15건을 넘게 올라오면 일부가 빠질 수 있습니다.', 'warn'));
    if (k.high + k.low) notes.push(note('한국어 리뷰를 별점과 맞춰 본 결과', '별점 4~5점 리뷰 ' + k.high + '건 중 부정으로 읽은 것 ' + (k.high - k.high_not_negative) + '건, 1~2점 리뷰 ' + k.low + '건 중 긍정으로 읽은 것 ' + (k.low - k.low_not_positive) + '건입니다. 모델 평가는 영어 리뷰로 했고 낮은 별점 리뷰가 아직 적어, 한국어 정확도는 사람 검토가 쌓인 뒤 따로 잽니다.', k.low < 10 ? 'warn' : ''));
    $('ownNotes').replaceChildren(...notes);
    $('ovOwn').textContent = '리뷰 ' + fmt(o.kept) + '건';
    $('ovOwnNote').textContent = '최근 7일 ' + fmt(o.last_7_days) + '건' + (worst && worst.t.negative >= 2 ? ' · 불만 최다 ' + shortName(worst.g) + ' ' + worst.t.label : '');
    const negTop = g => Math.max(0, ...(g.topics || []).map(t => t.negative)), hotOwn = Math.max(2, ...o.groups.map(negTop));
    const ownRow = g => ({name: shortName(g), sub: g.kind + (g.monitored ? '' : ' · 기타 상품'), s: g.sentiments, meta: fmt(g.analysed || 0) + '건 · ' + (g.star_mean == null ? '—' : '★' + g.star_mean.toFixed(1)), praise: top(g, 'positive'), complaint: top(g, 'negative'), hot: negTop(g) >= hotOwn});
    const byCount = (a, b) => (b.analysed || 0) - (a.analysed || 0), others = o.groups.filter(g => !g.monitored && g.analysed).sort(byCount);
    reactList($('ownReact'), o.groups.filter(g => g.monitored).sort(byCount).map(ownRow), others.map(ownRow), '모니터링 밖 상품 ' + others.length + '개 더 보기');
    table('ownTable', ['상품', '구분', '모은 리뷰', '게시판 표시', '작성자 별점 평균', '긍정', '복합', '부정', '중립', '많이 칭찬한 주제', '많이 지적한 주제', '최근 작성일'],
      o.groups.map(g => [shortName(g), g.monitored ? '모니터링' : pill('기타 상품', 'neutral'), fmt(g.kept), g.board_total == null ? '—' : fmt(g.board_total), g.star_mean == null ? '—' : g.star_mean.toFixed(1), ...sents(g), top(g, 'positive'), top(g, 'negative'), g.last_day || '—']), {name: 'melaxin-review-agent', wide: [0]});
    const choices = o.groups.filter(g => g.analysed);
    opt('ownProduct', [['ALL', '전체 상품'], ...choices.map(g => [g.product_no, shortName(g)])]);
    const topicRows = fresh => { const g = choices.find(x => x.product_no === $('ownProduct').value); topicBars($('ownTopicBars'), g ? g.topics : o.topics); table('ownTopics', ['주제', '언급 리뷰', '긍정', '부정', '중립'], (g ? g.topics : o.topics).slice().sort((a, b) => b.mentions - a.mentions).map(t => [t.label, t.mentions, t.positive, t.negative, t.neutral]), {name: 'melaxin-review-topics', fresh}); };
    $('ownProduct').onchange = () => topicRows(true); topicRows(false);
  };
  const own0 = read('d-own'); ownView(own0);
  getJSON('/api/own-reviews', 'own-reviews.json').then(d => { if (d?.origin === 'OWN_STORE_REVIEWS' && (!own0 || d.generated_at > own0.generated_at)) ownView(d); });
  youtubeView(null); getJSON('/api/youtube', 'youtube.json').then(d => { if (d?.origin === 'YOUTUBE_COMMENTS') youtubeView(d); });
  const ds = ins.dataset;
  $('insightsNote').textContent = '세포라 미국·캐나다 스킨케어 8개 상품의 리뷰 ' + fmt(ins.n) + '건을 아래 평가에서 채택한 ' + plabel(ins.provider) + '로 분석한 집계입니다. 닥터멜락신 고객 리뷰가 아니라, 승인 리뷰를 받기 전에 에이전트를 실제 해외 리뷰에 돌려 본 결과입니다. 리뷰 원문과 근거 인용은 약관상 공개하지 않고 로컬에만 둡니다.';
  src('srcInsights', [['출처', link(ds.provider + ', 허깅페이스 공개 데이터셋', ds.source)], ['내용', '리뷰 작성자가 고른 별점·추천 여부와 본문. 작성일 ' + ds.dates.join('부터 ') + '까지, 상품당 50건.'], ['판본', ds.edition + ', 파일 해시 ' + ds.sha256.slice(0, 12)], ['갱신', '특정일 표본이라 갱신되지 않습니다.']]);
  const q = ins.review_queue, grounded = ins.aspects_proposed - ins.aspects_dropped;
  $('insightFigs').replaceChildren(
    metric('분석 완료', fmt(ins.ok) + '/' + fmt(ins.n) + '건', ins.failed ? '실패 ' + ins.failed + '건, 값을 채우지 않음' : '실패 0건', 'real', 'sm'),
    metric('근거 인용 확인', pct(grounded / ins.aspects_proposed), '원문에 그대로 있는 인용 ' + fmt(grounded) + '/' + fmt(ins.aspects_proposed), 'real', 'sm'),
    metric('사람 검토 대기', fmt(q.n) + '건', q.n ? Object.entries(q.reasons).map(([k, v]) => k + ' ' + v).join(', ') : '별점과 반대로 읽은 리뷰 없음', q.n ? 'pending' : 'real', 'sm'),
    metric('분석 비용', usd(ins.cost_usd), fmt(Math.round(ins.wall_seconds)) + '초, ' + (ins.models || []).join(', '), 'real', 'sm'));
  const pdrn = ins.groups.find(g => g.brand === 'point of view.');
  if (pdrn) {
    const share = g => g.ok ? Math.round(100 * ((g.sentiments || {})['긍정'] || 0) / g.ok) + '%' : '—';
    const inc = pdrn.incentive.incentivized, non = pdrn.incentive.not_incentivized;
    $('insightNotes').replaceChildren(note('PDRN 앰플: 칭찬은 ' + top(pdrn, 'positive') + ', 불만은 ' + top(pdrn, 'negative'),
      '닥터멜락신도 PDRN을 넣은 리쥬 피디알엔 콜라겐 세럼을 팔고 있어 같은 성분 제품에 해외 고객이 무엇을 말하는지 참고할 수 있습니다. 다만 ' + pdrn.n + '건 중 ' + inc.n + '건이 체험·대가 제공 표기 리뷰이고, 긍정 비율은 체험 표기 ' + share(inc) + ', 표기 없음 ' + share(non) + '(' + non.n + '건)입니다. 표기 없는 리뷰가 적어 차이를 단정하지 않습니다.'));
  }
  const negIns = g => Math.max(0, ...g.topics.map(t => t.negative)), hotIns = Math.max(2, ...ins.groups.map(negIns));
  reactList($('insightReact'), ins.groups.slice().sort((a, b) => a.brand.localeCompare(b.brand)).map(g => ({name: g.brand, sub: g.name, s: g.sentiments, meta: fmt(g.ok) + '건 · 4~5점 ' + Math.round(100 * ((g.stars || {})['4~5점'] || 0) / (g.ok || 1)) + '%', praise: top(g, 'positive'), complaint: top(g, 'negative'), hot: negIns(g) >= hotIns})));
  table('insightTable', ['브랜드', '상품', '분석', '긍정', '복합', '부정', '중립', '가장 많은 칭찬', '가장 많은 불만', '사람 검토'], ins.groups.map(g => [g.brand, g.name, g.ok + '/' + g.n, ...sents(g), top(g, 'positive'), top(g, 'negative'), g.review]), {name: 'overseas-review-agent', wide: [1]});
  opt('insightBrand', ins.groups.map(g => [g.product, g.brand])); if (pdrn) $('insightBrand').value = pdrn.product;
  const topics = fresh => { const g = ins.groups.find(r => r.product === $('insightBrand').value); topicBars($('insightTopicBars'), g.topics); table('insightTopics', ['주제', '언급 리뷰', '긍정', '부정', '중립'], g.topics.slice().sort((a, b) => b.mentions - a.mentions).map(t => [t.label, t.mentions, t.positive, t.negative, t.neutral]), {name: 'overseas-review-topics', fresh}); };
  $('insightBrand').addEventListener('change', () => topics(true)); topics(false);
  // Model comparison against thresholds fixed before the run.
  const sm = ev.sample, chosen = ev.providers.find(r => r.provider === ev.adopted);
  $('modelsNote').textContent = '같은 리뷰 ' + sm.n + '건(1~2점 ' + (sm.by_rating['1~2점'] || 0) + ', 3점 ' + (sm.by_rating['3점'] || 0) + ', 4~5점 ' + (sm.by_rating['4~5점'] || 0) + ', 고정 시드)을 규칙 기반 방식과 Claude 세 모델에 넣어 비교했습니다. 도입 기준 여섯 개는 돌려 보기 전에 정해 저장소에 먼저 올렸습니다. ' + ev.reference;
  $('modelFigs').replaceChildren(
    metric('채택', chosen ? chosen.label : '없음', chosen ? '1천 건당 ' + usd(chosen.metrics.cost_per_1k) : '규칙과 사람 검토 유지', chosen ? 'real' : 'pending', 'sm'),
    metric('평점 방향 정확도', chosen ? pct(chosen.metrics.polarity) : '—', '뚜렷한 평점 리뷰 ' + sm.polar + '건 기준', 'real', 'sm'),
    metric('규칙 기반 방식', pct(ev.providers.find(r => r.provider === 'rules').metrics.polarity), '같은 리뷰, 같은 기준', 'real', 'sm'),
    metric('평가 총비용', usd(ev.spent_usd), '재실행 포함, 상한 ' + usd(ev.budget_usd), 'real', 'sm'));
  const tl = Object.fromEntries(ev.thresholds.map(t => [t.key, t.label]));
  const fails = r => Object.entries(r.pass).filter(([, ok]) => !ok).map(([k]) => tl[k]);
  const others = ev.providers.filter(r => r.provider !== ev.adopted && r.provider !== 'rules');
  $('modelDecision').replaceChildren(note(ev.decision, others.map(r => r.label + (fails(r).length ? '는 ' + fails(r).join(', ') + ' 기준에 못 미쳤습니다' : '도 모두 통과했지만 더 비쌉니다')).join('. ') + '. 규칙 기반 방식은 ' + fails(ev.providers.find(r => r.provider === 'rules')).join(', ') + ' 기준에 못 미쳤습니다.'));
  const shortKey = {coverage: '완료율', grounding: '인용', polarity: '정확도', opposite: '반대 오류', stability: '재실행', cost_per_1k: '비용'};
  const verdict = r => { const f = Object.entries(r.pass).filter(([, ok]) => !ok).map(([k]) => shortKey[k] || k); return r.provider === ev.adopted ? pill('채택', '') : f.length ? pill('미달: ' + f.join(', '), 'bad') : pill('통과', 'neutral'); };
  // Scorecard: each criterion column carries its threshold, and a value that misses it is marked.
  const thr = Object.fromEntries(ev.thresholds.map(t => [t.key, (t.op === '>=' ? '≥' : '≤') + (t.key === 'cost_per_1k' ? usd(t.value) : pct(t.value, 0))]));
  const cols = [['coverage', '분석 완료', m => pct(m.coverage)], ['grounding', '근거 인용 일치', m => pct(m.grounding)], ['polarity', '평점 방향 정확도', m => pct(m.polarity)], ['opposite', '반대 방향 오류', m => pct(m.opposite)], ['stability', '재실행 감성 일치', m => pct(m.stability)], ['cost_per_1k', '1천 건당 비용', m => usd(m.cost_per_1k)]];
  table('modelTable', ['방식', ...cols.map(([k, l]) => l + (thr[k] ? ' ' + thr[k] : '')), '리뷰당 처리 시간', '판정'], ev.providers.map(r => [r.label, ...cols.map(([k, , f]) => r.pass[k] === false ? pill(f(r.metrics), 'bad') : f(r.metrics)), r.metrics.seconds_per_review.toFixed(2) + '초', verdict(r)]), {name: 'review-model-evaluation'});
  $('ovModel').textContent = chosen ? chosen.label + ' 채택' : '채택 없음';
  $('ovModelNote').textContent = chosen ? '평점 방향 정확도 ' + pct(chosen.metrics.polarity) + ' · 기준 ' + ev.thresholds.length + '개 통과 · 정적 표본' : '여섯 기준을 모두 넘은 모델이 없습니다';
  table('thresholdTable', ['기준', '값', '이유'], ev.thresholds.map(t => [t.label, (t.op === '>=' ? '' : '') + (t.key === 'cost_per_1k' ? usd(t.value) : pct(t.value, 0)) + (t.op === '>=' ? ' 이상' : ' 이하'), t.why]), {name: 'review-model-thresholds', wide: [2]});
  const llm = ev.agreement.filter(a => a.a !== 'rules' && a.b !== 'rules').map(a => a.topic_jaccard), rul = ev.agreement.filter(a => a.a === 'rules').map(a => a.topic_jaccard);
  const span = xs => pct(Math.min(...xs), 0) + '~' + pct(Math.max(...xs), 0);
  const mixed = chosen ? (chosen.failures['뚜렷한 평점인데 복합'] || 0) : 0;
  $('modelLimits').replaceChildren(
    note('주제 분류는 아직 정확도가 아니라 일치도입니다', '사람이 매긴 주제 정답이 아직 없습니다. Claude 모델끼리 같은 리뷰에서 고른 주제의 겹침은 ' + span(llm) + ', 규칙 기반 방식과는 ' + span(rul) + '입니다. 정답은 사람이 표본을 직접 읽고 매긴 뒤에 붙입니다.', 'warn'),
    ...(recheck ? [note('주제 2개를 더한 뒤 다시 확인했습니다', '메이크업 상품까지 다룰 수 있게 "발색·색상"과 "지속력·밀착"을 주제에 넣고 ' + plabel(recheck.provider) + '를 같은 ' + sm.n + '건으로 다시 돌렸습니다. 평점 방향 정확도 ' + pct(recheck.metrics.polarity) + ', 반대 방향 오류 ' + pct(recheck.metrics.opposite) + ', 재실행 감성 일치 ' + pct(recheck.metrics.stability) + ', 1천 건당 ' + usd(recheck.metrics.cost_per_1k) + '로 여섯 기준을 ' + (Object.values(recheck.pass).every(Boolean) ? '모두 통과했습니다.' : '다 통과하지 못했습니다.'), Object.values(recheck.pass).every(Boolean) ? '' : 'bad')] : []),
    note('정답과 다르게 본 리뷰', (chosen ? chosen.label + '가 별점과 다르게 본 ' + mixed + '건은 모두 "복합"이었고, 읽어 보니 효과는 좋다면서 용량, 용기, 건조함을 지적한 리뷰였습니다. 별점 하나로는 틀렸다고 보기 어렵습니다. ' : '') + '규칙 기반 방식은 "not worth" 같은 부정 표현과 맥락을 놓쳐 뚜렷한 평점 리뷰 ' + (ev.providers.find(r => r.provider === 'rules').failures['평점과 반대 방향'] || 0) + '건을 정반대로 읽었습니다.'));
}

/* ---------------------------------------------------------------- 데이터 운영 */
function operationsPage() {
  tabs('afSeg', v => { if (v === 'af-runs') moveThumb($('statusSeg')); });
  let data = read('d-live'); const bi = read('d-bi'), ops = bi.ops, native = ops.native_verification;
  header({collected_at: Object.values(data.operations).map(v => v.fetched_at).sort().at(-1), published_at: data.published_at});
  const okSources = Object.values(data.operations).filter(v => v.status !== 'ERROR').length, tests = data.checks.filter(r => r.status === 'pass' || r.status === 'fail' || r.status === 'error');
  $('opsFigs').replaceChildren(metric('공개 원천 응답', okSources + '/' + Object.keys(data.operations).length, '최근 실행, 실패한 원천은 직전 값 유지', 'real'), metric('SQL 품질 검사', tests.filter(r => r.status === 'pass').length + '/' + tests.length + ' 통과', '통과해야 발행', 'real'), metric('Airflow 장애 시험', native ? native.dag_states.filter(x => x.expected_state === x.actual_state).length + '/' + native.dag_states.length : '—', '이전 단계 시험, 기대 상태와 일치', 'real'), metric('오류 주입 차단', num(ops.summary.FAILED ?? 0) + '회', '이전 단계 시험, 직전 릴리스 유지', 'bad'));
  function coverage() {
    const n = $('coverageTable'); if (!n) return;
    const counts = Object.fromEntries(Object.entries(data.operations).filter(([k, v]) => k.startsWith('catalog/') && v.status !== 'ERROR').map(([k, v]) => [k.slice(8), v.observations])), codes = Object.keys(data.focus), seen = codes.filter(c => data.price_daily.some(r => r.code === c)).length;
    table('coverageTable', ['후보 원천', '확인한 것', '결과', '판단'], [
      ['Open Beauty Facts 카탈로그', '브랜드 ' + Object.keys(counts).length + '곳의 등록 상품', Object.entries(counts).map(([k, v]) => k + ' ' + v + '개').join(', ') || '등록 없음', '상품 목록용으로만 쓸 수 있고 가격은 없습니다. 등록이 없거나 적은 브랜드는 공식몰 수집으로 대신합니다'],
      ['Open Prices', '대표 바코드 ' + codes.length + '개의 가격 기록', seen + '/' + codes.length + '개에서 기록 발견', seen ? '가격 비교에 쓸 수 있는지 추가 확인' : '한국 화장품 커버리지가 없어 가격 비교에서 제외하고, 이 점검으로만 남깁니다']
    ], {name: 'source-coverage', wide: [3]});
  }
  coverage();
  function sources() {
    const rows = Object.entries(data.operations);
    table('sourceOps', ['원천과 대상', '최근 상태', '실제 요청 시각', '마지막 성공', '수신 행', '신규 키', '정정'], rows.map(([key, r]) => [key, pill(({OK: '수집 성공', ERROR: '실패', NO_OBSERVATIONS: '조회 성공, 기록 없음'})[r.status] || r.status, r.status === 'ERROR' ? 'bad' : r.status === 'NO_OBSERVATIONS' ? 'unknown' : ''), time(r.fetched_at), time(r.last_success_at), r.observations, r.added, r.changed]), {name: 'collection-status'});
    const ok = rows.filter(([, r]) => r.status === 'OK').length;
    // One square per source, grouped by where it comes from: problems stand out before the table is opened.
    const GROUP = k => k.startsWith('ownstore/melaxin') ? '닥터멜락신 공식몰' : k.startsWith('ownstore/') ? '경쟁 브랜드 공식몰' : ({wiki: '위키백과 성분 조회', catalog: 'Open Beauty Facts 카탈로그', product_html: 'Open Beauty Facts 상품 페이지', prices: 'Open Prices 가격 기록'})[k.split('/')[0]] || k.split('/')[0];
    const TONE = {OK: 'real', NO_OBSERVATIONS: 'pending', ERROR: 'bad'}, SAY = {OK: '수집 성공', NO_OBSERVATIONS: '조회 성공, 기록 없음', ERROR: '실패'}, groups = {};
    ['닥터멜락신 공식몰', '경쟁 브랜드 공식몰', '위키백과 성분 조회'].forEach(g => { groups[g] = []; });
    rows.forEach(([k, r]) => (groups[GROUP(k)] = groups[GROUP(k)] || []).push([k, r]));
    Object.keys(groups).forEach(g => { if (!groups[g].length) delete groups[g]; });
    $('sourceHealth').replaceChildren(...Object.entries(groups).map(([g, rs]) => {
      const box = el('div', undefined, 'hg'), dots = el('span', undefined, 'hdots'), good = rs.filter(([, r]) => r.status === 'OK').length;
      rs.forEach(([k, r]) => { const i = el('i', undefined, 'dot ' + (TONE[r.status] || 'pending')); i.title = k + ' · ' + (SAY[r.status] || r.status); dots.append(i); });
      box.append(el('span', g, 'nm'), dots, el('span', good + '/' + rs.length, 'n')); return box;
    }));
    const issues = rows.filter(([, r]) => r.status !== 'OK'), byState = s => issues.filter(([, r]) => r.status === s).map(([k]) => k);
    $('sourceIssues').replaceChildren(...(issues.length ? [note('확인할 원천 ' + issues.length + '개', [byState('ERROR').length ? '실패 ' + byState('ERROR').join(', ') + ': 직전 값을 유지했습니다.' : '', byState('NO_OBSERVATIONS').length ? '조회는 됐지만 기록이 없는 원천 ' + byState('NO_OBSERVATIONS').join(', ') + '. 0원이나 0건이 아니라 그 원천에 데이터가 없다는 뜻입니다.' : ''].filter(Boolean).join(' '), byState('ERROR').length ? 'bad' : 'warn')] : [note('모든 원천이 응답했습니다', '최근 실행에서 원천 ' + rows.length + '개가 모두 수집에 성공했습니다.')]));
    $('sourceNote').textContent = '원천 ' + rows.length + '개 중 수집 성공 ' + ok + '개. dbt 모델 ' + data.checks.filter(r => r.status === 'success').length + '개 성공, SQL 품질 검사 ' + data.checks.filter(r => r.status === 'pass').length + '개 통과. 실행 ID ' + data.run_id + ', 발행 ' + time(data.published_at) + '.';
  }
  sources();
  // Airflow run history and task detail.
  const TASKS = ['discover_ready', 'validate_input', 'ingest_raw', 'transform_public', 'transform_marts', 'quality_gate', 'publish_release'];
  let status = 'ALL', chosen = ops.runs[0]?.run_id;
  function runs(fresh) {
    const list = ops.runs.filter(r => status === 'ALL' || r.status === status);
    if (!list.some(r => r.run_id === chosen)) chosen = list[0]?.run_id;
    $('runList').replaceChildren(...list.map(r => { const b = el('button', undefined, 'run'); b.type = 'button'; b.setAttribute('aria-pressed', String(r.run_id === chosen)); const t = el('div'); t.append(el('b', r.batch), el('small', short(r.started_at_utc) + ' 시작, 개정 v' + (r.revision ?? '—'))); b.append(t, badge(r.status), el('span', '›', 'chev')); b.addEventListener('click', () => { chosen = r.run_id; runs(true); }); return b; }));
    const run = ops.runs.find(r => r.run_id === chosen); if (!run) return;
    const attempts = ops.attempts.filter(x => x.run_id === run.run_id), nat = ops.native_task_states?.[run.run_id] || [];
    $('runTitle').textContent = run.batch; $('runDetail').textContent = run.detail || '실행 중';
    const flow = $('taskFlow'); flow.className = 'flow' + (fresh && motion ? ' fresh' : '');
    flow.replaceChildren(...TASKS.map(task => { const a = attempts.filter(x => x.task_id === task), last = a.at(-1), n = nat.find(x => x.task_id === task); const st = last?.status ?? ({success: 'SUCCESS', failed: 'FAILED', skipped: 'SKIPPED', upstream_failed: 'BLOCK'})[n?.state]; const t = tone(st); const box = el('div', undefined, 'step ' + (st ? (t === '' ? 'ok' : t === 'bad' ? 'fail' : t === 'unknown' ? 'warn' : '') : '')); box.append(el('b', task.replace(/_/g, '_\u200b')), el('span', st ? trans(st) + (a.length > 1 ? ', 시도 ' + a.length + '회' : '') : '기록 없음')); return box; }));
    $('runFailures').replaceChildren(...attempts.flatMap(a => a.failure_tests ?? []).map(t => note('dbt 테스트 실패: ' + t.test, t.failures + '개 오류 행 검출, 이 릴리스 발행 차단', 'bad')));
    table('attempts', ['태스크', '시도', '상태', '경과(초)', '상세'], attempts.map(r => [r.task_id, r.attempt, badge(r.status), num(r.duration_seconds, 2), r.detail || '—']), {name: 'airflow-task-attempts', fresh, wide: [4]});
  }
  const seg = $('statusSeg'); seg.append(...['ALL', ...Object.keys(ops.summary)].map((s, i) => { const b = el('button', s === 'ALL' ? '전체' : trans(s)); b.type = 'button'; b.dataset.v = s; b.setAttribute('aria-selected', String(i === 0)); return b; }));
  segment('statusSeg', v => { status = v; runs(true); });
  runs(false);
  if (native) {
    table('recoveryTable', ['시나리오', '기대 상태', '실제 상태', '검증'], native.dag_states.map(r => [r.scenario, trans(r.expected_state), trans(r.actual_state), badge(r.actual_state === r.expected_state ? 'SUCCESS' : 'FAILED')]), {name: 'airflow-recovery'});
    $('nRecovery').textContent = native.dag_states.filter(r => r.actual_state === r.expected_state).length + '/' + native.dag_states.length;
    $('recoveryNote').replaceChildren(note('검증 결과', '실제 재시도 ' + native.retry_attempts.join(', ') + '. 이전 릴리스 보존 ' + (native.previous_release_preserved ? '확인' : '미확인') + ', 공개 마트 ' + native.public_marts_unchanged + '개 해시 유지.'));
  }
  freshLive(data).then(d => { if (d) { data = d; sources(); header({collected_at: Object.values(data.operations).map(v => v.fetched_at).sort().at(-1), published_at: data.published_at}); } });
}

/* ---------------------------------------------------------------- YouTube 댓글 (고객 리뷰 페이지) */
async function postJSON(url, body) {
  const r = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || '저장하지 못했습니다'); return j;
}
function youtubeView(y) {
  const figs = $('ytFigs'); if (!figs) return;
  const status = y?.status || 'POLICY_PENDING', notes = $('ytNotes');
  const chipText = {POLICY_PENDING: '정책 승인 대기', NO_KEY: 'API 키 대기', NOT_RUN: '최신화 대기', NO_VIDEOS: '영상 선택 대기', OK: '실제 공개 댓글', ERROR: '최근 실행 실패'}[status] || status;
  setChip('st-yt', status === 'OK' ? 'real' : status === 'ERROR' ? 'bad' : 'pending', chipText);
  notes.replaceChildren();
  if (status === 'NOT_RUN') {
    figs.replaceChildren();
    notes.append(emptyBox('최신화 대기', 'API 키를 찾았습니다. 최신화 버튼을 누르면 후보 영상을 찾습니다.'));
  } else if (status === 'POLICY_PENDING') {
    notes.append(note('정책 승인 대기','YouTube 파생 지표 승인 및 개인정보처리방침 확인 전 실제 댓글 분석은 실행하지 않습니다.','warn'));
  } else if (status === 'NO_KEY') {
    figs.replaceChildren();
    notes.append(emptyBox('API 키 대기', 'YouTube Data API 키를 이 컴퓨터의 환경 변수(YOUTUBE_API_KEY)로 넣으면 다음 최신화부터 후보 영상을 찾습니다. 준비 순서와 정책은 저장소의 docs/YOUTUBE_COMMENTS.md에 있습니다.'));
  } else {
    const a = y.analysis_status || y.last_run?.analysis?.status, s = y.sentiments || {};
    figs.replaceChildren(metric('추적 중인 영상', num(y.followed) + '개', '후보 ' + num((y.candidates || []).length) + '개는 선택 대기', y.followed ? 'real' : 'pending'),
      metric('최근 30일 댓글', num(y.comments) + '개', '30일이 지나면 지움', 'real'),
      metric('AI 분석 완료', num(y.analysed) + '개', a === 'NO_PROVIDER' ? 'Claude Code를 찾지 못해 대기' : '부정 ' + num(s['부정'] || 0) + ' · 긍정 ' + num(s['긍정'] || 0), 'real'),
      metric('사람 검토 대기', num(y.review_queue?.n || 0) + '개', '원문에 없는 인용 등', (y.review_queue?.n || 0) ? 'pending' : 'real'));
    if (status === 'ERROR') notes.append(note('최근 실행이 실패했습니다', 'YouTube가 돌려준 이유: ' + (y.last_run?.error || '알 수 없음') + '. 이전에 받은 댓글은 그대로 둡니다.', 'warn'));
    notes.append(note('이 사이트가 계산한 값입니다', y.note || '감성과 주제는 YouTube가 낸 수치가 아닙니다.'));
  }
  const cands = y?.candidates || [];
  for (const id of ['ytCandHead', 'ytCandWrap']) $(id).hidden = !cands.length;
  if (cands.length) table('ytCandidates', ['영상', '채널', '게시일', '찾은 검색어', '선택'], cands.map(c => {
    const cell = el('span'), link = el('a', c.title); link.href = 'https://www.youtube.com/watch?v=' + c.video_id; link.rel = 'noopener';
    for (const [d, t] of [['follow', '추적'], ['drop', '제외']]) { const b = el('button', t, 'ghost'); b.type = 'button'; b.disabled = !local; b.title = local ? '' : '이 컴퓨터의 서버에서만 고를 수 있습니다'; b.addEventListener('click', async () => { try { await postJSON('/api/youtube/video', {video_id: c.video_id, decision: d}); toast(t + '으로 정했습니다. 다음 최신화부터 반영합니다'); b.closest('tr').remove(); } catch (e) { toast(e.message); } }); cell.append(b); }
    return [link, c.channel, c.published, c.query, cell];
  }), {name: 'youtube-candidates', wide: [0]});
  const vids = y?.videos || [];
  for (const id of ['ytVidHead', 'ytVidWrap']) $(id).hidden = !vids.length;
  if (vids.length) table('ytVideos', ['영상', '최근 30일 댓글', '분석', '부정', '가장 많은 부정 주제'], vids.map(v => {
    const worst = (v.topics || []).slice().sort((a, b) => b.negative - a.negative)[0];
    return [v.title, num(v.comments), num(v.analysed), num(v.sentiments?.['부정'] || 0), worst && worst.negative ? worst.label + ' ' + worst.negative + '건' : '—'];
  }), {name: 'youtube-videos', wide: [0]});
}

/* ---------------------------------------------------------------- 이번 주 브리핑 */
const FACT_LABELS = {store: '판매처', side: '구분', product: '상품', kind: '상품군', before_day: '비교 시작일', after_day: '최근 관측일', before_discount_pct: '이전 할인율(%)', after_discount_pct: '최근 할인율(%)', change_pp: '변화(%p)', before_sale_price: '이전 판매가(원)', after_sale_price: '최근 판매가(원)', window_days: '기간(일)', before: '이전 표시', after: '최근 표시', before_rating: '이전 평점', after_rating: '최근 평점', drop: '하락폭', displayed_review_count: '표시 리뷰 수', new_reviews_last_7_days: '최근 7일 새 리뷰', weekly_average_prior_28_days: '앞선 28일 주 평균', base_days: '비교 기간(일)', topic: '주제', negative_mentions: '부정 언급', positive_mentions: '긍정 언급', reviews_in_window: '기간 안 리뷰', star_mean_of_negative: '부정 리뷰 평균 별점', ingredient: '성분', last_7_days_views: '최근 7일 조회 수', prior_7_days_views: '앞선 7일 조회 수', change_pct: '변화율(%)', products: '관련 자사 상품', last_day: '마지막 관측일', own_avg_discount_pct: '자사 평균 할인율(%)', competitor_avg_discount_pct: '경쟁 평균 할인율(%)', gap_pp: '격차(%p)', own_products: '자사 상품 수', competitor_products: '경쟁 상품 수', day: '관측일', video: '영상', comments_in_window: '기간 안 댓글'};
const SCOPE = {own: '자사', competitor: '경쟁', market: '시장'};
const WRITER = {ai: 'AI 작성 · 숫자 검사 통과', template: '자동 문장 · AI 모델을 쓸 수 없어 코드가 작성', template_blocked: '자동 문장 · AI 문장이 숫자 검사에서 막힘'};
const DECIDE_TONE = {approve: 'real', hold: 'none', reject: 'bad'};
function topic(word) { const c = String(word).trim().slice(-1).charCodeAt(0); return word + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '은' : '는'); }
function factValue(v) { return Array.isArray(v) ? (v.length ? v.join(', ') : '없음') : typeof v === 'number' ? num(v, Number.isInteger(v) ? 0 : 1) : v ?? '확인 불가'; }
/* The one number to look at on a closed card, with its comparison. Everything else stays in the card's facts. */
const KEY_FACT = {
  discount_gap: f => [num(f.gap_pp, 1) + '%p', '자사 ' + num(f.own_avg_discount_pct, 1) + '% · 경쟁 ' + num(f.competitor_avg_discount_pct, 1) + '%'],
  review_pace: f => ['7일 ' + num(f.new_reviews_last_7_days) + '건', '앞선 28일 주 평균 ' + num(f.weekly_average_prior_28_days, 1) + '건'],
  discount_shift: f => [(f.change_pp > 0 ? '+' : '') + num(f.change_pp, 1) + '%p', num(f.before_discount_pct, 1) + '% → ' + num(f.after_discount_pct, 1) + '%'],
  stock_change: f => [f.after, '7일 전 ' + f.before],
  rating_drop: f => ['−' + num(f.drop, 1) + '점', num(f.before_rating, 1) + ' → ' + num(f.after_rating, 1)],
  complaint: f => ['부정 ' + num(f.negative_mentions) + '건', f.topic],
  ingredient_interest: f => [pct(f.change_pct, true), '최근 7일 조회 ' + num(f.last_7_days_views)],
  youtube_complaint: f => ['부정 ' + num(f.negative_mentions) + '건', f.topic],
};
function keyFact(c) { try { const k = KEY_FACT[c.rule] && KEY_FACT[c.rule](c.facts || {}); return k && k[0] != null ? k : null; } catch { return null; } }
function briefingPage() {
  const site = read('d-site'); liveHeader(site);
  let data = read('d-brief'), filter = 'all', openId, shown = [];
  const drafts = {}, cardState = c => c.decision ? c.decision.decision : 'pending';
  const recs = tabs('recSeg', v => { $('recCopy').dataset.copy = v; });
  function decideBox(c, box) {
    const id = 'note-' + c.id.replace(/[^a-zA-Z0-9]/g, '-');
    const lab = el('label', '판단 메모(반려할 때는 이유를 꼭 적어 주세요)'); lab.htmlFor = id;
    const area = el('textarea'); area.id = id; area.rows = 3; area.maxLength = 500; area.value = drafts[c.id] ?? c.decision?.note ?? ''; area.disabled = !local;
    area.addEventListener('input', () => { drafts[c.id] = area.value; });
    const row = el('div', undefined, 'decide-row');
    for (const [d, t] of [['approve', '승인'], ['hold', '보류'], ['reject', '반려']]) {
      const b = el('button', t, 'ghost' + (d === 'approve' ? ' primary' : '')); b.type = 'button'; b.disabled = !local;
      b.setAttribute('aria-pressed', String(cardState(c) === d));
      b.addEventListener('click', async () => {
        if (d === 'reject' && !area.value.trim()) { area.focus(); toast('반려 이유를 적어 주세요. 다음 브리핑을 쓸 때 참고합니다'); return; }
        try {
          const card = await postJSON('/api/briefing/decision', {card_id: c.id, decision: d, note: area.value}); Object.assign(c, card); delete drafts[c.id];
          const i = shown.indexOf(c), next = [...shown.slice(i + 1), ...shown.slice(0, i)].find(x => x !== c && cardState(x) === 'pending' && x.active);
          openId = next ? next.id : null; toast(t + '으로 남겼습니다' + (next ? ' · 다음 검토 대기 카드를 열었습니다' : '')); render(true);
        } catch (e) { toast(e.message); }
      });
      row.append(b);
    }
    if (!local) row.append(el('span', '판단은 이 컴퓨터에서 서버를 켰을 때만 남길 수 있습니다', 'fine'));
    box.append(lab, area, row);
  }
  function setOpen(art, on) { art.classList.toggle('open', on); art.querySelector('.card-row').setAttribute('aria-expanded', String(on)); art.querySelector('.card-body').hidden = !on; }
  function cardNode(c) {
    const open = c.id === openId, art = el('article', undefined, 'card'); art.dataset.state = cardState(c); art.dataset.id = c.id; if (!c.active) art.classList.add('inactive');
    const bodyId = 'cb-' + c.id.replace(/[^a-zA-Z0-9]/g, '-'), row = el('button', undefined, 'card-row'); row.type = 'button'; row.setAttribute('aria-controls', bodyId);
    const main = el('span', undefined, 'cr-main'), tags = el('span', undefined, 'card-head');
    tags.append(pill(c.label), pill(SCOPE[c.scope] || c.scope, 'neutral'));
    if (!c.active) tags.append(pill('최근 최신화에서는 기준 아래', 'unknown'));
    main.append(tags, el('span', c.title, 'ttl'));
    const k = keyFact(c), key = el('span', undefined, 'key'); if (k) key.append(el('b', k[0]), el('small', k[1]));
    row.append(main, key, chip(c.decision ? DECIDE_TONE[c.decision.decision] : 'none', c.decision ? c.decision.label : '검토 대기'), el('i', undefined, 'cchev'));
    row.addEventListener('click', () => { const on = !art.classList.contains('open'); $('cardList').querySelectorAll('.card.open').forEach(x => x !== art && setOpen(x, false)); setOpen(art, on); openId = on ? c.id : null; });
    row.addEventListener('keydown', e => { if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return; const rows = [...$('cardList').querySelectorAll('.card-row')], i = rows.indexOf(row), n = rows[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) { e.preventDefault(); n.focus(); } });
    const body = el('div', undefined, 'card-body'), info = el('div'), side = el('div', undefined, 'decide'); body.id = bodyId;
    const act = el('p', undefined, 'act'); act.append(el('b', '제안'), ' ' + c.action);
    const facts = el('dl', undefined, 'facts');
    for (const [k2, v] of Object.entries(c.facts)) { const d = el('div'); d.append(el('dt', FACT_LABELS[k2] || k2), el('dd', factValue(v))); facts.append(d); }
    const meta = el('p', undefined, 'fine'); meta.append(WRITER[c.writer] || c.writer);
    if (c.blocked_reason) meta.append(' (' + c.blocked_reason + ')');
    if (c.evidence?.length) { meta.append(' · 근거 '); c.evidence.slice(0, 6).forEach((e, i) => { if (i) meta.append(', '); const a = el('a', e.label); a.href = e.url; a.rel = 'noopener'; meta.append(a); }); if (c.evidence.length > 6) meta.append(' 외 ' + (c.evidence.length - 6) + '개'); }
    info.append(el('p', c.summary), act, facts, meta);
    if (c.decision) { const d = el('p', undefined, 'fine'); d.append('판단 ' + c.decision.label + ' · ' + short(c.decision.at) + (c.decision.note ? ' · ' + c.decision.note : '')); if (c.decision.changed_since) d.append(' · 판단 뒤 수치가 바뀌었습니다'); info.append(d); }
    decideBox(c, side); body.append(info, side);
    art.append(row, body); setOpen(art, open);
    return art;
  }
  function render(moved) {
    if (!data) { $('cardsEmpty').hidden = false; $('cardsEmpty').replaceChildren(emptyBox('브리핑 대기', '아직 만든 브리핑이 없습니다. 최신화 버튼을 누르면 이번 주 카드를 만듭니다.')); return; }
    const week = data.cards.filter(c => c.week === data.week), counts = {pending: 0, approve: 0, hold: 0, reject: 0};
    week.forEach(c => counts[cardState(c)]++);
    $('briefTitle').textContent = '이번 주 브리핑 · ' + data.week.replace('-W', '년 ') + '주차';
    $('cardsNote').textContent = data.base_day + ' 관측 기준입니다. 카드마다 숫자는 코드가 계산했고, 승인한 카드만 확정 인사이트로 쌓입니다.';
    const last = (data.runs || []).at(-1) || {};
    setChip('st-cards', counts.pending ? 'none' : 'real', counts.pending ? '검토 대기 ' + counts.pending + '장' : '이번 주 판단 완료');
    $('briefFigs').replaceChildren(metric('이번 주 카드', num(week.length) + '장', '기준을 넘은 변화', 'real'),
      metric('검토 대기', num(counts.pending) + '장', '승인 ' + counts.approve + ' · 보류 ' + counts.hold + ' · 반려 ' + counts.reject, counts.pending ? 'pending' : 'real'),
      metric('AI 문장 숫자 검사', num(last.ai || 0) + '장 통과', '막힘 ' + num(last.blocked || 0) + ' · 자동 문장 ' + num(last.template || 0) + ' (최근 실행)', (last.blocked || 0) ? 'pending' : 'real'),
      metric('최근 실행 비용', '$' + num(last.cost_usd || 0, 3), (last.provider || '—') + ' · ' + short(last.at), 'real'));
    const notes = $('briefNotes'); notes.replaceChildren();
    const nh = data.coverage?.no_history || 0;
    if (nh) notes.append(note('아직 비교하지 못한 상품이 있습니다', '공식몰 상품 ' + nh + '개는 7일 안의 이전 관측이 없어 할인율, 품절, 평점 변화를 판정하지 않았습니다. 최신화가 하루씩 쌓이면 자동으로 판정합니다.', 'warn'));
    const ps = data.coverage?.pace_window_short || 0;
    if (ps) notes.append(note('리뷰 속도를 판정하지 않은 상품 ' + ps + '개', '한 번에 최신 리뷰 15건까지만 읽을 수 있어, 모은 리뷰가 35일 전까지 닿지 않습니다. 앞선 기간의 평균이 실제보다 작게 나와 거짓 증가로 보일 수 있으므로 리뷰가 더 쌓일 때까지 기다립니다.', 'warn'));
    if (data.health) notes.append(note('최근 브리핑 생성이 실패했습니다', '이전 카드를 그대로 보여 줍니다. ' + (data.health.error || ''), 'warn'));
    const seg = $('cardSeg');
    if (!seg.dataset.ready) {
      seg.append(...[['all', '전체'], ['pending', '검토 대기'], ['approve', '승인'], ['hold', '보류'], ['reject', '반려']].map(([v, t], i) => { const b = el('button', t); b.type = 'button'; b.dataset.v = v; b.setAttribute('aria-selected', String(i === 0)); b.append(el('span', '', 'n')); return b; }));
      segment('cardSeg', v => { filter = v; openId = undefined; render(); }); seg.dataset.ready = '1';
    }
    seg.querySelectorAll('button').forEach(b => { b.querySelector('.n').textContent = b.dataset.v === 'all' ? week.length : counts[b.dataset.v]; }); moveThumb(seg);
    // Active cards first and, within them, the ones still waiting; the original order otherwise.
    shown = week.map((c, i) => [c, i]).filter(([c]) => filter === 'all' || cardState(c) === filter)
      .sort(([a, i], [b, j]) => (b.active - a.active) || ((cardState(a) !== 'pending') - (cardState(b) !== 'pending')) || i - j).map(([c]) => c);
    if (openId === undefined || (openId && !shown.some(c => c.id === openId))) openId = (shown.find(c => cardState(c) === 'pending' && c.active) || {}).id || null;
    const nodes = [];
    shown.forEach((c, i) => { if (!c.active && (i === 0 || shown[i - 1].active)) nodes.push(el('p', '최근 최신화에서 기준 아래로 내려간 카드', 'queue-gap')); nodes.push(cardNode(c)); });
    $('cardList').replaceChildren(...nodes);
    const art = moved && openId && $('cardList').querySelector(`[data-id="${CSS.escape(openId)}"]`);
    if (art) { art.querySelector('.card-row').focus({preventScroll: true}); art.scrollIntoView({block: 'nearest', behavior: motion ? 'smooth' : 'auto'}); }
    const empty = $('cardsEmpty'); empty.hidden = shown.length > 0;
    if (!shown.length) empty.replaceChildren(emptyBox(week.length ? '해당 카드 없음' : '이번 주 변화 없음', week.length ? '이 상태의 카드가 없습니다.' : '이번 주에는 기준을 넘은 변화가 없습니다. 아래 감지 기준을 모두 확인했습니다.'));
    const decided = data.cards.filter(c => c.decision), approved = decided.filter(c => c.decision.decision === 'approve'), other = decided.filter(c => c.decision.decision !== 'approve');
    table('confirmedTable', ['주차', '유형', '제목', '판단 메모', '판단 시각'], approved.map(c => [c.week, c.label, c.title, c.decision.note || '—', short(c.decision.at)]), {name: 'confirmed-insights', wide: [2, 3], empty: '아직 승인한 카드가 없습니다'});
    table('rejectedTable', ['주차', '유형', '제목', '판단', '이유'], other.map(c => [c.week, c.label, c.title, pill(c.decision.label, c.decision.decision === 'reject' ? 'bad' : 'unknown'), c.decision.note || '—']), {name: 'rejected-cards', wide: [2, 4], empty: '아직 반려하거나 보류한 카드가 없습니다'});
    table('rulesTable', ['유형', '기준', '이번 주 카드'], (data.rules || []).map(r => [r.label, r.rule, num(week.filter(c => c.rule === r.key).length)]), {name: 'briefing-rules', wide: [1]});
    table('runsTable', ['시각', '주차', '찾은 카드', '새로 쓴 카드', 'AI 문장 통과', '숫자 검사 막힘', '자동 문장', '비용(달러)'], (data.runs || []).slice().reverse().map(r => [short(r.at), r.week, num(r.found), num(r.written), num(r.ai), num(r.blocked), num(r.template), num(r.cost_usd, 4)]), {name: 'briefing-runs'});
    $('nConfirmed').textContent = approved.length; $('nRejected').textContent = other.length; $('nRules').textContent = (data.rules || []).length; $('nRuns').textContent = (data.runs || []).length;
    if (recs) recs.refresh();
  }
  render();
  getJSON('/api/briefing', 'briefing.json').then(d => { if (d?.origin === 'WEEKLY_BRIEFING') { data = d; render(); } });
}

/* ---------------------------------------------------------------- 결정 기록 */
function inline(text) { const span = el('span'); text.split(/(`[^`]+`)/).forEach(part => span.append(part.startsWith('`') && part.endsWith('`') && part.length > 2 ? el('code', part.slice(1, -1)) : part)); return span; }
function decisionsPage() {
  const site = read('d-site'); liveHeader(site);
  const all = read('d-dec') || [], narrow = matchMedia('(max-width: 900px)');
  // Undated entries belong to the dated entry before them; the ones before any date come from the earlier stage.
  let carry = null; const group = all.map(d => (carry = d.day || carry) || '이전 단계');
  const preview = d => { const b = d.blocks.find(x => x.type === 'p') || d.blocks[0], t = b ? (b.text || (b.items || [])[0] || '') : ''; return t.replace(/`/g, '').split(/(?<=다\.)\s/)[0]; };
  let cur = null, shown = [];
  const index = el('div', undefined, 'dec-index'), detail = el('article', undefined, 'dec-detail');
  index.setAttribute('aria-label', '결정 목록'); detail.setAttribute('aria-live', 'polite'); detail.tabIndex = -1;
  function block(b) {
    if (b.type === 'p') { const p = el('p'); p.append(inline(b.text)); return p; }
    if (b.type === 'ul') { const ul = el('ul'); b.items.forEach(t => { const li = el('li'); li.append(inline(t)); ul.append(li); }); return ul; }
    const wrap = el('div', undefined, 'scroll'), t = el('table'), th = el('thead'), hr = el('tr'), tb = el('tbody');
    b.head.forEach(h => { const c = el('th', h); c.scope = 'col'; hr.append(c); }); th.append(hr);
    b.rows.forEach(r => { const tr = el('tr'); r.forEach(v => { const td = el('td'); td.append(inline(v)); tr.append(td); }); tb.append(tr); });
    t.append(th, tb); wrap.append(t); return wrap;
  }
  function place() {
    const row = cur == null ? null : document.getElementById('d' + cur);
    if (narrow.matches && row) row.after(detail); else $('decList').append(detail);
  }
  function select(i, how = {}) {
    if (narrow.matches && how.user && i === cur && !detail.hidden) { detail.hidden = true; document.getElementById('d' + i)?.setAttribute('aria-expanded', 'false'); return; }
    cur = i; const d = all[i]; detail.hidden = false;
    index.querySelectorAll('.dec-row').forEach(b => { const on = b.id === 'd' + i; b.setAttribute('aria-current', String(on)); b.setAttribute('aria-expanded', String(on)); });
    const h = el('h3', d.title), meta = el('p', (d.day ? d.day + ' 결정' : group[i] + ' 무렵 결정') + ' · ' + (i + 1) + '번째 기록', 'fine'), body = el('div', undefined, 'body');
    d.blocks.forEach(b => body.append(block(b))); detail.replaceChildren(h, meta, body); place(); detail.scrollTop = 0;
    if (how.user) history.replaceState(null, '', '#d' + i);
    if (how.user && narrow.matches) document.getElementById('d' + i)?.scrollIntoView({block: 'nearest', behavior: motion ? 'smooth' : 'auto'});
  }
  function render() {
    const q = $('decSearch').value.trim().toLowerCase();
    const hit = d => !q || (d.title + ' ' + JSON.stringify(d.blocks)).toLowerCase().includes(q);
    shown = all.map((d, i) => [d, i]).filter(([d]) => hit(d)).reverse();
    $('decCount').textContent = all.length + '개 중 ' + shown.length + '개. 최근 결정이 위에 있습니다. 제목을 누르면 내용이 열립니다.';
    let day; const kids = [];
    shown.forEach(([d, i]) => {
      if (group[i] !== day) { day = group[i]; kids.push(el('p', day, 'dec-day')); }
      const b = el('button', undefined, 'dec-row'); b.type = 'button'; b.id = 'd' + i; b.setAttribute('aria-controls', 'decDetail');
      b.append(el('b', d.title), el('small', preview(d))); b.addEventListener('click', () => select(i, {user: true}));
      b.addEventListener('keydown', e => { if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return; e.preventDefault(); const rows = [...index.querySelectorAll('.dec-row')], n = rows[rows.indexOf(b) + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) { n.focus(); n.click(); } });
      kids.push(b);
    });
    index.replaceChildren(...kids);
    if (!shown.length) { detail.hidden = true; return; }
    if (!shown.some(([, i]) => i === cur)) cur = shown[0][1];
    select(cur);
  }
  detail.id = 'decDetail'; $('decList').replaceChildren(index, detail);
  const fromHash = () => { const m = /^#d(\d+)$/.exec(location.hash), i = m ? Number(m[1]) : -1; if (all[i]) { cur = i; return true; } return false; };
  const deep = fromHash();
  $('decSearch').addEventListener('input', render); render();
  if (deep) document.getElementById('d' + cur)?.scrollIntoView({block: 'center'});
  addEventListener('hashchange', () => { if (fromHash()) select(cur); });
  narrow.addEventListener('change', place);
}

const pages = {briefing: briefingPage, decisions: decisionsPage, trend: trendPage, competition: competitionPage, reviews: reviewsPage, operations: operationsPage};
document.addEventListener('DOMContentLoaded', () => { tabInView(); wireCopy(); wireRefresh(); (pages[document.body.dataset.page] || (() => {}))(); });
})();
