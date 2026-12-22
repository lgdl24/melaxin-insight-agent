"""Playwright checks for the seven-page site (run with the anthropics/skills webapp-testing helper):

    python with_server.py --server "node server/server.mjs" --port 4173 -- python site/ux_check.py

Args: base URL (default http://127.0.0.1:4173/) and a screenshot folder (default ./ux-shots)."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4173/').rstrip('/') + '/'
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else 'ux-shots'); OUT.mkdir(exist_ok=True)
PAGES = [('index.html', '이번 주 브리핑'), ('market.html', '핵심 시장'), ('trend.html', '성분 관심'), ('competition.html', '경쟁·가격'), ('reviews.html', '고객 리뷰'), ('operations.html', '데이터 운영'), ('decisions.html', '결정 기록')]
results, errors, external = {}, [], []


def check(name, cond, detail=''):
    results[name] = bool(cond)
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(detail) if detail else ''))


def watch(page):
    page.on('console', lambda m: errors.append(page.url + ' ' + m.text) if m.type == 'error' and 'Transition was aborted' not in m.text else None)  # browser notice when a test navigates away mid view transition
    page.on('pageerror', lambda e: errors.append(page.url + ' ' + str(e)) if 'Transition was aborted' not in str(e) else None)
    page.on('request', lambda r: external.append(r.url) if not r.url.startswith(('http://127.0.0.1', 'http://localhost', 'http://[::1]', 'data:', 'https://raw.githubusercontent.com/lgdl24/')) else None)


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    page = ctx.new_page(); watch(page)

    # Shared shell: every page is a peer with the same tab bar and its own URL.
    for f, label in PAGES:
        page.goto(BASE + f); page.wait_for_load_state('networkidle')
        tabs = page.locator('.tabs a')
        check(f'{f}: seven tabs, current = {label}', tabs.count() == 7 and page.locator('.tabs a[aria-current="page"]').inner_text() == label)
        check(f'{f}: brand font and palette', page.evaluate("document.fonts.check('600 20px Pretendard')") and page.evaluate("getComputedStyle(document.body).backgroundColor") == 'rgb(255, 255, 255)')
    page.goto(BASE + 'index.html')
    page.locator('.tabs a', has_text='데이터 운영').click(); page.wait_for_load_state('networkidle')
    check('tab click navigates to its own page', page.url.endswith('/operations.html'))
    for old, new in (('market-archive.html', 'reviews.html'),):
        page.goto(BASE + old); page.wait_for_timeout(800)
        check(f'old address {old} forwards to {new}', page.url.endswith('/' + new), page.url)

    # 핵심 시장
    page.goto(BASE + 'market.html'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(600)
    page.screenshot(path=str(OUT / 'market.png'))
    check('market page shows the overseas/KR sales mix and the daily Dr. Melaxin store table', '해외' in page.locator('#marketMix').inner_text() and page.locator('#marketProductTable tbody tr').count() == 10 and page.locator('#st-market-products').inner_text() == '실제 공개 데이터', page.locator('#marketProductTable tbody tr').count())
    check('market: the sales mix bar and one tile per market, the evidence table folded', page.locator('#marketMix span').count() == 2 and page.locator('#marketPerf .fig').count() == 4 and page.locator('#marketTiles .mkt').count() == 4 and page.locator('#marketTiles .mkt.core').count() == 1 and not page.locator('#marketMatrix').is_visible() and page.locator('#marketMatrixN').inner_text() == '4행')
    check('market: a trend line per signal and a product summary above the folded table', page.locator('#marketSignals svg.spark-mini').count() == page.locator('#marketSignals tbody tr').count() >= 5 and page.locator('#marketProductFigs .fig').count() == 4 and not page.locator('#marketProductTable').is_visible())

    # 이번 주 브리핑 (the server for this check runs on a copy of the briefing state: decisions here are test clicks)
    page.goto(BASE + 'index.html'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(800)
    page.screenshot(path=str(OUT / 'briefing.png'), full_page=True)
    cards = page.locator('#cardList .card')
    n = cards.count()
    check('briefing shows this week\'s cards with facts, evidence and decision buttons', n >= 1 and page.locator('#cardList .card .facts').count() == n
          and page.locator('#cardList .card .decide-row button:not([disabled])').count() == 3 * n and '주차' in page.locator('#briefTitle').inner_text(), n)
    check('queue: one card open, every closed card shows its title, key figure and state on one row',
          page.locator('#cardList .card.open').count() == 1 and page.locator('#cardList .card-row .ttl').count() == n and page.locator('#cardList .card-row .key b').count() == n
          and page.locator('#cardList .card-body:visible').count() == 1, page.locator('#cardList .card.open').count())
    check('every card says who wrote its text and that the numbers passed', all(('숫자 검사 통과' in t or '자동 문장' in t) for t in [c.locator('.fine').first.text_content() for c in cards.all()][:n]) if n else False)
    check('briefing figures and rule table', page.locator('#briefFigs .fig').count() == 4 and page.locator('#rulesTable tbody tr').count() == 8 and page.locator('#runsTable tbody tr').count() >= 1)
    second = cards.nth(1).locator('.card-row'); second.click(); page.wait_for_timeout(300)
    check('opening another card closes the first', page.locator('#cardList .card.open').count() == 1 and cards.nth(1).get_attribute('class').find('open') >= 0 and second.get_attribute('aria-expanded') == 'true')
    second.click(); page.wait_for_timeout(200); cards.first.locator('.card-row').click(); page.wait_for_timeout(300)
    first = cards.first; title = first.locator('.ttl').inner_text()
    first.locator('.decide-row button', has_text='반려').click(); page.wait_for_timeout(400)
    check('rejecting without a reason is refused', first.locator('.st').first.inner_text() == '검토 대기' and '이유' in page.locator('#toast').inner_text())
    first.locator('textarea').fill('UX 점검용 반려 사유'); first.locator('.decide-row button', has_text='반려').click(); page.wait_for_timeout(900)
    opened = page.locator('#cardList .card.open')
    check('after a decision the next waiting card opens', opened.count() == 1 and title not in opened.locator('.ttl').inner_text() and opened.locator('.st').first.inner_text() == '검토 대기', opened.count())
    page.locator('#recSeg button', has_text='반려·보류').click(); page.wait_for_timeout(300)
    check('a rejection with a reason is saved and listed under its tab', '반려' in page.locator('#cardList .card', has_text=title).locator('.st').first.inner_text()
          and page.locator('#rejected').is_visible() and not page.locator('#confirmed').is_visible() and 'UX 점검용 반려 사유' in page.locator('#rejectedTable').inner_text())
    page.locator('#cardSeg button', has_text='반려').click(); page.wait_for_timeout(300)
    check('state filter shows only rejected cards', page.locator('#cardList .card').count() == 1)
    page.locator('#cardSeg button', has_text='전체').click(); page.wait_for_timeout(300)
    card = page.locator('#cardList .card', has_text=title); card.locator('.card-row').click(); page.wait_for_timeout(300)
    card.locator('.decide-row button', has_text='승인').click(); page.wait_for_timeout(700)
    page.locator('#recSeg button', has_text='확정 인사이트').click(); page.wait_for_timeout(300)
    check('deciding again replaces the decision and approved cards become confirmed insights', title in page.locator('#confirmedTable').inner_text() and title not in page.locator('#rejectedTable').text_content())
    page.reload(); page.wait_for_load_state('networkidle'); page.wait_for_timeout(500)
    check('decisions survive a reload', title in page.locator('#confirmedTable').text_content())
    page.goto(BASE + 'index.html#rules'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(500)
    check('a link to a record tab opens that tab', page.locator('#rules').is_visible() and not page.locator('#confirmed').is_visible() and page.locator('#recSeg [aria-selected="true"]').inner_text().startswith('감지 기준'))

    # 결정 기록
    page.goto(BASE + 'decisions.html'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(300)
    total = page.locator('#decList .dec-row').count()
    newest = page.evaluate("JSON.parse(document.getElementById('d-dec').textContent).at(-1).title")
    check('decision log: index newest first, the newest open beside it', total >= 12 and page.locator('#decList .dec-row').first.inner_text().startswith(newest) and page.locator('.dec-detail h3').inner_text() == newest
          and page.locator('#decList .dec-row[aria-current="true"]').count() == 1 and page.locator('#decList .dec-day').count() >= 3, total)
    page.locator('#decList .dec-row', has_text='리뷰 분석 모델의 도입 기준').click(); page.wait_for_timeout(200)
    check('choosing a decision shows its body and tables, and remembers it in the address', '도입 기준' in page.locator('.dec-detail h3').inner_text() and page.locator('.dec-detail table').count() >= 1 and page.url.split('#')[-1].startswith('d'))
    page.fill('#decSearch', 'robots'); page.wait_for_timeout(200)
    check('decision search narrows the list', 0 < page.locator('#decList .dec-row').count() < total)
    page.goto(BASE + 'decisions.html#d0'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(300)
    first = page.evaluate("JSON.parse(document.getElementById('d-dec').textContent)[0].title")
    check('a link to one decision opens it', page.locator('.dec-detail h3').inner_text() == first)

    # 시장 동향
    page.goto(BASE + 'trend.html'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(2400)
    page.screenshot(path=str(OUT / 'trend.png'))
    h1 = page.locator('#heroTitle').inner_text()
    check('trend hero names a Dr. Melaxin ingredient and its 7-day change', h1.startswith('닥터멜락신 대표 성분 중') and h1.count('%') == 1, h1)
    notes = page.locator('#signalList').inner_text()
    check('department notes: right Korean particles, no pointer to the removed tab', '은(는)' not in notes and '크림는' not in notes and '앰플는' not in notes and '지표와 검증' not in notes, notes[:300])
    check('hero number ends at the data value', page.locator('#heroTitle .num').first.inner_text() not in ('+0.0%', ''))
    card = page.locator('#interestCard')
    check('Kokonut UI metric card: three periods, five ingredients, a 7-day comparison', page.locator('#interestRow').is_visible() and card.locator('button', has_text='14일').count() == 1
          and card.locator('li button').count() == 5 and '직전 7일 대비' in card.inner_text(), card.inner_text()[:120])
    card.locator('button', has_text='14일').click(); page.wait_for_timeout(700)
    check('metric card period switch compares with the previous 14 days', '직전 14일 대비' in card.inner_text() and card.locator('button[aria-pressed="true"]', has_text='14일').count() == 1)
    check('Anua search and Olive Young sale sections are gone', page.locator('#search, #sale, #listing, #mist, #collector').count() == 0 and '아누아 검색' not in page.content())
    check('one tile per Dr. Melaxin ingredient with its 7-day change', page.locator('#legend button').count() == 5 and page.locator('#legend button b').count() == 5 and all('%' in t or '비교 불가' in t for t in page.locator('#legend button b').all_inner_texts()))
    page.locator('#ingredients').scroll_into_view_if_needed(); page.wait_for_timeout(1200)
    second = page.locator('#legend button').nth(1); name = second.locator('.nm').inner_text()
    second.click(); page.wait_for_timeout(1000)
    check('tile click focuses that ingredient in the chart', page.locator('#legend button[aria-pressed="true"] .nm').inner_text() == name and page.locator('#trend text.lbl').text_content() == name, name)
    page.locator('#trend').scroll_into_view_if_needed(); page.wait_for_timeout(200)   # the metric card above pushes the chart down
    box = page.locator('#trend svg').bounding_box()
    page.mouse.move(box['x'] + box['width'] * .5, box['y'] + box['height'] * .5); page.wait_for_timeout(250)
    tip = page.locator('#trend .tip').inner_text()
    check('chart tooltip lists the focused ingredient first', '(UTC)' in tip and tip.splitlines()[1].startswith(name), tip.splitlines()[:2])
    page.evaluate("document.querySelectorAll('#ingredients details').forEach(d => d.open = true)")
    page.select_option('#range', '7'); page.wait_for_timeout(300)
    check('range filter narrows the table', page.locator('#trendTable tbody tr').count() == 35, page.locator('#trendTable tbody tr').count())
    page.locator('#trendTable th button').nth(2).click(); page.locator('#trendTable th button').nth(2).click()
    vals = [int(v.replace(',', '')) for v in page.locator('#trendTable tbody tr td:nth-child(3)').all_inner_texts()]
    check('table sorts descending on second click', vals == sorted(vals, reverse=True) and page.get_attribute('#trendTable th:nth-child(3)', 'aria-sort') == 'descending')
    with page.expect_download() as d:
        page.locator('#trendTable').locator('xpath=ancestor::div[@class="scroll"]/preceding-sibling::div[1]//button').click()
    check('CSV download', d.value.suggested_filename == 'kbeauty-ingredient-views.csv')
    check('ingredient table links each ingredient to Dr. Melaxin lines', page.locator('#topicTable tbody tr').count() == 5 and '필샷 코직애씨드 터메릭 세럼' in page.locator('#topicTable').inner_text())
    sig = page.locator('#signalList').inner_text()
    check('department notes come from the same release', page.locator('#signalList .note').count() >= 3 and '닥터멜락신' in sig and '경쟁' in sig, sig[:120])

    # 경쟁·가격
    page.goto(BASE + 'competition.html'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(800)
    page.screenshot(path=str(OUT / 'competition.png'))
    own_rows = page.locator('#ownTable tbody tr').count()
    check('store table: 10 Dr. Melaxin and 8 competitor products, own first', own_rows == 18 and page.locator('#ownTable th').count() == 11 and page.locator('#ownTable tbody tr').first.locator('td').first.text_content().strip() == '자사' and page.locator('#st-own').inner_text() == '실제 공개 데이터', own_rows)
    check('scope note says the store terms could not be confirmed and names an excluded source', '확인하지 못했습니다' in page.locator('#own details.how').text_content() and '스크래핑' in page.locator('#own details.how').text_content())
    check('comparison first: one bar block per product group, own brand first, tables folded', page.locator('.sec').first.get_attribute('id') == 'groups' and page.locator('#groupInsight .kb').count() >= 3
          and all(b.locator('.kb-row').first.get_attribute('class').endswith('own') for b in page.locator('#groupInsight .kb').all()) and not page.locator('#ownTable').is_visible() and not page.locator('#groupTable').is_visible())
    page.locator('#groupInsight').scroll_into_view_if_needed(); page.wait_for_timeout(1800)
    check('Anime.js bars end at their full width once in view', page.evaluate("[...document.querySelectorAll('#groupInsight .kb-track i')].every(i => { const t = getComputedStyle(i).transform; return t === 'none' || t.startsWith('matrix(1,'); })"))
    page.locator('#own details.fold summary').click(); page.wait_for_timeout(200)
    page.select_option('#ownRole', 'own'); page.wait_for_timeout(200)
    check('role filter keeps only own products', page.locator('#ownTable tbody tr').count() == 10 and set(page.locator('#ownTable tbody tr td:nth-child(2)').all_inner_texts()) == {'닥터멜락신'})
    page.select_option('#ownRole', 'ALL'); page.wait_for_timeout(200)
    check('no 0.0% discount from an unread list price', page.locator('#ownTable td', has_text='확인 불가').count() == 0 and '0.0%' not in page.locator('#ownTable tbody td:nth-child(7)').all_inner_texts())
    grows = page.locator('#groupTable tbody tr').count()
    check('group comparison puts own and competitors side by side', grows >= 8 and page.locator('#st-groups').inner_text() == '실제 공개 데이터' and '%p' in page.locator('#groupInsight').inner_text(), grows)
    with page.expect_download() as dl: page.locator('#own [data-allcsv]').click()
    body = open(dl.value.path(), encoding='utf-8-sig').read().splitlines()
    check('all-days CSV has one row per product and day with own/competitor', len(body) >= 19 and body[0].split(',')[1] == '"구분"' and any('"자사"' in r for r in body), len(body))

    # 고객 리뷰: four parts behind overview tiles; the store reviews part opens first.
    page.goto(BASE + 'reviews.html'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(600)
    page.screenshot(path=str(OUT / 'reviews.png'))
    check('overview tiles: four, the store reviews part open, each tile says something', page.locator('#revTabs .ov').count() == 4 and page.locator('#p-own').is_visible()
          and not page.locator('#p-models').is_visible() and page.locator('#ovOwn').inner_text().startswith('리뷰 ') and '채택' in page.locator('#ovModel').inner_text())
    check('daily review table shows only Dr. Melaxin products, thin ones held', page.locator('#dailyTable tbody tr').count() == 10 and page.locator('#dailyTable td', has_text='해석 보류').count() >= 1 and 'melaxin.com' in page.locator('#srcDaily').inner_text())
    own = page.locator('#ownTable tbody tr').count()
    check('store review section lists every monitored product with counts', own >= 10 and page.locator('#ownFigs .fig').count() == 4 and page.locator('#ownTable td', has_text='모니터링').count() == 10, own)
    if page.evaluate("JSON.parse(document.getElementById('d-own').textContent).analysed"):
        ring = page.locator('#ownRing')
        check('Bklit UI ring chart: one ring per sentiment, centre shows the analysed total, legend matches', ring.locator('svg').count() >= 1 and page.locator('#ownRingLegend li').count() == 4
              and '분석한 리뷰' in ring.inner_text() and '긍정' in ring.get_attribute('aria-label') and 'NaN' not in ring.inner_html(), ring.inner_text())
        check('ring legend counts add up to the analysed reviews', page.evaluate("[...document.querySelectorAll('#ownRingLegend b')].reduce((s, b) => s + parseInt(b.textContent.replace(/,/g, '')), 0) === JSON.parse(document.getElementById('d-own').textContent).analysed"))
    check('per-product reaction: a sentiment bar for each monitored product, the rest folded', page.locator('#ownReact .reacts .react:not(.react-h)').count() == 10
          and page.locator('#ownReact .reacts .sbar').count() == 10 and page.locator('#ownReact details.more .react').count() == (own - 10 if page.evaluate("JSON.parse(document.getElementById('d-own').textContent).analysed") else 0), own)
    check('number tables are folded but counted', not page.locator('#ownTable').is_visible() and page.locator('#own details.fold summary').inner_text().count('행') == 2)
    check('store review source names the board and that writers are not stored', 'melaxin.com' in page.locator('#srcOwn').inner_text() and '저장하지 않습니다' in page.locator('#srcOwn').inner_text())
    analysed = page.evaluate("JSON.parse(document.getElementById('d-own').textContent).analysed")
    notes = page.locator('#ownNotes').inner_text()
    if analysed:
        check('Korean check note and the biggest complaint are shown', '한국어' in notes and '불만이 가장 많이' in notes)
    else:
        check('reviews waiting for the model are said to be waiting, with the reason', '분석 대기' in notes and '불만이 가장 많이' not in notes and '한국어 리뷰를 별점과' not in notes, notes[:120])
    bars0 = page.locator('#ownTopicBars .div-row').count(), page.locator('#ownTopics tbody tr').count()
    if analysed: page.select_option('#ownProduct', index=1); page.wait_for_timeout(300)
    check('store topic bars and table follow the selected product, or say there is no data yet', not analysed and '데이터 부족' in page.locator('#ownTopicBars').inner_text() or bars0[0] > 0 and bars0[1] > 0 and page.locator('#ownTopicBars .div-row').count() > 0 and page.locator('#ownTopics tbody tr').count() > 0, bars0)
    check('no store review text reached the page', page.locator('#d-own').count() == 1 and all(k not in page.locator('#d-own').text_content() for k in ('"text"', '"evidence"', '"writer"')))
    page.locator('#revTabs .ov', has_text='AI 모델 평가').click(); page.wait_for_timeout(500)
    check('model tile switches the part and remembers it in the address', page.locator('#p-models').is_visible() and not page.locator('#p-own').is_visible() and page.url.endswith('#p-models'))
    check('agent section shows eight products, counts only', page.locator('#insightTable tbody tr').count() == 8 and page.locator('#insightFigs .fig').count() == 4 and page.locator('#insightReact .sbar').count() == 8)
    check('PDRN note names incentivized reviews', '체험' in page.locator('#insightNotes').inner_text())
    first = page.locator('#insightTopics tbody tr').count()
    page.select_option('#insightBrand', index=0); page.wait_for_timeout(200)
    check('topic table follows the selected product', first > 0 and page.locator('#insightTopics tbody tr').count() > 0 and page.locator('#insightTopicBars .div-row').count() > 0)
    check('model scorecard: four rows, one adopted, misses marked against thresholds in the headers', page.locator('#modelTable tbody tr').count() == 4 and page.locator('#modelTable .pill', has_text='채택').count() == 1
          and page.locator('#modelTable td .pill.bad').count() >= 2 and '≥' in page.locator('#modelTable thead').inner_text())
    check('six thresholds listed', page.locator('#thresholdTable tbody tr').count() == 6)
    check('topic results are labelled agreement, not accuracy', '일치도' in page.locator('#modelLimits').inner_text())
    check('no review text field reached the page', all(k not in page.locator('#d-ins').text_content() for k in ('"text"', '"evidence"')))
    check('recheck after the topic change is shown', '다시 확인' in page.locator('#modelLimits').inner_text())
    page.locator('#revTabs .ov', has_text='연동 대기').click(); page.wait_for_timeout(400)
    check('three approved feeds pending', page.locator('#feedFigs .fig').count() == 3 and page.locator('#feedFigs .dot.pending').count() == 3 and page.locator('#feedFigs').is_visible())
    yt = page.locator('#youtube')
    check('YouTube section stays off pending policy approval and names the API, YouTube terms and Google privacy policy',
          page.locator('#st-yt').inner_text() == '정책 승인 대기' and page.locator('#srcYt a').count() == 3 and 'YouTube가 낸 수치가 아닙니다' in yt.text_content())
    page.goto(BASE + 'reviews.html#import'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(500)
    check('a link to the upload opens the upload part', page.locator('#import').is_visible() and page.locator('#importFile').is_visible() and not page.locator('#p-own').is_visible())

    # 데이터 운영
    page.goto(BASE + 'operations.html'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(600)
    page.screenshot(path=str(OUT / 'operations.png'))
    check('operations figures', page.locator('#opsFigs .fig').count() == 4)
    page.locator('#statusSeg button', has_text='실패 차단').click(); page.wait_for_timeout(400)
    runs = page.locator('#runList .run')
    check('status filter keeps only failed runs', runs.count() == 2 and all('실패 차단' in t for t in runs.all_inner_texts()))
    runs.first.click(); page.wait_for_timeout(400)
    check('failed run shows blocked publish', page.locator('#taskFlow .step.fail').count() >= 1 and page.locator('#taskFlow .step').count() == 7)
    page.locator('#afSeg button', has_text='장애 복구').click(); page.wait_for_timeout(300)
    check('recovery test table sits behind its own switch', page.locator('#recoveryTable').is_visible() and not page.locator('#runList').is_visible() and page.locator('#recoveryTable tbody tr').count() == 5)
    check('source status grid: one square per source, problems named', page.locator('#sourceHealth .dot').count() == page.locator('#sourceOps tbody tr').count() >= 30 and ('확인할 원천' in page.locator('#sourceIssues').inner_text() or '모든 원천' in page.locator('#sourceIssues').inner_text()))
    check('coverage check lists the catalogue counts per brand', 'Medicube' in page.locator('#coverageTable').inner_text())
    check('Airflow sections say they are the earlier-stage test', '이전 단계' in page.locator('#airflow > .sub').inner_text() and '/bin/python' not in page.locator('#attempts').inner_text() + page.content())

    # 지표와 검증 tab left the site; its old address forwards to the operations page.
    page.goto(BASE + 'metrics.html'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(600)
    check('metrics.html forwards to operations', page.url.endswith('operations.html'), page.url)

    # Mobile
    m = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page(); watch(m)
    for f, _ in PAGES:
        m.goto(BASE + f); m.wait_for_load_state('networkidle'); m.wait_for_timeout(1500)
        check(f'mobile {f}: no horizontal overflow', m.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), m.evaluate('[document.documentElement.scrollWidth, document.documentElement.clientWidth]'))
    m.goto(BASE + 'trend.html'); m.wait_for_timeout(2400); m.screenshot(path=str(OUT / 'mobile-trend.png'))
    m.goto(BASE + 'index.html'); m.wait_for_timeout(800); m.screenshot(path=str(OUT / 'mobile-briefing.png'))
    m.goto(BASE + 'decisions.html'); m.wait_for_timeout(500); third = m.locator('#decList .dec-row').nth(2); third.click(); m.wait_for_timeout(300)
    check('mobile: a tapped decision opens right under its title', m.evaluate("(() => { const r = document.querySelector('.dec-row[aria-current=\"true\"]'); return r.nextElementSibling && r.nextElementSibling.classList.contains('dec-detail'); })()") and third.get_attribute('aria-current') == 'true')
    check('mobile: all seven tabs on one sideways-scrolling row, current tab in view', m.evaluate("(t => { const a = [...t.querySelectorAll('a')], c = t.querySelector('[aria-current]'), r = c.getBoundingClientRect(); return a.length === 7 && getComputedStyle(t).overflowX === 'auto' && new Set(a.map(x => x.offsetTop)).size === 1 && r.left >= 0 && r.right <= innerWidth; })(document.querySelector('.tabs'))"))

    # Reduced motion
    r = b.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce').new_page(); watch(r)
    r.goto(BASE + 'trend.html'); r.wait_for_timeout(500)
    check('reduced motion shows the final numbers at once', r.locator('#heroTitle .num').first.inner_text() not in ('+0.0%', ''))
    r.goto(BASE + 'competition.html'); r.wait_for_timeout(500)
    check('reduced motion: bars are full at once, without waiting to be scrolled into view', r.evaluate("[...document.querySelectorAll('#groupInsight .kb-track i')].every(i => getComputedStyle(i).transform === 'none')"))
    b.close()

check('no console errors', not errors, errors[:3])
check('no external requests besides the published data', not external, external[:3])
print(f'{sum(results.values())}/{len(results)} passed')
sys.exit(0 if all(results.values()) else 1)
