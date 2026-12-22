# 3.0.0 구조 개편 계획 (엔진 개편 + 과거 모드)

정한 날: 2026-12-20 · 시작: 2026-12-21 · 기준 브랜치: 베타 `claude/fervent-planck-qsjvs4` → `beta` (2026-12-22 이름 변경)

## 원칙: 동작은 그대로, 구조는 새로 짓기
- **새로 짓는 것**: 덮어쓰기 사슬(원본 위에 `Object.assign` · 함수 감싸기) 없애기 — 기능마다 최종 코드는 한 곳 · 패치 · 아이템 · 연도별 규칙은 데이터로 · TypeScript 타입 · 버전 붙은 세이브 변환 · "경기 끝 · 하루 지남" 같은 사건 구독으로 기능 연결 · 캐시 번호(`?v=`)는 Vite가 자동으로
- **그대로 두는 것**: 같은 입력 · 같은 시드면 옛 엔진과 같은 결과 (밴픽 · 승패 · 시간 · 선수별 기록까지)
- **옮기다 찾은 버그**는 그 자리에서 고치지 않고 아래 [알려진 차이](#알려진-차이)에 적는다. 결과가 정답지와 다 맞은 뒤 한 번에 고친다
- 엔진은 화면 없는 순수 TS 모듈 — 브라우저와 서버(워커 · Supabase 함수)가 같은 엔진을 돌려 판타지 대련 · 보상을 다시 계산해 검증할 수 있게

## 브랜치 (2026-12-22부터)
- 원본 `next/` · `tools/` · 빌드 결과가 모두 베타 `beta`에 있다. 고치고 `node tools/next-build.js` → 원본과 결과를 같은 커밋에
- 아래 글에 나오는 '작업 브랜치'(`claude/upbeat-bohr-8x9nsw`) · 레거시 브랜치(`claude/optimistic-gates-zmhwz4`)는 베타에 합쳤다. 결과를 따로 복사하던 옛 배포 방법은 쓰지 않는다

## 폴더
| 곳 | 무엇 |
|---|---|
| `next/` | 새 구조 (Vite + TS). `npm install` 뒤 `npm test` · `npm run build` (Vite로 묶어 저장소 맨 위에 `next-build/game.js` · `next.html`을 만든다. 원본과 같은 커밋에 올린다) · `npm run dev` (고칠 때마다 다시 만들기 — 화면은 `python3 tools/serve.py 5527`로 `/next.html`) |
| `npm run check` (next 폴더) | 타입 검사 + 린트. 새 `any`가 늘면 실패한다 (`npm run build`도 먼저 이것을 돌린다). 남은 `any` 개수는 `next/eslint-suppressions.json`, 줄였으면 `npm run lint:prune` |
| `next/src/core` | 공용 바탕 (시드 무작위 등) |
| `next/src/types/game.ts` | 게임 자료의 타입: 선수 · 팀 · 커리어 상태(`App.state`) · 저장 파일. 상태에 칸을 더하면 여기도 적는다 |
| `next/src/ui/pages` | 화면 계산 · 진행: 밴픽 · 전술 · 중계 · 라커룸 · 훈련 · 투표 등 기능마다 한 파일. `index.ts`가 옛 순서(installN)로 묶는다 |
| `next/src/game/fantasy` | 판타지: 카드팩 · 구단 · 이벤트 · 온라인 대련 · 랭킹 · 지갑 · 서버 확인 등 기능마다 한 파일. 묶는 방법은 위와 같다 |
| `next/src/ui/react/screens` | React 화면. 게임 메뉴와 같은 폴더로 나눈다: portal · roster · training · recruit · club · match · career · fantasy · settings. 여러 메뉴에서 뜨는 작은 팝업은 `Popups.tsx` |
| `next/src/engine` | 경기 엔진 (옮기는 중) |
| `next/test` | 옛 코드와 같은 값을 내는지 비교하는 시험 — 옛 함수는 `js/`에서 그대로 읽어 와 비교 |
| `tools/golden/record.js` | 옛 엔진 정답지 기록: `node tools/golden/record.js 200` → `tools/golden/v3-golden.json` |
| `tools/golden/node-engine.js` | 옛 엔진 파일을 고치지 않고 Node에서 돌리는 틀. 경기 입력(MatchInput)만 받아 같은 결과를 낸다 |
| `tools/golden/check-node.js` | Node 엔진 결과 = 정답지인지 확인: `node tools/golden/check-node.js [판 수]` |
| `npm run golden` (next 폴더) | 새 엔진만(`createEngine`)으로 정답지 200판 비교. `npm run golden:parts`는 옮긴 모듈을 옛 엔진에 하나씩 끼워 비교 |
| `tools/golden/record-career.js` | 커리어 진행 정답지 기록 · 비교 (`--check` · `--next`) |
| `tools/golden/check-draft.js` | 밴픽 AI 결과 = 정답지인지 브라우저에서 확인 (`--next`: 새 모듈로) |
| `next/src/engine/input.ts` | 경기 입력 형식 (팀 · 감독 · 작전 · 밴픽 · 선수 능력치/특성/숙련도/컨디션 · 패치) |

## 정답지 (golden)
- 옛 엔진(v3)으로 LCK 팀 대진 200판을 고정 시드로 돌린 결과: 밴픽 · 승패 · 시간 · 진영별 킬/드래곤/바론/전령/포탑/골드 · 선수별 K/D/A · CS · 피해 · 골드
- 재현 조건 (확인함: 같은 코드로 두 번 기록하면 해시가 같다)
  - 밴픽 번호 `S.id`를 `gm<번호>:1`로 고정 (평소엔 현재 시각이 섞인다)
  - 새 커리어를 만들 때 `Math.random` · `Date.now`를 고정 (선수 컨디션 · 커리어 시드가 여기서 나온다)
  - 기록할 때 입력도 같이 저장하고, 엔진이 실제로 만든 값(시너지 · 조합 · 선수 OVR 등)과 맞는지 검사한다
- 정답지에는 MVP(선수 번호)도 들어 있다
- **브라우저와 Node가 같은 결과를 내야 한다** (서버 판정 · 온라인 대전의 조건). 그래서 엔진에는 이 규칙을 지킨다
  - `Math.pow/exp/log/sin/cos/tan/atan2/hypot`, `**` 대신 `DMath.*` (`js/dmath.js`: 사칙연산 · sqrt만 쓰는 식이라 어디서든 같은 값). 브라우저마다 마지막 자리가 3~10% 다르게 나오던 것
  - 무작위 섞기는 `Sim.shuffle(배열, r)`. `sort(() => r() - .5)`나 비교 함수 안에서 무작위를 뽑는 것 금지 (정렬 방식에 따라 결과 · 무작위 소모 횟수가 달라짐)
  - 경기는 65분(`Sim.MAX_T`)에 골드 앞선 쪽 승리로 끝낸다. 전엔 4000초를 넘겨도 안 끝나는 경기가 있어 시즌 결과 처리가 멈출 수 있었다
- 결과: 200판 모두 브라우저(Chromium) = Node
- 베타에서 엔진을 고치면(2.0.x 수정) 정답지를 다시 기록한다. 파일의 `src`가 기록한 커밋

## 순서
1. **틀** ✅ Vite + TS · 시험(vitest) · 정답지 기록 도구 · 첫 모듈(시드 무작위 `core/rng.ts` = 옛 `Sim.rng` · `G.rand`)
2. **엔진 입력 정리** ✅: 경기 하나에 들어가는 것을 한 덩어리로 — 밴픽 결과 · 선수(능력치 · 컨디션 반영 OVR · 숙련도 · 특성) · 패치 · 작전 · 시드. 옛 `Sim.create`가 전역(`App.state` · `Player` · `Cond` · `Patch` · `Mastery`)에서 읽던 것을 입력으로 받게. 정답지에 입력도 함께 기록
3. **맵 · 시야** ✅: `next/src/engine/map.ts`(옛 `Rift`) · `vision.ts`(옛 `Vision`) · `core/dmath.ts`. 옛 엔진에 끼워 돌려도 정답지 200판이 같다 (`npm run golden`)
   - 미니언(`waves.js`)은 옛 `Sim`에 붙어 있고 `engine2.js`가 덮어써서 4단계에서 같이 옮긴다
4. **경기 흐름** ✅ (2차 정리까지, 2026-12-21): `next/src/engine/flow/` — `core.ts`(옛 matchsim.js Sim, 구역별 `core/` 11개 파일) · `waves.ts` · `objcall.ts` · `commentary.ts`(commentary2+3) · `sim2.ts`(engine2.js Sim2)
   - 1차: 여러 파일이 겹겹이 덮던 `Sim` 함수를 v3에서 실제로 불리는 순서대로 한 곳에. 덮어쓰기 지도: `node tools/golden/overrides.js` → `tools/golden/overrides.md`
   - 2차 정리 (모두 결과 그대로 — 마지막에 정답지 100판 같음 · 커리어 400일 · 판타지 · 서버 다시 돌리기 · 화면 비교):
     - 안 쓰는 함수 18개 · 꺼진 라인전 갈래 제거 (sim2.ts 106KB → 80KB). 찾는 법: `tools/port/instrument.cjs`로 함수 맨 앞에 표시를 넣고 정답지 200판 → 한 번도 안 불린 것 (kit3가 잡아 두고 부르는 것도 잡힌다 — 엔진을 만든 뒤 감싸서 세면 놓친다). 지우기: `tools/port/drop-methods.cjs`
       - 일부러 남긴 것: `Sim2.ready` · `cast` · `chanTick`(combat3가 `Sim2.x.call`로 이름을 불러 둠 — 5단계에서), `Sim.clock`(화면이 씀)
     - v1 · v2 갈래 제거: **모든 경기가 v3** (`Sim.create`가 늘 Sim2 · Sim3을 준비, 판단 엔진은 언제나 Sim3). `g.v3 ?` · `this.cur3 ?` · `g.v2 ?`의 다른 쪽, `EXE_S` · `CONTACT_GO` · `REGEN` · `LANE2` · `useUltBase` 제거. `Sim.cur3`는 champstats가 읽어서 true로 둔다
       - 관리자 설정의 '경기 엔진 v2' 단추는 새 구조에서 효과가 없다 (화면은 그대로 둠 — 화면을 고칠 때 뺀다)
     - 겹 합치기: 기본 판 21개(`createBase` · `stepBase` · `decideBase` · `refreshBase` · `targetBase` · `fightAtBase` · `objHitBase`, objcall이 감싸던 5개, 중계가 감싸던 7개, 미니언 `prioBase` · `prioAdj`)를 부르는 함수 안에 넣었다 (`tools/port/inline-base.cjs`: `this.xBase(…)` → 같은 본문의 화살표 함수 — this · return 그대로). 남은 기본 판: `atBase`(kits-kl이 부름 → 5단계)
       - 중계 이름 둘은 남는다: `line2`(옛 commentary2 + 엔진 기본, 꾸밈 없이 바로) · `line`(옛 commentary3, 묶음 말하기) — 부르는 곳이 골라 쓴다
     - core.ts를 구역별 파일로 (`tools/port/split-part.cjs`): setup · comment · xp · shop · structures · objectives · jungle · position · recall · step · v3. corePart가 같은 순서로 펼쳐 합친다
     - 타입 검사 켬 (`@ts-nocheck` 없음, strict 그대로): `engine/types.ts`의 `Game`(경기 상태) · `MatchPlayer`(선수) · `Fight`(교전) · `Dict`, `part()`(파트 객체의 this). 나머지 인자는 아직 `any`, 배열 · 진영 읽기는 `!`로 표시 (`tools/port/type-params.cjs` · `fix-undef.cjs` · `fix-types.cjs`) — 다음 정리에서 좁힌다. 전역 `G`는 `engine/globals.d.ts`
   - 남은 것: `Sim.useUlt`(kit3.js가 덮음) → 5단계 · 인자 타입 좁히기(any → 실제 타입) · 중계 난수 분리 · DMath(결과가 바뀌는 정리 — 정답지 다시 기록과 같이)
5. **전투 v3 · 엔진 조립** ✅ (2차 정리까지, 2026-12-21)
   - `next/src/engine/combat/`(combat3 · items3 · champs3 · kit3 · kits3 9개) · `base/`(champstats · lines · skills · kits · spells): 옛 파일을 그대로 옮긴 '설치 함수'. 엔진 조립이 먼저 만든 빈 객체를 옛 순서대로 채운다 (훅 · 챔피언 등록 순서 = 결과)
   - **`next/src/engine/index.ts`의 `createEngine(게임 객체)`**: 옛 엔진 파일을 하나도 읽지 않고 새 구조만으로 조립. 정답지 200판 같음 (`npm run golden`)
     - 게임 쪽(선수 · 코치 · 패치 · 일정 · 숙련도)은 받아서 쓴다 → 서버 · 시험에서는 대역을 넣어 같은 경기를 다시 돌릴 수 있다 (9단계 서버 판정의 바탕)
   - 2차 정리 (결과 그대로 — 아래 확인):
     - 정답지 400판 새로 기록 (`tools/golden/v3-golden-400.json`, 옛 엔진 · 고정 시드): 새 엔진 400판 모두 같음을 먼저 확인
     - 사용 조사 400판 (함수마다 표시) + 이름으로 부르는 곳 조사(next/src 전체 · next.html이 읽는 옛 js): 안 불리고 아무도 이름으로 부르지 않는 함수 42개 제거 — 대부분 v2 스킬 계통(base/kits.ts 31KB → 12KB · spells.ts 12.5KB → 4.8KB). 챔피언 · 아이템 명세(kits-*.ts · champs3 · items3의 챔피언별)는 그 챔피언이 나오면 쓰이므로 지우지 않음
       - 4단계에서 지운 Sim2.choose · value를 되살렸다: Kit3 명세가 없는 챔피언일 때의 예비 경로 (지금은 173명 모두 명세가 있어 안 쓰이지만 동작을 지키려고)
     - 겹 합치기: kit3가 W('이름', …)로 Sim3 함수 17개(init · kit · ready · choose · value · cast · oneHit · act · autoTarget · hitP · frac · slay · deal · pre · fightTick · pWin · laneTick)를 감싸던 것을 combat3.ts 메서드 한 벌로 (`tools/port/fold-wraps.cjs`: old.call → 원래 본문 · Sim2에서 물려받던 것은 Sim2.이름.call). Kit3 도우미(K · on · T · rEdge)는 combat3로 옮김
       - 엔진 조립(index.ts)에 남아 있던 연결 둘: Kits.tick → 부르는 곳(core/v3.ts)에서 Sim3.laneTick 직접 · Sim.useUlt → kit3.ts에서 한 번에 정의
       - 남긴 것: 챔피언 명세(kits-*.ts)가 그 챔피언이 처음 나올 때 감싸는 frac · deal · autoTarget (챔피언 고유 효과) · combat3의 Sim2.ready · cast 호출(물려받은 기본 동작을 부르는 것) · core의 atBase(kits-kl이 부름)
     - 타입 검사 켬: combat · base 18개 파일 @ts-nocheck 제거 · strict 오류 0 (g → Game, 나머지 인자 any, `tools/port/fix-optional.cjs`: 덜 넘겨 부르는 매개변수는 ?)
   - 남은 것: 인자 타입 좁히기 · 결과가 바뀌는 정리(DMath · 중계 난수)
   - `patch.js`의 `Sim.create` 감싸기는 `core.create`로 옮겼다 → 10단계에서 화면에 붙일 때 patch.js 쪽 감싸기를 뺀다
6. **밴픽 AI** ✅ (2차 정리까지, 2026-12-21): `draft.js`
   - 2차 정리 (결과 그대로 — 밴픽 100판 · 경기 100판 · 커리어 400일 · 판타지 · 서버 다시 돌리기 39경기 · 화면 60개 같음):
     - 사용 조사: 함수마다 표시 → 밴픽 정답지 200판 + 커리어 400일(경기 61) + 판타지 200일(34) + 화면. 안 불린 것 7개 중 화면이 부르는 PHASE · roleGuess · advice, 밴픽 자료가 없을 때 쓰는 suggestOld · value(예비 경로)는 남기고, meta가 통째로 바꿔 끼워 한 번도 안 쓰이던 옛 metaMap · metaNow(달력 무작위 흔들림)를 지웠다
     - 덮어쓰기 한 곳으로: 옛 meta2(game/meta.ts)가 바꾸던 share · metaNow · metaMap, 옛 away(game/away.ts)가 감싸던 lineup을 draft/ai.ts 안에. 밴픽 모듈이 Meta2 · Away를 전역 이름으로 읽는다 (ENV에 Away 추가)
     - 타입 검사 켬: draft/types.ts의 DraftState(밴픽 상태) · DraftPick, 나머지 인자는 아직 any
     - 남은 것: 화면 쪽 덮어쓰기(act · aiAct · initTactics · drive · render — 10단계) · 온라인 대련 쪽(team · coachR · matchDay · tacticsView — 9단계) · Math.exp/log/log1p/pow → DMath(결과가 바뀜)
   - `next/src/draft/`: `style.ts`(챔피언 · 조합 성향) · `ai.ts`(밴픽 규칙 · 추천 · AI 선택 · 포지션 배치 · 전술 고르기) · `index.ts`(`install`)
   - 화면 코드(setup · board · tacticsView …)는 옮기지 않았다. `install(Draft, Style)`이 옛 객체의 규칙 · AI 부분만 바꾼다
   - js/draft.js를 읽은 **바로 뒤에** 설치한다 → 뒤 파일들의 덮어쓰기(meta2: share · metaNow · metaMap / away: lineup / draftui: act · aiAct 연출 / tacticsui: initTactics / online-match: team · coachR)는 지금처럼 그 위에 얹힌다
   - 전역은 쓰는 순간에 읽는다 (`globalEnv`: 처음 쓸 때 찾아 값으로 바꿔 둠). draft.js보다 늦게 정의되는 Coach · Mastery도 되고, 서버 · 시험에선 값을 담은 객체를 넘긴다
   - 확인: `node tools/golden/check-draft.js 200 --next` (next 폴더에선 `npm run golden:draft`) — 정답지 200판의 밴 · 픽 · 포지션 · 팀 전술 · 지시 · 적합도가 같음. 일부러 값을 바꾸면 어긋나는 것도 확인 (127/200)
   - 남은 2차 작업: meta2 · away의 덮어쓰기를 한 벌로 (draftui · tacticsui · online-match는 화면이라 10단계) · 타입 · Math.exp/log/log1p/pow → DMath (DMath에 log1p 추가, 정답지 다시 기록)
7. **게임 계산** (진행 중): 시즌 · 계약 · 성장 · 이적 · 재정 (덮어쓰기 파일들을 기능별 모듈 하나로)
   - **커리어 정답지** `tools/golden/career-golden.json`: 고정 시드 새 커리어(T1)로 400일(2026-11 → 2027-12, 경기 61번 · LCK컵 드래프트 · 스토브리그까지). 10일마다 저장 상태(App.state 항목별 · 팀별 · FA)의 해시
     - 감독 몫은 정해진 규칙: 답해야 하는 메시지 = 첫 선택지 · 경기날 = 코치에게 맡기기 · LCK컵 드래프트 = AI 규칙 · 스크림 = 자동
     - 무작위(`Math.random`) · 시각(`Date`)을 처음부터 고정 → 같은 코드로 두 번 돌리면 해시가 같음 (확인함)
     - `node tools/golden/record-career.js 400 --check tools/golden/career-golden.json --next 이름,…` — 처음 어긋난 날짜 · 항목(예: `st.fin`)을 알려 준다
   - 끼우는 방법 (`tools/golden/career-next.js`): 새 모듈 묶음을 맨 앞에 읽고, 옛 파일 자리에는 `installN()`만 부른다. 매일 처리(`Engine.on`)는 등록 순서가 하루 처리 순서라 옛 파일 자리에서 등록한다
   - 전역은 `$.이름`으로 읽는다 (`next/src/core/env.ts`의 `lazyGlobals`, 옮길 때 `tools/port/globals.py`로 바꿈)
   - ✅ **재정** `next/src/game/finance.ts`: finance · finance2 · finance3 세 파일을 한 모듈로. `annual` · `yearEnd` · `mkDeal` · `budgetMul`을 파일마다 감싸던 겹을 한 벌로 폈다. 400일 같음 · 일부러 값을 바꾸면 2026-12-06 `st.fin`에서 어긋나는 것 확인
   - ✅ **계약** `next/src/game/contract.ts`: contract · contract2 · genmove · prospect 네 파일을 한 모듈로. `Contract.sign`(3겹) · `release`(2겹) · `of` · `clauseText`를 한 벌로. 네 파일이 함께 감싸던 다른 객체(Squad.apply · Market.free/write · Trade.swap · Transfer.*)는 그 객체를 옮길 때 편다. 400일 같음 · 값을 바꾸면 2026-11-26 `st.protAI`에서 어긋남
   - ✅ **시장** `next/src/game/market.ts`: market · stove · coachmkt를 한 모듈로. `Market.expire`(옛 coachmkt) · `shop`(옛 stove) · `free` · `write`(옛 contract2) · `poach`(옛 prospect)를 한 벌로. 400일 같음 · 값을 바꾸면 2026-11-26에 어긋남
     - 옮기는 중 표시 `next/src/game/flags.ts`: 앞서 옮긴 모듈(계약)이 감싸던 Market 함수는 시장 모듈이 들어오면 시장 쪽에서 맡는다 (다 옮기면 지운다)
   - ✅ **시즌 · 대회** `next/src/game/season.ts`: season · swiss · kespa · lpl · register (덮어쓰기 없이 그대로 옮김). Season을 감싸는 쪽(awards · board · champledger · lockerui · meta2 · newsgen · pstats · actlog)은 그 파일을 옮길 때 편다. 400일 같음 · 값을 바꾸면 2027-01-15 `st.pst`에서 어긋남
   - ✅ **성장 · 컨디션 · 훈련** `next/src/game/growth.ts`: growth · condition · training · practice (그대로 옮김). 400일 같음 · 값을 바꾸면 2026-11-26 `st.growth`에서 어긋남
   - ✅ **이적 · 임대 · 잉여 · 계약 판단 · 선수 성향** `next/src/game/transfer.ts`: transfer · loan · surplus · deal · persona. `Transfer.complete`(옛 genmove) · `bidFor`(옛 prospect) · Persona의 재계약 입장 · 잔류 · 거절 · 매력(옛 deal.js가 바꿔 끼우던 것)을 한 벌로. 400일 같음 · 값을 바꾸면 2026-12-26 `st.market`에서 어긋남
   - ✅ **선수단** `next/src/game/squad.ts`: squad.js. `Squad.apply`를 감싸던 겹 중 안쪽 두 겹(옛 contract 계약 장부 · loan 임대 배치)을 한 벌로. 바깥 겹(life · staffc · genmove · prospect · fantasy · faces)은 감싸는 순서가 결과라 안쪽부터 차례로 편다. 400일 같음 · 값을 바꾸면 2027-01-25 팀 명단에서 어긋남
   - ✅ **선수 생활 · 은퇴 · 성과 보너스 · 상호 해지** `next/src/game/life.ts`: life · bonus · mutual. life의 Squad.apply 앞뒤 처리도 선수단 쪽으로 펴서 이제 안쪽 세 겹이 한 벌. 400일 같음 (선수단 모듈이 있을 때 · 없을 때 둘 다) · 값을 바꾸면 2027-11-21에 어긋남
   - ✅ **코칭스태프 계약 · 코치 찾기** `next/src/game/staff.ts`: staffc. Squad.apply 뒤 처리도 선수단 쪽으로 (이제 안쪽 네 겹이 한 벌, 남은 바깥 겹: genmove · prospect · fantasy · faces). 400일 같음 · 값을 바꾸면 2026-11-26 `st.sx`에서 어긋남
   - ✅ **구단 · 이사회 · 회의실 · 명성 · 코치 능력치** `next/src/game/club.ts`: coaches · club · board · boardmeet · fame2. 한 벌로 편 것: Club.budget(회의실 연봉 예산) · Board.meet(회의실) · Board.fire(감독 교체 명성) · Trade.swap(트레이드 선수 마음 정리, 옛 contract2) — 다른 모듈 쪽: Transfer.complete의 영입 예산(transfer.ts) · Season.today의 무직(season.ts). 400일 같음 · 예산 식을 바꾸면 2026-11-26 `st.market` 등에서 어긋남
     - 정답지가 못 보는 부분: 400일 동안 해임 · 무직 · 트레이드가 일어나지 않아 Board.fire · Season.today(무직) · Trade.swap 갈래는 같은 값 시험으로 확인되지 않았다 (코드를 옛 순서대로 옮긴 것만 확인)
   - ✅ **선수 일정 · 휴가** `next/src/game/away.ts`: away. Training.daily 감싸기는 성장 모듈의 Training.daily에서 한 벌. 400일 같음 · 훈련 날 처리를 바꾸면 2026-11-26 `st.cond`에서 어긋남
   - ✅ **시상 · 선수 기록 · 챔피언 통계** `next/src/game/records.ts`: awards · pstats · champledger. Season.rate(세트마다 기록 세 겹) · Season.champions(우승 뒤 시상)는 시즌 모듈에서 한 벌. 400일 같음 (기록 모듈만 켜도 같음) · 평점 식을 바꾸면 2027-01-15 `st.aw`에서 어긋남
     - 정답지가 못 보는 부분: 400일 동안 모든 세트에 선수 기록(stats)이 있어 '기록 없는 세트' 평점 갈래는 확인되지 않았다
   - ✅ **뉴스 기사** `next/src/game/news.ts`: newsgen · newsgen2. NewsGen.weekly(메타 기사) · after(순위 기준 이변 · 리뷰)를 한 벌로. 400일 같음 · 연승 기사 조건을 바꾸면 2027-01-25 `st.ng`에서 어긋남
   - ✅ **패치 · 메타 변화** `next/src/game/meta.ts`: patch · meta2. Patch의 CStats.load · Sim.create, meta2의 Draft.share · metaNow · metaMap, Season.recordSeries의 메타 기록은 그대로 감싼다. 400일 같음 · 합의 메타 속도를 바꾸면 2026-12-16 `st.meta2`, 패치 예고 날을 바꾸면 2026-12-06 `st.inbox`에서 어긋남
   - ✅ **챔피언 숙련도 · 솔랭** `next/src/game/mastery.ts`: mastery-model · mastery · soloq (practice · genpool · online-match의 감싸기는 그대로). 400일 같음 · 숙련도 식을 바꾸면 2026-11-26 `st.mx`에서 어긋남
   - ✅ **평판 · 라이벌리 · 선수 관계 화면** `next/src/game/fame.ts`: fame · rivalry · relations. 400일 같음 · 별 기준을 바꾸면 2027-05-25 `teams.bilibili-gaming`에서 어긋남
   - ✅ **계약 협상** `next/src/game/neg.ts`: negotiate · negotiate2 · negotiate3 (1차: Neg 안 덮어쓰기는 옛 순서대로 감싼 채). 다른 모듈로 편 것: Persona.refuses(비전 제시) → transfer.ts · Market.util(비전 매력) → market.ts · Trade.propose(잦은 문의 거절) → club.ts. 400일 같음 (협상 모듈만 켜도 같음) · 에이전트 성격 비율을 바꾸면 2026-11-26 `st.market`에서 어긋남
     - 정답지가 못 보는 부분: 협상 화면 · 비전 제시 · 사전 계약 · 관심 문의는 감독이 직접 하는 일이라 자동 진행에서 거의 일어나지 않는다
   - ✅ **스크림 · 컵 드래프트 · 인터뷰 · 관계 · 커뮤니티 · 면담 · 아시안게임** `next/src/game/people.ts`: scrim · cupdraft · interviews · community · meet · asiangames. 한 벌로 편 것: Scrim.days/today/go · Meet.topics/react(옛 away.js의 선수단 일정 · 휴가 처리, away 모듈과 함께일 때). community의 World.apply 감싸기는 하루 진행 모듈을 옮길 때 편다. 400일 같음 (이 모듈만 켜도 같음) · 관계 시작값을 바꾸면 2026-11-26 `st.relp`에서 어긋남
     - 정답지가 못 보는 부분: 스크림 잡기 · 선수단 일정 날 스크림 취소 · 면담의 '며칠 쉬고 오라고 한다'는 감독이 직접 하는 일이라, 일부러 꺼 봐도 400일이 같았다
   - ✅ **영입 · 은퇴 선수 · 선수 경력 · 생성 선수 챔피언 폭 · 업적** `next/src/game/recruit.ts`: recruit · ppcareer · genpool · challenges · retired. 한 벌로 편 것: ppcareer의 Awards.give(수상 기록에 소속팀) → records.ts (fame2 겹은 바깥이라 club 쪽 감싸기 그대로). 400일 같음 (이 모듈만 켜도 같음) · 소속팀 기록을 바꾸면 2027-03-06 `st.aw`, 챔피언 폭 비중을 바꾸면 2026-11-26 `st.mx`에서 어긋남
   - 옮기는 도구: `tools/port/module.py 설정.json`(덮어쓰기를 펴지 않는 묶음) · `tools/port/globals.cjs`(전역 → `$.이름`, TypeScript 파서로 범위를 봐서 지역 변수와 이름이 같은 전역도 구분)
   - ✅ **바탕 객체** `next/src/game/core.ts`: attributes · identity · manager · schedule · roster · champions · traits · fixtures · career · player · match(Results · Match) · stats · champstats. 1차는 그대로 (뒤 파일 · 옮긴 모듈이 이 객체들을 감싸는 것은 그쪽 install에 남아 있다 — 2차에서 겹을 펼 때 정리). 400일 같음 (이 모듈만 켜도, 전부 켜도 같음) · 숨은 능력치 범위를 바꾸면 2026-11-26 선수단 전체에서 어긋남
   - ✅ **시계 · 밴픽 AI · 뉴스 · 하루 진행 · 대회 결과 · 라커룸** `next/src/game/world.ts`: clock · draft(진행 · 화면 부분만 — 밴픽 규칙 · AI · 성향 49+6개는 지웠고 draft.js 자리에서 6단계 모듈 `next/src/draft`의 install을 부른다) · news · engine(Inbox · World · Engine · Proc · Events · KEEP_ACTS) · results · locker. 그 밖은 1차 그대로. 400일 같음 (이 모듈만 켜도, 전부 켜도 같음) · 메시지 번호 규칙을 바꾸면 2026-11-26 `st.inbox`, 6단계 밴픽 모듈의 포지션 적합 기준을 바꾸면 2027-01-25에서 어긋남
     - 정답지가 못 보는 부분: 답하지 않은 메시지의 7일 기한 · 감독 평판 기록 200개 자르기는 400일 자동 진행에서 걸리지 않아, 일부러 바꿔 봐도 같았다
   - ✅ **자료 · 커리어 시작 · 포털 · 날짜 표기 · 아이콘** `next/src/game/base.ts`: stubs(Data · Game · GameStubs) · portal(Portal · Fmt · Icons). 1차는 그대로. 400일 같음 (이 모듈만 켜도, 전부 켜도 같음) · 나이 계산을 바꾸면 2026-11-26 거의 모든 항목에서 어긋남
   - 게임 계산 쪽 옛 파일은 여기까지 다 옮겼다. 남은 옛 파일은 경기 엔진(5단계 모듈이 있고, 화면에 붙이는 것은 10단계) · 세이브(save · backup → 8단계) · 판타지 · 온라인 · 랭킹 · 지갑(fantasy · packs · fz* · online* · ranking · wallet · guard → 9단계) · 화면 · 바탕(ui · nav · router · updates · live · draftui · lockerui · tutorial 등 → 10단계)
   - ✅ Squad.apply 바깥 겹 (2026-12-21): 옛 genmove(생성 선수 소속 앞뒤 · 2군 자동 충원) · prospect(유망주 보호 되살리기) · fantasy(강화 얹기) 감싸기를 `squad.ts`의 `Squad.apply` 한 곳에서 차례대로 부른다. 사이에 감싸던 파일(life · staffc · contract)이 하나라도 옛 파일이면 옛 방식대로 감싼다(`flatSquad()`, 순서가 뒤집히지 않게). 400일 같음 (관리자 빌드 · squad만 · contract+squad+fantasy · +life+staff) · 생성 선수 소속 뒤 처리를 빼면 2026-11-26에서 어긋남. faces는 화면 파일이라 10단계에서
     - 옮기며 찾은 것: 2군 화면 '자동 충원' 버튼의 onclick 글자 안 `Router`가 옮기는 도구에서 `$.Router`로 바뀌어 눌러도 꺼지지/켜지지 않았다(관리자 빌드만) → 원래대로. 다른 문자열에는 같은 경우 없음 (TypeScript 파서로 전체 확인)
   - ✅ Season.recordSeries 사슬 → 10단계에서 폈다
8. **세이브**: 버전 + 변환 단계 · 계정에 묶기 (비로그인은 이 기기 전용)
   - ✅ (지금 게임에 먼저, 2026-12-21) 계정에 묶기: 다른 계정 · 로그아웃 상태에서는 그 계정에 묶인 저장이 목록에 안 보이고 불러올 수도 없다. 판타지 칸은 계정이 바뀌면 그 계정 것과 바꿔 끼운다(다른 계정 것은 `lm27.save.x.fz.<계정>`에 보관). 게임 중에 계정이 바뀌면 저장하고 처음 화면으로. 백업 코드에서 로그인 정보(`lm27.cloud…`) · 다른 계정 저장을 뺐다 (`js/save.js` · `cloudsave.js` · `backup.js` · `cloud.js`)
   - ✅ 새 구조로 옮김 (2026-12-21) `next/src/game/save.ts`: save · backup · cloudsave · keepsave (그대로 옮김). 400일 같음 · 날짜 계산(Store.addDays)을 바꾸면 2026-11-26에 어긋남
  - ✅ 세이브 버전 + 변환 `next/src/save/migrate.ts`: 저장의 `version`을 불러올 때(load · 새로고침 대비 사본) 지금 번호까지 차례로 올린다. 형식을 바꿀 때는 번호를 올리고 변환 한 단계를 더한다. 번호가 없는 예전 저장은 0으로 본다. 지금 게임보다 새 번호의 저장은 불러오지 않는다 (안내 문구) — 관리자 빌드에서 만든 새 형식 저장을 옛 구조(`?old`)나 라이브가 읽어 망가뜨리지 않게. 시험 6개(`next/test/migrate.test.ts`) · 관리자 빌드에서 저장 → 새 번호 거절 → 번호 없는 저장 불러오기 → 백업 왕복 → 새로고침 이어하기 확인
    - 지금 번호는 1 (형식은 그대로). 옛 구조(js/save.js)에는 새 번호 거절이 없다 → 형식을 처음 바꿀 때 베타 js/save.js에도 거절을 먼저 넣는다
  - ✅ 로그인 중에는 계정 서버본이 원본 (2026-12-22): 서버(`worker.js` cloudSave)가 저장마다 번호를 주고, 기기는 마지막으로 맞춘 번호(`lm27.cloudRev`) 위에만 올린다. 양쪽 다 더 진행했으면 묻는다. 비로그인은 이 기기에만 (`js/cloudsave.js` · `next/src/game/save.ts`)
    - 라이브 `worker.js`(main)가 아직 옛것이면 예전처럼 저장 시각으로 맞춘다 → **3.0.0을 낼 때 worker.js도 main에 함께 올려야 켜진다** (베타 화면도 라이브 서버를 쓴다). 예전 게임은 번호를 안 보내므로 새 worker.js에서도 그대로 된다
    - 시험: `tools/golden/check-cloudsave.js` (진짜 worker.js를 miniflare로 · 두 기기)
9. **판타지 서버 판정**: 베타 2.0.4의 서버 지갑(`js/wallet.js`) · 조작 감지(`js/guard.js`)를 이어받아, 경기 보상은 서버가 같은 엔진으로 다시 돌려 확인
   - 2026-12-21: 팀원 SQL(`supabase/migrations/` ~ `20261225000000_fz_watch.sql`)이 Supabase에 적용됨 — 서버 지갑 · 카드 기록 · 서버 팩 뽑기 · 경기/대회/스크림 보상 확인 · 서버 강화 · 미션 진행 · 대련 결과 맞추기 · 감시 기록이 이미 서버에 있다. 9단계는 이걸 출발점으로 (남은 것: 경기 승패를 서버가 엔진으로 다시 돌려 확인)
   - ✅ 1차 옮김 (2026-12-21) `next/src/game/fantasy/` (처음에는 한 파일이었고 2026-12-22에 기능별로 나눔): packs · fantasy · fzai · online · online-match · ranking · wallet · fzsrv · fzverify · fzdraw · fzduel · guard (그대로, 감싸기도 옛 순서대로)
     - 판타지 정답지 `tools/golden/record-fantasy.js`(`fantasy-golden.json`): 고정 시드 · 고정 스타터(OVR 88+)로 판타지 200일 (34경기 · 19승 15패 · 코인 249,000). 10일마다 상태 해시 전부 · 코인 · 승패. 끝에 조작 감지 확인(게임 밖에서 코인을 바꾸면 값 그대로 + tamper_coins). 새 구조 21개 시점 모두 같음 · 패배 보상을 2000→2001로 바꾸면 어긋남
     - 커리어 400일도 같음 (판타지 파일이 커리어 함수를 감싸는 부분 포함) · 판타지 화면 10개(카드 · 컬렉션 · 상점 · 랭킹 · 일일 · 교환 · 쿠폰 · 이벤트 · 구단 역사 등) 휴대폰 크기에서 옛 구조와 같은 내용 · 오류 없음
     - 옮기며 고친 것(동작 유지에 필요): 조작 감지 `Guard.fromGame`은 호출 스택에 `/js/*.js`가 있으면 게임 코드로 봤다 → 새 구조는 게임 코드가 `next-build/game.js`라 그 주소도 받고, 자기 자리(fromGame · set)는 파일 이름 대신 자리 순서로 뺀다. 안 고치면 정상 보상까지 조작으로 잡히고, 콘솔 조작은 통과한다
     - 확인 못 한 것: 온라인 대전 · 대련(웹소켓 서버) · 서버 지갑 · 서버 팩 뽑기 · 창단(fz_found)은 이 환경에서 서버에 닿지 않아 실제 호출을 못 봤다 (코드는 그대로 옮김)
   - ✅ 서버 다시 돌리기 준비 (2026-12-21)
     - 브라우저: `next/src/game/replay.ts`가 경기를 만들 때마다 입력(`MatchInput` — 선수 · 픽 · 밴 · 전술 · 패치 · 시리즈 점수 · 중계 분위기)을 남긴다 (`Replay.of(g)`)
     - 서버용 묶음: `node tools/server/build-replay.js` → `next-build/replay.mjs` (eval 없는 ESM 하나 · 고정 데이터 포함 · `createReplay()` → `run(input)`)
     - 확인: `node tools/golden/check-replay.js 120` — 관리자 빌드에서 판타지 120일(39경기)을 하고 남긴 입력을 replay.mjs로 다시 돌려 승패 · 시간 · 킬 · 타워 · 골드 · MVP 비교 → 39/39 같음. 단판 정답지 200판도 replay.mjs로 200/200 (판당 약 1.1초)
     - 맞추며 찾은 것: 시리즈 점수 · 대회 종류와, 경기 시작 중계의 순위 줄(분위기 값)이 중계 난수를 바꿔 결과가 달라진다 → 입력에 시리즈 · 분위기를 넣고, 엔진 `create`가 `S.tone0`이 있으면 그 값을 쓴다 (브라우저에는 없어 동작 그대로 — 정답지 3종 같음)
   - 남은 것 (사용자 결정 필요): Supabase 엣지 함수로 replay.mjs를 올리고, `fz_match_reward`가 '이김'을 믿는 대신 엣지 함수 결과를 쓰게 SQL 변경. 판당 1초 남짓이라 엣지 CPU 한도(약 2초) 안쪽이지만 여유가 적다
10. **화면**: 기존 화면을 새 모듈에 연결. 새로 만드는 화면(과거 모드 선택 · 시즌 카드)부터 React
   - ✅ 1차 옮김 (2026-12-21) `next/src/ui/`: 화면 파일 34개를 `tools/port/screens.py`로 옮김 — shell(라우터 · 메뉴 · 앱 시작 · 음악 · 얼굴 · 기록 등 16개) · title(인트로 · 타이틀 · 프로필 · 팀 고르기 · 튜토리얼) · pages(밴픽 · 전술 · 중계 · 라커룸 · 훈련 · 계약 · 행사 · 메타 · 시상 포스터 · 투표 · 관리 기록) · updates
     - 방식: 파일 본문 전체를 `installN()` 안에 그대로 두고 맨 위 const를 돌려준다 → 옛 파일 자리에서 `const { A } = __GAME.x.installN()` (계산 시점 · 순서가 옛 파일과 같다). 맨 위 let · var · function, 전역 이름 대입, 선언 없는 대입은 도구가 멈추거나 알린다 (엄격 모드)
     - 확인: 화면 비교 `node tools/golden/check-screens.js` — 같은 시드 커리어에서 화면 60개를 옛/새 구조로 열어 그림(HTML)을 비교 → 60/60 같음 (300일 진행 뒤에도 같음, 다른 1개는 실제 시간을 세는 '많이 본 화면'이라 옛/옛도 다름) · 처음 화면(인트로 · 타이틀 · 프로필 · 팀) · 이사회 · 밴픽 · 중계 같음 · 커리어 400일 · 판타지 200일 정답지 같음 · 페이지 오류 없음
     - 옮기며 찾은 것: 도구가 `fetch`를 게임 전역으로 알아 `$.fetch`로 바꿔, 음악 폴더 목록을 못 읽고(조용히 실패) 곡 수가 달라져 그 뒤 난수가 모두 어긋났다 → 도구에서 `fetch`는 그대로 두게 고침 (브라우저 함수 중 겹치는 이름은 fetch 하나뿐인 것 확인)
     - 남은 옛 파일 (일부러 둠): beta.js(맨 앞 이동) · mock-data · lz-string · ui.js(`$` 이름이 모듈의 `$`와 겹침) · sha.js(비밀 코드 해시) · dmath.js(var) · brackets-data(자료) · kits3/hud.js(엔진 조립 뒤 자리) · presence.js(태그의 data-r을 읽음) · legacy.js(과거 모드 — 다른 작업이 베타에서 진행 중)
   - 옮긴 옛 파일이 베타에서 바뀌면: `node tools/next-build.js <베타 폴더>`가 '옮긴 뒤 바뀐 옛 파일'을 알려 준다 (`tools/port/sources.json` 해시와 비교). 그 변경을 next/src에 옮기고 정답지 · 화면 비교로 확인한 뒤 `--stamp`로 해시를 다시 적는다. 화면 파일은 `python3 tools/port/screens.py tools/port/specs-ui/<묶음>.json`으로 다시 만들면 된다
   - ✅ 겹 펴기 (2026-12-21)
     - Season.recordSeries: 옛 lockerui(교체 출전 되돌리기) → newsgen(경기 뒤 기사) → meta2(메타 기록) → actlog(활동 기록) 감싸기를 `season.ts`의 recordSeries 한 곳에서 차례대로 (`flatSeries()`: 다섯 모듈이 모두 새것일 때만). 400일 같음 (관리자 빌드 · season+news+meta만(옛 방식) · +shell+pages(편 방식)) · 기사 처리를 빼면 2027-01-25 `st.ng`에서 어긋남
     - Squad.apply 맨 바깥 faces(넣은 사진): 선수단 apply 끝에서 (페이지를 다 읽은 뒤부터 — 옛 파일과 같게). 사진 넣기 → 명단 다시 짜기 → 원래대로가 옛/새 같음
     - 화면 모듈을 손볼 때는 `tools/port/specs-ui/*.json`의 `edits`에 적는다 → screens.py로 다시 만들어도 남고, 옛 파일이 바뀌어 고칠 곳이 사라지면 도구가 멈춘다
   - ✅ **React 첫 화면: 설정** (2026-12-21, 사용자 요청으로 기존 화면도 React로 옮기기 시작) `next/src/ui/react/`
     - `Settings.tsx`(화면) · `parts.tsx`(작은 부품: 묶음 · 한 줄 · 스위치 · 고르기) · `mount.tsx`(옛 화면 안에 끼우는 다리) · `index.tsx`(옛 코드가 부르는 입구). 부르는 쪽은 예전처럼 `SetUI.body` → `SetUI.bind`
     - 확인: `node tools/golden/check-settings.js` — 옛 · 새 화면에서 같은 버튼을 눌러 모양 · 저장값 · 알림 비교 (휴대폰 · PC, 78개 시점 같음)
     - React는 읽힐 때 무작위 수를 한 번 뽑는다 → 화면 비교 도구는 커리어 시작 직전에 시드를 다시 맞춘다
     - 비용: game.js +218KB, 메모리 약 +0.6MB (그래도 옛 구조보다 7~15% 적다)
     - `shell.ts`는 이제 손으로 고친다 (`specs-ui/shell.json`의 frozen)
   - ✅ **짐 정리** (2026-12-22): 안 쓰는 함수 29개 · 옛 v1 스킬 경로(Kits · Skills의 cast) · 두 벌이던 CStats · 새 구조에서 효과 없던 '경기 엔진 v2' 단추를 지움. 스킬 명세(Kit3)가 없는 챔피언용 예비 함수 둘(displace · formData)은 되살림
     - 타입 검사를 꺼 둔 29개 파일(`@ts-nocheck`)을 모두 켬. 타입을 뺀 코드는 앞뒤가 같다. 게임 객체는 아직 `Dict`(속성 any)라, 없는 함수를 부르는 곳은 `tools/port/missing.cjs`로 따로 본다
     - 도구: `tools/port/dead.cjs [--qual]`(안 쓰는 함수) · `missing.cjs` · `open-dict.cjs` · `fix-loose.cjs`(타입 붙이기) · `tools/golden/check-champs.js [--nospec]`(173명 모두 출전)
   - ✅ **공통 부품 + 보기만 하는 화면** (2026-12-22): 플레이 기록(타이틀 창 · 커리어 기록 포함) · 뉴스(목록 · 기사) · 선수 통계 · 챔피언 통계 · 순위표 · 경기 기록 · 대회 결과(+ 세트 리포트 팝업)
     - 구조: 자료 계산은 `src/game/`(table() · choices() · summary() …), 그리기는 `src/ui/react/screens/`. 여러 화면이 쓰는 부품은 `common.tsx`(제목 카드 · 고르기 단추 · 정렬 표 머리 · 팀 · 포지션 · 이름 링크 · 그림), 팝업은 `mount.tsx openModal`, 전역은 `game.ts GLOBALS`에 이름을 더해 쓴다
     - 확인: `node tools/golden/check-react.js` — 옛 · 새 화면에서 같은 곳을 누르며 모양 · 그림(픽셀) · 주소 비교 (휴대폰 · PC, 168개 시점 같음). 화면을 옮기면 `SCENES`에 더한다
     - 주의: 글자와 값이 이어지면 `{`…${값}…`}` 한 덩어리로 쓴다 (나눠 쓰면 글자 간격이 옛 화면과 달라진다). `OldHtml`은 아직 안 옮긴 부품(시상 포스터)을 끼우는 임시 부품. 🪙 · 🛡는 shell.ts가 글자를 그림으로 바꿔 끼우므로 React에서 그 글자가 바뀌는 자리는 key를 단다
   - ✅ **남은 화면 46개** (2026-12-22): 홈 · 메시지 · 일정 · 커리어 · 저장 · 관리자 · 업데이트 노트 · 다음 경기 · 상대 분석 · 메타 · 행사 · 대진 · 밴픽 · 전술 · 중계 틀 · 라커룸 · 협상 · 프로필 · 작은 팝업 · 시상 투표 · 판타지(상점 · 카드 · 강화 · 창단 · 이벤트 · 랭킹 · 온라인 대련). **화면 82개가 모두 React** (어디서도 갈 수 없던 스카우트 옛 화면 2개는 옮기지 않았다)
     - 일부러 옛 방식으로 둔 것: 경기 중계 캔버스(지도 · 교전 그림) · 타이틀과 새 커리어 만들기 · 도움말 말풍선 · 화면 틀(위쪽 메뉴 · 음악 단추) · 하루 진행 창 · 짧은 연출(사인 · 축하 · 차례 알림) · 확인 창 몇 개. 82개 셈에는 처음부터 없었다
     - 자주 다시 그리는 화면(밴픽판)은 `drawReact`로 바뀐 곳만 고친다. 판타지 무대는 `openStage`, 협상 · 프로필은 `openOverlay`
     - 확인: `node tools/golden/check-react.js` (장면은 이 파일과 `scenes-fantasy.js`). 화면이 많아 `--only`로 나눠 돌린다. 협상 장면(`roster-contracts#`)은 앞 장면이 선수를 내보내므로 따로 돌린다. 판타지 장면은 시계가 멈춰 있다
     - 옛 화면과 다른 점 둘: 이력서를 보내면 '보낸 이력서' 수가 바로 바뀐다 · 협상 대화가 마지막 답까지 내려가 있다
   - 다음: patch.js의 Sim.create 감싸기 빼기(엔진 쪽, v3.5와 함께)
11. **과거 모드** (2~9와 같이 진행 가능): `docs/past-seasons-plan.md` (브랜치 `claude/optimistic-gates-zmhwz4`) — 자료 수집은 사용자 PC
12. **확인 → 관리자 빌드 → 베타 → 메인**
    - 휴대폰 메모리 측정: 지금 베타와 새 구조를 같은 조작(커리어 시작 → 경기 여러 판 → 시즌 진행)으로 재서, 줄어든 것을 숫자로 확인한 뒤 내보낸다 (모바일 강제 새로고침 대책)
      - 도구: `node tools/golden/measure-memory.js --days 60` (휴대폰 크기 · 시드 고정 · 가비지 정리 뒤, 약 50초). '전체' = JS 객체 · 코드 + 소스 글자 + DOM
      - 결과 (2026-12-21): **새 구조가 모든 시점에서 10~18% 적다** (엔진 4~6단계 정리와 합친 뒤)

        | 시점 | 옛 전체 | 새 전체 | 차이 | (그중 JS 힙) |
        |---|---|---|---|---|
        | 처음 화면 | 18.5MB | 15.1MB | -18.5% | 8.1 → 8.9 |
        | 커리어 시작 | 21.2MB | 17.7MB | -16.3% | 10.4 → 11.2 |
        | 60일 진행 | 34.2MB | 30.5MB | -10.9% | 23.2 → 23.7 |
        | 경기 중계 10초 | 36.6MB | 32.9MB | -10.0% | 24.4 → 24.6 |
        | 화면 20개 뒤 | 37.4MB | 33.5MB | -10.4% | 24.6 → 24.8 |

      - 첫 측정('새 구조가 1.4MB 더 씀')은 JS 힙만 잰 것이라 소스 글자가 빠져 있었다. 전체로는 그때도 18.5 대 18.7MB로 비슷했다
      - 찾은 원인과 고친 것
        - 소스 글자 2.9MB 낭비: esbuild가 정규식 안의 한글(860자)을 그대로 둬, 브라우저가 game.js 전체를 글자당 2바이트로 들고 있었다 → `next-build.js`가 모두 `\\uXXXX`로 바꾼다 (남으면 빌드가 멈춤)
        - 길찾기 지도 0.45MB: 옛 구조는 첫 경기 때 만드는데 새 엔진은 페이지를 열자마자 만들었다 → `Rift.init()`을 첫 경기에서. 옛 엔진만 쓰던 `js/riftwalk.js`도 next.html에서 뺐다
      - 남은 차이: 컴파일된 코드 0.2~0.9MB (게임 자료 크기는 같다). V8이 안 쓰는 코드를 버리게 하면(`--stress-flush-code`) 처음 화면에서 +0.1MB로 준다 → 새는 메모리는 아니다
      - 아직 못 잰 것: 실제 휴대폰(특히 아이폰 사파리는 엔진이 다르다) · 그림과 화면 합성 메모리

각 단계는 "옛 코드와 같은 값" 시험이 통과해야 다음으로 간다.

## 앞으로의 순서 (사용자와 정함, 2026-12-22)
1. ✅ 남은 화면 46개를 React로 (10단계 끝, 2026-12-22)
2. ✅ 새 구조를 베타 전체에 열기 (2026-12-22) — 숨김 빌드로 들어오면 next.html로 옮겨진다. 경기 결과는 전과 같다. 주소 끝에 `?old`면 옛 구조, lm27.party는 그대로 옛 구조
   - 베타는 옛 깃허브 사이트에서 입장 코드로 들어가는 숨김 빌드 하나뿐이다 (beta.lm27.party라는 주소는 쓰지 않는다. 사용자 확인 2026-12-22). 베타 브랜치에 뜨는 'Workers Builds: lm27' 실패는 이 베타와 관계없다
   - **베타에서 js/의 옮긴 파일을 고치면 베타 화면에 나오지 않는다**: `next/src`도 고치고 다시 만들어 함께 커밋해야 한다. css · 자료 파일은 그대로 나온다
   - 확인: `check-switch.js --root <베타 폴더>` (다른 검사와 함께 돌리지 않는다: 컴퓨터가 바쁘면 '쭉 옛 구조' 쪽 숙련도 기록이 흔들린다)
3. **경기 엔진 v3.5** (소폭 개선. 게임 버전은 3.0.0, 엔진 이름만 v3.5): 새 엔진 한 곳만 고친다. 결과가 바뀌어 미뤄 둔 것도 함께 — 밴픽 AI의 DMath · 중계 문구용 무작위 분리 · '알려진 차이'의 스킬 판정. 올리기 전에 승률 · 경기 시간 · 킬 수를 수백 판으로 비교
   - ✅ 1차 (2026-12-22, 베타): 스위치 `Sim.V35`(기본 켬). 끄면 v3와 결과가 같다 — 정답지 검사는 끄고 돌린다. 비교 실행은 `node-engine.load({ next: ['engine'], v35: true })`
     - 판단: 블루 바론 · 전령 대기 자리, 체력 25~45% 귀환, 끝낼 수 있으면 귀환 안 함, 우리 진영 고립 후퇴, 빈사 상대 마무리, 끊으러 가기는 보이는 상대만, 선수별 시야 거리(8.5~11.5)
     - 피해: 탑 · 미드 원딜 평타 보정, 탑 브루저 · 돌진형, 케이틀린 · 애쉬 · 유나라, 사이온 Q는 피할 수 있게
     - 400판 평균(v3 → v3.5): 시간 38.3 → 36.4분(실제 32.6), 킬 32.5 → 25.8(실제 28.8), 탑 DPM 706 → 641(실제 596), 원딜 826 → 736(실제 761)
   - ✅ 2차 (2026-12-22, 베타): 포탑 꼬라박 · 킬 부족 (LCK 1030판 `data/pro-timeline.json`과 비교)
     - 라인 포탑은 상대가 둘 이상 죽고 수비가 없을 때만 미니언 없이 친다 (`waves.ts` siegeGo). 대신 웨이브와 함께 칠 때 더 빨리 (`GATE35`)
     - 추격 9초 · 체력 45%까지(`CH35`), 라인 교전 · 갱 거리(`TRADE35` · `GANK35`), 빠지다 잡힐 확률(`CATCH35`), 마주쳤을 때 들어가는 기준(`GO35`)
     - 결과: 35.6분 · 킬 29.5 (LCK 33.0분 · 29.1킬), 미니언 없이 포탑 안으로 41 → 21번, 그러다 크게 다침 11.1 → 3.9번, 포탑 안 죽음 3.0 → 2.6 (v3 4.4)
     - 남은 것: 14 · 20 · 25분 킬이 아직 적음(4.4 · 8.5 · 13.4, LCK 6.1 · 11.4 · 16.8), 밴픽 AI의 DMath · 중계 문구용 무작위 분리 · '알려진 차이'의 스킬 판정
   - 베타 배포: 베타 브랜치에만 있는 js(레거시 모드 등)가 있다. 작업 브랜치의 next.html을 그대로 덮지 말고, 베타 파일 위에 next/ · tools/를 얹어 빌드한다
4. 서버 승패 확인 연결 (9단계, 하기로 하면) — 서버도 v3.5와 같은 엔진을 써야 하므로 그 뒤에
5. 3.0.0으로 메인

## 비거주 선수(용병) 규정 (2026-12-22, 새 커리어부터 · 베타에만)

- 선발 5명 중 거주 선수 3명 이상 = 비거주 선수 2명까지. LCK · LPL · LEC · LCS 공통. 근거: 2027 LCK 공식 규정집(2026-12-18 개정) 2.7.1 · 2.7.2
- 코드 `next/src/rules/residency.ts` (리그별 최대 수 MAX, 거주 국적, 예외 선수 RESIDENT = 리그피디아 Residency 값). 새 커리어 표시 `state.impRule` (예전 세이브 · 판타지 · 레거시는 없음)
- AI: 영입 때 자리가 없으면 비거주 선수를 찾지 않고(`Market.importOk`), 선발이 넘으면 손해가 적은 자리부터 거주 선수로 바꿔 나온다(`Draft.lineup`). 우리 팀: 경기날 막고 선수단으로 보낸다(`Draft.matchDay`), 국제대회 등록 · 라커룸 교체도 같은 규정
- LCK의 옛 임의 제한(한 팀 1명 · 리그 3명)은 새 커리어에서 뺐다. 한국 선수를 먼저 찾는 성향(OVR 80 이상 · 8 이상 나을 때 12%)은 그대로
- 확인: `node tools/check-imports.js t1 400`. 정답지(golden)는 규정을 끄고 비교한다

## 배포 (정할 것)
- 관리자 빌드 = 베타 브랜치를 깃허브 숨김 경로에 그대로 올린 것 (`.github/workflows/pages.yml`). 빌드 단계가 없다
- **정함 (2026-12-21): A** — `next/` 빌드 결과를 베타 브랜치 폴더에 커밋한다 (화면에 붙이는 10단계부터)
  - ✅ 첫 배포 (2026-12-21): 베타 브랜치에 `next-build/game.js`(게임 계산 · 밴픽 새 구조) · `next.html`(옮긴 옛 파일 83개 자리를 새 모듈 설치로 바꾼 index) · index.html 맨 앞 이동 줄(깃허브 숨김 경로에서만 next.html로, `?old`면 옛 구조)
  - 만드는 법: 작업 브랜치에서 `node tools/next-build.js <베타 체크아웃 폴더>` — 베타의 index.html을 읽어 next.html을 다시 만든다. **베타의 index.html · 옮긴 js가 바뀌면 다시 만들어 함께 커밋**
  - 확인: 만든 next.html을 그대로 열어 400일 커리어 정답지 같음 · 휴대폰 크기 페이지 오류 없음 · 숨김 경로 흉내로 이동 확인
  - ✅ 경기 엔진도 새 구조 (2026-12-21): next.html이 옛 엔진 파일 25개(champstats · lines · matchsim · waves · vision · skills · kits · spells · engine2 · combat3 · items3 · champs3 · kit3 · kits3 · objcall · commentary2/3)를 빼고 `__GAME.engine.createEngine`으로 만든 Sim · Sim2 · Sim3 · CStats 등을 쓴다 (`--old-engine`이면 옛 엔진 그대로)
    - 확인: `node tools/golden/record-career.js 400 --check tools/golden/career-golden.json --page next.html` 400일 같음 · 같은 시드 경기 한 판 index/next 2080초 모두 같음 · 엔진 값(포탑 피해 .11→.12)을 바꾸면 2027-01-25에 어긋남 · 휴대폰 크기 중계 화면 정상 (오류는 막힌 온라인 접속뿐, 옛 구조도 같음)
    - 커리어 정답지를 v3 경기로 다시 기록했다: 로컬에서는 `Sim.V3`가 꺼져 v2로 돌고 있었다 (실제 사이트는 라이브 · 베타 모두 v3). 옛 구조로 다시 기록 → 옛 구조 + 모듈 22개 `--next` 같음 확인
  - **베타에서 옮긴 파일(career-next.js 표 · 엔진 25개)이 바뀌면 그 변경을 새 모듈에도 옮겨야 한다** — next.html은 그 파일 대신 새 모듈을 쓰므로, 안 옮기면 관리자 빌드에서 그 수정이 빠진다
    - 순서: 작업 브랜치의 js · css · index.html · data를 베타와 맞춤 → 옛 구조로 정답지 다시 기록 → 바뀐 부분을 `next/src`에 옮김 → `--next` 전체 · `--page next.html` 같음 확인 → next.html 다시 만들기
    - 2026-12-21: 베타 2.0.4 · 2.0.5(신인상 판정 · 시상 팀 표기 · 올프로 투표 · 시상 포스터 기사 · 기록 없는 선수 기본 숙련도)를 records · market · world(News) · recruit(genpool)에 옮김. 음성 확인: 기본 숙련도 값 → 2026-11-26 st.mx · 올프로 기사 제목 → 2027-09-22 st.market
  - 아직 옛 것: 세이브 · 판타지 · 화면 파일
- 새 구조를 관리자 빌드에서 보려면 둘 중 하나
  - A. `next/`를 빌드한 결과를 베타 브랜치의 폴더(예: `next-build/`)에 커밋 — 워크플로는 그대로
  - B. 워크플로에 `npm run build` 단계 추가 — `.github/`는 사람이 직접 고치는 곳
- `build.sh`(메인 배포)는 `next/` 원본도 그대로 복사한다. 메인에 올리기 전에 빼도록 사람이 고칠 것

## 알려진 차이
옮기면서 찾은 옛 코드의 문제. 결과 비교가 끝난 뒤 고친다.
- (2.0.3 점검에서 미룬 것) 코르키 꾸러미 재사용 대기가 집을 때부터 · 부활이 시비르 E · 사미라 W · 신 짜오 R 막기보다 먼저 쓰임 · 트린다미어 R 판정이 `ctx.fr < v.hp`만 봄 · 제리 `zc`가 싸움마다 초기화
- 아칼리 장막 고리 번호에 `Math.random` (결과에는 영향 없음, 번호만)
- 밴픽 AI(draft.js)가 아직 `Math.exp/log/log1p/pow`를 쓴다 → 브라우저마다 밴픽이 드물게 다를 수 있다 (온라인 대전 · 서버 판정 전에 DMath로)
- 새 엔진은 v3 한 벌로 합쳤다. 관리자 빌드 설정의 경기 엔진 v2 선택은 옛 v2와 결과가 다르다 (공성 판단이 Sim3로 계산되는 등). v2 선택을 없애거나 옛 구조(`?old`)에서만 쓴다
- 중계 문구(commentary2/3)가 경기 무작위(`g.r()`)를 같이 쓴다. 문구를 바꾸면 경기 결과도 바뀜 → 새 엔진에서는 문구용 무작위를 따로 둔다 (그때 정답지 다시 기록)

## AP26 · LC22 (2026-12-22)
- 컬렉션: `js/ap26.js` · `js/lc22.js`의 `COL: true` = 컬렉션에만 열림. `OPEN`은 팩 · 확률표에 섞을지 (아직 false).
- AP26 투표 보상: 이벤트 › 기간 이벤트 › AP26. 투표한 로그인 계정마다 1번, 1ST ~ 3RD 15장 같은 확률(Nominated 제외). 서버 `ap26_gift` (`supabase/migrations/20261230000000_fz_ap26.sql`, `python3 tools/ap26-sql.py`로 만듦). 적용 뒤에도 `ap26_released()`를 true로 바꿔야 받을 수 있다.
- LC22 숙련도: 2020 ~ 2022년 3시즌 실제 기록 (`tools/scrape/lc22-pools.mjs` → `data/past/2022-lc-pools.json` → `python3 tools/lc22-build.py`). 레거시 모드 기록은 2022년 시작 전까지라 따로 받는다.
- LC22 명단: 2022 시즌 로스터 그대로 656장 (사용자 결정 2026-12-22, 줄이지 않는다). 1군 카드의 팀은 그 시즌에 가장 많이 뛴 팀.
