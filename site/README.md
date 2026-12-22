# Melaxin Insight 사이트

일곱 페이지가 같은 상단 탭, 스타일(`assets/site.css`), 스크립트(`assets/site.js`)를 쓴다. 어느 페이지도 다른 페이지의 하위가 아니며 탭을 누르면 해당 페이지 주소로 이동한다.

| 파일 | 탭 | 내용 | 데이터 |
|---|---|---|---|
| index.html | 이번 주 브리핑 | 감지 기준을 넘은 변화 카드(사실, 근거 링크, 문장 작성자와 숫자 검사 결과), 승인·보류·반려와 판단 메모, 확정 인사이트, 반려·보류 기록, 감지 기준과 실행 기록 | 주간 브리핑(최신화마다), 판단 기록(이 컴퓨터) |
| market.html | 핵심 시장 | 보도 기준 매출·광고비 비중, 시장별 우선순위, 국가별 기사·성분 신호, 한국 공식몰 상품 | `data/market-reference.json`(보도), `strategy-live.json`(공개 API), 공식몰 관측 |
| trend.html | 성분 관심 | 닥터멜락신 상품 성분 5개 중 최근 7일 정보 탐색이 가장 크게 움직인 성분, 부서별 확인 사항, 성분 추이와 관련 상품 | 위키미디어 조회, 공식몰 관측 |
| competition.html | 경쟁·가격 | 닥터멜락신(자사) 10개와 비교 상품 8개의 정가·판매가·할인율·재고·평점, 상품군별 비교 | 닥터멜락신·아누아·메디큐브 카페24몰, 토리든 고도몰 |
| reviews.html | 고객 리뷰 | 닥터멜락신 표시 평점·리뷰 수, 공식몰 리뷰 AI 분석 집계, 모델 비교와 도입 기준, 승인 파일 직접 검증, 연동 대기 채널 | 공식몰 상품 페이지와 리뷰 게시판, Sephora US 리뷰 무료 샘플(모두 집계만, 원문 없음) |
| operations.html | 데이터 운영 | 원천별 수집 상태, 후보 원천 커버리지, Airflow 실행 이력과 태스크, 장애 복구 시험 | 실행 기록 |
| decisions.html | 결정 기록 | `docs/DECISIONS.md`의 결정을 최근 것부터, 검색 | 저장소 문서 |

`market-archive.html`과 `metrics.html`은 옛 주소를 새 페이지로 넘긴다.

로컬 서버는 화면이 쓰는 API를 함께 연다. `GET /api/briefing`, `POST /api/briefing/decision`(같은 컴퓨터에서 온 요청만, 반려는 이유 필수), `GET /api/youtube`, `POST /api/youtube/video`(추적·제외, 같은 컴퓨터만). 공개 사본에서는 판단 버튼이 꺼지고 마지막으로 발행된 판단만 보인다.

## 색과 상태 표시

흰 바탕, 검정 글자에 중립 파랑을 강조색으로 쓴다(선과 막대 `#2563EB`, 글자 `#1D4ED8`). 특정 브랜드 색을 쓰지 않는다. 데이터 상태는 색과 모양을 함께 쓴다. 실제 공개 데이터는 채운 점, 대기·부족은 빈 원, 합성 데이터는 보라 마름모다.

## 빌드

    cd server && npm run build        # export-site-data.mjs로 BI 마트를 data/bi.json에 쓰고 build.py로 dist/site 생성

공개 사이트는 main에 푸시하면 `.github/workflows/publish.yml`이 같은 명령으로 빌드해 GitHub Pages에 배포한다.

움직임과 두 React 컴포넌트는 `islands/`에서 빌드해 `assets/`에 커밋한다. 사이트 빌드와 CI는 Node 패키지 없이 이 결과물만 쓴다.

    cd site/islands && npm install && npm run build   # fx.js, islands.js, islands.css, vendor-licenses.txt

| 라이브러리 | 쓰는 곳 |
|---|---|
| Motion | 성분 관심 첫 문구의 숫자 올라가기, 막대·미니 차트가 화면에 들어올 때를 감지(`inView`) |
| Anime.js | 성분 추이 선 그리기, 시장 신호 미니 차트 선 그리기, 경쟁·가격 막대를 차례로 채우기 |
| Bklit UI 링 차트 | 고객 리뷰: AI가 읽은 감성 비율(분석한 리뷰가 있을 때만) |
| Kokonut UI Metric Card | 성분 관심: 다섯 성분 조회 합계를 7·14·30일로 바꿔 직전 기간과 비교 |

Bklit UI와 Kokonut UI는 shadcn 방식대로 소스를 `islands/src/vendor`에 복사했고, 출처 커밋과 바꾼 점은 `VENDOR.md`에 있다. 모두 MIT이며 묶인 패키지의 라이선스 전문은 `assets/vendor-licenses.txt`다. 움직임 줄이기를 켠 사용자에게는 애니메이션 없이 최종 상태를 바로 보여 준다.

서체는 페이지에 쓰인 글자만 추린 Pretendard(SIL OFL 1.1)다. 문구를 바꾸면 다시 추린다(fontTools, brotli 필요).

    python site/build.py --fonts <Pretendard ttf 폴더>

## 검증

    python with_server.py --server "node server/server.mjs" --port 4173 -- python site/ux_check.py

판단 버튼을 실제로 누르므로 서버의 `BRIEFING_STATE`를 브리핑 상태의 복사본으로 두고 돌린다.

탭 이동, 브리핑 판단(반려 이유 필수, 다시 누르면 바뀜, 새로 고침 뒤 유지), 결정 기록 검색, 필터, 정렬, CSV, 차트 강조와 툴팁, 합성 데이터 표시, 모바일 가로 넘침, 모션 줄이기 설정, 외부 요청 여부를 확인한다. 정적 호스팅은 `127.0.0.1`이 아닌 주소(예: `http://[::1]:4180/`)로 같은 검사를 돌린다.
