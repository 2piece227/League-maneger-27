# LM 27 인수인계 (HANDOFF)

작성일: 2026-11-29 · 기준 브랜치: `claude/gracious-carson-t4o42k` (커밋 `09de23e` 이후)

정적 HTML/JS 게임이다(빌드 없음). `index.html`이 `js/*.js`, `css/*.css`를 직접 읽는다.

---

## 1. 배포: 어디에, 어떻게

| 구분 | 주소 | 내용 |
|---|---|---|
| 실제 사이트 | https://2piece227.github.io/League-maneger-27/ | `main` 브랜치 |
| 베타(숨김 경로) | https://2piece227.github.io/League-maneger-27/beta-oq5vtb4y/ | 개발 브랜치 `claude/gracious-carson-t4o42k` |

- 호스팅: **GitHub Pages**, 소스는 "GitHub Actions"
- 워크플로: `.github/workflows/pages.yml`. **`main`에 있는 버전이 실제로 돈다.**
  - 실행 조건: `main`에 push할 때, 또는 Actions 탭에서 수동 실행(workflow_dispatch)할 때
  - build 단계
    1. `main`을 체크아웃해 사이트 루트로 쓴다.
    2. 개발 브랜치 `claude/gracious-carson-t4o42k`를 `beta-oq5vtb4y/` 폴더로 한 번 더 체크아웃한다. 브랜치가 없으면 이 단계는 건너뛴다.
    3. 베타의 `index.html`에 `noindex`를 넣는다.
    4. 전체를 Pages 아티팩트로 올린다.
  - deploy 단계: `actions/deploy-pages@v4`
- 베타 세이브는 실제 사이트와 분리된다. `js/beta.js`가 `/beta-…/` 경로에서만 localStorage 키 앞에 `beta:`를 붙이고, IndexedDB 이름 뒤에 `-beta`를 붙인다.
- **주의:** 개발 브랜치에 있는 `pages.yml`은 베타 단계가 없는 예전 버전이다. 브랜치에 push해도 아무것도 돌지 않는다(트리거가 `main` push뿐).

### 지금 베타를 갱신하는 방법 (수동)
1. 개발 브랜치에 커밋하고 push한다.
2. GitHub → Actions → "Deploy to GitHub Pages" → **Run workflow**를 누르고, Branch는 **`main`**으로 둔다.
   - MCP로 하려면: `actions_run_trigger`를 `method=run_workflow`, `owner=2piece227`, `repo=League-maneger-27`, `workflow_id=pages.yml`, `ref=main`으로 호출한다.
3. 1~2분 뒤 베타 주소에 반영된다. JS/CSS를 고쳤으면 브라우저 캐시 때문에 `index.html`의 `?v=` 값을 올려야 한다(현재 `v=2611301400`).

### 실제 사이트(main) 반영
- 개발 브랜치를 `main`에 머지하거나 push하면 자동 배포된다. **저장소 주인의 명시적 승인을 받고 나서만** 한다.

---

## 2. 필요한 계정 · 연동 · 환경변수 (값은 여기에 쓰지 않음)

| 항목 | 용도 | 비고 |
|---|---|---|
| GitHub 저장소 `2piece227/League-maneger-27` 쓰기 권한 | 커밋 · push · Actions 수동 실행 | Claude Code에서는 claude.ai에 GitHub를 연결하고 Claude GitHub App을 저장소에 설치해야 한다 |
| GitHub Pages 설정 | Settings → Pages → Source = **GitHub Actions** | 이미 설정돼 있음 |
| `github-pages` 환경 | deploy 작업이 쓰는 환경 | Settings → Environments. 기본값은 `main`에서만 배포 허용 |

**배포에는 비밀값이 필요 없다.** Actions 기본 `GITHUB_TOKEN`과 `pages: write`, `id-token: write` 권한만으로 된다.

데이터 수집 스크립트(`tools/scrape/`, 로컬에서만 실행)는 `tools/scrape/.env`를 쓴다. 이 파일은 `.gitignore`에 들어 있어 커밋되지 않으니, 새 환경에서는 직접 만들어야 한다.

| 변수 이름 | 용도 |
|---|---|
| `LP_USER` | Leaguepedia(위키) 봇 계정 아이디. 로그인하면 Cargo API 레이트리밋이 완화된다 |
| `LP_PASS` | Leaguepedia 봇 비밀번호 |
| `RIOT_KEY` | Riot API 키. `tools/scrape/soloq-games.mjs`에서만 쓴다 |
| `LM_SEASON` (선택) | 수집 시즌. 기본값 `2026` |
| `ONLY`, `FROM`, `TEST` (선택) | 수집 범위와 테스트용 플래그 (스크립트별) |

> 비밀값은 절대 커밋하거나 채팅·로그에 출력하지 말 것.

---

## 3. 로컬 실행 · 테스트

```
python3 tools/serve.py 5527
```
- http://localhost:5527 에서 실행된다.
- 자동 테스트는 Playwright로 한다. 페이지를 연 뒤 `/tools/bench.js`를 주입하고 `LMBench.setup('t1')`을 부르면, T1로 새 커리어가 바로 시작된다.
- 테스트 중에는 외부 요청을 막아 두는 편이 안정적이다.

작업 규칙(지금까지 지켜 온 것, Claude Code용으로 `CLAUDE.md`에도 옮겨 둠):
- 대화는 한국어로 한다. 큰 작업은 계획을 먼저 보여 준다.
- 데스크톱 기준으로 디자인한다.
- 커밋은 개발 브랜치에만 한다. `main`은 승인을 받은 뒤에만.
- JS/CSS를 수정하면 `index.html`의 `?v=` 값을 올린다.
- 기존 기능은 새 파일에서 `Object.assign`이나 함수 래핑으로 덮어쓴다. 새 파일은 `index.html`에서 원본보다 뒤에 둔다.
  - 예: `draftui.js`, `tacticsui.js`, `lockerui.js`, `newsgen2.js`, `commentary2.js`, `contract2.js`, `boardmeet.js`

---

## 4. 현재 상태 (이번 작업에서 끝난 것)

- **밴픽:**
  - 새 밴픽 화면(`js/draftui.js`, `css/draft2.css`): 코치 위임, 밴 타이머, 픽 공개 연출
  - 수동으로 할 때는 2·3픽도 한 장씩 고른다.
  - 밴픽이 끝나면 전략 화면으로 넘어가는 연출이 나온다.
- **전술:** 핵심 선택 + 세부사항 구조로 단순화(`js/tacticsui.js`)
- **라커룸:** 새 디자인 + FM식 팀토크(`js/lockerui.js`)
- **경기 화면:** 디자인 개편(`css/live2.css`)
- **텍스트:** 해설 · 뉴스 · 커뮤니티 문장을 새로 썼다(`commentary2.js`, `newsgen2.js`, `community.js`).
- **가로형 상단 메뉴:**
  - 기본값으로 바꿨다(`js/nav.js`).
  - 스크롤 버그와 컨디션 화면 깨짐을 고쳤다.
- **계약 · 이적:**
  - FA 중심으로 바꿨다. 이적료는 바이아웃이 있을 때만 생긴다.
  - 1군 핵심 계약에는 바이아웃이 없다.
  - 트레이드는 유지했다.
  - 2군 선수도 에이전트 협상을 거친다.
  - 계약 성향(조기 재계약 / 조건부 / 시장 평가 / 이적 희망 / 은퇴)과 그 사유를 넣었다.
  - 계약 화면 UI를 개편했다.
  - 재계약하면 선수 합(케미)이 초기화되던 버그를 고쳤다.
- **스폰서:** 슬롯 매핑을 고쳤다(예: T1에 Red Bull이 빠져 있던 문제).
- **이사회:**
  - 첫 미팅과 재계약을 메시지 대신 **FM식 회의실 화면**(`js/boardmeet.js`, 경로 `#club-meeting`)으로 바꿨다.
  - 안건은 목표 → 연봉 예산 → 영입 예산 → 기간 → 서명 순이다. 요구가 거절되면 신뢰가 깎인다.
  - 감독 계약 길이는 평판에 따라 정해지고, 영입 예산도 이사회가 정한다(`js/board.js`).
- **재정 화면:** 개편(`Club.finance` in `js/club.js`, `.fn2-*` in `css/pages.css`). 구성은 KPI, 수입/지출 구성, 잔고 추이와 12개월 예상, 월별 수지, 스폰서, 큰 거래.

## 4-1. 계약 시스템 개편 (0.3.13 ~ 0.3.15, 베타)

- **0.3.13 버그 수정 모음:** 병역 기한이 지난 선수의 계약 만료일이 과거로 잘리던 문제(`js/life.js` `nextClose`), 생성 선수에게 이동 기록(트레이드 · AI 콜업 · 방출 · AI 바이아웃)이 적용되지 않던 문제(`js/genmove.js` `genMoves`), 재계약 기준점(`Contract.renewEnd`), 다른 팀 기준 평가가 고정 계약값을 덮어쓰던 문제, 유망주 보호 누수, 패치 당일 메타 등급, 예전 세이브 월즈 스위스(`Swiss.adopt`), AI 코치 FA, 바이아웃 지급 한도 등
- **0.3.14 협상 테이블** (`js/negotiate2.js`, `css/nego.css`): FM식 전체 화면. 1군 · 2군 · 아카데미 공통(코치는 계약서 한 장 `Neg.sheet` 유지). 2군 · 아카데미 요구 연봉은 OVR 70부터 1군 시세가 섞인다(`Contract.pay`)
- **0.3.15 협상 엔진 · 비전 · 사전 계약 · 관심 문의** (`js/negotiate3.js`)
  - `Neg.judge` 보정(기간 허용 범위 · 바이아웃 선호 · 비전 효과), `Neg.offer` 대체(A안/B안 역제안 `S.counter`/`S.counterB`, 인내심, 상황별 대사 `L`), `Neg.needSalary`(조건표 기준 필요 연봉)
  - 비전 제시 `Neg.Pitch` (`App.state.pitch`, 약속은 `App.state.promises`에 `src: 'vision'` · `kind: title/partners` 또는 계약 약속)
  - 사전 계약 `Neg.Pre` (`App.state.pre` 우리 → 다른 팀 선수, `App.state.preAI` 다른 팀 → 우리 선수). 만료 처리는 `Engine.daily.unshift`로 그날 다른 처리보다 먼저
  - 관심 문의 `Neg.Inq` (`App.state.inq`, `inqT`, `inqBan`)
- **0.3.18 계약 시스템 v2** (설계서 `docs/contract-v2-design.md`, 추천안 그대로 적용)
  - 계약 장부: 모든 쓰기는 `Contract.put(pid, c, why, keep)` 하나(사인일 · 생성 선수 만료일 · 계약 이력 `App.state.chist`). 모든 선수 · 코치 계약서는 `Contract.materialize()`로 만든다(처음 불러올 때 한 번 `App.state.cv = 2`, 이후 매일 새 선수). 생성 선수 만료일은 아직 생성 선수 기록(`contractEnd`)에 있다
  - 이동 통로: `Contract.moveTo(pid, to)` (트레이드 · 콜업 · 이적 · 방출 · 입대). 같은 팀 안 2군 → 1군 콜업은 기록을 남긴다
  - 협상 판정 `Neg.judge`를 조건별로 새로 계산(`R.terms`). AI FA 제안도 `Neg.aiAccepts` 통과해야 선택 후보
  - 화면: 계약 현황 `js/contracts-ui.js`(`CView`), 받은 제안 보드(협상 테이블), 코치 재계약 테이블
- **0.3.20~0.3.22 계약 엔진 하나로 (0.4 준비)**
  - `js/deal.js` (`Deal`): ask(팀별 요구 연봉) · judge(조건별 만족도) · offer(구단 표준 제안) · rate(만족도 ÷ 기준) · stance(재계약 입장, 매일 · 약속 위반/우승 반영) · stays · refuses · appeal. `Persona.stance/stays/refuses/appeal`, `Neg.judge/wants`는 여기로 연결
  - `js/market.js` 전면 재작성: AI 제안 = `Deal.offer`(조건표 전체 저장), FA 선택 = `Deal.rate` 최고(0.9 미만 거절, FA 기간이 길면 눈높이 ↓), AI 재계약 = 구단 의사 + 선수 `rate ≥ 1`, `importOk`(LCK 용병: 팀 1명 · 리그 3명 · OVR 80+ · +8 · 12%)
  - 바이아웃 수락(`Transfer.bidFor`) · 상호 해지 의향(`Mutual.want`)도 엔진 보정
  - 비전: 페이컷 카드(sacrifice → 약속 `title1`), 비전 계약 2년 상한, 위반 시 `App.state.visionBroken` → 2년 재계약 거부, 남발 제한
  - b0 · bo 제거(`App.state.cv = 3`)
- **다음 단계(미착수):** 유망주 보호를 계약서 종류로(지금은 `prospect.js` 덧씌우기), 생성 선수 만료일을 계약서로(지금은 `put`이 동기화), `contract2.js` · `genmove.js` 연결 코드를 이동 통로(`moveTo`)로 합치기
- **(이전 메모) 다음 단계:** 예전 계약 코드 정리(b0 · bo · prot 구조 · contract2 · genmove 덧씌우기 제거), 유망주 보호를 계약서 종류로 합치기, 생성 선수 만료일을 계약서로 옮기기
- **(예전 계획)** 계약 기반 재건축 — 계약서 저장소 하나(실제 · 생성 선수 · 코치), 몸값 공식 하나, 모든 이동 한 통로, 세이브 변환 1회. 계약 현황 화면 개편, 코치 협상을 협상 테이블로
- 구단 간 이적료 협상은 예전에 있다가 지운 기능이라 넣지 않았다 (저장소 주인 결정)

## 5. 남은 할 일 (우선순위 순)

1. **재정 밸런스:**
   - T1 기준 연 −47~54억 적자다. 5시즌을 시뮬레이션해 수입과 지출을 맞춘다.
   - 스폰서 2단계: 광고 촬영, 스폰서 이벤트, 성적 보너스 조항.
   - 이사회와 재정을 연동한다.
2. **이사회 나머지 메시지 → 회의실 이전 검토:** 신뢰 하락 경고, 시즌 중 조기 연장 제안, 경질 통보. 사용자에게 의향을 물어 둔 상태다.
3. **버그 수정:** 세이브 시스템 등.
4. **아시안게임.**
5. **검토 항목:** 로그인 연출, 업적, 이사회.
6. **홈 대시보드.**
7. **이전 피드백:**
   - SIG 스무딩
   - 커리어 기록
   - 패치 다양성
   - 챔피언 통계 탭
   - 밴 횟수
   - Lock-In / LPL 상대 픽
   - OMG 서포터 누락
8. **자잘한 것:**
   - 경기 전 팀토크
   - 큰 한타 해설에 선수 이름 넣기
   - 뉴스 말투 통일(했다/습니다)
   - 사이드바 토글 제거
   - `mockup/` 폴더 정리
- 관찰된 점(아직 손대지 않음):
  - 75일 동안 AI 팀끼리의 바이아웃 이적이 한 건도 없었다.
  - T1 탑 자리가 비어 있으면 Zeus가 1월 말까지 FA로 남는다.

---

## 6. (제안) GitHub에 push만 해도 자동 배포되게 하기

현재 구조:
- `main`에 push → 실제 사이트와 베타가 같이 자동 배포된다.
- 개발 브랜치에 push → 아무것도 돌지 않는다. 베타를 보려면 수동 실행이 필요하다.

개발 브랜치 push만으로 베타까지 자동 갱신하려면 아래처럼 한다. **main 수정이 필요하니 저장소 주인이 직접 하거나 승인해야 한다.**

1. **`main`과 개발 브랜치 양쪽의** `.github/workflows/pages.yml`을 똑같이 맞춘다. push 이벤트는 push된 브랜치에 있는 워크플로 파일로 돌기 때문이다.
   ```yaml
   on:
     push:
       branches: [main, claude/gracious-carson-t4o42k]
     workflow_dispatch:
   # ...
       steps:
         - uses: actions/checkout@v4
           with:
             ref: main            # 루트는 항상 main (브랜치 push여도 실제 사이트를 덮어쓰지 않게)
         - uses: actions/checkout@v4
           continue-on-error: true
           with:
             ref: claude/gracious-carson-t4o42k
             path: beta-oq5vtb4y
         # 이하 기존과 같음 (Prepare beta → configure-pages → upload → deploy)
   ```
   - 첫 체크아웃에 `ref: main`을 꼭 넣어야 한다. 빠지면 브랜치 push 때 개발 중인 코드가 실제 사이트 루트로 올라간다.
2. GitHub → Settings → Environments → `github-pages` → **Deployment branches and tags**에 `claude/gracious-carson-t4o42k`를 추가한다. 기본값은 main만 배포할 수 있게 돼 있어서, 이걸 안 하면 브랜치 push 때 deploy 단계가 거부된다.
3. 새 계정에서 **다른 브랜치 이름**으로 작업하면 위 두 곳(`branches:`와 베타 체크아웃의 `ref:`)과 환경 허용 목록의 브랜치 이름을 함께 바꾼다.

대안:
- 베타를 별도 저장소의 Pages나 Cloudflare Pages / Netlify 같은 브랜치 미리보기 서비스로 옮긴다. 이 서비스들은 저장소를 연결만 하면 브랜치 push마다 미리보기 URL이 자동으로 생긴다. 다만 그 서비스 계정이 따로 필요하다.
