// 랭킹 (옛 js/ranking.js)
import type { Dict } from '../../engine/types';
import type { LeagueEvent } from '../../types/game';
import { rulesAt } from '../../rules';
import { openRanking, showRanking } from '../../ui/react';
import { $ } from './env';
import { Fantasy } from './club';
import { Online } from './online';
import { FzVer } from './verify';

export const Ranking: Dict = {
  BOARDS: [
    ['fz_value', '판타지 평균 OVR', '주전 5명의 평균 OVR (강화 포함 · 같으면 구단 가치)'],
    ['fz_duel', '판타지 대련', '온라인 대련 승수 (같으면 승률)'],
    ['career', '커리어 감독 티어', '감독 점수(우승 포인트 + 업적 포인트 + 국제대회 · 승리)로 아이언 ~ 마스터 · 마스터 중 10위 안 그랜드마스터, 3위 안 챌린저'],
  ],
  TROPHY: { worlds: 100, msi: 60, fs: 40, ewc: 40, league: 40, cup: 25, kespa: 15, other: 10 },
  // ---------- 감독 티어 (커리어 랭킹): 감독 점수로 아이언 ~ 마스터, 마스터부터는 순위로 그랜드마스터(10위 안) · 챌린저(3위 안) ----------
  //   아이언 ~ 다이아몬드는 IV → I 네 단계, 단계 안 진행도는 LP(0~99)
  //   기준: 첫 시즌 우승 하나 · 20승 정도면 브론즈, 한 시즌 대회를 휩쓸면 골드 · 플래티넘, 여러 시즌 왕조를 쌓으면 다이아 · 마스터
  TIERS: [['iron', '아이언', 0, '#8b8f99'], ['bronze', '브론즈', 400, '#b0703f'], ['silver', '실버', 1200, '#b9c4d4'], ['gold', '골드', 2500, '#e0b84f'], ['plat', '플래티넘', 4500, '#3fc6b2'], ['emerald', '에메랄드', 7500, '#2ecc71'], ['dia', '다이아몬드', 12000, '#6aa8ff'], ['master', '마스터', 20000, '#c06cff']],
  TOP: [['gm', '그랜드마스터', 10, '#ff5a5a'], ['chal', '챌린저', 3, '#ffd86b']],
  tier(score: number, rank: any) {
    score = Number(score) || 0; const T = this.TIERS; let i = 0; while (i + 1 < T.length && score >= T[i + 1][2]) i++;
    const [k, name, lo, color] = T[i];
    if (k === 'master') {
      const top = rank ? [...this.TOP].reverse().find((x: any) => rank <= x[2]) : null;   // 챌린저 먼저
      const t = top || T[i];
      return { k: t[0], name: t[1], short: t[1], div: '', color: t[3], lp: Math.floor(score - lo), label: `${t[1]} ${Math.floor(score - lo).toLocaleString('ko-KR')}LP`, next: null };
    }
    const hi = T[i + 1][2], step = (hi - lo) / 4, d = Math.min(3, Math.floor((score - lo) / step)), lp = Math.min(99, Math.floor((score - lo - d * step) / step * 100));
    const div = ['IV', 'III', 'II', 'I'][d], nx = d < 3 ? `${name} ${['IV', 'III', 'II', 'I'][d + 1]}` : `${T[i + 1][1]} IV`;
    return { k, name, short: `${name} ${div}`, div, color, lp, label: `${name} ${div} · ${lp}LP`, next: nx, need: Math.ceil(lo + (d + 1) * step - score) };
  },
  // 티어 문장 색 (밝은 · 가운데 · 어두운). 그림은 ui/react/screens/career/Ranking.tsx Emblem
  EMB: { iron: ['#a89a93', '#5e504a', '#2a211e'], bronze: ['#f0b090', '#a8634a', '#43241a'], silver: ['#f2f7ff', '#93a2b8', '#36404f'], gold: ['#ffe6a0', '#cf963c', '#563510'],
    plat: ['#b5f6ff', '#36a9c4', '#0e3c48'], emerald: ['#9ff5bf', '#1fa35e', '#09361d'], dia: ['#d4e0ff', '#5b7be6', '#18215c'], master: ['#f5c4ff', '#a64fd6', '#36114c'],
    gm: ['#ffc0b0', '#d6402c', '#470c08'], chal: ['#fff5cc', '#e3b84e', '#1f4f9e'] },
  // 지금 커리어 저장의 감독 점수 (랭킹에 올리는 값과 같다)
  careerScore() {
    if (!$.App.state || !$.App.state.manager || typeof $.Career === 'undefined') return null;
    let S: any; try { S = $.Career.stats(); } catch (e: any) { return null; }
    const intl = new Set((S.intl || []).map((e: LeagueEvent) => e.year + ':' + e.base.replace('-playin', ''))).size;
    const R = typeof $.Chal !== 'undefined' ? $.Chal.eval() : null, cp = R ? R.total : 0;   // 업적 포인트 (js/challenges.js)
    const trophy = S.titles.reduce((s: number, t: any) => s + (this.TROPHY[t.kind] || 10), 0) * 10;
    return { S, R, intl, cp, trophy, score: trophy + intl * 30 + S.won.length + cp };
  },
  KEY: 'lm27.rank', EVERY: 5 * 60 * 1000,
  _last: {}, _at: {}, _t: 0, _el: null,
  pref() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (e: any) { return {}; } },
  setPref(p: any) { try { localStorage.setItem(this.KEY, JSON.stringify(p)); } catch (e: any) {} },
  on() { return typeof $.Cloud !== 'undefined' && $.Cloud.on(); },
  joined() { return this.on() && typeof $.Cloud !== 'undefined' && $.Cloud.member() && !this.pref().off && !(typeof $.CloudSave !== 'undefined' && $.CloudSave.ns() === 'dev'); },   // 관리자 빌드(개발 중 · 관리자 기능)는 라이브 랭킹에 올리지 않는다
  team(id: string) { return (($.App.db && $.App.db.teams) || []).find((t) => t.id === id) || null; },
  fz() { return typeof Fantasy !== 'undefined' && Fantasy.on && Fantasy.on() && $.App.state && $.App.state.fantasy; },
  // ---------- 지금 저장에서 점수 계산 ----------
  mine() {
    const out: any[] = [];
    if (!$.App.state || !rulesAt($.Clock.today()).ranking) return out;   // 레거시 커리어는 올리지 않는다
    if (this.fz()) {
      const F = Fantasy.F(); if (!F || F.admin || F.exAdmin) return out;   // 관리자 이름(무제한 코인)은 랭킹에 올리지 않는다
      const cards = (F.cards || []).filter((c: any) => !c.mat);
      const value = cards.reduce((s: any, c: any) => s + (Fantasy.SELL(c) || 0), 0);
      const line = Fantasy.ROLES.map((r: any) => Fantasy.card(F.lineup[r])).filter(Boolean);
      const ovr = Math.round(line.reduce((s: any, c: any) => s + Fantasy.cur(c), 0) / Fantasy.ROLES.length * 10) / 10;   // 빈 자리는 0 (한 명만 두고 평균을 높이지 못하게)
      const ln = line.map((c: Dict) => [c.role, FzVer.kind(c), c.id, c.name, Fantasy.cur(c), c.lv || 0, c.uid]);   // 주전 명단: 순위표에서 누르면 보인다 (번호는 서버가 카드를 확인할 때)
      out.push({ board: 'fz_value', team: F.team, score: value, detail: { ovr, n: cards.length, ln } });
      const d = F.duel || { w: 0, l: 0 };
      if (d.w + d.l > 0) out.push({ board: 'fz_duel', team: F.team, score: d.w * 1000 + Math.min(999, Math.round(d.w / (d.w + d.l) * 999)), detail: { w: d.w, l: d.l, ovr, ln } });
    } else if ($.App.state.manager && typeof $.Career !== 'undefined') {
      const C = this.careerScore(); if (!C) return out;
      const { S, R, intl, cp, score } = C;
      out.push({ board: 'career', team: '', score,   // 커리어는 감독 전체 기록 — 팀을 붙이지 않는다
        detail: { t: S.titles.length, i: intl, w: S.won.length, g: S.games.length, s: S.seasons || 0, cp, gr: this.tier(score).short, tt: R && R.titles.length ? R.titles[R.titles.length - 1] : '' } });
    }
    return out;
  },
  // 이름: 직접 바꾼 이름(이 기기 → 계정에 저장된 것) → 기본 이름
  //   기본 이름에 구글 실명을 쓰지 않는다 (베타 제보: 구글 로그인하면 랭킹에 실명이 떴다) — 디스코드 표시 이름은 닉네임이라 그대로
  //   직접 바꾼 이름은 계정(user_metadata.lm_name)에도 저장해서 다른 기기에서 로그인해도 같은 이름으로 올라간다
  chosen() { const p = this.pref(), m = (typeof $.Cloud !== 'undefined' && ($.Cloud.user() || {}).user_metadata) || {}; return String(p.name || m.lm_name || '').trim().slice(0, 16); },
  defName() {
    const u = (typeof $.Cloud !== 'undefined' && $.Cloud.user()) || {}, m = u.user_metadata || {}, c = m.custom_claims || {};
    const prov = u.app_metadata && u.app_metadata.provider;
    const nick = prov === 'discord' ? (c.global_name || m.user_name || m.name || '') : '';
    return String(nick || `감독${String(u.id || '').replace(/-/g, '').slice(0, 4).toUpperCase()}`).slice(0, 16);
  },
  name() { return (this.chosen() || this.defName() || '감독').slice(0, 16); },
  // 기기 번호 (랭킹 전용 · 플레이 통계 번호와 따로): 여러 기기에서 같은 계정으로 할 때 어느 기기 기록인지 구분
  dev() { try { let d = localStorage.getItem('lm27.rankDev'); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('lm27.rankDev', d); } return d; } catch (e: any) { return 'x'; } },
  // 서버에 올라가 있는 내 기록 (판마다 한 번만 읽는다)
  _srv: {},
  async srv(board: any) {
    if (board in this._srv) return this._srv[board];
    const sb = await $.Cloud.sb(), u = $.Cloud.user(); if (!sb || !u) return null;
    const { data } = await sb.from('rankings').select('score,detail').eq('board', board).eq('user_id', u.id).maybeSingle();
    return (this._srv[board] = data || null);
  },
  // ---------- 올리기: 로그인하면 자동 (빠지기를 누르기 전까지) ----------
  async submit(force: any) {
    if (!this.joined()) return 0;
    const rows = this.mine(); if (!rows.length) return 0;
    let n = 0;
    for (const r of rows) {
      const k = JSON.stringify(r);
      if (!force && this._last[r.board] === k) continue;
      // 서버는 같은 판에 20초 안에 다시 올리면 조용히 무시한다 → 그 안이면 보내지 않고 잠시 뒤 다시 보낸다
      //   (예전에는 무시된 것도 '올렸다'고 기억해서, 점수가 또 바뀔 때까지 옛 점수가 남았다 — 베타 제보: 과제 화면은 실버인데 랭킹은 브론즈)
      const wait = 21000 - (Date.now() - (this._at[r.board] || 0));
      if (wait > 0) { clearTimeout(this._retry); this._retry = setTimeout(() => this.tick(true), wait + 300); continue; }
      // 계정 하나에 한 줄: 세이브가 계정을 따라가므로(js/cloudsave.js) 같은 판(같은 커리어 · 판타지)이면 늘 새 점수로 바꾸고,
      //   계정의 다른 커리어 기록은 내 점수가 더 높을 때만 바꾼다 (새 커리어를 시작해도 계정 최고 기록이 내려가지 않게)
      //   예전 기록(판 표시 cid가 없고 기기 번호 dv만 있는 것)은 같은 기기일 때만 같은 판으로 본다
      const dv = this.dev(), cid = this.fz() ? 'fz' : $.SaveSystem.cid(), cur = await this.srv(r.board).catch(() => null), cd = cur && cur.detail;
      const same = cd && (cd.cid ? cd.cid === cid : cd.dv === dv);
      if (cur && !same && this.below(r, cur)) { this._last[r.board] = k; continue; }
      const t = this.team(r.team), detail: Dict = { ...r.detail, tn: t ? (t.short || t.name || '') : '', dv, cid };
      this._at[r.board] = Date.now();
      await $.Cloud.call('submit_score', { p_board: r.board, p_name: this.name(), p_team: r.team, p_score: r.score, p_detail: detail });
      this._srv[r.board] = { score: r.score, detail };
      this._last[r.board] = k; n++;
    }
    return n;
  },
  async join() {
    if (!$.Cloud.member()) { $.Cloud.login('discord', 'rank'); return false; }
    const p = this.pref(); this.setPref({ ...p, off: false });
    try { const n = await this.submit(true); $.UI.toast(n ? '랭킹에 내 기록을 올렸습니다' : '랭킹에 참여했습니다. 게임을 진행하면 기록이 올라갑니다', 3000); return true; }
    catch (e: any) { $.UI.toast('랭킹 연결 실패: ' + e.message, 4500); return false; }
  },
  async rename() {
    const name = (prompt('랭킹에 표시할 이름 (1~16자 · 비우면 기본 이름 ' + this.defName() + ')', this.chosen()) ?? null); if (name == null) return false;
    const v = name.trim().slice(0, 16), p = this.pref(); this.setPref({ ...p, name: v, asked: true });
    try {
      const sb = await $.Cloud.sb(); if (sb) await sb.auth.updateUser({ data: { lm_name: v } }).catch(() => {});   // 다른 기기에서도 같은 이름
      await $.Cloud.call('rename_ranker', { p_name: v || this.defName() }); return true;
    } catch (e: any) { $.UI.toast('이름을 바꾸지 못했습니다: ' + e.message, 4000); return false; }
  },
  async leave() {
    if (!confirm('랭킹에서 내 기록을 모두 지울까요? (다시 참여하기 전까지 자동으로 올라가지 않습니다)')) return false;
    try { await $.Cloud.call('leave_ranking'); } catch (e: any) { $.UI.toast('지우지 못했습니다: ' + e.message, 4000); return false; }
    this.setPref({ ...this.pref(), off: true }); this._last = {}; $.UI.toast('랭킹에서 빠졌습니다'); return true;
  },
  tick(retry: any) { if (!this.joined() || (document.hidden && !retry)) return; this.submit().then((n: number) => { const el = [...(document.querySelectorAll('.modal-back .rk') as any)].pop(); if (n && retry && el && el.dataset.board && this._again) this._again(); }).catch((e: any) => console.warn('[ranking]', e)); },   // 미뤘다 올린 뒤 랭킹 창이 열려 있으면 다시 그린다
  // 순위 기준: 판타지 평균 OVR은 detail.ovr 먼저, 같으면 점수(구단 가치). 나머지는 점수
  below(a: Dict, b: Dict) { const o = (x: Dict) => Number((x.detail || {}).ovr) || 0, d = a.board === 'fz_value' ? o(a) - o(b) : 0; return d ? d < 0 : a.score < b.score; },
  // ---------- 읽기 ----------
  async top(board: string, limit: number = 50) {
    const sb = await $.Cloud.sb(); if (!sb) throw new Error('서버에 연결하지 못했습니다');
    let q = sb.from('rankings').select('user_id,name,team,score,detail,updated_at', { count: 'exact' }).eq('board', board);
    if (board === 'fz_value') q = q.order('detail->ovr', { ascending: false, nullsFirst: false });
    const { data, error, count } = await q.order('score', { ascending: false }).order('updated_at').limit(limit);
    if (error) throw new Error(error.message);
    return { rows: data || [], total: count || 0 };
  },
  async myRank(board: string) {
    const sb = await $.Cloud.sb(), u = $.Cloud.user(); if (!sb || !u) return null;
    const { data } = await sb.from('rankings').select('name,team,score,detail,updated_at').eq('board', board).eq('user_id', u.id).maybeSingle();
    if (!data) return null;
    const from = () => sb.from('rankings').select('user_id', { count: 'exact', head: true }).eq('board', board), o = (data.detail || {}).ovr;
    if (board === 'fz_value' && o != null) { const [hi, tie] = await Promise.all([from().gt('detail->ovr', o), from().eq('detail->ovr', o).gt('score', data.score)]); return { ...data, rank: (hi.count || 0) + (tie.count || 0) + 1 }; }
    const { count } = await from().gt('score', data.score);
    return { ...data, rank: (count || 0) + 1 };
  },
  fmt(board: string, r: any) {
    const d = r.detail || {};
    if (board === 'fz_value') return [`OVR ${d.ovr == null ? '-' : Number(d.ovr).toFixed(1)}`, `구단 가치 🪙 ${Number(r.score).toLocaleString('ko-KR')}`];
    if (board === 'fz_duel') { const g = (d.w || 0) + (d.l || 0); return [`${d.w || 0}승 ${d.l || 0}패`, `승률 ${g ? Math.round(d.w / g * 100) : 0}%`]; }
    return [`${Number(r.score).toLocaleString('ko-KR')}점`, `우승 ${d.t || 0} · 업적 ${(d.cp || 0).toLocaleString('ko-KR')}점 · ${d.w || 0}승`];
  },
  // 순위표에서 누른 구단의 주전: 포지션마다 카드 (예전 기록에는 명단이 없다 → null)
  lineOf(r: Dict): Dict[] | null {
    const ln = (r.detail || {}).ln; if (!Array.isArray(ln) || !ln.length) return null;
    return Fantasy.ROLES.map((role: string) => { const x = ln.find((y) => Array.isArray(y) && y[0] === role); if (!x) return { role };
      const [, k, id, name, ovr, lv] = x, c = Fantasy.findCard({ id, icon: k === 'icon' ? 1 : 0 }) || {};
      return { role, icon: k === 'icon', name: String(name), ovr: Number(ovr) || 0, lv: Number(lv) || 0, photo: c.photo, team: c.team }; });
  },
  // ---------- 화면 ----------
  ICON: { fz_value: '⭐', fz_duel: '⚔️', career: '🏆' },
  // 지금 모드의 순위표만: 판타지 안 → 판타지 순위표, 커리어 안 → 커리어 순위표, 타이틀 등 모드 밖 → 전부
  boards() {
    if (this.fz()) return this.BOARDS.filter((b: string[]) => b[0]!.startsWith('fz_'));
    if ($.App.careerActive && $.App.state && $.App.state.manager) return this.BOARDS.filter((b: any) => b[0] === 'career');
    return this.BOARDS;
  },
  // 순위표 HTML (창 · 화면 공용)
  open(board: string) {
    if (!this.on()) return $.UI.toast('랭킹 서버가 아직 연결되지 않았습니다');
    openRanking(this, this.board(board || (this.fz() ? 'fz_value' : $.App.state && $.App.state.manager ? 'career' : 'fz_value')));
  },
  board(id: string) { const BS = this.boards(); return BS.some((b: string[]) => b[0] === id) ? id : BS[0][0]; },   // 지금 모드에 없는 순위표면 첫 순위표
  // 순위표 한 장 읽기 (내 기록을 먼저 올린다)
  async load(board: string) {
    try {
      if (this.joined()) await this.submit().catch(() => {});
      const [{ rows, total }, me] = await Promise.all([this.top(board), this.myRank(board).catch(() => null)]);
      return { rows, total, me };
    } catch (e: any) { return { error: e.message }; }
  },
};

export function install() {
setInterval(() => Ranking.tick(), Ranking.EVERY);
setTimeout(() => Ranking.tick(), 30000);   // 켠 뒤 30초에 한 번 (예전에는 첫 업로드까지 5분 — 짧게 하고 끄면 갱신이 안 됐다)
document.addEventListener('visibilitychange', () => { if (document.hidden) Ranking.tick(true); });   // 다른 탭으로 가거나 창을 닫기 전에도
// 대련이 끝나면 바로 올린다
if (typeof Online !== 'undefined' && Online.record) { const rec = Online.record.bind(Online); Online.record = function (w: number) { rec(w); setTimeout(() => Ranking.tick(), 500); }; }
// 로그인하면 바로 한 번 올린다
if (typeof $.Cloud !== 'undefined' && $.Cloud.sub) { let was: any = null; $.Cloud.sub(() => { const m = $.Cloud.member(); if (m && was === false) setTimeout(() => Ranking.tick(), 1500); was = m; }); }

// 모드 안 랭킹 화면 (커리어 > 랭킹 · 판타지 > 랭킹): 창을 띄우지 않고 화면에 바로 순위표 (지금 모드 순위표만)
Ranking.page = function (el: HTMLElement, def: string) { showRanking(el, Ranking, Ranking.on() ? Ranking.board(def) : def); };
$.Views['career-ranking'] = (el: HTMLElement) => Ranking.page(el, 'career');
$.Views['fantasy-ranking'] = (el: HTMLElement) => Ranking.page(el, 'fz_value');
}
