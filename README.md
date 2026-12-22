# LM 27 — League of Legends Manager 27

LCK · LPL · LEC · LCS를 풋볼 매니저처럼 운영하는 리그 오브 레전드 e스포츠 매니지먼트 팬게임.

플레이: https://2piece227.github.io/League-maneger-27/

## 로컬 실행

```
python tools/serve.py
```

http://localhost:5527 접속.

## 코드 구조

- 라이브(2.x): `index.html`이 `js/*.js`를 직접 읽는다.
- 3.0.0 새 구조: `next/src` (TypeScript + React). `next` 폴더에서 `npm install` 뒤 `npm run build`.

### 파일 지도

```
League-maneger-27/
├── assets/
├── css/
├── data/
├── docs/
├── js/
├── mockup/
├── next-build/
├── next/
│   ├── src/
│   │   ├── core/
│   │   │   ├── dmath.ts
│   │   │   ├── env.ts
│   │   │   └── rng.ts
│   │   ├── data/
│   │   │   └── riftwalk.ts
│   │   ├── draft/
│   │   │   ├── ai.ts
│   │   │   ├── index.ts
│   │   │   ├── style.ts
│   │   │   └── types.ts
│   │   ├── engine/
│   │   │   ├── base/
│   │   │   │   ├── champstats.ts
│   │   │   │   ├── index.ts
│   │   │   │   ├── kits.ts
│   │   │   │   ├── lines.ts
│   │   │   │   ├── skills.ts
│   │   │   │   └── spells.ts
│   │   │   ├── combat/
│   │   │   │   ├── champs3.ts
│   │   │   │   ├── combat3.ts
│   │   │   │   ├── def.ts
│   │   │   │   ├── index.ts
│   │   │   │   ├── items-past.ts
│   │   │   │   ├── items3.ts
│   │   │   │   ├── kit3.ts
│   │   │   │   ├── kits-a.ts
│   │   │   │   ├── kits-bcde.ts
│   │   │   │   ├── kits-fghij.ts
│   │   │   │   ├── kits-kl.ts
│   │   │   │   ├── kits-mno.ts
│   │   │   │   ├── kits-pqr.ts
│   │   │   │   ├── kits-s.ts
│   │   │   │   ├── kits-tuv.ts
│   │   │   │   └── kits-wxyz.ts
│   │   │   ├── flow/
│   │   │   │   ├── core/
│   │   │   │   │   ├── comment.ts
│   │   │   │   │   ├── jungle.ts
│   │   │   │   │   ├── objectives.ts
│   │   │   │   │   ├── position.ts
│   │   │   │   │   ├── recall.ts
│   │   │   │   │   ├── setup.ts
│   │   │   │   │   ├── shop.ts
│   │   │   │   │   ├── step.ts
│   │   │   │   │   ├── structures.ts
│   │   │   │   │   ├── v3.ts
│   │   │   │   │   └── xp.ts
│   │   │   │   ├── commentary.ts
│   │   │   │   ├── core.ts
│   │   │   │   ├── objcall.ts
│   │   │   │   ├── sim2.ts
│   │   │   │   └── waves.ts
│   │   │   ├── globals.d.ts
│   │   │   ├── index.ts
│   │   │   ├── input.ts
│   │   │   ├── map.ts
│   │   │   ├── types.ts
│   │   │   └── vision.ts
│   │   ├── game/
│   │   │   ├── fantasy/
│   │   │   │   ├── ai.ts
│   │   │   │   ├── club.ts
│   │   │   │   ├── draw.ts
│   │   │   │   ├── duel.ts
│   │   │   │   ├── env.ts
│   │   │   │   ├── events.ts
│   │   │   │   ├── guard.ts
│   │   │   │   ├── index.ts
│   │   │   │   ├── online-match.ts
│   │   │   │   ├── online.ts
│   │   │   │   ├── pack-fx.ts
│   │   │   │   ├── packs.ts
│   │   │   │   ├── ranking.ts
│   │   │   │   ├── server.ts
│   │   │   │   ├── verify.ts
│   │   │   │   └── wallet.ts
│   │   │   ├── away.ts
│   │   │   ├── base.ts
│   │   │   ├── club.ts
│   │   │   ├── contract.ts
│   │   │   ├── core.ts
│   │   │   ├── fame.ts
│   │   │   ├── finance.ts
│   │   │   ├── flags.ts
│   │   │   ├── growth.ts
│   │   │   ├── index.ts
│   │   │   ├── life.ts
│   │   │   ├── market.ts
│   │   │   ├── mastery.ts
│   │   │   ├── meta.ts
│   │   │   ├── neg.ts
│   │   │   ├── news.ts
│   │   │   ├── people.ts
│   │   │   ├── records.ts
│   │   │   ├── recruit.ts
│   │   │   ├── replay.ts
│   │   │   ├── save.ts
│   │   │   ├── season.ts
│   │   │   ├── squad.ts
│   │   │   ├── staff.ts
│   │   │   ├── transfer.ts
│   │   │   └── world.ts
│   │   ├── legacy/
│   │   │   ├── eras.ts
│   │   │   ├── index.ts
│   │   │   ├── intl.ts
│   │   │   ├── items.ts
│   │   │   ├── mode.ts
│   │   │   ├── scenarios.ts
│   │   │   ├── source.ts
│   │   │   └── timeline.ts
│   │   ├── rules/
│   │   │   ├── index.ts
│   │   │   ├── residency.ts
│   │   │   └── types.ts
│   │   ├── save/
│   │   │   └── migrate.ts
│   │   ├── types/
│   │   │   └── game.ts
│   │   └── ui/
│   │       ├── pages/
│   │       │   ├── admin-log.ts
│   │       │   ├── award-poster.ts
│   │       │   ├── contracts.ts
│   │       │   ├── draft.ts
│   │       │   ├── env.ts
│   │       │   ├── event.ts
│   │       │   ├── index.ts
│   │       │   ├── live.ts
│   │       │   ├── locker.ts
│   │       │   ├── meta.ts
│   │       │   ├── tactics.ts
│   │       │   ├── training.ts
│   │       │   └── vote.ts
│   │       ├── react/
│   │       │   ├── screens/
│   │       │   │   ├── career/
│   │       │   │   │   ├── Awards.tsx
│   │       │   │   │   ├── Career.tsx
│   │       │   │   │   ├── Challenges.tsx
│   │       │   │   │   ├── Legacy.tsx
│   │       │   │   │   ├── PlayTime.tsx
│   │       │   │   │   └── Ranking.tsx
│   │       │   │   ├── club/
│   │       │   │   │   ├── Board.tsx
│   │       │   │   │   └── Finance.tsx
│   │       │   │   ├── fantasy/
│   │       │   │   │   ├── FantasyCard.tsx
│   │       │   │   │   ├── FantasyClub.tsx
│   │       │   │   │   ├── FantasyEvents.tsx
│   │       │   │   │   ├── FantasyOnline.tsx
│   │       │   │   │   ├── FantasyPlay.tsx
│   │       │   │   │   ├── FantasyProfile.tsx
│   │       │   │   │   ├── FantasyPuzzle.tsx
│   │       │   │   │   ├── FantasySetup.tsx
│   │       │   │   │   ├── FantasyShop.tsx
│   │       │   │   │   └── FantasyUpgrade.tsx
│   │       │   │   ├── match/
│   │       │   │   │   ├── ChampStats.tsx
│   │       │   │   │   ├── Draft.tsx
│   │       │   │   │   ├── DraftTactics.tsx
│   │       │   │   │   ├── Live.tsx
│   │       │   │   │   ├── Locker.tsx
│   │       │   │   │   ├── MatchDraws.tsx
│   │       │   │   │   ├── MatchEvent.tsx
│   │       │   │   │   ├── MatchHistory.tsx
│   │       │   │   │   ├── MatchPrep.tsx
│   │       │   │   │   ├── Meta.tsx
│   │       │   │   │   ├── PlayerStats.tsx
│   │       │   │   │   ├── Results.tsx
│   │       │   │   │   └── Standings.tsx
│   │       │   │   ├── portal/
│   │       │   │   │   ├── Calendar.tsx
│   │       │   │   │   ├── News.tsx
│   │       │   │   │   ├── Portal.tsx
│   │       │   │   │   └── Updates.tsx
│   │       │   │   ├── recruit/
│   │       │   │   │   ├── Negotiation.tsx
│   │       │   │   │   └── Recruit.tsx
│   │       │   │   ├── roster/
│   │       │   │   │   ├── Compare.tsx
│   │       │   │   │   ├── Condition.tsx
│   │       │   │   │   ├── Contracts.tsx
│   │       │   │   │   ├── Mastery.tsx
│   │       │   │   │   ├── PlayerProfile.tsx
│   │       │   │   │   ├── Relations.tsx
│   │       │   │   │   ├── Roster.tsx
│   │       │   │   │   ├── SecondTeam.tsx
│   │       │   │   │   └── Staff.tsx
│   │       │   │   ├── settings/
│   │       │   │   │   ├── Admin.tsx
│   │       │   │   │   └── Saves.tsx
│   │       │   │   ├── training/
│   │       │   │   │   ├── SoloQ.tsx
│   │       │   │   │   └── Training.tsx
│   │       │   │   └── Popups.tsx
│   │       │   ├── common.tsx
│   │       │   ├── game.ts
│   │       │   ├── index.tsx
│   │       │   ├── mount.tsx
│   │       │   ├── parts.tsx
│   │       │   └── Settings.tsx
│   │       ├── shell.ts
│   │       ├── title.ts
│   │       └── updates.ts
│   ├── test/
│   ├── eslint-suppressions.json
│   ├── eslint.config.js
│   ├── package-lock.json
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── site/
├── supabase/
├── tools/
├── build.sh
├── CLAUDE.md
├── HANDOFF.md
├── index.html
├── next.html
├── README.md
├── worker.js
└── wrangler.jsonc
```

<details>
<summary><b>옛 <code>js/</code> 파일이 어디로 갔는지</b></summary>

라이브 버그를 고친 뒤 새 구조에서 같은 곳을 찾을 때 쓴다. 빌드가 실제로 쓰는 표는 `tools/golden/career-next.js`이고, 다르면 그쪽이 맞다. 여기 적힌 곳은 계산과 진행이고, 화면 모양은 대부분 `ui/react/screens/<메뉴>/`에 있다.

#### 커리어 · 공통
| 새 파일 (`next/src/`) | 옛 파일 (`js/`) |
|---|---|
| `game/away.ts` | `away.js` |
| `game/base.ts` | `stubs.js` · `portal.js` |
| `game/club.ts` | `coaches.js` · `club.js` · `board.js` · `boardmeet.js` · `fame2.js` |
| `game/contract.ts` | `contract.js` · `contract2.js` · `genmove.js` · `prospect.js` |
| `game/core.ts` | `attributes.js` · `identity.js` · `manager.js` · `schedule.js` · `roster.js` · `champions.js` · `traits.js` · `fixtures.js` · `career.js` · `player.js` · `match.js` · `stats.js` |
| `game/fame.ts` | `fame.js` · `rivalry.js` · `relations.js` |
| `game/finance.ts` | `finance.js` · `finance2.js` · `finance3.js` |
| `game/growth.ts` | `growth.js` · `condition.js` · `training.js` · `practice.js` |
| `game/life.ts` | `life.js` · `bonus.js` · `mutual.js` |
| `game/market.ts` | `market.js` · `stove.js` · `coachmkt.js` |
| `game/mastery.ts` | `mastery-model.js` · `mastery.js` · `soloq.js` |
| `game/meta.ts` | `patch.js` · `meta2.js` |
| `game/neg.ts` | `negotiate.js` · `negotiate2.js` · `negotiate3.js` |
| `game/news.ts` | `newsgen.js` · `newsgen2.js` |
| `game/people.ts` | `scrim.js` · `cupdraft.js` · `interviews.js` · `community.js` · `meet.js` · `asiangames.js` |
| `game/records.ts` | `awards.js` · `pstats.js` · `champledger.js` |
| `game/recruit.ts` | `recruit.js` · `ppcareer.js` · `genpool.js` · `challenges.js` · `retired.js` |
| `game/save.ts` | `save.js` · `backup.js` · `cloudsave.js` · `keepsave.js` |
| `game/season.ts` | `season.js` · `swiss.js` · `kespa.js` · `lpl.js` · `register.js` |
| `game/squad.ts` | `squad.js` |
| `game/staff.ts` | `staffc.js` |
| `game/transfer.ts` | `persona.js` · `transfer.js` · `deal.js` · `loan.js` · `surplus.js` |
| `game/world.ts` | `clock.js` · `draft.js` (밴픽 AI는 `draft/`) · `news.js` · `engine.js` · `results.js` · `locker.js` |
| `ui/shell.ts` | `imgfix.js` · `coin.js` · `avatar.js` · `router.js` · `nav.js` · `hotkeys.js` · `footer.js` · `gameui.js` · `cloud.js` · `setui.js` · `coupon.js` · `playstats.js` · `faces.js` · `app.js` · `music.js` · `actlog.js` |
| `ui/title.ts` | `screens/intro.js` · `screens/title.js` · `screens/titleui.js` · `screens/profile.js` · `screens/team.js` · `tutorial.js` |
| `ui/updates.ts` | `updates.js` |

#### 판타지
| 새 파일 (`next/src/game/fantasy/`) | 옛 파일 (`js/`) |
|---|---|
| `packs.ts` · `pack-fx.ts` | `packs.js` |
| `club.ts` · `events.ts` | `fantasy.js` |
| `ai.ts` | `fzai.js` |
| `online.ts` | `online.js` |
| `online-match.ts` | `online-match.js` |
| `ranking.ts` | `ranking.js` |
| `wallet.ts` | `wallet.js` |
| `server.ts` | `fzsrv.js` |
| `verify.ts` | `fzverify.js` |
| `draw.ts` | `fzdraw.js` |
| `duel.ts` | `fzduel.js` |
| `guard.ts` | `guard.js` |

#### 밴픽 · 중계 등 화면 진행
| 새 파일 (`next/src/ui/pages/`) | 옛 파일 (`js/`) |
|---|---|
| `admin-log.ts` | `adminlog.js` |
| `draft.ts` | `draftui.js` |
| `tactics.ts` | `tacticsui.js` |
| `live.ts` | `live.js` |
| `locker.ts` | `lockerui.js` |
| `training.ts` | `trainui.js` |
| `award-poster.ts` | `awardpost.js` |
| `contracts.ts` | `contracts-ui.js` |
| `event.ts` | `eventpage.js` |
| `meta.ts` | `metaview.js` |
| `vote.ts` | `ap26vote.js` |

#### 경기 엔진
| 새 파일 (`next/src/engine/`) | 옛 파일 (`js/`) |
|---|---|
| `map.ts` · `flow/core.ts` · `flow/core/` | `matchsim.js` |
| `vision.ts` | `vision.js` |
| `flow/waves.ts` | `waves.js` |
| `flow/sim2.ts` | `engine2.js` |
| `flow/objcall.ts` | `objcall.js` |
| `flow/commentary.ts` | `commentary2.js` · `commentary3.js` |
| `base/champstats.ts` | `champstats.js` |
| `base/lines.ts` | `lines.js` |
| `base/skills.ts` | `skills.js` |
| `base/kits.ts` | `kits.js` |
| `base/spells.ts` | `spells.js` |
| `combat/combat3.ts` | `combat3.js` |
| `combat/items3.ts` | `items3.js` |
| `combat/champs3.ts` | `champs3.js` |
| `combat/kit3.ts` | `kit3.js` |
| `combat/kits-a.ts` ~ `kits-wxyz.ts` (챔피언 첫 글자) | `kits3/a.js` ~ `kits3/wxyz.js` |

여러 옛 파일이 겹겹이 덮던 엔진 함수는 `flow/core/`에 한 벌로 합쳤습니다. 이름이 같은 새 파일에 없으면 그곳을 찾습니다.

#### 아직 `js/`를 그대로 읽는 파일
새 구조(`next.html`)도 이 파일들을 직접 읽습니다. 여기를 고치면 두 구조에 함께 반영됩니다.

`beta.js` · `mock-data.js` · `ui.js` · `sha.js` · `dmath.js` (엔진용 사본은 `core/dmath.ts`) · `brackets-data.js` · `kits3/hud.js` · `ap26.js` · `lc22.js` · `presence.js` · `vendor/`

`riftwalk.js`는 `data/riftwalk.ts`에 같은 내용으로 옮겼습니다 (`js/` 쪽을 고치면 함께 고칩니다).

#### 새 구조에만 있는 것
`legacy/` (레거시 모드) · `rules/` (연도별 규칙) · `save/migrate.ts` (옛 세이브 변환) · `types/game.ts` (자료 타입) · `game/replay.ts` (경기 입력 남기기) · `core/env.ts` (전역 통로)

</details>

## 데이터 수집

```
node tools/scrape/scrape.mjs
```

Leaguepedia Cargo API에서 4대 리그 팀·선수(실명, 로고, 사진)를 받아 `data/*.json`에 저장한다. 데이터가 없으면 게임은 목업 데이터로 실행된다.

---

LM 27 was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.
