// 시상 포스터 · 올프로 감독 투표 (옛 js/awardpost.js)
import type { Dict } from '../../engine/types';
import type { PlayerHit } from '../../types/game';
import { openBallot } from '../react';
import { $ } from './env';

export function install() {
/* LM 27 — 시상 포스터 · 올프로 감독 투표 (2.0.5)
   · 시상 기사(올프로 1st · 2nd · 3rd 팀, 올해의 선수 · 신인상 · 올해의 감독 · 파이널 MVP)는 글 대신 포스터로 보여 준다
     기사에 aw: { k, y, i?, ids[], tm[], label? } 가 붙어 있으면 뉴스 카드 · 기사 화면에서 이 포스터를 그린다 (js/news.js)
   · 올프로 투표: LCK 플레이오프(시즌 결승)가 끝나면 LCK 감독에게 투표 용지가 온다. 3일 뒤 발표
     미디어 20표 + LCK 10개 팀 감독 10표, 포지션마다 1위 5점 · 2위 3점 · 3위 1점. 자기 팀 선수에게도 투표할 수 있다
     감독(사용자)이 투표하지 않거나 기권하면 우리 팀 표는 다른 감독들과 같은 방식으로 정해진다 */
const AwardPost: Dict = {
  TITLE: {
    allpro: ['ALL-PRO TEAM', '올프로'], poy: ['PLAYER OF THE YEAR', '올해의 선수'], roty: ['ROOKIE OF THE YEAR', '신인상'],
    fmvp: ['FINALS MVP', '파이널 MVP'], coy: ['COACH OF THE YEAR', '올해의 감독'],
  },
  team(id?: string) { return (id && $.App.db && ($.App.db.teams.find((t) => t.id === id) || ($.Schedule.team && $.Schedule.team(id)))) || null; },

  // ---------- 올프로 투표 ----------
  PTS: [5, 3, 1],
  MEDIA: 20,
  cands(R: PlayerHit[], role: string, n: number = 8) { return R.filter((x: PlayerHit) => x.p.role === role).slice(0, n); },
  // R: Awards.ranked 결과, mine: { TOP: [pid, pid, pid], ... } (우리 팀 감독 표)
  count(Y: any, R: PlayerHit[], mine: any) {
    const lck = $.App.db.teams.filter((t) => t.league === 'LCK'), my = $.App.state.teamId, pts: Dict = {};
    const voters = [...Array.from({ length: this.MEDIA }, (_: any, i) => ({ id: 'm' + i })), ...lck.map((t) => ({ id: 'c' + t.id, tid: t.id }))];
    $.G.ROLES.forEach((role) => {
      const C = this.cands(R, role);
      voters.forEach((v: any) => {
        const ok = C;
        let order = ok.map((x: any) => ({ x, s: x.s + ($.G.rand(Y + v.id + x.pid, 'apv') - .5) * .6 })).sort((a: any, b: any) => b.s - a.s).map((o: any) => o.x);
        if (mine && v.tid === my && mine[role] && mine[role].length) {   // 감독이 고른 순서 → 빈 자리는 같은 방식으로 채운다
          const picked = mine[role].map((pid: any) => ok.find((x: any) => x.pid === pid)).filter(Boolean);
          order = [...picked, ...order.filter((x: any) => !picked.includes(x))];
        }
        order.slice(0, 3).forEach((x: any, i: any) => { pts[x.pid] = (pts[x.pid] || 0) + this.PTS[i]; });
      });
    });
    return pts;
  },
  eligible() {
    const t = $.App.db && $.App.db.teams.find((x) => x.id === $.App.state.teamId);
    return !!(t && t.league === 'LCK' && !$.App.state.unemployed);
  },
  st(Y: number | string) { return (($.Awards.st().apVote ||= {})[Y] ||= {}); },

  ballot(Y: any, mid: string) {
    const R = $.Awards.ranked(Y, 'LCK'), V = this.st(Y), picks: Dict = {}, cands: Dict = {};
    $.G.ROLES.forEach((r) => { picks[r] = ((V.mine || {})[r] || []).slice(); cands[r] = this.cands(R, r, 6); });
    let sent = false; const redraw = () => setTimeout(() => $.Portal.renderMessages && $.Portal.renderMessages(), 50);
    openBallot({ year: Y, due: V.due, picks, cands }, {
      submit: () => {
        if ($.G.ROLES.some((r) => !picks[r].length)) { $.UI.toast('포지션마다 적어도 1위는 골라 주세요'); return false; }
        sent = true; V.mine = picks; const m = $.Inbox.find(mid); if (m) m.reply = '투표를 제출했습니다. 결과는 발표 날 뉴스로 확인할 수 있습니다.';
        $.UI.toast('올프로 투표를 제출했습니다'); redraw(); return true;
      },
      // 제출하지 않고 닫으면 메시지를 다시 답할 수 있게 되돌린다
      cancel: () => { if (sent) return; const m = $.Inbox.find(mid); if (m && !m.expired) { m.answered = null; m.done = false; m.reply = ''; } redraw(); },
    });
  },
};

// LCK 플레이오프 우승팀이 정해지면: LCK 감독이면 투표 용지 → 3일 뒤 발표, 아니면 바로 발표
$.Awards.apStart = function (Y: string) {
  const s = this.st(); if (s.allpro[Y]) return;
  if (!AwardPost.eligible() || this.ranked(Y, 'LCK').length < 15) return this.allPro(Y);
  const V = AwardPost.st(Y); if (V.due) return;
  V.due = $.Store.addDays($.Clock.today(), 3);
  const m = $.Inbox.push({ from: { name: 'LCK 운영사무국', role: 'media' }, subject: `${Y} LCK 올프로 투표 — 감독 투표권`, priority: 'todo', link: 'portal-news',
    body: `${Y} 시즌 LCK 올프로 투표에 감독 투표권이 주어졌습니다.\n\n포지션마다 최대 3명을 순서대로 뽑습니다 (1위 5점 · 2위 3점 · 3위 1점). 자기 팀 선수에게도 투표할 수 있습니다.\n미디어 20표와 LCK 10개 팀 감독 표를 합쳐 ${$.Fmt.dayLabel(V.due)}에 1st · 2nd · 3rd 팀을 발표합니다.`,
    choices: [{ label: '투표 용지 열기', act: 'apVote', arg: Y }, { label: '기권한다', act: 'apSkip', arg: Y, reply: '이번 올프로 투표는 기권했습니다.' }] });
  V.msg = m.id;
};
$.Engine.ACTS.apVote = (m: any, Y: any) => { setTimeout(() => AwardPost.ballot(Y, m.id), 80); };
$.Engine.ACTS.apSkip = (m: any, Y: any) => { AwardPost.st(Y).skip = true; };
$.Engine.on((today: string) => {
  const s = $.App.state.aw; if (!s || !s.apVote) return;
  Object.entries(s.apVote).forEach(([Y, V]: any) => { if (V.due && today >= V.due && !(s.allpro || {})[Y]) { try { $.Awards.allPro(Y); } catch (e: any) { console.warn('[allpro]', e); } } });
});
  return { AwardPost };
}
