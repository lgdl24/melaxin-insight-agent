# 수집·분석 파이프라인

모니터링 대상은 닥터멜락신(운영사 브랜드501)이다. 비교 브랜드는 아누아, 메디큐브, 토리든이다.

## 확인한 실제 데이터

- Wikimedia Analytics API (CC0): 모니터링 상품 이름에 들어간 성분 5종(코직애씨드, 터메릭, 트라넥삼산, 칼슘, PDRN)의 영어 위키백과 일별 사용자 조회. 성분별 관련 상품은 `sources.TOPIC_PRODUCTS`에 둔다. 매번 최근 90일을 다시 받아 지연과 정정을 반영하고 이전 일자를 보존한다. 검색량·구매 의도·브랜드 수요와는 측정 단위가 다르다.
- Open Beauty Facts (ODbL): Dr. Melaxin, Anua, Medicube, Torriden의 검색 결과에서 브랜드 필드나 상품명이 일치하는 바코드. 등록이 없으면 NO_OBSERVATIONS로 남는다(커버리지 점검용).
- Open Prices (ODbL): 대표 바코드 3개를 정확히 조회. 초기 90일 범위 실제 기록 0개. 공급이 생기면 관측일·통화·중앙가격과 할인 관측 수를 유지한다.
- Open Beauty Facts 공개 HTML: 대표 상품 3개에서 h1[itemprop=name], span#barcode, meta[property=og:title] 읽기. 요청한 바코드와 응답 바코드 일치 시만 적재. 공개 DB의 HTML 상품 사실을 수집하며 고객 리뷰는 제공하지 않는다.
- 브랜드 한국 공식몰 상품 페이지(`ownstore`): 자사 닥터멜락신(melaxin.com, 카페24) 10개 상품(세럼·앰플 5, 크림 3, 토너 1, 마스크 1)과 비교 상품 8개(아누아 anua.kr 4, 메디큐브 themedicube.co.kr 3, 토리든 torriden.com 1). `STORES[...]['role']`이 own/competitor를 정하고, 발행본의 `stores`에 실려 화면이 그대로 쓴다. 정가·판매가·재고 표시·표시 평점·표시 리뷰 수만 2초 간격으로 읽는다(한 번에 18회 요청, 식별 가능한 User-Agent). 네 몰 모두 robots.txt가 상품 페이지를 허용한다. 비교 브랜드 세 곳의 약관에는 열람·자동 접근 금지 조항이 없었고(2026-12-09 확인), 닥터멜락신 몰은 약관 화면에 개인정보처리방침만 나와 조항을 확인하지 못했다(2026-12-22). 마크업이 바뀌면 값을 만들지 않고 실패로 기록한다.
- 수집하지 않는 곳: 아누아·메디큐브 해외몰은 약관이 로봇 접근을 금지한다. 올리브영은 robots.txt가 막고 약관이 사전 승낙을 요구한다. 미국 판매 채널은 `docs/US_SOURCES.md`.
- 설정에서 빠진 대상(상품, 성분, 바코드, 브랜드)은 다음 실행에서 이력과 운영 기록에서도 빠진다(`merge`).
- 판매처 공식 리뷰: 4개 채널 모두 새 승인 데이터 미확보. Bluesky 공개 검색 시험도 HTTP 403, GDELT 검색 시험은 429. 반복 우회나 비공개 엔드포인트 추측을 하지 않았다.

## 화면 빌드

화면은 `site`에서 만든다. 이 폴더의 데이터(`evidence/run/release.json`)는 시장 동향, 경쟁·가격, 데이터 운영 페이지에 들어가고, 공개 사이트는 GitHub에 발행된 `live-release.json`과 `live-health.json`을 읽어 최신 값으로 바꾼다. 빌드와 검증 방법은 `site/README.md`에 있다.

## 구조 및 실행

    python pipeline/pipeline.py run state/live manual-001
    python pipeline/tests.py
    python pipeline/test_strategy.py

원천별로 수집하고 식별 가능한 정규화 JSON 영수증을 남긴 뒤, dbt로 마트와 키·수치 검사를 실행한다. 원천이 실패하면 실패 상태를 표시하고 그 원천의 마지막 정상 값을 보존하며, 나머지는 부분 발행한다. 공개 JSON은 dbt를 통과한 뒤에만 교체한다. 같은 발행 규칙을 Docker 위 Airflow에서 시험한 기록은 이전 단계 결과로 데이터 운영 탭에 있다.

## 실제 리뷰 HTML/XML 수집 계약

기존 feeds.json의 permission_reference는 실제 승인 근거를 운영자가 등록해야 한다. format=html은 HTML script[type=application/ld+json] 내부 Product/Review 및 @graph를 해석한다. 상품은 sku/gtin/identifier, 리뷰는 identifier/@id, reviewBody, reviewRating/ratingValue, datePublished/dateModified, inLanguage를 추출한다. format=xml은 Google Product Reviews 피드의 review_id, review_timestamp, content, products/product/product_ids/gtins/gtin 또는 skus/sku, ratings/overall과 제공되는 수정 시각을 읽는다. 입력은 개인정보 제거 후 전달해야 한다. 작성자 정보는 저장하지 않는다. ID와 타임존이 있는 revision은 필수이며 구조 변경 시 실패 처리한다. NDJSON 기존 경로도 사용 가능하다. HTML/XML 리뷰 형식은 현재 스키마 계약 기반 합성 시험으로 검증되었다. 실제 쇼핑몰 리뷰 DOM과 페이지네이션은 승인 자료 확보 후 채널별로 검증한다.

## 출처

- Wikimedia Analytics API: https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/
- CC0 정책: https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/documentation/access-policy.html
- Open Beauty Facts: https://world.openbeautyfacts.org/data
- Open Prices 데이터·ODbL: https://github.com/openfoodfacts/open-prices/blob/main/docs/guides/data.md
- API 안내 및 요청 제한: https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/
- Google Product Review XML: https://developers.google.com/product-review-feeds/schema

OBF 및 Open Prices의 선별 기록과 파생 카탈로그/가격 데이터는 ODbL로 제공한다. Wikimedia 관측 기록은 CC0이며 별도 원천 표기. 승인 판매처 비공개 자료나 리뷰 원문은 공개 데이터셋에 혼합하거나 배포하지 않는다.

## 리뷰 분석 에이전트 (3단계, 2026-12-09)

`review_agent.py`는 리뷰마다 전체 감성(긍정·부정·복합·중립)과 주제 11개 중 실제로 말한 주제, 그 근거 인용을 모델에게 받는다. 코드는 그 결과를 이렇게 거른다.

- 응답이 JSON 스키마와 맞고 보낸 리뷰를 빠짐없이 담았는지 확인한다. 빠지거나 틀린 리뷰만 한 번 다시 보내고, 그래도 없으면 FAILED로 둔다. 값을 채워 넣지 않는다.
- 근거 인용은 대소문자, 공백, 따옴표 모양만 맞춘 뒤 원문에 그대로 있어야 남는다. 번역, 요약, "..."로 이어 붙인 인용은 버리고 개수를 센다.
- 모델에는 별점을 보여 주지 않는다. 모델 감성이 작성자 별점과 반대면 고치지 않고 사람 검토 목록(`state/review_agent/queue.csv`)에 올린다.
- 리뷰 본문은 `<review>` 태그 안에 넣고, 본문 속 지시는 따르지 않도록 시스템 프롬프트에 적는다.
- 예산을 다 쓰면 새 호출을 시작하지 않고 남은 리뷰를 SKIPPED로 둔다.

제공자는 세 가지다. `rules`(주제 키워드와 VADER, 비교 기준), `claude-cli:<haiku|sonnet|opus>`(로그인된 로컬 Claude Code, 도구 없음, JSON 스키마 강제, 호출당 비용 상한), `api:<haiku|sonnet|opus>`(공식 `anthropic` SDK, 자격 증명은 `ANTHROPIC_API_KEY` 또는 `ant auth login`으로만 받음).

### 모델 평가와 도입 기준

`review_eval.py`는 세포라 무료 표본의 스킨케어 리뷰에서 고정 시드로 90건(1~2점 35, 3점 20, 4~5점 35)을 뽑아 네 방식을 같은 조건으로 돌린다. 도입 기준 여섯 개(분석 완료율 98% 이상, 근거 인용 일치율 95% 이상, 평점 방향 균형 정확도 85% 이상, 반대 방향 오류율 3% 이하, 재실행 감성 일치율 90% 이상, 1천 건당 2달러 이하)는 실행 전에 원본 저장소에 커밋했다. 감성 정답은 리뷰 작성자가 고른 별점과 추천 여부이고, 둘이 같은 방향인 68건만 정확도에 쓴다. 주제는 사람 정답이 없어 모델 사이 일치도로만 보고한다.

2026-12-09 결과(`evidence/review_agent_eval.json`, 평가 비용 0.82달러):

| 방식 | 평점 방향 정확도 | 반대 방향 오류 | 근거 인용 일치 | 재실행 감성 일치 | 1천 건당 비용 | 판정 |
|---|---|---|---|---|---|---|
| 규칙+VADER | 57.4% | 14.7% | 100% | 100% | $0 | 미달 |
| Claude Haiku | 91.2% | 0% | 100% | 96.7% | $0.17 | 채택 |
| Claude Sonnet | 91.2% | 0% | 100% | 96.7% | $2.51 | 비용 미달 |
| Claude Opus | 91.2% | 0% | 100% | 100% | $4.48 | 비용 미달 |

세 Claude 모델이 별점과 다르게 본 리뷰는 모두 "복합"이었다(예: 효과는 좋지만 용량이나 용기를 지적한 4점 리뷰). 반대로 읽은 경우는 없었다. 규칙+VADER는 부정 표현과 맥락을 놓쳐 1~2점 리뷰 10건을 긍정으로 읽었다.

### 실행

    python pipeline/review_eval.py state/datasets/sephora-us-free pipeline/evidence/review_agent_eval.json --budget 3
    python pipeline/review_insights.py state/datasets/sephora-us-free pipeline/evidence/review_insights.json

데이터는 https://huggingface.co/datasets/happyendpoint/sephora-us-product-reviews 의 `reviews.csv`, `products.csv`(2026년 11월판, sha256 `fe873d0f…`)를 `state/datasets/sephora-us-free/`에 받아 둔다. 판본이 다르면 스크립트가 멈춘다. 약관상 자체 분석과 집계·시각화 공개는 허용되고 개별 리뷰 재배포는 금지라, 원문·근거 인용·검토 목록은 `state/`(git 제외)에만 쓰고 공개 파일 두 개에는 개수와 비율만 남긴다. 테스트와 화면 빌드가 공개 파일에 원문 필드가 없는지 확인한다.

주제는 13개다. 메이크업 상품까지 다루려고 발색·색상, 지속력·밀착을 더한 뒤 Haiku를 같은 90건으로 다시 돌려 여섯 기준을 모두 통과했다(`evidence/review_agent_recheck.json`).

## 닥터멜락신 공식몰 리뷰 (`own_reviews.py`)

최신화 버튼(`pipeline.py run`)이 시장 데이터 발행 뒤에 이어서 돌린다. 따로 돌릴 때는 다음과 같다.

    python pipeline/own_reviews.py run state/live/reviews

1. robots.txt가 허용하는 목록 첫 페이지(전체 게시판 1쪽, 모니터링 상품 10개의 상품별 목록 1쪽)를 읽는다. 다음 페이지는 robots.txt가 막아 읽지 않는다.
2. 처음 보는 리뷰만 상세 페이지를 읽어 본문, 별점, 작성일, 상품, 경로(네이버페이 구매평 또는 공식몰 직접 작성)를 `state/live/reviews/reviews.jsonl`에 더한다. 작성자, IP 칸, 사진은 저장하지 않는다.
3. 목록 전체가 첫 페이지에 보이는 상품에서 사라진 리뷰는 원문과 분석 결과를 함께 지운다.
4. 아직 분석하지 않은 리뷰만 채택 모델로 분석해 `analysis.jsonl`에 쓴다. 이미 OK인 리뷰는 다시 보내지 않는다. 비용 상한은 `REVIEW_BUDGET_USD`(기본 0.3달러), 끄려면 `REVIEW_PROVIDER=off`.
5. 개수와 비율만 담은 `summary.json`을 쓰고(서버의 `/api/own-reviews`), 별점과 어긋난 리뷰는 원문과 함께 `queue.csv`에 남긴다(로컬 전용).

2026-12-22 첫 실행: 리뷰 116건(모니터링 상품 109건, 게시판에 표시된 전체는 19,681건). 처음에는 Claude Code 로그인이 만료되어 대기로 두었다가, 다시 로그인한 뒤 116건을 모두 분석했다(실패 0, 비용 0.022달러, 사람 검토 1건). 모델이 응답하지 않으면 실패로 세지 않고 대기로 둔다. 처음 받은 저장소는 `evidence/reviews/summary.json`(집계만)을 먼저 보여 주고, 첫 최신화부터 이 컴퓨터에서 다시 모은다.

다른 판매 채널의 승인된 리뷰 내보내기 파일은 같은 에이전트에 id, text, rating 형식으로 넣으면 된다.

## YouTube 댓글 (`youtube_comments.py`)

최신화 버튼이 공식몰 리뷰 다음에 돌린다. `YOUTUBE_API_KEY`가 없으면 요청 없이 "API 키 대기"로 끝난다. 준비 순서와 정책 근거는 `docs/YOUTUBE_COMMENTS.md`.

    python pipeline/youtube_comments.py run state/live/youtube
    python pipeline/youtube_comments.py follow state/live/youtube <영상 ID>   # 또는 drop

1. 일주일에 한 번 `search.list`로 후보 영상을 찾아 `candidates.csv`에 쓴다(검색어 3개, 100단위씩). 검색 순서는 인기나 판매 순위가 아니다.
2. 사람이 "추적"을 고른 영상(`videos.json`)만 `commentThreads.list`로 최근 30일 댓글을 받는다(1단위씩). 본문, 작성일, 좋아요 수만 저장하고 작성자 정보는 저장하지 않는다.
3. 받은 지 30일이 지난 댓글은 분석과 함께 지운다. 일주일에 한 번 30일 창 전체를 다시 받아 YouTube에서 사라진 댓글도 지운다.
4. 새 댓글만 리뷰 분석 에이전트로 분석한다(`YOUTUBE_BUDGET_USD`, 기본 0.3달러). `summary.json`(집계만)을 서버의 `/api/youtube`가 보여 준다.

댓글을 끈 영상은 실패가 아니라 기록으로 남기고, 할당량 초과나 키 오류는 YouTube가 준 이유만 남긴 채 멈춘다. 키는 어떤 파일에도 쓰지 않는다(테스트로 확인).

## 주간 브리핑 (`briefing.py`, 4단계)

최신화 버튼의 마지막 단계다. 따로 돌릴 때는 `python pipeline/briefing.py run state/live`.

1. **감지**: 마지막 발행본, 공식몰 리뷰, YouTube 집계에서 감지 기준 8개(`RULES`)를 넘은 변화마다 카드를 만든다. 카드 id는 `주차:규칙:대상`이고, 사실 칸(`facts`)은 모두 코드가 계산한 값이다. 근거는 링크만 붙이고 리뷰 원문은 넣지 않는다.
2. **문장**: 채택 모델이 사실만 보고 제목, 두 문장, 제안을 쓴다(`BRIEFING_PROVIDER`, `BRIEFING_BUDGET_USD` 기본 0.1달러). 최근 반려·보류 메모 10개를 요청에 함께 넣는다.
3. **숫자 검사**: 문장 속 숫자가 사실 칸 값이 아니거나 숫자를 글자로 쓰면 이유를 붙여 한 번 다시 쓰게 한다. 그래도 틀리면 그 문장을 버리고 코드 문장(`template`)으로 발행하며 `template_blocked`와 이유를 남긴다.
4. **발행**: `state/live/briefing/briefing.json`(카드, 감지 기준, 비교 범위, 실행 기록)과 `runs.jsonl`. 사실이 그대로인 카드는 다시 쓰지 않는다.
5. **판단**: 서버의 `POST /api/briefing/decision`이 `decisions.jsonl`에 덧붙인다(카드마다 마지막 판단을 씀).

2026-12-22 첫 실행: 카드 2장(크림 할인 격차, 칼슘 볼륨 멀티밤 효과 체감 불만). 리뷰 분석 뒤 두 장 모두 AI 문장이 숫자 검사를 통과했다. 처음에는 아이백 크림의 "리뷰 증가" 카드도 나왔지만, 최신 15건만 읽을 수 있어 앞선 기간이 잘린 거짓 신호였다. 그래서 모은 리뷰가 35일 전까지 닿지 않는 상품은 판정하지 않게 고쳤다. 처음 받은 저장소는 `evidence/briefing/briefing.json`을 먼저 보여 준다.
