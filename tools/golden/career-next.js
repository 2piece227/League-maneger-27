// 커리어 정답지용 끼우기 표 (3.0.0 7단계): 옛 파일 → 새 모듈
//   build(이름들): next/src/game 묶음(/__game.js)을 index.html 맨 앞 스크립트로 넣고, 표의 옛 파일 내용을 대신 내보낸다
//   새 모듈은 옛 파일 자리에서 installN()으로 매일 처리 · 답 처리를 등록한다 (등록 순서 = 하루 처리 순서)
const fs = require('fs'), path = require('path');
const TABLE = {
  finance: {
    link: '__GAME.finance.link(__GAME.lazyGlobals(__GAME.finance.ENV));',
    files: {
      '/js/finance.js': 'const Fin = __GAME.finance.Fin; __GAME.finance.install1();',
      '/js/finance2.js': '__GAME.finance.install2();',
      '/js/finance3.js': '__GAME.finance.install3();',
    },
  },
  contract: {
    link: '__GAME.contract.link(__GAME.lazyGlobals(__GAME.contract.ENV));',
    files: {
      '/js/contract.js': 'const Contract = __GAME.contract.Contract, Lapse = __GAME.contract.Lapse; __GAME.contract.install1();',
      '/js/contract2.js': '__GAME.contract.install2();',
      '/js/genmove.js': '__GAME.contract.install3();',
      '/js/prospect.js': 'const Prospect = __GAME.contract.Prospect; __GAME.contract.install4();',
    },
  },
  market: {   // contract 다음에 (contract가 감싸던 Market.free/write/poach를 여기서 편다)
    link: '__GAME.market.link(__GAME.lazyGlobals(__GAME.market.ENV));',
    files: {
      '/js/market.js': 'const Market = __GAME.market.Market; __GAME.market.install1();',
      '/js/stove.js': 'const Stove = __GAME.market.Stove;',
      '/js/coachmkt.js': 'const CoachMkt = __GAME.market.CoachMkt; __GAME.market.install3();',
    },
  },
  season: {
    link: '__GAME.season.link(__GAME.lazyGlobals(__GAME.season.ENV));',
    files: {
      '/js/season.js': 'const Season = __GAME.season.Season; __GAME.season.install1();',
      '/js/swiss.js': 'const Swiss = __GAME.season.Swiss; __GAME.season.install2();',
      '/js/kespa.js': 'const KeSPA = __GAME.season.KeSPA;',
      '/js/lpl.js': 'const LPL = __GAME.season.LPL; __GAME.season.install4();',
      '/js/register.js': 'const Register = __GAME.season.Register; __GAME.season.install5();',
    },
  },
  growth: {
    link: '__GAME.growth.link(__GAME.lazyGlobals(__GAME.growth.ENV));',
    files: {
      '/js/growth.js': 'const Growth = __GAME.growth.Growth; __GAME.growth.install1();',
      '/js/condition.js': 'const Cond = __GAME.growth.Cond; __GAME.growth.install2();',
      '/js/training.js': 'const Training = __GAME.growth.Training; __GAME.growth.install3();',
      '/js/practice.js': 'const Practice = __GAME.growth.Practice; __GAME.growth.install4();',
    },
  },
  transfer: {   // contract 다음에 (contract가 감싸던 Transfer.complete/bidFor를 여기서 편다)
    link: '__GAME.transfer.link(__GAME.lazyGlobals(__GAME.transfer.ENV));',
    files: {
      '/js/persona.js': 'const Persona = __GAME.transfer.Persona; __GAME.transfer.install5();',
      '/js/transfer.js': 'const Transfer = __GAME.transfer.Transfer; __GAME.transfer.install1();',
      '/js/deal.js': 'const Deal = __GAME.transfer.Deal;',
      '/js/loan.js': 'const Loan = __GAME.transfer.Loan; __GAME.transfer.install2();',
      '/js/surplus.js': 'const Surplus = __GAME.transfer.Surplus; __GAME.transfer.install3();',
    },
  },
  squad: {   // contract · transfer 다음에 (두 모듈이 감싸던 Squad.apply 안쪽 겹을 여기서 편다)
    link: '__GAME.squad.link(__GAME.lazyGlobals(__GAME.squad.ENV));',
    files: { '/js/squad.js': 'const Squad = __GAME.squad.Squad, SquadView = __GAME.squad.SquadView; __GAME.squad.install1();' },
  },
  life: {
    link: '__GAME.life.link(__GAME.lazyGlobals(__GAME.life.ENV));',
    files: {
      '/js/life.js': 'const Life = __GAME.life.Life; __GAME.life.install1();',
      '/js/bonus.js': 'const Bonus = __GAME.life.Bonus; __GAME.life.install2();',
      '/js/mutual.js': 'const Mutual = __GAME.life.Mutual; __GAME.life.install3();',
    },
  },
  staff: {
    link: '__GAME.staff.link(__GAME.lazyGlobals(__GAME.staff.ENV));',
    files: { '/js/staffc.js': 'const StaffC = __GAME.staff.StaffC, CoachFind = __GAME.staff.CoachFind; __GAME.staff.install1();' },
  },
  club: {   // 이사회 예산(Transfer.complete) · 무직(Season.today) · 트레이드 마음 정리(Trade.swap)는 transfer · season · contract 모듈과 함께일 때 한 벌
    link: '__GAME.club.link(__GAME.lazyGlobals(__GAME.club.ENV));',
    files: {
      '/js/coaches.js': 'const Coach = __GAME.club.Coach;',
      '/js/club.js': 'const Club = __GAME.club.Club; __GAME.club.install2();',
      '/js/board.js': 'const Board = __GAME.club.Board, Trade = __GAME.club.Trade; __GAME.club.install3();',
      '/js/boardmeet.js': 'const BoardMeet = __GAME.club.BoardMeet; __GAME.club.install4();',
      '/js/fame2.js': 'const FameDyn = __GAME.club.FameDyn; __GAME.club.install5();',
    },
  },
  away: {   // 훈련 날 처리(Training.daily)는 growth 모듈과 함께일 때 한 벌
    link: '__GAME.away.link(__GAME.lazyGlobals(__GAME.away.ENV));',
    files: { '/js/away.js': 'const Away = __GAME.away.Away; __GAME.away.install1();' },
  },
  records: {   // Season.rate · champions 뒤 처리는 season 모듈과 함께일 때 한 벌
    link: '__GAME.records.link(__GAME.lazyGlobals(__GAME.records.ENV));',
    files: {
      '/js/awards.js': 'const Awards = __GAME.records.Awards; __GAME.records.install1();',
      '/js/pstats.js': 'const PStats = __GAME.records.PStats; __GAME.records.install2();',
      '/js/champledger.js': 'const CLedger = __GAME.records.CLedger; __GAME.records.install3();',
    },
  },
  news: {
    link: '__GAME.news.link(__GAME.lazyGlobals(__GAME.news.ENV));',
    files: {
      '/js/newsgen.js': 'const NewsGen = __GAME.news.NewsGen; __GAME.news.install1();',
      '/js/newsgen2.js': 'const Recap = __GAME.news.Recap; __GAME.news.install2();',
    },
  },
  meta: {
    link: '__GAME.meta.link(__GAME.lazyGlobals(__GAME.meta.ENV));',
    files: {
      '/js/patch.js': 'const Patch = __GAME.meta.Patch; __GAME.meta.install1();',
      '/js/meta2.js': 'const Meta2 = __GAME.meta.Meta2; __GAME.meta.install2();',
    },
  },
  mastery: {
    link: '__GAME.mastery.link(__GAME.lazyGlobals(__GAME.mastery.ENV));',
    files: {
      '/js/mastery-model.js': 'const MasteryModel = __GAME.mastery.MasteryModel;',
      '/js/mastery.js': 'const Mastery = __GAME.mastery.Mastery; __GAME.mastery.install2();',
      '/js/soloq.js': 'const SoloQ = __GAME.mastery.SoloQ; __GAME.mastery.install3();',
    },
  },
  fame: {
    link: '__GAME.fame.link(__GAME.lazyGlobals(__GAME.fame.ENV));',
    files: {
      '/js/fame.js': 'const Fame = __GAME.fame.Fame;',
      '/js/rivalry.js': 'const Rivalry = __GAME.fame.Rivalry;',
      '/js/relations.js': 'const Relations = __GAME.fame.Relations; __GAME.fame.install3();',
    },
  },
  people: {   // Scrim.days/today/go · Meet.topics/react의 선수단 일정 처리는 away 모듈과 함께일 때 한 벌
    link: '__GAME.people.link(__GAME.lazyGlobals(__GAME.people.ENV));',
    files: {
      '/js/scrim.js': 'const Scrim = __GAME.people.Scrim; __GAME.people.install1();',
      '/js/cupdraft.js': 'const CupDraft = __GAME.people.CupDraft; __GAME.people.install2();',
      '/js/interviews.js': 'const Talk = __GAME.people.Talk; __GAME.people.install3();',
      '/js/community.js': 'const Rel = __GAME.people.Rel, Community = __GAME.people.Community; __GAME.people.install4();',
      '/js/meet.js': 'const Meet = __GAME.people.Meet; __GAME.people.install5();',
      '/js/asiangames.js': 'const AG = __GAME.people.AG; __GAME.people.install6();',
    },
  },
  recruit: {   // ppcareer의 Awards.give(소속팀)는 records 모듈과 함께일 때 한 벌
    link: '__GAME.recruit.link(__GAME.lazyGlobals(__GAME.recruit.ENV));',
    files: {
      '/js/recruit.js': 'const Recruit = __GAME.recruit.Recruit, YouthView = __GAME.recruit.YouthView; __GAME.recruit.install1();',
      '/js/ppcareer.js': 'const PPCareer = __GAME.recruit.PPCareer; __GAME.recruit.install2();',
      '/js/genpool.js': '__GAME.recruit.install3();',
      '/js/challenges.js': 'const Chal = __GAME.recruit.Chal; __GAME.recruit.install4();',
      '/js/retired.js': 'const Retired = __GAME.recruit.Retired; __GAME.recruit.install5();',
    },
  },
  core: {   // 바탕 객체들 (뒤 파일이 감싸는 것은 그 파일 쪽에서)
    link: '__GAME.core.link(__GAME.lazyGlobals(__GAME.core.ENV));',
    files: {
      '/js/attributes.js': 'const Attributes = __GAME.core.Attributes; __GAME.core.install1();',
      '/js/identity.js': 'const Ident = __GAME.core.Ident; __GAME.core.install2();',
      '/js/manager.js': 'const Manager = __GAME.core.Manager; __GAME.core.install3();',
      '/js/schedule.js': 'const Schedule = __GAME.core.Schedule; __GAME.core.install4();',
      '/js/roster.js': 'const Roster = __GAME.core.Roster; __GAME.core.install5();',
      '/js/champions.js': 'const Champions = __GAME.core.Champions; __GAME.core.install6();',
      '/js/traits.js': 'const Traits = __GAME.core.Traits; __GAME.core.install7();',
      '/js/fixtures.js': 'const Fixtures = __GAME.core.Fixtures; __GAME.core.install8();',
      '/js/career.js': 'const Career = __GAME.core.Career; __GAME.core.install9();',
      '/js/player.js': 'const Player = __GAME.core.Player; __GAME.core.install10();',
      '/js/match.js': 'const Results = __GAME.core.Results, Match = __GAME.core.Match; __GAME.core.install11();',
      '/js/stats.js': 'const Stats = __GAME.core.Stats; __GAME.core.install12();',
    },
  },
  world: {   // 하루 진행 · 밴픽 AI · 뉴스 · 대회 결과 · 라커룸
    link: '__GAME.world.link(__GAME.lazyGlobals(__GAME.world.ENV));',
    files: {
      '/js/clock.js': 'const Clock = __GAME.world.Clock; __GAME.world.install1();',
      '/js/draft.js': 'const Style = __GAME.world.Style, Draft = __GAME.world.Draft; __GAME.world.install2();',
      '/js/news.js': 'const News = __GAME.world.News; __GAME.world.install3();',
      '/js/engine.js': 'const Inbox = __GAME.world.Inbox, World = __GAME.world.World, Engine = __GAME.world.Engine, Proc = __GAME.world.Proc, Events = __GAME.world.Events, KEEP_ACTS = __GAME.world.KEEP_ACTS; __GAME.world.install4();',
      '/js/results.js': 'const CompResults = __GAME.world.CompResults; __GAME.world.install5();',
      '/js/locker.js': 'const Locker = __GAME.world.Locker; __GAME.world.install6();',
    },
  },
  base: {   // 자료 · 커리어 시작 · 포털 · 날짜 표기 · 아이콘
    link: '__GAME.base.link(__GAME.lazyGlobals(__GAME.base.ENV));',
    files: {
      '/js/stubs.js': 'const Data = __GAME.base.Data, Game = __GAME.base.Game, GameStubs = __GAME.base.GameStubs; __GAME.base.install1();',
      '/js/portal.js': 'const Portal = __GAME.base.Portal, Fmt = __GAME.base.Fmt, Icons = __GAME.base.Icons; __GAME.base.install2();',
    },
  },
  neg: {   // Persona.refuses · Market.util · Trade.propose 감싸기는 transfer · market · club 모듈과 함께일 때 한 벌
    link: '__GAME.neg.link(__GAME.lazyGlobals(__GAME.neg.ENV));',
    files: {
      '/js/negotiate.js': 'const Neg = __GAME.neg.Neg; __GAME.neg.install1();',
      '/js/negotiate2.js': '/* game/neg.ts Neg에 합침 */',
      '/js/negotiate3.js': '__GAME.neg.install3();',
    },
  },
  save: {   // 저장 · 설정 · 백업 · 계정 세이브 (8단계) — 불러올 때 세이브 버전 변환(next/src/save/migrate.ts)
    link: '__GAME.save.link(__GAME.lazyGlobals(__GAME.save.ENV));',
    files: {
      '/js/save.js': 'const Store = __GAME.save.Store, Settings = __GAME.save.Settings, BigStore = __GAME.save.BigStore, SaveSystem = __GAME.save.SaveSystem; __GAME.save.install1();',
      '/js/backup.js': 'const Backup = __GAME.save.Backup;',
      '/js/cloudsave.js': 'const CloudSave = __GAME.save.CloudSave; __GAME.save.install3();',
      '/js/keepsave.js': '__GAME.save.install4();',
    },
  },
  fantasy: {   // 판타지 · 카드팩 · 온라인 대전 · 랭킹 · 서버 지갑 · 조작 감지 (9단계, 1차 그대로)
    link: '__GAME.fantasy.link(__GAME.lazyGlobals(__GAME.fantasy.ENV));',
    files: {
      '/js/packs.js': 'const PackFX = __GAME.fantasy.PackFX, Packs = __GAME.fantasy.Packs; __GAME.fantasy.install1();',
      '/js/fantasy.js': 'const Fantasy = __GAME.fantasy.Fantasy, FzEvent = __GAME.fantasy.FzEvent; __GAME.fantasy.install2();',
      '/js/fzai.js': 'const FzAI = __GAME.fantasy.FzAI; __GAME.fantasy.install3();',
      '/js/online.js': 'const Online = __GAME.fantasy.Online; __GAME.fantasy.install4();',
      '/js/online-match.js': '__GAME.fantasy.install5();',
      '/js/ranking.js': 'const Ranking = __GAME.fantasy.Ranking; __GAME.fantasy.install6();',
      '/js/wallet.js': 'const Wallet = __GAME.fantasy.Wallet; __GAME.fantasy.install7();',
      '/js/fzsrv.js': 'const FzSrv = __GAME.fantasy.FzSrv; __GAME.fantasy.install8();',
      '/js/fzverify.js': 'const FzVer = __GAME.fantasy.FzVer; __GAME.fantasy.install9();',
      '/js/fzdraw.js': 'const FzDraw = __GAME.fantasy.FzDraw; __GAME.fantasy.install10();',
      '/js/fzduel.js': '__GAME.fantasy.install11();',
      '/js/guard.js': 'const Guard = __GAME.fantasy.Guard; __GAME.fantasy.install12();',
    },
  },
  shell: {   // 화면 바탕 — 라우터 · 메뉴 · 앱 시작 · 음악 등 (10단계, 1차: 파일 본문 그대로 installN 안에 · tools/port/screens.py)
    link: '__GAME.shell.link(__GAME.lazyGlobals(__GAME.shell.ENV));',
    files: {
      '/js/imgfix.js': '__GAME.shell.install1();',
      '/js/coin.js': '__GAME.shell.install2();',
      '/js/avatar.js': 'const { Avatar } = __GAME.shell.install3();',
      '/js/router.js': 'const { Router } = __GAME.shell.install4();',
      '/js/nav.js': 'const { NAV, NAV_GONE, NAV_ICON, MatchLock, Nav, Views } = __GAME.shell.install5();',
      '/js/hotkeys.js': 'const { Hotkeys } = __GAME.shell.install6();',
      '/js/footer.js': '__GAME.shell.install7();',
      '/js/gameui.js': 'const { G, Links } = __GAME.shell.install8();',
      '/js/cloud.js': 'const { Cloud } = __GAME.shell.install9();',
      '/js/setui.js': 'const { SetUI } = __GAME.shell.install10();',
      '/js/coupon.js': '__GAME.shell.install11();',
      '/js/playstats.js': 'const { Play } = __GAME.shell.install12();',
      '/js/faces.js': 'const { Faces } = __GAME.shell.install13();',
      '/js/app.js': '__GAME.legacy.install1(); const { App } = __GAME.shell.install14();',
      '/js/music.js': 'const { Music } = __GAME.shell.install15();',
      '/js/actlog.js': 'const { Act } = __GAME.shell.install16();',
    },
  },
  legacy: {   // 레거시 모드 (옛 파일 없음 — 새 구조에만 있다). 다른 매일 처리가 다 등록된 뒤 js/app.js 자리에서 설치한다
    link: '__GAME.legacy.link(__GAME.lazyGlobals(__GAME.legacy.ENV));',
    files: {},
  },
  title: {   // 처음 화면 — 인트로 · 타이틀 · 프로필 · 팀 고르기 · 튜토리얼 (10단계, 1차 그대로)
    link: '__GAME.title.link(__GAME.lazyGlobals(__GAME.title.ENV));',
    files: {
      '/js/screens/intro.js': '__GAME.title.install1();',
      '/js/screens/title.js': '__GAME.title.install2();',
      '/js/screens/titleui.js': '__GAME.title.install3();',
      '/js/screens/profile.js': '__GAME.title.install4();',
      '/js/screens/team.js': '__GAME.title.install5();',
      '/js/tutorial.js': 'const { Tutorial } = __GAME.title.install6();',
    },
  },
  pages: {   // 게임 화면 — 밴픽 · 전술 · 중계 · 라커룸 · 계약 등 (10단계, 1차 그대로)
    link: '__GAME.pages.link(__GAME.lazyGlobals(__GAME.pages.ENV));',
    files: {
      '/js/adminlog.js': 'const { AdminLog } = __GAME.pages.install1();',
      '/js/draftui.js': '__GAME.pages.install2();',
      '/js/tacticsui.js': '__GAME.pages.install3();',
      '/js/live.js': 'const { Live } = __GAME.pages.install4();',
      '/js/lockerui.js': '__GAME.pages.install5();',
      '/js/trainui.js': '__GAME.pages.install6();',
      '/js/awardpost.js': 'const { AwardPost } = __GAME.pages.install7();',
      '/js/contracts-ui.js': 'const { CView } = __GAME.pages.install8();',
      '/js/eventpage.js': 'const { EventPage } = __GAME.pages.install9();',
      '/js/metaview.js': 'const { MetaView } = __GAME.pages.install10();',
      '/js/ap26vote.js': 'const { Vote } = __GAME.pages.install11();',
    },
  },
  updates: {   // 업데이트 소식 (10단계, 1차 그대로)
    link: '__GAME.updates.link(__GAME.lazyGlobals(__GAME.updates.ENV));',
    files: {
      '/js/updates.js': 'const { Updates } = __GAME.updates.install1();',
    },
  },
};
exports.TABLE = TABLE;
exports.build = (names, root) => {
  const esbuild = require(path.join(root, 'next/node_modules/esbuild'));
  const bundle = esbuild.buildSync({ entryPoints: [path.join(root, 'next/src/game/index.ts')], bundle: true, format: 'iife', globalName: '__GAME', write: false, target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } }).outputFiles[0].text;
  const out = { '/__game.js': bundle + '\n' + names.map(n => { if (!TABLE[n]) throw new Error('표에 없음: ' + n); return TABLE[n].link; }).join('\n') };
  names.forEach(n => Object.assign(out, TABLE[n].files));
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace('<script src="js/mock-data.js', '<script src="/__game.js"></script>\n<script src="js/mock-data.js');
  out['/'] = out['/index.html'] = html;
  return out;
};
