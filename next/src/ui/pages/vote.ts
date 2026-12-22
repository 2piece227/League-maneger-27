// AP26 선수 투표 (옛 js/ap26vote.js)
import type { Dict } from '../../engine/types';
import { openVote } from '../react';
import { $ } from './env';

export function install() {
// AP26 (ALL-PRO 26) 선수 투표 — Supabase (supabase/migrations/20261207010000_ap26_vote.sql)
//   라인별 1~3명 · 계정(익명) 하나에 한 표 · 마감 전까지 바꿀 수 있다
//   투표한 계정은 AP26 출시 때 판타지에서 AP26 카드 1장을 무작위로 받는다 (Vote.voted()로 확인)
const Vote: Dict = {
  ROLES: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'], MAX: 3,
  END: '2026-12-23T00:00:00+09:00', END_KO: '12월 23일(수) 0시',   // 화면에서 막는 시각 · 표시 (서버 마감은 ap26_open())
  sel: null, role: 'TOP', q: '', mine: null, loaded: false, sending: false,
  on() { return typeof $.Cloud !== 'undefined' && $.Cloud.on(); },
  open() { return new Date() < new Date(this.END); },
  cands(r: string) { return $.Packs.pool().live.filter((c: any) => !c.cl && c.role === r).sort((a: any, b: any) => b.ovr - a.ovr || a.name.localeCompare(b.name)); },
  async voted() {
    if (!this.on() || !$.Cloud.user()) return null;
    const sb = await $.Cloud.sb(); if (!sb) return null;
    const { data } = await sb.from('ap26_votes').select('picks,updated_at').eq('user_id', $.Cloud.user().id).maybeSingle();
    return data ? { ...data, member: $.Cloud.member() } : null;
  },
  // 로그인하러 가는 동안 고른 선수를 잃지 않게 (돌아오면 이어서)
  DRAFT: 'lm27.ap26draft',
  keep() { try { localStorage.setItem(this.DRAFT, JSON.stringify(this.sel)); } catch (e: any) {} },
  async show(back: any) {
    if (!this.on()) return $.UI.toast('투표 서버가 아직 연결되지 않았습니다');
    await $.Packs.load();
    this.sel = Object.fromEntries(this.ROLES.map((r: string) => [r, []])); this.role = 'TOP'; this.q = '';
    let kept: any = null; if (back) { try { kept = JSON.parse(localStorage.getItem(this.DRAFT) || 'null'); } catch (e: any) {} }
    try { localStorage.removeItem(this.DRAFT); } catch (e: any) {}
    this.loaded = this.sending = false; openVote(this, () => this.load(kept));
  },
  // 이미 한 투표를 받아 와 고른 선수를 채운다
  async load(kept: any) {
    try { await $.Cloud.sb(); this.mine = $.Cloud.user() ? await this.voted() : null; } catch (e: any) { this.mine = null; }
    const src = kept || (this.mine && this.mine.picks);
    if (src) this.ROLES.forEach((r: string) => { this.sel[r] = (src[r] || []).filter((x: string) => typeof x === 'string').slice(0, this.MAX); });
    this.loaded = true;
  },
  done() { return this.ROLES.every((r: string) => this.sel[r].length >= 1); },
  async submit(redraw: any) {
    if (!this.done()) return;
    if (!this.open()) { $.UI.toast('투표가 마감되었습니다'); return redraw(); }
    if (!$.Cloud.member()) return $.UI.toast('디스코드 또는 구글로 로그인해 주세요');
    this.sending = true; redraw();
    try {
      await $.Cloud.call('cast_ap26_vote', { p_picks: this.sel });
      const first = !this.mine || !this.mine.member;
      this.mine = { picks: JSON.parse(JSON.stringify(this.sel)), member: true };
      try { localStorage.setItem('lm27.ap26vote2', '1'); } catch (e: any) {}
      $.UI.toast(first ? '투표했습니다! AP26 출시 때 카드 1장을 드려요 🎁' : '투표를 바꿨습니다', 3500);
      this.badge();
    } catch (e: any) { $.UI.toast('투표하지 못했습니다: ' + e.message, 4500); }
    this.sending = false; redraw();
  },
  local() { try { return localStorage.getItem('lm27.ap26vote2') === '1'; } catch (e: any) { return false; } },
  // 타이틀 화면 배너
  banner() {
    if (!this.on() || !this.open()) return '';
    return `<button class="t2-vote" data-vote><span class="t2-vote-ic">🗳</span><span><b>AP26 올프로 투표 ${this.local() ? '<em>참여 완료</em>' : '<em class="new">진행 중</em>'}</b><small>${this.END_KO} 마감 · 출시 때 AP26 카드 1장 받기</small></span><i>›</i></button>`;
  },
  badge() { document.querySelectorAll('.t2-vote').forEach((b) => { const n = document.createElement('div'); n.innerHTML = this.banner(); const x = n.firstElementChild; if (x) b.replaceWith(x); }); },
};
  return { Vote };
}
