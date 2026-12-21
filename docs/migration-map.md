# LM27 Vite · TypeScript · React 전환 지도 (파일별 이동표)

> 이 문서 하나만 보고 전환 작업을 이어갈 수 있게 만든 표입니다. 큰 흐름 · 원칙은 `docs/migration-plan.md`.
> 표는 2026-12-21 베타 브랜치 기준으로 `index.html`의 스크립트 순서를 자동 추출해 만들었습니다 (165개 파일). 파일이 늘거나 줄면 표도 고칩니다.

## 1. 읽는 법

| 열 | 뜻 |
|---|---|
| # | 지금 `index.html`에서 불러오는 순서. **모듈로 바꾼 뒤에도 `src/main.ts`의 import 순서는 이 번호 순서를 그대로 지킨다** (뒤 파일이 앞 파일을 감싸기 때문) |
| 현재 파일 | `js/` 아래 경로 |
| KB | 파일 크기 |
| 전역 | 이 파일이 만드는 전역 객체 (다른 파일이 이 이름으로 부른다) |
| 화면 | `Views['…']`로 등록하는 화면 수 |
| 새 위치 | Vite 프로젝트(`src/`)에서 갈 곳. `A + B`는 로직과 화면을 나눈다는 뜻, `(합침)`은 다른 파일에 합친다는 뜻 |
| 묶음 | 2단계(모듈 전환)에서 함께 옮기는 묶음. 아래 4장 |
| TS | TypeScript로 바꾸는 순서 단계. 아래 5장 |
| React | React로 바꾸는 순서 단계. 아래 6장 (`-` = 화면이 없거나 React 대상 아님) |
| 덧씌움 | 이 파일이 다른 파일의 전역 객체에 함수를 붙이거나 감싸는 대상 (자동 추출). **이 대상이 먼저 불러와져 있어야 한다** |
| 메모 | 옮길 때 주의할 점 |

## 2. 목표 폴더 구조 (`src/`)

```
src/
  main.ts                  ← 진입점. 지금 index.html 순서대로 import (2단계)
  legacy/globals.d.ts      ← 아직 전역으로 남은 객체들의 타입 선언
  app/        시작 · 라우터 · 메뉴 · 단축키 · 튜토리얼 · 음악 · 조작 방지 · 베타 저장소 분리
  core/       시계 · 해시(sha256) · 난수 · 저장(save/ · backup · keep-save)
  data/       코드로 된 데이터 (목업 · 대진표 · 업데이트 노트 글)
  shared/     공용 화면 부품 (ui/ : 모달 · 토스트 · 로고 · 아바타 · 코인 아이콘 · 푸터) · 숫자 형식
  game/       커리어 게임 규칙 (화면 없음)
    people/       선수 · 감독 · 코치 · 능력치 · 컨디션 · 관계 · 성장 · 생애
    contract/     계약 · 협상 · 이적 · 임대 · AI 시장 · 스토브리그
    club/         재정 · 이사회 · 코칭스태프 계약
    competition/  일정 · 시즌 · 스위스 · 컵 · 국제대회 · 시상
    training/     훈련 · 스크림 · 연습
    world/        하루 진행 · 받은 편지함 · 뉴스 · 인터뷰 · 솔랭 · 라이벌
    stats/        선수 · 챔피언 기록
    match/        라커룸 등 경기 진행 규칙
  engine/     경기 엔진 (결과가 바뀌면 안 되는 곳 · TS는 맨 마지막)
    sim/ v2/ v3/ v3/kit3/specs/ draft/ meta/ data/ map/ commentary/ fx/
  modes/
    career/   커리어 모드 묶음 (업적 등)
    fantasy/  판타지 규칙 · 팩 · 이벤트 · 온라인 대련 · server/(서버 지갑 · 검증 · 뽑기 · 대련 확인)
  services/   바깥 연결 (Supabase · 클라우드 세이브 · 랭킹 · 투표 · 접속자 수 · 통계 · 관리 기록)
  screens/    화면 (Views). 메뉴 이름별 폴더: title/ portal/ roster/ recruit/ match/ live/ training/ club/ career/ fantasy/ settings/ admin/ misc/
  react/      React 연결부 (mountReact · useGameState) 와 공통 부품 (R0)
public/       그대로 복사되는 것: assets/ (그림 · 소리 · 영상 109MB) · data/ (JSON 52개 · 9.1MB, fetch로 읽음)
styles/       css/ 26개 (처음엔 그대로 · 아래 7장)
```

**이름 규칙**
- 파일: 소문자-하이픈 (`fz-verify.ts`, `team-select.ts`). React 부품 파일은 대문자 (`PackShop.tsx`).
- 전역 객체 이름(`Fantasy`, `Packs` …)은 2~3단계 동안 그대로 둔다. 바꾸는 건 `export`로 옮긴 뒤.
- 화면 id(`fantasy-club` 등)는 주소(#)와 세이브 · 통계에 쓰이므로 **바꾸지 않는다**.

## 3. 파일 하나를 옮기는 방법 (매번 같은 순서)

1. `git mv js/xxx.js src/<새 위치>.js` (아직 확장자는 `.js`)
2. 파일 끝에 전역 등록이 없으면 추가: `window.Xxx = Xxx;` (`const`로 만든 전역은 모듈 안에서는 전역이 아니게 되므로 **반드시** 필요)
3. 파일 안에서 다른 전역을 `Xxx`로 부르는 곳은 그대로 둔다 (2단계에서는 고치지 않음)
4. `src/main.ts`의 같은 번호 자리에 `import './<새 위치>.js';`
5. `index.html`에서 그 `<script>` 줄 삭제
6. 확인: `npm run build` → 기준 테스트(엔진 30판 지문 · 커리어 시즌 · 판타지 흐름 · 스크린샷) → 휴대폰 크기 페이지 오류 0
7. 묶음 하나가 끝날 때마다 커밋 (`모듈 전환 B3: 포털 · 로스터 …`)

**로직/화면을 나누는 파일**(새 위치에 `+`가 있는 것)은 2단계에서는 나누지 않고 첫 경로로 통째로 옮긴다. 나누는 건 3단계(TS) 때.
**(합침) 파일**도 2단계에서는 별도 파일로 옮기고, 3단계에서 원래 함수 안으로 합친다.

## 4. 묶음 (2단계: 모듈 전환 순서)

| 묶음 | 내용 | 파일 수 | 특히 볼 것 |
|---|---|---|---|
| B0 | 베타 저장소 분리 | 1 | 다른 무엇보다 먼저 실행 (세이브가 섞이지 않게) |
| B1 | 기초: 데이터 · 능력치 · 시계 · 저장 · 공용 UI · 해시 | 16 | `lz-string`은 npm으로 교체. 세이브 형식 그대로 |
| B2 | 타이틀 · 라우터 · 메뉴 · 업데이트 노트 | 11 | 첫 화면 · 인트로 영상 동작 |
| B3 | 커리어 기본 화면 (포털 · 로스터 · 영입 · 경기 메뉴) + 관리자 | 15 | `Player`가 여기서 생김 |
| B4 | 경기 엔진 · 밴픽 · 실시간 경기 | 32 | **엔진 30판 지문이 같아야 함**. 동적 import로 나눌 1순위 |
| B5 | 하루 진행 · 선수단 · 계약 · 재정 | 21 | 세이브 진행 결과(시즌 자동 진행) 비교 |
| B6 | 시즌 · 대회 · 이사회 · 확장 기능들 | 42 | 덧씌우는 파일이 가장 많음 → 순서 주의 |
| B7 | 판타지 본체 · 팩 · 온라인 대련 | 5 | 팩 확률이 서버와 같아야 함 |
| B8 | 랭킹 · 계정 · 설정 · 쿠폰 · 기타 | 12 | Supabase를 npm 패키지로 |
| B9 | 판타지 서버 계층 · 조작 방지 · 앱 시작 · 음악 · 기록 | 10 | `guard.js`의 '게임 코드 판별'(스택에 `/js/` 경로)이 빌드 후 깨짐 → 이 묶음 전에 고친다 |

> 묶음 안의 파일 순서는 표의 # 순서를 따른다. 묶음은 "같이 옮기는 단위"이고, 실행 순서는 언제나 # 순서다.

## 5. TypeScript 단계 (3단계)

| 단계 | 대상 | 이유 · 방법 |
|---|---|---|
| T1 | 작은 도구: 시계 · 해시 · 베타 저장소 · 이미지 재시도 · 접속자 수 | 의존이 거의 없어 연습용. `strict` 바로 가능 |
| T2 | 데이터 · 계산: 능력치 · 평판 · 신상 · 저장 · 중계 대사 · 목업 | **세이브 타입(`SaveState`)을 여기서 정의** → 이후 모든 단계가 씀 |
| T3 | 판타지 · 서버 연결: 팩 · 판타지 · 서버 지갑/검증/뽑기/대련 · Supabase · 랭킹 · 쿠폰 | RPC 이름 · 인자 · 응답 타입을 `src/services/rpc-types.ts`에 (SQL 함수와 1:1). 덧씌우기를 하나의 서버 계층으로 합침 |
| T4 | 커리어 규칙: 선수단 · 계약 · 협상 · 재정 · 시즌 · 대회 · 이사회 | (합침) 파일을 원래 객체에 합치는 단계. 덧씌우기 → 명시적 함수 호출 또는 이벤트(`on('dayEnd', …)`) |
| T5 | 화면 코드 (Views) | React로 바꿀 화면은 TS를 건너뛰고 React(TSX)로 바로 |
| T6 | 경기 엔진 · 밴픽 로직 · 메타 · 패치 | **마지막**. 한 파일 바꿀 때마다 30판 지문 비교. 엔진은 계산이 바뀌지 않게 타입만 붙인다 |

공통: 처음엔 `allowJs` + `strict: false`. 단계가 끝날 때마다 그 폴더만 `strict`로.

## 6. React 단계 (5단계)

| 단계 | 대상 | 비고 |
|---|---|---|
| R0 | 공통 부품: 모달 · 토스트 · 로고 · 아바타 · 코인 아이콘 · 카드 그림 · 탭 | `UI.modal()` 같은 기존 함수 이름은 남기고 속만 React로 |
| (새 화면) | 앞으로 새로 만드는 화면 | 처음부터 React. `Views['id'] = el => mountReact(el, <Screen/>)` |
| R1 | 읽기 위주: 타이틀 · 업데이트 노트 · 랭킹 · 설정 · 도감 · 대회 페이지 · 기록 · 관리자 · 튜토리얼 | 위험 낮음 |
| R2 | 판타지: 상점 · 컬렉션 · 구단 · 이벤트 · 퍼즐 · 쿠폰 | 카드 목록은 가상 스크롤 (지금의 사진 늦게 불러오기 대체) |
| R3 | 커리어 관리: 로스터 · 영입 · 계약 · 협상 · 훈련 · 구단 · 관계 · 포털 | 화면 수가 가장 많음 |
| R4 | 경기 주변: 다음 경기 · 밴픽 · 전술 · 라커룸 · 스위스 · 등록 · 온라인 대련 | 밴픽은 로직(엔진 입력)과 화면을 먼저 분리해 둔 뒤 |
| R5 | 실시간 경기 관전(캔버스) · Kit3 화면 표 | **맨 마지막**. 캔버스 그리기는 React 밖, 바깥 틀만 React |
| R6 | 라우터 · 메뉴 · 앱 시작 | 모든 화면이 React가 된 뒤 React Router로 바꾸고 `Views` 제거 |

게임 상태 연결: `SaveSystem.commit` · `Fantasy.saveSoon` 등 상태가 바뀌는 곳에서 `bump()`(버전 번호 +1) → React는 `useSyncExternalStore`로 구독 (`src/react/useGameState.ts`).

## 7. CSS · 데이터 · 그림

- **CSS 26개** (`css/main.css` … `css/mobile.css`, `title3.css`): 2단계에서 `styles/`로 옮기고 `main.ts`에서 같은 순서로 import. 순서가 바뀌면 화면이 달라지므로 그대로. React 화면은 기존 클래스 이름을 그대로 쓴다. 새 화면만 CSS 모듈.
- **`data/` JSON 52개 (9.1MB)**: `public/data/`로. 지금처럼 `fetch`로 읽는다 (번들에 넣지 않음). 도구(`tools/*.py`)가 만드는 파일 경로도 함께 고친다.
- **`assets/` (109MB)**: `public/assets/`로 그대로. 경로는 `base: './'` 기준 상대 경로 유지 (숨김 경로 · `/play/` 둘 다).
- **도구가 만든 코드 데이터**: `riftwalk.js`(tools/rift-walk.py) · `brackets-data.js`(tools/bracket-wire.py) → 도구가 `src/…ts`로 쓰게 고친다.
- **`index.html` 안의 인라인 스크립트 2개**: ① 파일 못 받으면 다시 읽기(맨 위) → Vite에서는 묶음 파일 몇 개뿐이므로 `src/app/boot-retry.ts`로 단순화 ② 버전 표시(`Updates.LIST[0].v`) → `main.ts`로.

## 8. 바깥에 영향이 있는 것 (같이 고칠 곳)

| 항목 | 지금 | 바꿀 때 |
|---|---|---|
| Cloudflare 배포 | `build.sh`가 저장소를 `dist/play/`로 복사 | `npm ci && npm run build` 결과를 `dist/play/`로. `worker.js` · `wrangler.jsonc`는 그대로 |
| 베타 숨김 경로 | `pages.yml`이 베타 브랜치를 체크아웃해 그대로 올림 | 체크아웃 후 빌드 단계 추가. 메인 쪽은 메인이 바뀔 때까지 그대로 |
| 캐시 갱신 | `?v=` 숫자 손으로 | 빌드 파일 이름 해시로 자동 → CLAUDE.md 규칙 수정 |
| 문법 확인 | `node --check` | `tsc --noEmit` + `npm test` → CLAUDE.md 규칙 수정 |
| 조작 방지 (`guard.js`) | 스택의 `/js/` 경로로 게임 코드 판별 | 빌드 후 경로가 바뀜 → 판별 방법을 바꾼 뒤 B9 진행 |
| 비밀 코드 | 해시만 코드에 | 그대로. 빌드 결과물에 원문이 없는지 검사 스크립트 추가 |
| 서버 기준 데이터 | `tools/fz-seed.js`가 게임을 브라우저로 열어 추출 | 빌드 결과물 주소로 열게 고친다 |
| 세이브 | localStorage · IndexedDB · R2 | 형식 그대로. 저장 키 · DB 이름 바꾸지 않기 |

## 9. 덧씌우기(감싸기)가 많은 파일 — 정리 우선순위

자동 추출 결과 62개 파일이 다른 파일의 객체에 함수를 붙이거나 감싼다. 이 중 여러 객체를 덮어써서 흐름이 가장 꼬인 곳 (3단계 T3 · T4에서 먼저 정리):

1. `fantasy.js` — 10개 (Cond, Contract, Engine, Inbox, Nav, Packs, Player, Rel, Scrim, Squad)
2. `online-match.js` — 10개
3. `away.js` — 6개 · `board.js` · `negotiate3.js` — 5개
4. 판타지 서버 계층 `wallet.js` → `fzsrv.js` → `fzverify.js` → `fzdraw.js` → `fzduel.js`: 차례로 앞 파일을 감싼다 → TS 때 `modes/fantasy/server/` 하나의 흐름으로 합친다
5. 엔진: `kit3.js`(Champs3, Sim, Sim3) · `patch.js` · `meta2.js` — 결과가 바뀌지 않게 마지막에

## 10. 전체 파일 표

| # | 현재 파일 | KB | 전역 | 화면 | 하는 일 | 새 위치 | 묶음 | TS | React | 덧씌움 | 메모 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `beta.js` | 3 | LM_BETA |  | 베타 경로 | `src/app/beta-storage.ts` | B0 | T1 | - |  | 가장 먼저 실행돼야 함 (저장소 키 분리). main.ts 첫 import |
| 2 | `mock-data.js` | 7 | MOCK |  | 목업 데이터 | `src/data/mock-data.ts` | B1 | T2 | - |  | data/*.json 없을 때 대체 |
| 3 | `attributes.js` | 6 | Attributes |  | 선수 능력치 | `src/game/people/attributes.ts` | B1 | T2 | - |  | OVR 계산 · 엔진이 씀 (결과 바뀌면 안 됨) |
| 4 | `clock.js` | 0 | Clock |  | 게임 날짜. 커리어는 수집 데이터 기준일 | `src/core/clock.ts` | B1 | T1 | - |  |  |
| 5 | `fame.js` | 4 | Fame |  | 평판 | `src/game/people/fame.ts` | B1 | T2 | - |  | fame2.js와 합칠 대상 |
| 6 | `identity.js` | 9 | Ident |  | 가상 신상 | `src/game/people/identity.ts` | B1 | T2 | - |  | 시드 난수 사용 (Ident.rng) |
| 7 | `coaches.js` | 7 | Coach |  | 코칭스태프 능력치 · 특성 | `src/game/people/coaches.ts` | B1 | T2 | - |  |  |
| 8 | `stubs.js` | 11 | Data, Game, GameStubs |  | 아직 구현하지 않은 기능의 자리 | `src/app/stubs.ts` | B1 | T2 | - | Persona | Data · Game 전역 · 새 세이브 시드 생성 · Persona에 붙임 |
| 9 | `vendor/lz-string.min.js` | 4 | LZString |  |  | `npm: lz-string` | B1 | - | - |  | 파일 대신 npm 패키지 lz-string으로 교체 |
| 10 | `save.js` | 15 | BigStore, SaveSystem, Settings, Store |  | 저장 | `src/core/save/save.ts` | B1 | T2 | - |  | Store · BigStore(IndexedDB) · SaveSystem · Settings. 세이브 형식 절대 유지 |
| 11 | `backup.js` | 6 | Backup |  | 세이브 백업 | `src/core/save/backup.ts` | B1 | T2 | R1 |  | 내보내기/가져오기 창은 React 후보 |
| 12 | `manager.js` | 3 | Manager |  | 감독 모델 | `src/game/people/manager.ts` | B1 | T2 | - |  |  |
| 13 | `ui.js` | 3 | Screens, UI |  | 화면 모듈 등록소 | `src/shared/ui/ui.ts` | B1 | T5 | R0 |  | UI.modal · UI.toast 등 공용. React 공통 부품(R0)의 출발점 |
| 14 | `imgfix.js` | 2 | LMImg |  | 이미지가 가끔 깨져 보이는 문제 | `src/shared/ui/img-retry.ts` | B1 | T1 | - |  |  |
| 15 | `coin.js` | 1 |  |  | 코인 · 강화 보호권 아이콘 통일 | `src/shared/ui/coin-icon.ts` | B1 | T1 | R0 |  | 이모지→그림 바꾸기 (MutationObserver). React 전환 후엔 <Coin/> 부품으로 |
| 16 | `avatar.js` | 11 | Avatar |  | 감독 아바타 | `src/shared/ui/avatar.ts` | B1 | T2 | R0 |  | SVG 문자열 → 나중에 <Avatar/> |
| 17 | `screens/intro.js` | 1 |  |  | 인트로 | `src/screens/title/intro.ts` | B2 | T5 | R1 |  | 영상 건너뛰기 금지 · 고지 화면만 넘김 (최근 수정) |
| 18 | `screens/title.js` | 8 |  |  | 메인 타이틀 | `src/screens/title/title.ts` | B2 | T5 | R1 |  | titleui.js와 합칠 대상 |
| 19 | `screens/titleui.js` | 6 |  |  | 타이틀 화면 개편 | `src/screens/title/title.ts (합침)` | B2 | T5 | R1 |  | title.js를 덮어씀 → 합쳐서 하나로 |
| 20 | `sha.js` | 2 | LMHash |  | SHA-256 | `src/core/sha256.ts` | B1 | T1 | - |  | LMHash. 비밀 코드 해시 비교에 씀 — 동기 함수 그대로 |
| 21 | `screens/profile.js` | 8 | BANNED_NAMES |  | 사용 금지 이름 | `src/screens/title/new-profile.ts` | B2 | T5 | R1 |  | 금지 이름 목록(해시) 포함 |
| 22 | `screens/team.js` | 6 |  |  | 리그 / 팀 선택 | `src/screens/title/team-select.ts` | B2 | T5 | R1 |  |  |
| 23 | `router.js` | 1 | Router |  | 게임 화면 안의 해시 라우팅 | `src/app/router.ts` | B2 | T5 | R6 |  | 해시 라우팅. React 전환 끝(R6)에 React Router로 |
| 24 | `nav.js` | 15 | MatchLock, NAV, NAV_GONE, NAV_ICON, Nav, Views |  | 메인 게임 화면 메뉴 | `src/app/nav.ts` | B2 | T5 | R3 |  | 메뉴 · Views 등록소 · MatchLock |
| 25 | `hotkeys.js` | 7 | Hotkeys |  | 단축키 | `src/app/hotkeys.ts` | B2 | T5 | - |  |  |
| 26 | `updates.js` | 76 | Updates | 1개 | 업데이트 노트 | `src/screens/misc/updates.ts + src/data/updates-notes.ts` | B2 | T5 | R1 |  | 76KB 대부분이 노트 글 → 데이터 파일로 분리 |
| 27 | `footer.js` | 1 |  |  | 게임 화면 | `src/shared/ui/footer.ts` | B2 | T5 | R1 |  |  |
| 28 | `gameui.js` | 10 | G, Links |  | 게임 화면 공용 그래픽 | `src/shared/ui/game-ui.ts` | B2 | T5 | R0 |  | G(로고 · 국기 · 포지션 아이콘) · Links |
| 29 | `rivalry.js` | 2 | Rivalry |  | 라이벌리 | `src/game/world/rivalry.ts` | B3 | T2 | - |  |  |
| 30 | `schedule.js` | 10 | Schedule |  | 시즌 일정 생성기 | `src/game/competition/schedule.ts` | B3 | T2 | - |  | 시드 난수로 일정 생성 (결과 유지) |
| 31 | `portal.js` | 22 | Fmt, Icons, Portal | 1개 | 포털 > 개요 | `src/screens/portal/overview.ts + src/shared/format.ts` | B3 | T5 | R3 |  | Fmt · Icons는 shared로 분리 |
| 32 | `roster.js` | 12 | Roster | 1개 | 로스터 > 1군 | `src/screens/roster/first-team.ts` | B3 | T5 | R3 |  |  |
| 33 | `champions.js` | 8 | Champions | 1개 | 경기 > 챔피언 | `src/screens/match/champions.ts` | B3 | T5 | R1 |  | 도감 (읽기 화면) |
| 34 | `mastery-model.js` | 1 | MasteryModel |  | 챔피언 숙련도 모델 | `src/game/people/mastery-model.ts` | B3 | T2 | - |  |  |
| 35 | `mastery.js` | 12 | Mastery | 1개 | 로스터 > 챔피언 숙련도 | `src/game/people/mastery.ts + src/screens/roster/mastery.ts` | B3 | T4 | R3 |  | 로직/화면 분리 |
| 36 | `traits.js` | 6 | Traits |  | 선수 특성 | `src/game/people/traits.ts` | B3 | T2 | - |  |  |
| 37 | `soloq.js` | 21 | SoloQ | 1개 | 훈련 > 솔랭 순위 | `src/game/world/soloq.ts + src/screens/training/soloq.ts` | B3 | T4 | R3 |  | 로직/화면 분리 |
| 38 | `fixtures.js` | 12 | Fixtures | 2개 | 포털 > 경기 일정 · 캘린더 | `src/screens/portal/fixtures.ts` | B3 | T5 | R1 |  |  |
| 39 | `career.js` | 31 | Career | 7개 | 커리어 | `src/modes/career/career.ts + src/screens/career/*.ts` | B3 | T4 | R3 |  | 화면 7개 포함 → 화면별 파일로 |
| 40 | `adminlog.js` | 36 | AdminLog | 5개 | 관리자 메뉴 | `src/screens/admin/admin.ts` | B3 | T5 | R1 |  | 관리자 메뉴 (의심 기록 포함) |
| 41 | `player.js` | 27 | Player | 3개 | 선수 | `src/game/people/player.ts + src/screens/roster/{compare,condition,contracts}.ts` | B3 | T4 | R3 |  | Player.find 등 핵심 조회 → 로직 먼저 분리 |
| 42 | `recruit.js` | 27 | Recruit, YouthView | 8개 | 영입 | `src/screens/recruit/*.ts` | B3 | T5 | R3 |  | 화면 6개 |
| 43 | `match.js` | 21 | Match, Results | 6개 | 경기 | `src/screens/match/{next,opponent,history,standings}.ts` | B3 | T5 | R4 |  |  |
| 44 | `stats.js` | 4 | Stats |  | 프로 경기 실데이터 조회 | `src/engine/data/stats.ts` | B4 | T6 | - |  | 실데이터 조회 (엔진 입력) |
| 45 | `draft.js` | 56 | Draft, Style | 1개 | 경기 > 밴픽 준비 | `src/engine/draft/draft.ts + src/screens/match/draft.ts` | B4 | T6 | R4 |  | 밴픽 로직(엔진 입력)과 화면 분리. 결과 지문 유지 |
| 46 | `draftui.js` | 27 |  |  | 밴픽 화면 | `src/screens/match/draft.ts (합침)` | B4 | T5 | R4 | Draft | Draft를 덮어씀 |
| 47 | `tacticsui.js` | 13 |  |  | 전술 화면 | `src/screens/match/tactics.ts` | B4 | T5 | R4 | Draft | Draft를 덮어씀 |
| 48 | `riftwalk.js` | 10 | RIFT_WALK |  | 지형 격자 | `src/engine/map/rift-walk.ts` | B4 | - | - |  | 도구가 만든 데이터 (tools/rift-walk.py) — 그대로 데이터 모듈 |
| 49 | `champstats.js` | 12 | CStats |  | 챔피언별 실제 스탯 | `src/engine/data/champ-stats.ts` | B4 | T6 | - |  | CStats |
| 50 | `lines.js` | 26 | Lines |  | 중계 대사 모음. 엔진 | `src/engine/commentary/lines.ts` | B4 | T2 | - |  | 중계 대사 데이터 |
| 51 | `matchsim.js` | 129 | Rift, Sim |  | 경기 엔진 | `src/engine/sim/sim.ts (Sim · Rift)` | B4 | T6 | - |  | 엔진 바탕. 맨 마지막에 TS. 시드 난수 · 전역 시각(this.T) 주의 |
| 52 | `waves.js` | 23 |  |  | 바론 버프 | `src/engine/sim/waves.ts` | B4 | T6 | - |  | Sim 확장 |
| 53 | `vision.js` | 11 | Vision |  | 시야 | `src/engine/sim/vision.ts` | B4 | T6 | - | Sim | Sim 확장 |
| 54 | `skills.js` | 25 | JunglePet, Skills |  | 챔피언 스킬 연출 | `src/engine/fx/skills.ts` | B4 | T6 | - | Sim | 연출만 (결과 영향 없음) |
| 55 | `kits.js` | 25 | Kits |  | 챔피언 키트 | `src/engine/sim/kits.ts` | B4 | T6 | - | Sim |  |
| 56 | `spells.js` | 10 | Spells |  | 소환사 주문 | `src/engine/sim/spells.ts` | B4 | T6 | - | Sim |  |
| 57 | `engine2.js` | 90 | Sim2 |  | 경기 엔진 v2 | `src/engine/v2/engine2.ts` | B4 | T6 | - | Kits | Sim2 |
| 58 | `combat3.js` | 27 | Sim3 |  | 경기 엔진 v3 | `src/engine/v3/combat3.ts` | B4 | T6 | - |  | Sim3 |
| 59 | `items3.js` | 9 | Items3 |  | 경기 엔진 v3 | `src/engine/v3/items3.ts` | B4 | T6 | - |  |  |
| 60 | `champs3.js` | 13 | Champs3 |  | 경기 엔진 v3 | `src/engine/v3/champs3.ts` | B4 | T6 | - |  |  |
| 61 | `kit3.js` | 65 | Kit3 |  | 챔피언 스킬 층 Kit3 | `src/engine/v3/kit3/kit3.ts` | B4 | T6 | - | Champs3,Sim,Sim3 | Kit3 본체 |
| 62 | `kits3/a.js` | 60 |  |  | Kit3 명세 | `src/engine/v3/kit3/specs/a.ts` | B4 | T6 | - |  | 명세 (데이터에 가까움) |
| 63 | `kits3/bcde.js` | 69 |  |  | Kit3 명세 | `src/engine/v3/kit3/specs/bcde.ts` | B4 | T6 | - | Sim3 |  |
| 64 | `kits3/fghij.js` | 94 |  |  | Kit3 명세 | `src/engine/v3/kit3/specs/fghij.ts` | B4 | T6 | - | Sim3 |  |
| 65 | `kits3/kl.js` | 83 |  |  | Kit3 명세 | `src/engine/v3/kit3/specs/kl.ts` | B4 | T6 | - |  |  |
| 66 | `kits3/mno.js` | 81 |  |  | Kit3 명세 | `src/engine/v3/kit3/specs/mno.ts` | B4 | T6 | - | Sim3 |  |
| 67 | `kits3/pqr.js` | 63 |  |  | Kit3 명세 | `src/engine/v3/kit3/specs/pqr.ts` | B4 | T6 | - |  |  |
| 68 | `kits3/s.js` | 72 |  |  | Kit3 명세 | `src/engine/v3/kit3/specs/s.ts` | B4 | T6 | - |  |  |
| 69 | `kits3/tuv.js` | 85 |  |  | Kit3 명세 | `src/engine/v3/kit3/specs/tuv.ts` | B4 | T6 | - |  |  |
| 70 | `kits3/wxyz.js` | 63 |  |  | Kit3 명세 | `src/engine/v3/kit3/specs/wxyz.ts` | B4 | T6 | - | Sim3 |  |
| 71 | `kits3/hud.js` | 7 |  |  | Kit3 화면 표 | `src/screens/live/kit3-hud.ts` | B4 | T5 | R5 |  | 화면 표시 |
| 72 | `objcall.js` | 6 |  |  | 오브젝트 콜 | `src/engine/v3/objcall.ts` | B4 | T6 | - |  |  |
| 73 | `commentary2.js` | 9 |  |  | 중계 | `src/engine/commentary/commentary.ts (합침)` | B4 | T6 | - | Sim | Sim 덮어씀 → 3과 합칠 대상 |
| 74 | `commentary3.js` | 12 |  |  | 중계 | `src/engine/commentary/commentary.ts (합침)` | B4 | T6 | - |  |  |
| 75 | `live.js` | 108 | Live | 1개 | 경기 관전 | `src/screens/live/live.ts (+ canvas/*)` | B4 | T5 | R5 |  | 108KB · 캔버스 · 경기 관전. React는 맨 마지막, 캔버스는 React 밖 |
| 76 | `training.js` | 13 | Training | 3개 | 훈련 | `src/game/training/training.ts + src/screens/training/*.ts` | B5 | T4 | R3 |  |  |
| 77 | `club.js` | 26 | Club | 6개 | 구단 | `src/screens/club/*.ts` | B5 | T5 | R3 |  | 화면 6개 |
| 78 | `news.js` | 16 | News | 2개 | 포털 | `src/game/world/news.ts + src/screens/portal/{messages,news}.ts` | B5 | T4 | R1 |  |  |
| 79 | `engine.js` | 26 | Engine, Events, Inbox, KEEP_ACTS, Proc, World |  | 게임 진행 엔진 | `src/game/world/progress.ts (Engine · Proc) + inbox.ts + events.ts + world.ts` | B5 | T4 | - |  | 하루 진행 엔진. 26KB 안에 5개 객체 → 파일 분리 |
| 80 | `squad.js` | 43 | Squad, SquadView | 2개 | 선수단 단계 | `src/game/people/squad.ts + src/screens/roster/{academy,challengers}.ts` | B5 | T4 | R3 |  | Squad.rng · 2군/3군 |
| 81 | `growth.js` | 4 | Growth |  | 주간 성장 리포트 | `src/game/people/growth.ts` | B5 | T4 | - |  |  |
| 82 | `contract.js` | 29 | Contract, Lapse |  | 계약 | `src/game/contract/contract.ts` | B5 | T4 | - | Squad | Lapse 포함 · Squad에 붙임 |
| 83 | `persona.js` | 13 | Persona |  | 새 커리어에도 적용하는 지정 성향 | `src/game/people/persona.ts` | B5 | T4 | - |  |  |
| 84 | `negotiate.js` | 36 | Neg |  | 협상 | `src/game/contract/negotiate/negotiate.ts` | B5 | T4 | R3 |  | negotiate2 · 3과 합칠 대상 (Neg) |
| 85 | `negotiate2.js` | 19 |  |  | 계약 협상 테이블 | `src/screens/contract/negotiate-table.ts` | B5 | T5 | R3 | Neg | Neg 덮어씀 |
| 86 | `transfer.js` | 9 | Transfer |  | 이적 | `src/game/contract/transfer.ts` | B5 | T4 | - |  |  |
| 87 | `deal.js` | 14 | Deal |  | 계약 엔진 | `src/game/contract/deal.ts` | B5 | T4 | - | Persona | AI · 우리 팀 공용 계약 판단 |
| 88 | `market.js` | 28 | Market |  | 다른 구단 AI | `src/game/contract/market.ts` | B5 | T4 | - |  | AI 구단 |
| 89 | `loan.js` | 7 | Loan |  | 임대 | `src/game/contract/loan.ts` | B5 | T4 | R3 | Squad |  |
| 90 | `life.js` | 17 | Life |  | 선수 생애 | `src/game/people/life.ts` | B5 | T4 | - | Squad | 병역 · 은퇴 · 신인 (시드 난수) |
| 91 | `finance.js` | 13 | Fin |  | 구단 재정 | `src/game/club/finance/finance.ts` | B5 | T4 | - |  | finance2 · 3과 합칠 대상 (Fin) |
| 92 | `bonus.js` | 2 | Bonus |  | 선수 성과 보너스 | `src/game/contract/bonus.ts` | B5 | T4 | - |  |  |
| 93 | `mutual.js` | 8 | Mutual |  | 상호 계약 해지 | `src/game/contract/mutual.ts` | B5 | T4 | - |  |  |
| 94 | `condition.js` | 10 | Cond |  | 선수 상태 | `src/game/people/condition.ts` | B5 | T4 | - |  | 엔진 입력 (Cond) |
| 95 | `results.js` | 12 | CompResults | 1개 | 경기 > 대회 결과 | `src/screens/match/results.ts` | B5 | T5 | R1 |  |  |
| 96 | `brackets-data.js` | 4 | BRACKETS |  | tools/bracket-wire.py가 만든 대진 연결표 | `src/data/brackets.ts` | B5 | - | - |  | 도구가 만든 데이터 (tools/bracket-wire.py) |
| 97 | `season.js` | 44 | Season |  | 새 시즌 경기 결과 | `src/game/competition/season.ts` | B6 | T4 | - | Results | 경기 기록 · 순위 · 경량 시뮬 (결과 유지) |
| 98 | `swiss.js` | 16 | Swiss | 1개 | 스위스 스테이지 | `src/game/competition/swiss.ts + src/screens/match/swiss.ts` | B6 | T4 | R4 |  |  |
| 99 | `kespa.js` | 3 | KeSPA |  | KeSPA컵 | `src/game/competition/kespa.ts` | B6 | T4 | - |  |  |
| 100 | `lpl.js` | 9 | LPL |  | LPL 그룹 구조 | `src/game/competition/lpl.ts` | B6 | T4 | - |  |  |
| 101 | `register.js` | 8 | Register | 1개 | 국제대회 로스터 등록 | `src/game/competition/register.ts + src/screens/match/register.ts` | B6 | T4 | R4 |  |  |
| 102 | `scrim.js` | 6 | Scrim |  | 스크림 | `src/game/training/scrim.ts` | B6 | T4 | R4 |  |  |
| 103 | `locker.js` | 16 | Locker | 1개 | 라커룸 회의 | `src/game/match/locker.ts` | B6 | T4 | R4 |  | lockerui와 합칠 대상 |
| 104 | `lockerui.js` | 20 |  |  | 라커룸 | `src/screens/match/locker.ts` | B6 | T5 | R4 | Season | Season 덮어씀 |
| 105 | `cupdraft.js` | 13 | CupDraft | 1개 | LCK컵 그룹 드래프트 + 그룹 대항전 | `src/game/competition/cup-draft.ts + src/screens/match/cup-draft.ts` | B6 | T4 | R4 |  | 예전 세이브(legacy 방식) 유지 |
| 106 | `interviews.js` | 14 | Talk |  | 인터뷰 · 구단 이벤트 | `src/game/world/interviews.ts` | B6 | T4 | R3 |  |  |
| 107 | `community.js` | 26 | Community, Rel |  | 선수별 감독 관계 · 커뮤니티 반응 | `src/game/people/relations.ts (Rel) + community.ts` | B6 | T4 | R3 | World | World 덮어씀 |
| 108 | `relations.js` | 4 | Relations | 1개 | 로스터 › 선수 관계 | `src/screens/roster/relations.ts` | B6 | T5 | R3 |  |  |
| 109 | `meet.js` | 7 | Meet |  | 최근 트레이드설 | `src/game/people/meet.ts` | B6 | T4 | R3 |  |  |
| 110 | `board.js` | 19 | Board, Trade |  | 이사회 | `src/game/club/board.ts (+ trade.ts)` | B6 | T4 | R3 | Engine,Game,Neg,Season,Transfer | 5개 객체를 덮어씀 → TS 때 이벤트 방식으로 |
| 111 | `contract2.js` | 2 |  |  | 계약 개편 연결부 | `src/game/contract/contract.ts (합침)` | B6 | T4 | - | Contract,Market,Trade | 연결부 → 원래 함수에 합침 |
| 112 | `boardmeet.js` | 21 | BoardMeet | 1개 | 이사회 회의실 | `src/screens/club/board-meeting.ts` | B6 | T5 | R3 | Board,Club,Engine |  |
| 113 | `patch.js` | 15 | Patch |  | 패치 | `src/engine/meta/patch.ts` | B6 | T6 | - | CStats,Sim | CStats · Sim 덮어씀 (엔진 입력) |
| 114 | `awards.js` | 15 | Awards |  | ---------- 시즌 기록 ---------- | `src/game/competition/awards.ts` | B6 | T4 | - | Season | Season 덮어씀 |
| 115 | `ppcareer.js` | 6 | PPCareer |  | 선수 프로필 탭 | `src/screens/player/career-tab.ts` | B6 | T5 | R3 | Awards,Player |  |
| 116 | `finance2.js` | 9 | SponEv |  | 재정 2단계 | `src/game/club/finance/finance.ts (합침)` | B6 | T4 | - | Fin | SponEv · Fin 덮어씀 |
| 117 | `away.js` | 9 | Away |  | 선수 일정 · 휴가 | `src/game/people/away.ts` | B6 | T4 | R3 | Draft,Meet,Player,Roster,Scrim,Training | 6개 객체 덮어씀 |
| 118 | `trainui.js` | 9 |  | 1개 | 훈련 화면 개편 + 코치에게 맡기기, 다음 상대 확정 알림 | `src/screens/training/schedule.ts` | B6 | T5 | R3 |  |  |
| 119 | `practice.js` | 9 | Practice |  | 연습 챔피언 개편 + 개인 훈련 · 솔랭 순위 화면 개편 | `src/game/training/practice.ts` | B6 | T4 | R3 | Mastery,SoloQ,Training |  |
| 120 | `staffc.js` | 25 | CoachFind, StaffC | 1개 | 코칭스태프 계약 | `src/game/club/staff-contract.ts + src/screens/recruit/coaches.ts` | B6 | T4 | R3 | Player,Squad |  |
| 121 | `coachmkt.js` | 9 | CoachMkt |  | 코치 스토브리그 | `src/game/club/coach-market.ts` | B6 | T4 | - | Market |  |
| 122 | `asiangames.js` | 14 | AG |  | 아시안게임 | `src/game/competition/asian-games.ts` | B6 | T4 | - |  |  |
| 123 | `genmove.js` | 9 | ClAuto |  | 생성 선수 | `src/game/contract/gen-move.ts` | B6 | T4 | - | Contract,Squad,Transfer |  |
| 124 | `genpool.js` | 4 |  |  | 기록 없는 선수 | `src/game/people/gen-pool.ts` | B6 | T4 | - | Mastery |  |
| 125 | `prospect.js` | 7 | Prospect |  | 유망주 보호 바이아웃 | `src/game/contract/prospect.ts` | B6 | T4 | - | Contract,Market,Squad,Transfer |  |
| 126 | `negotiate3.js` | 41 |  |  | 계약 시스템 2단계 | `src/game/contract/negotiate/negotiate.ts (합침)` | B6 | T4 | R3 | Market,Neg,Persona,Player,Trade | 41KB · 5개 객체 덮어씀 |
| 127 | `contracts-ui.js` | 15 | CView |  | 계약 현황 | `src/screens/roster/contracts.ts` | B6 | T5 | R3 | Neg |  |
| 128 | `surplus.js` | 7 | Surplus |  | AI 구단의 잉여 선수 정리 | `src/game/contract/surplus.ts` | B6 | T4 | - |  |  |
| 129 | `stove.js` | 8 | Stove |  | 2027 스토브리그 공식 흐름 | `src/game/contract/stove.ts` | B6 | T4 | - | Market |  |
| 130 | `fame2.js` | 14 | FameDyn |  | 명성 변화 | `src/game/people/fame.ts (합침)` | B6 | T4 | - | Awards,Board |  |
| 131 | `finance3.js` | 11 | F3 |  | 재정 3단계 | `src/game/club/finance/finance.ts (합침)` | B6 | T4 | - | Fin |  |
| 132 | `eventpage.js` | 16 | EventPage | 1개 | 대회 페이지 | `src/screens/match/event-page.ts` | B6 | T5 | R1 |  | 읽기 화면 |
| 133 | `pstats.js` | 6 | PStats | 1개 | 선수 기록 | `src/game/stats/player-stats.ts + src/screens/match/player-stats.ts` | B6 | T4 | R1 | Season |  |
| 134 | `champledger.js` | 8 | CLedger | 1개 | 챔피언 통계 | `src/game/stats/champ-ledger.ts + src/screens/match/champ-stats.ts` | B6 | T4 | R1 | Season |  |
| 135 | `newsgen.js` | 10 | NewsGen |  | 뉴스 다양화 | `src/game/world/news-gen.ts` | B6 | T4 | - | Season | newsgen2와 합칠 대상 |
| 136 | `newsgen2.js` | 12 | Recap |  | 뉴스 | `src/game/world/news-gen.ts (합침)` | B6 | T4 | - | NewsGen |  |
| 137 | `meta2.js` | 16 | Meta2 |  | 메타 | `src/engine/meta/meta.ts` | B6 | T6 | - | Draft,Season | Draft · Season 덮어씀 (엔진 입력) |
| 138 | `metaview.js` | 10 | MetaView | 1개 | 메타 화면 | `src/screens/match/meta.ts` | B6 | T5 | R1 | Meta2 |  |
| 139 | `packs.js` | 66 | PackFX, Packs | 1개 | 판타지 모드 미리보기 | `src/modes/fantasy/packs/packs.ts + pack-fx.ts + src/screens/fantasy/shop.ts` | B7 | T3 | R2 |  | 66KB · 확률 · 연출 · 상점 화면 분리. 확률은 서버와 같아야 함 |
| 140 | `fantasy.js` | 118 | Fantasy, FzEvent | 9개 | 판타지 모드 | `src/modes/fantasy/fantasy.ts + events.ts(FzEvent) + src/screens/fantasy/*.ts` | B7 | T3 | R2 | Cond,Contract,Engine,Inbox,Nav,Packs,Player,Rel,Scrim,Squad | 118KB · 화면 7개 · 10개 객체 덮어씀 → 가장 큰 정리 대상 |
| 141 | `fzai.js` | 6 | FzAI |  | 판타지 | `src/modes/fantasy/fz-ai.ts` | B7 | T3 | - | Draft,Fantasy |  |
| 142 | `online.js` | 16 | Online | 1개 | 판타지 온라인 대련 | `src/modes/fantasy/online/online.ts + src/screens/fantasy/online.ts` | B7 | T3 | R4 |  | worker.js 대련 방과 연결 |
| 143 | `online-match.js` | 39 |  |  | 온라인 대련 경기 | `src/modes/fantasy/online/online-match.ts` | B7 | T3 | R4 | Cond,Draft,Live,Mastery,Online,Patch,Player,Register,Sim,Traits | 같은 시드 = 같은 경기 (결과 지문 유지) |
| 144 | `ranking.js` | 22 | Ranking | 2개 | 랭킹 | `src/services/ranking.ts + src/screens/misc/ranking.ts` | B8 | T3 | R1 | Online | submit_score RPC |
| 145 | `challenges.js` | 20 | Chal | 1개 | 커리어 업적 | `src/modes/career/challenges.ts` | B8 | T4 | R1 |  |  |
| 146 | `ap26vote.js` | 8 | Vote |  | AP26 | `src/services/ap26-vote.ts` | B8 | T3 | R1 |  |  |
| 147 | `presence.js` | 2 |  |  | 지금 접속자 수 | `src/services/presence.ts` | B8 | T1 | - |  | worker.js /api |
| 148 | `cloud.js` | 9 | Cloud |  | 온라인 계정 | `src/services/supabase.ts` | B8 | T3 | - |  | Supabase 클라이언트 (npm @supabase/supabase-js로) |
| 149 | `cloudsave.js` | 8 | CloudSave |  | 계정 세이브 | `src/services/cloud-save.ts` | B8 | T3 | - |  | R2 세이브 (worker.js) |
| 150 | `setui.js` | 5 | SetUI |  | 설정 화면 | `src/screens/settings/settings.ts` | B8 | T5 | R1 |  |  |
| 151 | `coupon.js` | 4 | Coupon |  | 쿠폰 | `src/modes/fantasy/coupon.ts` | B8 | T3 | R2 |  | 비밀 코드는 해시만 (규칙) |
| 152 | `playstats.js` | 7 | Play |  | 플레이 기록 | `src/services/play-stats.ts` | B8 | T3 | - |  |  |
| 153 | `faces.js` | 3 | Faces |  | 선수 · 감독 사진 직접 넣기 | `src/shared/ui/faces.ts` | B8 | T5 | R3 | Squad |  |
| 154 | `retired.js` | 7 | Retired | 1개 | 은퇴 선수 | `src/screens/recruit/retired.ts` | B8 | T5 | R3 | Player |  |
| 155 | `tutorial.js` | 23 | Tutorial |  | 차례대로 보기 | `src/app/tutorial.ts` | B8 | T5 | R1 |  |  |
| 156 | `wallet.js` | 4 | Wallet |  | 판타지 서버 지갑 | `src/modes/fantasy/server/wallet.ts` | B9 | T3 | - | Fantasy | 서버 지갑 (SQL: fz_wallet) |
| 157 | `fzsrv.js` | 9 | FzSrv |  | 판타지 재화 서버 전환 2단계 | `src/modes/fantasy/server/fz-srv.ts` | B9 | T3 | - | FzEvent,Packs,Wallet | FzEvent · Packs · Wallet 덮어씀 → TS 때 하나의 서버 계층으로 |
| 158 | `fzverify.js` | 6 | FzVer |  | 판타지 서버 검증 | `src/modes/fantasy/server/fz-verify.ts` | B9 | T3 | - | FzSrv,Wallet | Wallet.flush · FzSrv.sync 덮어씀 |
| 159 | `fzdraw.js` | 6 | FzDraw |  | 판타지 서버 팩 뽑기 | `src/modes/fantasy/server/fz-draw.ts` | B9 | T3 | - | FzSrv,Wallet | FzSrv.sync · Wallet.reset 덮어씀 |
| 160 | `fzduel.js` | 1 |  |  | 판타지 온라인 대련 결과 서버 확인 | `src/modes/fantasy/server/fz-duel.ts` | B9 | T3 | - | Online | Online 덮어씀 |
| 161 | `guard.js` | 4 | Guard |  | 조작 방지 | `src/app/guard.ts` | B9 | T3 | - | Fantasy,Ranking,SaveSystem | 조작 차단: 스택에 /js/ 경로가 있는지로 게임 코드 판별 → 빌드 후 경로가 바뀌므로 반드시 고쳐야 함 |
| 162 | `keepsave.js` | 2 |  |  | 중요한 순간마다 이어하기 사본 저장 | `src/core/save/keep-save.ts` | B9 | T2 | - | Live | Live 덮어씀 |
| 163 | `app.js` | 1 | App |  | data-nav="화면id" 버튼은 해당 화면으로 이동 | `src/app/app.ts` | B9 | T5 | R6 |  | App 시작점. 거의 마지막에 실행돼야 함 |
| 164 | `music.js` | 21 | Music |  | 브라우저는 사용자가 화면을 한 번 누르기 전에는 소리를 못 낸다 | `src/app/music.ts` | B9 | T5 | R1 | App | SoundCloud iframe |
| 165 | `actlog.js` | 6 | Act |  | 관리자 메뉴용 기록 보내기 | `src/services/act-log.ts` | B9 | T3 | - | Packs,Play,Scrim,Season | 4개 객체 덮어씀 (기록 보내기) |


## 11. 완료 확인 (단계마다)

- [ ] 엔진 30판 결과 지문이 전환 전과 같다
- [ ] 커리어 한 시즌 자동 진행 결과가 같다
- [ ] 판타지 흐름(창단 → 팩 → 판매 → 강화 → 경기 보상)이 로컬 DB에서 같다
- [ ] 주요 화면 스크린샷이 같다 (PC · 휴대폰)
- [ ] 휴대폰 크기 페이지 오류 0 · 겹침 검사 통과
- [ ] 기존 세이브(커리어 · 판타지 · 클라우드)가 그대로 열린다
- [ ] 숨김 경로 · `/play/` 두 주소 모두 열린다
- [ ] 이 표의 해당 줄 '새 위치'를 실제 위치로 확인 · 바뀐 점은 메모에 적는다
