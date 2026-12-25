// 타입 검사 켬 (4단계 정리: 경기 상태 Game · 선수 MatchPlayer · 교전 Fight는 engine/types.ts, 나머지 인자는 아직 any) — core.ts에서 나눈 구역 (4단계 정리). 속성 순서는 core.ts의 corePart이 정한다
import { DMath } from '../../../core/dmath';
import { part } from '../../types';
import type { Game, MatchPlayer, Fight, Dict } from '../../types';

export const commentPart = (env: Dict) => {
  const { Sim, Sim2, Sim3, Rift, Vision, JunglePet, Spells, Kits, Skills, Patch, CStats, Draft, Stats, Coach, Style, Player, Cond, Lines, Rivalry, Schedule, Season, Traits, Mastery, Champions } = env;
  return part({
   // 11.5: 실제 강팀·약팀 승률 곡선에 맞춘 값 (tools/validate-engine.md 참고)

    // ---------- 해설 ----------
    // 중계진 (가상 인물): 캐스터 — 장면을 크게 외친다 / 해설 정민 — 차분한 분석 / 해설 태오 — 텐션 높은 리액션
    // 중계진 (별명으로 부르는 가상 캐릭터): 캐스터 한 명 + 해설 둘. 캐스터는 경기마다 진 · 캐슬 중 하나
    //   진 캐스터: 소리를 길게 끄는 큰 외침 ("끝~났습니다!") / 캐슬 캐스터: 빠르고 시원한 진행
    //   왕자 해설(anal): 차분하게 이유를 짚는다 ("~거든요") / 구름 해설(hype): 급박한 순간 "비상!!"을 외친다
    voice(g: Game, who: string) { return who === 'cast' ? Lines.CREW[(g && g.caster) || Lines.CASTERS[0]] : Lines.CAST[who] || ''; },
    // 캐스터마다 다른 말: { jin, castle } 중 이번 캐스터 것
    // 궁극기 연출: 전장 어디든 합류하는 궁(텔레포트처럼 정신집중 3초) · 멀리서 도망가는 적을 잡는 궁
    ULT_JOIN: ['Shen', 'TwistedFate', 'Galio', 'Pantheon', 'Nocturne', 'Taliyah'],
    // 합류 궁 사거리 (R 1 · 2 · 3레벨, 게임 단위 · 1칸 = 150). 쉔만 맵 어디든
    ULT_RANGE: { Shen: [25000, 25000, 25000], TwistedFate: [5500, 5500, 5500], Galio: [4000, 4750, 5500], Pantheon: [5500, 5500, 5500], Nocturne: [2500, 3250, 4000], Taliyah: [2500, 4500, 6000] } as Record<string, number[]>,
    ULT_SNIPE: ['Jinx', 'Ezreal', 'Ashe', 'Senna', 'Draven', 'Karthus'],
    rName(p: MatchPlayer) { const ch = Champions.byId[p.c]; return ((((ch && ch.spells || []).find((s: any) => s.key === 'R') || {}).name) || '궁극기').split('/')[0].trim(); },
    lt(g: Game, key: string, v: any) { return Lines.text(g, key, v); },
    // 왕자 해설이 캐스터 말을 바로 받을 때만 '네, / 그렇죠.'를 붙인다
    reply(g: Game, key: string, v: any) { const who = Lines.voice(g, key), t = Lines.text(g, key, v, who); if (!t) return; const last = g.comm[g.comm.length - 1]; this.say(g, who, (who === 'anal' && last && last.who === 'cast' && g.t - last.t <= 2 && g.tr() < .4 ? this.pick(g, Lines.REPLY) : '') + t); g.lastAn = who; },   // 같은 문장은 한 경기에 두 번까지
    clock: (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`,
    pick(g: Game, arr: any) { return arr[Math.floor(g.tr() * arr.length)]; },
    cn: (p: MatchPlayer) => Champions.byId[p.vgC || p.c].name,
    laneKo: (l: string) => (({ top: '탑', mid: '미드', bot: '바텀' }) as Dict)[l],
    // 받침에 맞는 조사 (이/가, 을/를, 과/와, 은/는, 으로/로). 숫자는 읽는 소리, 영문 약칭은 알파벳 이름, 영문 단어는 끝소리로 판정
    // 받침: 0(영)·1(일)·3(삼)·6(육)·7(칠)·8(팔) / L(엘)·M(엠)·N(엔)·R(알) / 단어 끝 l·m·n·ng. (으)로는 ㄹ 받침이면 '로'
    josa(word: number | string, a: string, b: string) {
      const w = String(word ?? ''), last = w.slice(-1), ch = w.charCodeAt(w.length - 1), ro = a === '으로';
      let jong = 0, rieul = false;
      if (ch >= 0xAC00 && ch <= 0xD7A3) { jong = (ch - 0xAC00) % 28; rieul = jong === 8; }
      else if (/[0-9]/.test(last)) { jong = '013678'.includes(last) ? 1 : 0; rieul = '178'.includes(last); }
      else if (/[A-Z]/.test(last) && !/[a-z]/.test(w.slice(-2, -1)) && !/^[A-Z]{5,}$/.test(w)) { jong = 'LMNR'.includes(last) ? 1 : 0; rieul = 'LR'.includes(last); }
      else if (/[a-z]/i.test(last)) { jong = /(l|m|n|ng|ck|[aeiou][kptc]|ble|ine|one|ame|eme)$/i.test(w) ? 1 : 0; rieul = /(l|ble)$/i.test(w); }   // 소리 안 나는 끝 e: Diable(블) · Shine(인) · GotoOne(원) · Creme(렘). 다섯 글자부터는 대문자뿐이어도 단어로 읽는다 (MISSING이)
        // 끝소리: Paduck(덕) · Peanut(넛) · Top(톱)도 받침
      return w + (jong && !(ro && rieul) ? a : b);
    },
    // 오브젝트 · 구조물 기록: 기록 목록(ev)과 화면 알림(feed)에 함께 남긴다
    mark(g: Game, side: string, kind: string, icon: string, txt: string) { const st = g._stl; if (st) { g._stl = null; txt = `${Sim.josa(st.name, '이', '가')} ${Sim.josa(String(txt).replace(/ 처치/, ''), '을', '를')} 빼앗았습니다!`; } const e = { t: g.t, side, kind, icon, txt, obj: true, steal: !!st };   /* 강타 스틸: 실제 롤처럼 'OOO이(가) 드래곤을 빼앗았습니다!' */ g.ev.push(e); g.feed.push(e); if (this.OBJ_XP[kind]) this.objXp(g, side, kind); if (this.OBJ_XP[kind]) this.bounty(g, side, kind); },
    // 오브젝트 현상금 (실제 역전 장치): 14분 이후 골드가 1000 이상 뒤진 팀이 오브젝트 · 포탑을 잡으면 격차에 비례한 골드를 팀 전체가 나눠 받는다 (최대 팀 합계 1500)
    //   예전에는 없어서 초반에 조금만 앞서도 그대로 이기는 경기가 많았다 (10분에 앞선 팀 승률 86% — 실제 약 70%) — 베타 피드백
    BOUNTY: { drag: .25, herald: .2, baron: .35, grubs: .06, tower: .15 },
    // 맵 장악 (14분 이후): 킬 · 골드로 크게 앞선 팀은 상대 정글 캠프와 사이드 웨이브를 가져가고, 밀리는 팀은 자기 정글도 마음 놓고 못 먹는다.
    //   예전에는 앞선 팀이 뭉쳐 공성하는 동안 밀리는 팀이 포탑 밑에서 CS를 더 먹어, 20킬 이상 앞서도 골드 차이가 적었다 (베타 제보)
    CTL_K: .5, CTL_MAX: .6,
    ctl(g: Game, k: string) {
      const o = this.other(k), kd = g.side[k]!.kills - g.side[o]!.kills, gl = this.lead(g, k) / 1000;
      const x = Math.max(-1, Math.min(1, (kd / 12 + gl / 8) / 2));   // 킬 12 · 골드 8천 차이면 최대
      return Math.max(.35, 1 + x * (x > 0 ? this.CTL_MAX : this.CTL_K * 1.3));
    },
    // 피해량 집계용 최대 체력: 교전 피해는 '상대 최대 체력 대비 비율'로 오가므로, DPM은 그 비율 × 상대의 실제 최대 체력(레벨 · 아이템 반영)으로 센다.
    //   예전에는 1150 + 레벨×105 로 어림해서 1레벨 피해가 약 2배, 체력 아이템을 두른 탱커에게 준 피해는 약 60%로 잡혔다. DMG_K: 전체 눈금 보정
    DMG_K: 1, LANE_REGEN: 0,   // .02 → .04: 견제 v2로 주고받는 피해가 늘어 (체력 재생 · 흡혈 · 회복 몫)
    hpOf(v: MatchPlayer) { const s = typeof CStats !== 'undefined' && v.inv && CStats.now(v); return (s ? s.maxHP : 1150 + (v.lvl || 1) * 105) * this.DMG_K; },
    bounty(g: Game, side: string, kind: string) {
      if (this.min(g) < 14) return; const lag = -this.lead(g, side); if (lag < 1000) return;
      const v = Math.min(1500, lag * (this.BOUNTY[kind] || 0)); if (v < 100) return;
      const ps = this.alive(g, side); ps.forEach((p: MatchPlayer) => { p.gold += v / Math.max(1, ps.length); });
      if (v >= 400 && g.r() < .6) this.line(g, 'bounty', { t: g.side[side]!.t.short, v: Math.round(v / 10) * 10 });
    },
  });
};
