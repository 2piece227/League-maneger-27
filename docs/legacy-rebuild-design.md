# 레거시 모드 · 새 구조 설계

작성 2026-12-22. 사용자 결정: "앞으로 레거시 모드도 신규 구조에 맞게 설계하자".
구조 규칙은 `docs/v3-rebuild-plan.md`(브랜치 `claude/upbeat-bohr-8x9nsw`), 무엇을 만드는지는 `docs/past-seasons-plan.md`. 이 문서는 **어떻게 짓는지**만 다룬다.

## 1. 상태

**2026-12-22 옮김 끝** (1~5단계). `js/legacy.js` · `js/items-past.js`는 지웠고, 게임 함수를 밖에서 감싸는 곳은 없다. `?old`(옛 구조)와 라이브에는 레거시 모드가 없다.
옮기기 전후로 레거시 400일(2022-01-01 → 2023-02-05)과 일반 400일이 같은 것을 확인한 뒤, 목표를 빼고 특성을 고쳤다.
확인: `node tools/golden/record-career.js 400 --legacy 2022 --page next.html --check tools/golden/legacy-golden.json`

## 2. 원칙

1. **감싸지 않는다.** 게임 모듈이 "지금 규칙"을 물어보고, 레거시는 그 답(자료)만 준다.
2. **연도 차이는 자료다.** 새 연도 · 새 규칙은 코드가 아니라 표를 채워 넣는다.
3. **일반 모드 결과는 그대로.** 일반 모드 규칙 = 지금 값. 커리어 400일 정답지로 확인한다.
4. **먼저 똑같이 옮기고, 그다음 고친다.** 옮기는 동안 레거시 결과도 바꾸지 않는다(레거시 정답지). 새 기능은 옮긴 뒤에.
5. 새 화면은 React. 계산은 `src/`의 순수 함수, 그리기는 `ui/react/`.

## 3. 폴더

```
next/src/rules/            모든 모드가 쓰는 "그해 규칙"
  types.ts                 EraRules 타입
  index.ts                 NOW(지금 게임) · rulesAt(날짜) · rulesOf(연도)
next/src/legacy/           레거시 모드에서만 쓰는 것
  scenarios.ts             시작 연도 목록 · 고르는 화면 배경 · 추천 팀 (목표는 없다)
  eras.ts                  연도별 규칙 표 (2023까지 · 2024 · 2025)
  source.ts                dataFetch — 자료 파일 고르기, 해가 바뀌면 syncEra
  timeline.ts              신인 데뷔 · 실제 이적 · 은퇴 · 챔피언 출시
  intl.ts                  MSI · 월즈 조별 리그, 지역 결승 시드
  items.ts                 그해 시작 아이템 · 기록 없는 챔피언의 빌드
  mode.ts                  지금 읽은 연도 · 모드 전환
  index.ts                 설치(js/app.js 자리) · 시작 안내
next/src/engine/combat/items-past.ts    옛 신화 아이템 효과 (createEngine의 itemsYear)
next/src/ui/react/screens/career/Legacy.tsx    시즌 고르기 화면
```

## 4. 규칙 한 벌 (EraRules)

| 칸 | 일반(지금) | 2022 | 쓰는 모듈 |
|---|---|---|---|
| `objectives` | 지금 값 | 유충 없음 · 전령 8:00, 13:45 전에 잡으면 6분 뒤 다시 | 엔진 |
| `fearless` | 켬 | 끔 (2025부터 켬) | 밴픽 · 메타 |
| `salaryCap` | LCK · LEC | 없음 (2024부터 LEC, 2025부터 LCK) | 연봉 상한 · 부담금 |
| `items` | 지금 자료 | `era/2022` · 신화 효과 · 그해 시작 아이템 | 엔진 · Stats |
| `metaBase` | 게임 안 기록 | 그해 프로 픽 · 밴 | 메타 |
| `intlFormat` | 지금 방식 | `intl.json` 조별 리그 | 시즌 |
| `retire` · `moves` · `debuts` | 게임 규칙 · 생성 신인 | 실제 기록 | 선수 생활 · 이적 |
| `releaseLag` | 없음 | 출시 21일 뒤 | 챔피언 |
| 리메이크 | 없음 | 리메이크 날짜 전이면 옛 챔피언 (`legacy/reworks.ts`) | 챔피언 |
| `ranking` | 올림 | 올리지 않음 | 랭킹 |
| `salaryCap` ★ | 40억 · 4단계 | 없음 (도입 연도 확인 뒤) | 구단 · 재정 · 협상 |
| `patchLabel` ★ | `27.n` | `12.n` | 패치 |
| `patchSource` ★ | 게임이 만든 패치 | 사용자 결정 대기 (실제 / 가상) | 패치 |
| `economy` ★ | 지금 팀 등급 | 2022 팀 등급 | 재정 |

★ = 지금 레거시에 없거나 틀린 것. 5단계에서 값을 채운다. 그 전에는 지금과 같은 값으로 둔다.

- 경기에 드는 규칙은 **경기 입력에 넣는다** (`objectives`는 Draft.make가 S에 넣음, 아이템 자료는 아직 Stats · CStats 전역). 엔진이 `Clock`이나 모드를 보지 않아야 서버 · 시험에서 같은 경기를 다시 돌릴 수 있다.
- 자료 파일은 `source.url('players.json')`처럼 물어본다. 모듈마다 직접 쓰던 `fetch('data/…')`를 이 함수로 바꾼다.

## 5. 감싸기 31곳이 가는 곳

| 지금 감싸는 것 | 새 자리 |
|---|---|
| `fetch` · `Data.loadDatabase` · `Schedule.load` | `source.ts`를 `base.ts` · `core.ts`가 부른다 |
| `Schedule.buildSeason` · `Season.bracket` · `wireSeeds` · `pool` · `resolve` · `Swiss.CFG` | `season.ts` · `core.ts` 안의 대회 방식 갈래 → `intl.ts` |
| `Season.fakeStats` · `Meta2.lightDraft` · `Draft.make` | `rules.fearless` |
| `Meta2.rebase` | `rules.metaBase` |
| `Life.pre` · `retireP` · `Squad.rate` | `life.ts` · `squad.ts`가 `timeline.ts`에 묻는다 |
| `Champions.list` | `core.ts`의 출시일 거르기 |
| `Stats.build` · `Sim.create` · `Sim.objAward` · `CStats.now` | 엔진 입력의 규칙 + `items-past.ts` |
| `Ranking.mine` | `rules.ranking` |
| `SaveSystem.load` · `snapshot` · `resume` · `Game.start` | `save.ts` · `base.ts` + `mode.ts`. 저장의 모드는 이름 앞 글자 대신 `mode` 칸으로 (`save/migrate.ts`에 변환 한 단계 — 아직 이름 앞 글자로 구분) |
| `Screens.team.card` · `renderDetail` · `Screens.title.modes` · `init` · `mode` · `App.show` | `title.ts`의 정해진 자리 + `Legacy.tsx` |

날마다 하는 일(`Engine.on`)은 새 구조에서도 쓰는 방식이라 그대로 둔다.

## 6. 순서 (단계마다 베타에 올릴 수 있는 상태)

0. **레거시 정답지**: `record-career.js`에 레거시 시작을 더해 지금 결과(2022-01-01부터 400일)를 기록. 첫 이적 · 은퇴 · 해 바뀜(2023년 자료)이 들어간다.
1. **자료 · 세이브**: `source.ts` · `mode.ts`, 저장 변환. 예전 레거시 저장이 그대로 열려야 한다.
2. **규칙 표**: `rules/`를 만들고 밴픽 · 메타 · 챔피언 · 랭킹이 쓰게.
3. **대회 · 선수**: `intl.ts` · `timeline.ts`.
4. **엔진**: 오브젝트 · 아이템을 경기 입력으로. `items-past.ts`.
   → 여기까지 레거시 정답지와 일반 400일 · 경기 30판이 모두 같아야 한다.
5. **화면**: `Legacy.tsx`(시즌 고르기). `js/legacy.js` · `js/items-past.js`를 지운다.
6. **그 뒤 새로 넣는 것**: 샐러리캡 · 자본 · 패치 번호 · 패치노트 · 드래곤/바론/포탑 수치 · 업적 · 명장면 뉴스, 다음 연도.

## 7. 정한 것 · 정할 것

- 페이지를 새로 읽어 데이터를 바꾸는 방식은 그대로 둔다. 한 페이지 안에서 바꾸면 모듈마다 남은 값을 모두 지워야 해서 위험하다.
- 옮긴 뒤에는 옛 구조(`?old`)에서 레거시 모드를 열지 않는다. 두 벌을 맞추지 않기 위해서다. 라이브는 지금도 레거시가 꺼져 있어 영향이 없다.
- **`next-build/game.js`는 한 브랜치의 `next/src`로만 만든다.** 두 세션이 따로 만들면 서로의 변경을 지운다. 그래서 레거시 소스도 `claude/upbeat-bohr-8x9nsw`에 있어야 한다 → 이 세션이 그 브랜치에 올려도 되는지 **사용자 확인 필요**.
- 레거시 목표는 두지 않는다. 추천 팀 표시만 (사용자 결정 2026-12-22).
- 새 연도 열기: `scenarios.ts`에서 `open`을 켜고 추천 팀을 채운다. 안 연 연도는 화면에서 연도를 가린다(????).
- 패치노트를 실제 기록으로 할지 가상으로 할지 **사용자 결정 필요** (6단계 전까지).

## 실제 패치 노트 · 구단 이름

- `legacy/patchnotes.ts`: 실제 패치 날짜 · 번호 · 바뀐 수치로 패치 노트를 만든다 (2026-11-03 뒤부터는 게임이 지어내는 패치). 국제대회 이레 전부터 끝날 때까지는 패치를 멈춘다. 저장에는 번호와 날짜만 남긴다.
- `legacy/names.ts` + `data/past/team-names.json`: 구단 이름 · 약칭 · 로고를 바뀐 날에 맞춘다. 북미 · 유럽에서 구단이 자리를 넘긴 경우(CLG → NRG, 로그 → KOI 등)도 같은 자리로 본다.
