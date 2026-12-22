"""Build the Melaxin Insight site: seven peer pages that share one header, tab bar,
stylesheet and script. Each page embeds only the data it shows.

    python site/build.py <out dir> [--bi site/data/bi.json] [--release pipeline/evidence/run/release.json]
    python site/build.py --fonts <Pretendard ttf folder>   # re-subset the fonts

bi.json comes from `node server/export-site-data.mjs` (verified BI marts of the
current Airflow release). The open-market release is the latest dbt-checked
public data; pages also fetch a newer published copy at runtime."""
import json, re, shutil, sys, tempfile
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent

PAGES = [  # file, page key, tab label, <title>
    ('index.html', 'briefing', '이번 주 브리핑', '이번 주 브리핑'),
    ('market.html', 'market', '핵심 시장', '핵심 시장'),
    ('trend.html', 'trend', '성분 관심', '성분 관심'),
    ('competition.html', 'competition', '경쟁·가격', '경쟁·가격'),
    ('reviews.html', 'reviews', '고객 리뷰', '고객 리뷰'),
    ('operations.html', 'operations', '데이터 운영', '데이터 운영'),
    ('decisions.html', 'decisions', '결정 기록', '결정 기록'),
]
# Old public addresses (linked from the portfolio PDF) forward to their new page.
REDIRECTS = {'market-archive.html': 'reviews.html',
             # The synthetic internal-data tab of the earlier BI stage left the site on 2026-12-11.
             'metrics.html': 'operations.html'}


def esc(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')


def with_signals(live, signals):
    """The release (collected on the owner's computer) plus newer Wikimedia days from the daily GitHub Actions run.

    Both count the same thing (English Wikipedia, user page views), so the ingredient page can follow the newer one.
    """
    views = {(r['topic'], r['day']): r['views'] for r in live['ingredient_daily']}
    last = max((day for _, day in views), default='')
    wiki = {s['target']: s for s in signals['series'].values() if s['provider'] == 'WIKIMEDIA' and s['target'] in live['topics']}
    new = {(t, r['day']): r['value'] for t, s in wiki.items() for r in s['rows'] if r['day'] > last}
    if not new:
        return live
    views.update(new)
    back = lambda t, day, n: views.get((t, (date.fromisoformat(day) - timedelta(days=n)).isoformat()))
    rows = [{'topic': t, 'day': day, 'views': v, **{f'change_d{n}': None if back(t, day, n) is None else v - back(t, day, n) for n in (1, 7, 30)}}
            for (t, day), v in new.items()]
    at = max(s['last_success_at'] for s in wiki.values() if s['last_success_at'])
    return {**live, 'ingredient_daily': live['ingredient_daily'] + rows, 'published_at': max(live['published_at'], at),
            'operations': {**live['operations'], **{f'wiki/{t}': {**live['operations'].get(f'wiki/{t}', {}), 'fetched_at': s['last_success_at']} for t, s in wiki.items() if s['last_success_at']}}}


def load(bi_path, release_path):
    bi = json.loads(Path(bi_path).read_text())
    live = json.loads(Path(release_path).read_text())
    assert live['origin'] == 'OPEN_PUBLIC_DATA'
    # A fresh clone has no local Airflow state and builds from the verified copy of the same release.
    assert bi['release']['source_mode'] in ('LIVE_AIRFLOW_RELEASE', 'VERIFIED_AIRFLOW_SNAPSHOT')
    fixture_origin = {r['data_origin'] for d in bi['fixture']['detail'].values() for r in d['rows']}
    assert fixture_origin <= {'SYNTHETIC_FIXTURE'}, fixture_origin
    site = {'collected_at': max(v['fetched_at'] for v in live['operations'].values() if v.get('fetched_at')), 'published_at': live['published_at']}
    evaluation = json.loads((ROOT / 'pipeline/evidence/review_agent_eval.json').read_text())
    insights = json.loads((ROOT / 'pipeline/evidence/review_insights.json').read_text())
    # Review text may not be republished: the public page gets counts only.
    def keys(x):
        return set().union(*(({k} | keys(v)) for k, v in x.items())) if isinstance(x, dict) else set().union(*map(keys, x)) if isinstance(x, list) else set()
    assert not keys([evaluation, insights]) & {'text', 'evidence', 'review_text', 'quote', 'title'}
    assert evaluation['origin'] == insights['origin'] == 'LICENSED_HISTORICAL_SAMPLE'
    # Re-run of the adopted model after the topic list grew (same sample, same thresholds).
    recheck_file = ROOT / 'pipeline/evidence/review_agent_recheck.json'
    recheck = None
    if recheck_file.exists():
        r = json.loads(recheck_file.read_text())['providers'][0]
        recheck = {'provider': r['provider'], 'metrics': r['metrics'], 'pass': r['pass']}
    # Dr. Melaxin store reviews: counts only, the text stays in local state.
    own_file = ROOT / 'pipeline/evidence/reviews/summary.json'
    own = json.loads(own_file.read_text()) if own_file.exists() else None
    assert own is None or (own['origin'] == 'OWN_STORE_REVIEWS' and not keys(own) & {'text', 'evidence', 'review_text', 'quote', 'title', 'writer'})
    brief = briefing()
    assert brief is None or (brief['origin'] == 'WEEKLY_BRIEFING' and not keys(brief) & {'text', 'review_text', 'quote', 'writer_name'})
    pick = lambda *keys: {k: bi[k] for k in keys}
    part = lambda *keys, src=live: {k: src.get(k) for k in ('origin', 'run_id', 'published_at', 'operations', 'checks', 'stores', 'topics', 'topic_products', *keys)}
    market_ref=json.loads((HERE/'data/market-reference.json').read_text())
    market_live=json.loads((HERE/'data/strategy-live.json').read_text())
    assert market_live['origin']=='OPEN_STRATEGY_SIGNALS'
    return {
        'market': {'d-market-ref':market_ref,'d-market-live':market_live,'d-live':part('ownstore_daily')},
        'briefing': {'d-site': site, 'd-brief': brief},
        'decisions': {'d-site': site, 'd-dec': decisions(ROOT / 'docs/DECISIONS.md')},
        'trend': {'d-live': part('ingredient_daily', 'ownstore_daily', src=with_signals(live, market_live))},
        'competition': {'d-live': part('ownstore_daily')},
        'reviews': {'d-live': part('ownstore_daily'), 'd-site': site, 'd-eval': evaluation, 'd-ins': insights, 'd-recheck': recheck, 'd-own': own},
        'operations': {'d-live': part('focus', 'catalog_products', 'price_daily'), 'd-bi': airflow(pick('ops', 'release'))},
    }


def airflow(bi):
    """The Airflow test history with interpreter paths shortened to the program name (the path names the old environment)."""
    for a in bi['ops']['attempts']:
        if a.get('detail'):
            a['detail'] = re.sub(r"'/[^']*/bin/(python[\d.]*)'", r"'\1'", a['detail'])
    return bi


def briefing():
    """The committed copy of the latest briefing with the committed decisions merged in (latest per card)."""
    folder = ROOT / 'pipeline/evidence/briefing'
    if not (folder / 'briefing.json').exists():
        return None
    out = json.loads((folder / 'briefing.json').read_text())
    labels = {'approve': '승인', 'hold': '보류', 'reject': '반려'}
    latest = {}
    if (folder / 'decisions.jsonl').exists():
        for line in (folder / 'decisions.jsonl').read_text(encoding='utf-8').splitlines():
            if line.strip():
                d = json.loads(line)
                latest[d['card_id']] = d
    for c in out['cards']:
        d = latest.get(c['id'])
        c['decision'] = None if not d or d['decision'] == 'pending' else dict(
            decision=d['decision'], label=labels[d['decision']], note=d['note'], at=d['at'], changed_since=d['facts_hash'] != c['facts_hash'])
    return out


def decisions(path):
    """docs/DECISIONS.md sections (## headings) as paragraphs, lists and tables, newest file order kept."""
    out, cur = [], None
    for line in path.read_text(encoding='utf-8').splitlines():
        if line.startswith('## '):
            title = line[3:].strip()
            m = re.search(r'\((\d{4}-\d{2}-\d{2})\)\s*$', title)
            cur = dict(title=re.sub(r'\s*\(\d{4}-\d{2}-\d{2}\)\s*$', '', title), day=m.group(1) if m else None, blocks=[])
            out.append(cur)
        elif cur is None or line.startswith('# '):
            continue
        elif line.startswith('- '):
            if not cur['blocks'] or cur['blocks'][-1]['type'] != 'ul':
                cur['blocks'].append(dict(type='ul', items=[]))
            cur['blocks'][-1]['items'].append(line[2:].strip())
        elif line.startswith('|'):
            cells = [c.strip() for c in line.strip().strip('|').split('|')]
            if all(re.fullmatch(r':?-+:?', c) for c in cells):
                continue
            if not cur['blocks'] or cur['blocks'][-1]['type'] != 'table':
                cur['blocks'].append(dict(type='table', head=cells, rows=[]))
            else:
                cur['blocks'][-1]['rows'].append(cells)
        elif line.strip():
            cur['blocks'].append(dict(type='p', text=line.strip()))
    return out


ISLAND_PAGES = {'trend', 'reviews'}


def shell(current, title, body, data):
    cur = ' aria-current="page"'
    tabs = ''.join(f'<a href="./{f}"{cur if k == current else ""}>{label}</a>' for f, k, label, _ in PAGES)
    blobs = ''.join(f'<script type="application/json" id="{k}">{esc(v)}</script>' for k, v in data.items())
    # React islands (Bklit UI ring chart, Kokonut UI metric card) load only on the two pages that use them.
    island = current in ISLAND_PAGES
    islands_css = '<link rel="stylesheet" href="./assets/islands.css">' if island else ''
    islands_js = '<script src="./assets/islands.js" defer></script>' if island else ''
    return f'''<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#FFFFFF"><meta name="referrer" content="no-referrer">
<title>{title} | Melaxin Insight</title>
<link rel="preload" href="./assets/fonts/pretendard-600.subset.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="./assets/site.css">{islands_css}<script src="./assets/fx.js" defer></script>{islands_js}<script src="./assets/site.js" defer></script><script src="./assets/review-import.js" defer></script><script src="./assets/strategy-ui.js" defer></script></head>
<body data-page="{current}"><a class="skip" href="#main">본문으로 건너뛰기</a>
<header class="top"><div class="wrap top-in"><a class="mark" href="./index.html">Melaxin Insight<small>퍼포먼스 마케팅 모니터링 에이전트</small></a><p class="fresh" id="freshness"></p><button class="refresh" id="refreshBtn" type="button" aria-describedby="refreshNote">최신화</button></div><p class="visually-hidden" id="refreshNote">공개 원천에서 새로 수집하고 검증한 뒤 화면을 갱신합니다. 이 컴퓨터의 서버에서만 동작합니다.</p>
<nav class="wrap tabs" aria-label="페이지">{tabs}</nav></header>
<main class="wrap" id="main">
{body}
</main>
<footer class="wrap foot"><p>개인 포트폴리오이며 닥터멜락신·브랜드501·에이피알의 공식 사이트가 아닙니다. 공개 데이터, 승인 대기 데이터, 합성 데이터를 각각 다른 표식으로 구분합니다.</p>
<p>제작 이규동 · 서체 Pretendard (SIL OFL 1.1) · 움직임 Motion, Anime.js · 컴포넌트 Bklit UI, Kokonut UI (<a href="./assets/vendor-licenses.txt">MIT 라이선스</a>)</p></footer>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
{blobs}
</body></html>
'''


def redirect(target):
    return f'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=./{target}"><link rel="canonical" href="./{target}"><title>페이지가 이동했습니다</title></head><body><p><a href="./{target}">새 페이지로 이동</a></p></body></html>\n'


def build(out, bi_path, release_path):
    out = Path(out)
    data = load(bi_path, release_path)
    (out / 'assets/fonts').mkdir(parents=True, exist_ok=True)
    for name in ('site.css','site.js','review-import.js','strategy-ui.js','fx.js','islands.js','islands.css','vendor-licenses.txt'):
        shutil.copyfile(HERE / 'assets' / name, out / 'assets' / name)
    for f in (HERE / 'assets/fonts').iterdir():
        shutil.copyfile(f, out / 'assets/fonts' / f.name)
    shutil.copyfile(HERE/'data/strategy-live.json',out/'strategy-live.json')
    # The public scheduled collector: open APIs only (the store and review collectors stay in the private repository).
    (out/'tools').mkdir(exist_ok=True)
    shutil.copyfile(ROOT/'pipeline/strategy_market.py',out/'tools/strategy_refresh.py')
    (out/'.github/workflows').mkdir(parents=True,exist_ok=True)
    shutil.copyfile(HERE/'public/strategy-refresh.yml',out/'.github/workflows/strategy-refresh.yml')
    (out/'.nojekyll').touch()

    for f, key, _, title in PAGES:
        body = (HERE / 'pages' / f'{key}.html').read_text()
        (out / f).write_text(shell(key, title, body, data[key]))
    for old, new in REDIRECTS.items():
        (out / old).write_text(redirect(new))
    print('built', len(PAGES), 'pages and', len(REDIRECTS), 'redirects in', out)


EXTRA = ''.join(chr(c) for c in range(0x20, 0x7f)) + '–—·…‘’“”↗→←↑↓−×±%₩€£¥°ㆍ›'


def fonts(source, bi_path, release_path):
    from fontTools import subset
    with tempfile.TemporaryDirectory() as tmp:
        build(tmp, bi_path, release_path)
        text = ''.join(p.read_text() for p in Path(tmp).rglob('*') if p.suffix in ('.html', '.js'))
    chars = ''.join(sorted(set(text + EXTRA) - {'\n', '\r', '\t'}))
    for weight, name in {'400': 'Pretendard-Regular.ttf', '600': 'Pretendard-SemiBold.ttf'}.items():
        opts = subset.Options(); opts.flavor = 'woff2'; opts.name_IDs = ['*']; opts.name_languages = ['*']; opts.layout_features = ['*']; opts.notdef_outline = True
        font = subset.load_font(str(Path(source) / name), opts); sub = subset.Subsetter(opts); sub.populate(text=chars); sub.subset(font)
        target = HERE / 'assets/fonts' / f'pretendard-{weight}.subset.woff2'
        subset.save_font(font, str(target), opts)
        print(target.name, target.stat().st_size, 'bytes', len(chars), 'characters')


if __name__ == '__main__':
    args = sys.argv[1:]
    opt = lambda flag, default: args[args.index(flag) + 1] if flag in args else default
    local_release=ROOT/'state/live/release.json'
    bi, rel = opt('--bi', HERE / 'data/bi.json'), opt('--release', local_release if local_release.exists() else ROOT / 'pipeline/evidence/run/release.json')
    if '--fonts' in args:
        fonts(opt('--fonts', None), bi, rel)
    else:
        build(args[0], bi, rel)
