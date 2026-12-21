# YouTube 댓글을 리뷰 원천으로 붙이는 방법

작성 2026-12-09. 수집기(`pipeline/youtube_comments.py`)와 화면(고객 리뷰 페이지의 "YouTube 댓글 반응")은 붙여 두었고, 키가 없으면 아무 요청도 보내지 않고 "API 키 대기"로 표시한다. 아래 "Lee가 할 일"의 1~7번을 마치면 다음 최신화부터 돈다. 정책 내용은 2026-12-09에 공식 문서에서 확인했다.

## 왜 필요한가

닥터멜락신 공식몰 리뷰는 한국 구매자 후기이고, 매출이 큰 미국 고객의 말은 담지 못한다. YouTube 댓글은 구매 전 반응, 해외 시청자 반응, 경쟁 제품과의 비교가 섞여 있어 공식몰 리뷰가 못 주는 신호를 준다. 대신 별점이 없고, 광고·협찬 영상 댓글이 섞이며, 작성자가 구매자인지 알 수 없다. 그래서 공식몰 리뷰와 섞지 않고 별도 원천으로 보여 준다.

## 정책에서 지켜야 할 것

| 항목 | 내용 | 우리 설계 |
|---|---|---|
| 수집 방법 | YouTube 화면을 스크래핑하거나 스크래핑된 데이터를 받는 것은 금지. 공식 API만 쓴다. | YouTube Data API v3만 쓴다. |
| 댓글 원문 보관 | 사용자 승인 없이 받은 데이터(공개 댓글)는 목적에 필요한 만큼만, 최대 30일. 30일이 지나면 지우거나 새로 받는다. API의 현재 상태와 맞게 유지하려는 노력도 필요하다(삭제된 댓글 반영). | 원문은 `state/`에만 두고, 받은 지 30일이 지나면 원문과 분석 결과를 지운다. 최신화 때 다시 받은 댓글만 남는다. |
| 감성 같은 파생 지표 | 원칙적으로 API 데이터를 대체·변형하는 지표는 금지. 댓글 감성 분석은 "Viewer Sentiment Analysis"로 허용 목록에 있지만, API 규정 준수 감사 양식에서 사용 사례를 "Analytics & Reporting"으로 골라 개정 정책에 동의해야 한다. 승인되면 파생 지표를 최대 36개월 보관할 수 있고, 댓글 원문은 여전히 30일 규칙을 따른다. | 승인 전에는 원문과 집계를 모두 30일 안에서만 유지한다. 승인 뒤에만 주간 집계를 30일 넘게 남긴다. 화면에는 "이 사이트가 계산한 값이며 YouTube가 낸 수치가 아님"을 적는다. |
| 민감 속성 | 댓글로 나이, 인종, 종교, 정치 성향, 성적 지향, 건강 상태를 추정하면 안 된다. | 주제 목록에 해당 항목이 없고, 작성자 정보는 저장하지 않는다. |
| 개인정보처리방침·약관 링크 | API를 쓰는 클라이언트는 YouTube 서비스 약관 링크와 개인정보처리방침(Google 개인정보처리방침 링크 포함)을 보여야 한다. | 로컬 도구로 쓸 때도 고객 리뷰 페이지의 출처 칸에 두 링크를 넣는다. 공개 사이트로 올리기 전에 처리방침 문구를 따로 만든다. |
| 할당량 | 기본 하루 10,000단위, 태평양 시간 자정(한국 시간 오후 4~5시)에 초기화. `commentThreads.list` 1회 1단위(최대 100개), `videos.list`·`playlistItems.list` 1회 1단위, `search.list` 1회 100단위. | 하루 사용량을 수백 단위 안으로 설계한다. 검색은 주 1회만. |

출처: [YouTube API 서비스 개발자 정책](https://developers.google.com/youtube/terms/developer-policies) III.E.4(데이터 저장)와 스크래핑 조항, [파생 지표와 데이터 저장 추가 정책](https://developers.google.com/youtube/terms/derived-metrics-policy), [할당량 계산](https://developers.google.com/youtube/v3/determine_quota_cost), [commentThreads.list](https://developers.google.com/youtube/v3/docs/commentThreads/list).

## Lee가 할 일 (약 20분, 비용 없음)

공식 안내: [Obtaining authorization credentials](https://developers.google.com/youtube/registering_an_application) (2026-12-09 확인). 화면 이름은 한국어 콘솔 기준이고, 영어 화면이면 괄호 안 이름을 찾는다.

**지킬 것**: 키는 채팅, 저장소 파일, `.env`, 스크린샷에 넣지 않는다. 이 프로젝트는 공개 데이터만 읽으므로 **API 키**만 있으면 된다. OAuth 클라이언트 ID는 만들지 않는다.

### 1. Google Cloud 프로젝트 만들기

1. 쓰는 Google 계정으로 https://console.cloud.google.com/projectcreate 를 연다. 처음이면 서비스 약관 동의 화면이 나온다(Lee가 직접 읽고 동의).
2. 프로젝트 이름(Project name)에 `kbeauty-insight`를 넣고, 조직(Location)은 "조직 없음"인 채로 "만들기(Create)"를 누른다.
3. 화면 맨 위 프로젝트 선택 칸에 `kbeauty-insight`가 보이는지 확인한다. 아래 단계는 모두 이 프로젝트가 선택된 상태에서 한다.
4. YouTube Data API는 기본 할당량 안에서 무료다. 결제 계정(Billing) 연결을 요구하는 화면이 나오면 진행하지 말고 알려 달라.

### 2. YouTube Data API v3 켜기

1. https://console.cloud.google.com/apis/library/youtube.googleapis.com 을 연다(메뉴로는 "API 및 서비스 → 라이브러리"에서 "YouTube Data API v3" 검색).
2. "사용(Enable)"을 누른다. 버튼이 "관리(Manage)"로 바뀌면 켜진 것이다.

### 3. API 키 만들기

1. https://console.cloud.google.com/apis/credentials 를 연다("API 및 서비스 → 사용자 인증 정보(Credentials)").
2. 위쪽 "+ 사용자 인증 정보 만들기(Create credentials)" → "API 키(API key)"를 누른다.
3. 키가 만들어지면 창에 키가 한 번 보인다. 바로 다음 4단계로 제한을 건 뒤 5단계에서 환경 변수로 넣는다. 키를 메모장이나 채팅에 붙여 두지 않는다(다시 보고 싶으면 같은 화면의 "키 표시(Show key)"를 누르면 된다).

### 4. 키에 제한 걸기 (권장)

1. 사용자 인증 정보 목록에서 방금 만든 키 이름(예: "API key 1")을 누른다. 이름을 `kbeauty-youtube`로 바꿔 두면 나중에 찾기 쉽다.
2. **API 제한사항(API restrictions)**: "키 제한(Restrict key)"을 고르고 목록에서 "YouTube Data API v3"만 체크한다.
3. **애플리케이션 제한사항(Application restrictions)**: 이 도구는 Lee의 컴퓨터에서 직접 호출하고 집 IP는 바뀔 수 있으므로 "없음(None)"으로 둔다. 대신 키를 밖에 내보내지 않는 것으로 지킨다. (고정 IP가 있으면 "IP 주소"로 그 IP만 허용해도 된다.)
4. "저장(Save)"을 누른다. 반영까지 몇 분 걸릴 수 있다.

### 5. 이 컴퓨터에 넣기

**쉬운 방법(권장)**: 저장소 밖의 키 전용 파일 `~/.config/kbeauty-insight/secrets.env`(이 계정만 읽기·쓰기 가능)를 텍스트 편집기로 열고 `YOUTUBE_API_KEY=` 뒤에 키를 붙여 넣어 저장한다. 로컬 서버와 수집기가 이 파일을 읽는다(환경 변수가 있으면 환경 변수가 먼저). 경로를 바꾸려면 `KBEAUTY_SECRETS`.

```sh
open -e ~/.config/kbeauty-insight/secrets.env
```

**또는 환경 변수로**:

터미널에서 아래 명령을 실행한다. 키는 명령줄에 쓰지 않고 붙여넣기 입력으로 받으므로 셸 기록(history)에 남지 않는다.

```sh
read -s "?YouTube API 키 붙여넣기 후 Enter: " k && echo "export YOUTUBE_API_KEY='$k'" >> ~/.zshrc && unset k && echo 저장됨
```

그다음 터미널을 새로 열고 들어갔는지만 확인한다(키 값은 출력하지 않는다).

```sh
[ -n "$YOUTUBE_API_KEY" ] && echo "키 있음 (${#YOUTUBE_API_KEY}자)" || echo "키 없음"
```

### 6. 키가 동작하는지 확인

할당량 1단위만 쓰는 요청이다. 결과에 숫자 하나만 나오게 했고 키는 출력하지 않는다.

```sh
curl -s "https://www.googleapis.com/youtube/v3/videos?part=id&id=dQw4w9WgXcQ&key=$YOUTUBE_API_KEY" | python3 -c "import sys,json; d=json.load(sys.stdin); print('정상' if 'items' in d else d.get('error',{}).get('errors',[{}])[0].get('reason','알 수 없는 오류'))"
```

- `정상`: 끝.
- `accessNotConfigured`: 2단계(API 켜기)가 안 됐거나 다른 프로젝트에서 켰다. 프로젝트 선택을 확인한다.
- `keyInvalid` / `badRequest`: 키를 잘못 붙였다. 5단계를 다시 한다(`~/.zshrc`에서 옛 줄은 지운다).
- `forbidden` / `API_KEY_SERVICE_BLOCKED`: 4단계 API 제한에서 YouTube Data API v3가 빠졌다.

### 7. 수집 시작

새 터미널에서 서버를 다시 켠다(이미 켜져 있던 서버는 키를 모른다).

처음 한 번만, 수집용 파이썬 환경이 없으면 만든다(몇 분 걸린다).

```sh
cd ~/Documents/ChatGPT/나의작은취업/melaxin-insight-agent && [ -d .venv ] || (python3 -m venv .venv && .venv/bin/pip install -r pipeline/requirements.txt)
```

그다음 서버를 켠다.

```sh
cd ~/Documents/ChatGPT/나의작은취업/melaxin-insight-agent/server && REFRESH_PYTHON=../.venv/bin/python npm start
```

http://127.0.0.1:4173 에서 "최신화"를 누르면 첫 실행에 후보 영상을 찾는다(검색 3회 = 300단위). "고객 리뷰" 탭의 "YouTube 댓글 반응"에 후보 표가 나오면 넣을 영상만 "추적", 아닌 것은 "제외"를 누른다. 처음에는 닥터멜락신 공식 채널 영상과 모니터링 상품 이름이 제목에 들어간 리뷰 영상 10~20개를 권한다. 협찬 영상이면 그 사실을 기억해 두고 해석할 때 감안한다. 다음 최신화부터 고른 영상의 댓글을 받는다.

할당량 사용량은 https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas 에서 볼 수 있다. 하루 10,000단위이고 한국 시간 오후 4~5시(태평양 자정)에 초기화된다.

### 8. (선택) 집계를 30일 넘게 남기려면 감사 신청

[YouTube Data API 서비스 감사 및 할당량 확장 양식](https://support.google.com/youtube/contact/yt_api_form)에서 섹션 5(사용 사례, API 통합, 기능 구현)의 "Analytics & Reporting"을 골라 파생 지표 정책에 동의하고 승인을 받는다. 공개 사이트 주소와 개인정보처리방침이 필요할 수 있어 저장소 공개 여부를 정한 뒤에 하는 것을 권한다. 승인 전에도 최근 30일 창 안의 분석은 그대로 돈다.

### 키를 잃어버렸거나 노출됐을 때

https://console.cloud.google.com/apis/credentials 에서 그 키를 눌러 "키 다시 생성(Regenerate key)"을 하거나 삭제하고 새로 만든 뒤, `~/.zshrc`의 `YOUTUBE_API_KEY` 줄을 지우고 5단계를 다시 한다.

## 붙여 둔 것

공식몰 리뷰(`own_reviews.py`)와 같은 틀로 `pipeline/youtube_comments.py`를 만들었다. 최신화 버튼이 공식몰 리뷰 다음에 돌린다. 후보 영상의 "추적"과 "제외"는 고객 리뷰 페이지에서 고르고(이 컴퓨터의 서버에서만), 터미널에서는 `python pipeline/youtube_comments.py follow state/live/youtube <영상 ID>`로도 고를 수 있다.

1. **키 확인**: `YOUTUBE_API_KEY`가 없으면 "키 없음"으로 기록하고 다른 수집은 그대로 진행한다. 키 값은 로그와 화면에 남기지 않는다.
2. **후보 영상 제안(주 1회, 사람 승인)**: `search.list`(`q`=닥터멜락신, dr melaxin, dr.melaxin peel shot, `type=video`)로 후보를 찾아 `state/live/youtube/candidates.csv`에 쓴다. 검색 순서는 인기나 판매 순위가 아니므로 순위로 해석하지 않는다. 사람이 고른 영상만 `state/live/youtube/videos.json`(영상 ID, 제목, 선택, 선택 시각, 메모)에 들어간다. 협찬 표시는 아직 자동으로 읽지 않으므로 고를 때 사람이 메모로 남긴다.
3. **댓글 받기(최신화마다)**: 승인된 영상마다 `commentThreads.list`를 `part=snippet`, `videoId`, `maxResults=100`, `order=time`, `textFormat=plainText`로 부르고, 이미 본 댓글이나 30일보다 오래된 댓글이 나오면 페이지 넘기기를 멈춘다. 일주일에 한 번은 30일 창 전체를 다시 받아 사라진 댓글을 지운다. 본문은 `textDisplay`를 쓴다(`textOriginal`은 작성자 본인에게만 보장된다). 댓글이 꺼진 영상(`commentsDisabled`)은 건너뛰고 기록한다.
4. **저장하는 것**: 댓글 ID, 영상 ID, 본문, 작성 시각, 수정 시각, 좋아요 수, 받은 시각. 작성자 이름, 채널 ID, 프로필 이미지는 저장하지 않는다.
5. **30일 규칙**: 매 실행 처음에 받은 지 30일이 지난 댓글의 원문과 분석 결과를 지운다. 다시 받은 댓글은 받은 시각을 새로 고친다. 응답에서 사라진 댓글은 지운다.
6. **분석**: 3단계에서 채택한 모델로 새 댓글만 분석한다. 별점이 없으므로 근거 인용 불일치만 사람 검토 목록에 올린다. 비용 상한은 공식몰 리뷰와 따로 둔다(`YOUTUBE_BUDGET_USD`, 기본 0.3달러). 같은 주제 부정 언급이 3건 이상 모이면 주간 브리핑 카드가 된다.
7. **화면**: 고객 리뷰 페이지에 "YouTube 댓글 반응" 섹션을 따로 둔다. 영상 수, 최근 30일 댓글 수, 감성 비율, 주제별 칭찬·불만, 출처 칸에 YouTube 약관과 Google 개인정보처리방침 링크, "이 사이트가 계산한 값" 문구. 공식몰 리뷰와 합산하지 않는다.
8. **검증**: 가짜 API 응답으로 테스트한다. 키 없음, 댓글 꺼짐, 페이지 넘김 멈춤, 30일 삭제, 작성자 필드 미저장, 공개 파일에 원문 없음.

할당량 예시: 영상 20개 × 하루 평균 2쪽 = 40단위, 주 1회 검색 5회 = 500단위. 기본 10,000단위의 5% 안쪽이다.

## 한계

- 댓글은 구매 여부와 별점이 없어 정확도 기준(별점 방향)을 그대로 쓸 수 없다. 사람이 표본 40~50개를 읽고 감성 정답을 매겨야 YouTube 댓글에서의 정확도를 잴 수 있다.
- 감사 승인 전에는 30일보다 긴 추세를 만들 수 없다. 주간 브리핑(4단계)에는 최근 30일 창만 쓴다.
- 협찬 영상의 댓글은 반응이 긍정 쪽으로 쏠릴 수 있어 협찬 여부를 함께 표시한다.
