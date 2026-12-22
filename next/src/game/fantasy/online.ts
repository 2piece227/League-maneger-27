// 온라인 대련 대기실 (옛 js/online.js)
import type { Dict } from '../../engine/types';
import { showOnline } from '../../ui/react';
import { $ } from './env';
import { Fantasy } from './club';
import { Packs } from './packs';

export const Online: Dict = {
  ws: null, code: null, slot: 0, room: null, chat: [], meta: null, el: null, tries: 0, want: false, stage: null, chatOpen: false, unread: 0, sub: null,
  RULES: {
    sets: { label: '세트', opts: [[1, '단판'], [3, '3판 2선승'], [5, '5판 3선승']] },
    fearless: { label: '피어리스 드래프트', opts: [[false, '끄기'], [true, '켜기']] },
    enh: { label: '강화 수치', opts: [[true, '적용'], [false, '기본 OVR만']] },
    timer: { label: '픽 제한 시간', opts: [[30, '30초'], [60, '60초'], [0, '없음']] },
  },
  CH: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  me() { let id: any; try { id = localStorage.getItem('lm27.oid'); } catch (e: any) {} if (!id) { id = 'u' + Array.from(crypto.getRandomValues(new Uint8Array(10)), (b: number) => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem('lm27.oid', id); } catch (e: any) {} } return id; },
  server() { let o = ''; try { o = localStorage.getItem('lm27.oserver') || ''; } catch (e: any) {} if (o) return o; return /(^|\.)lm27\.party$|\.workers\.dev$/.test(location.hostname) ? location.origin : ''; },
  newCode() { return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b: any) => this.CH[b % this.CH.length]).join(''); },
  // ---------- 연결 ----------
  join(code: string) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return $.UI.toast('방 코드는 6자리입니다 (영문 · 숫자)');
    const base = this.server(); if (!base) return $.UI.toast('온라인 대련은 lm27.party에서만 할 수 있습니다');
    this.close(true); this.code = code; this.want = true; this.chat = []; this.meta = null; this.tries = 0; this.open();
  },
  open() {
    const ws = this.ws = new WebSocket(this.server().replace(/^http/, 'ws') + '/api/room/' + this.code);
    ws.onopen = () => { this.tries = 0; ws.send(JSON.stringify({ t: 'hello', id: this.me(), ...this.mine() })); };
    ws.onmessage = (e) => { let m: any; try { m = JSON.parse(e.data); } catch (x: any) { return; } this.on(m); };
    ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; if (this.want && this.tries++ < 8) { setTimeout(() => this.want && !this.ws && this.open(), 800 * this.tries); } this.draw(); };
  },
  send(o: any) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); },
  close(silent?: boolean) { this.want = false; const ws = this.ws; this.ws = null; if (ws) { try { if (!silent) ws.send(JSON.stringify({ t: 'leave' })); ws.close(); } catch (e: any) {} } if (!silent) { this.code = null; this.room = null; this.slot = 0; this.draw(); } },
  on(m: any) {
    if (m.t === 'hi') { this.slot = m.slot; this.chat = m.chat || []; }
    else if (m.t === 'state') { const was = this.room && this.room.phase; this.room = m.room; if (m.room.phase === 'meta' && was !== 'meta') this.metaStart(); }
    else if (m.t === 'chat') { this.chat.push(m); if (this.chat.length > 80) this.chat.shift();
      const live = this.stage && document.body.contains(this.stage);
      if (m.slot !== this.slot) { if (live && !this.chatOpen) { this.unread++; this.topDraw(); } else if (!live && !this.here()) $.UI.toast(`💬 ${m.name}: ${m.text}`, 3000); }
      return this.chatDraw(); }
    else if (m.t === 'relay') { if (m.kind === 'meta') { this.meta = m.data; } }
    else if (m.t === 'err') { $.UI.toast(m.msg); if (m.full) { this.want = false; this.code = null; } }
    this.draw();
  },
  here() { return this.el && document.body.contains(this.el); },
  host() { return this.room && this.room.seats[1] && this.room.seats[1].id === this.me(); },
  // 경기 입장 연출: VS (3초) → "메타를 확인하세요" (1.6초) → 메타 (12초) → 방장이 밴픽으로 넘긴다
  T: { vs: 3000, title: 4600, end: 16600 },
  timeline(t0: number) {
    clearInterval(this._mt); this._t0 = t0; let last: any = null;
    const tick = () => {
      const e = Date.now() - this._t0, sub = e < this.T.vs ? 'vs' : e < this.T.title ? 'title' : 'meta';
      this._left = Math.max(0, Math.ceil((this.T.end - e) / 1000));
      if (sub !== last) { last = sub; this.sub = sub; this.draw(); }
      if (e >= this.T.end) { clearInterval(this._mt); if (this.host() && this.room && this.room.phase === 'meta') this.send({ t: 'phase', v: 'draft' }); }
    };
    this._mt = setInterval(tick, 200); tick();
  },
  // ---------- 화면 ----------
  //   대기실 화면 · 무대 모양은 ui/react/screens/fantasy/FantasyOnline.tsx. paint: 대기실 화면 다시 그리기 · logs: 떠 있는 채팅 목록들 (둘 다 React가 채운다)
  paint: null, logs: new Set(),
  view(el: HTMLElement) { this.el = el; showOnline(el, this); this.draw(); },
  draw() {
    const R = this.room;
    if (this.code && R && R.phase !== 'lobby') { if (R.phase === 'meta' && !this._t0) this.timeline(Date.now() - this.T.title); this.stageDraw(); } else this.stageOff();
    if (this.here() && this.paint) this.paint();
  },
  chatDraw() { this.logs.forEach((f: any) => f()); },
  toggleChat() { this.chatOpen = !this.chatOpen; this.unread = 0; this.topDraw(); },
};

export function install() {
$.Views['fantasy-online'] = async (el: HTMLElement) => { await Packs.load(); if (!Fantasy.on()) return $.Router.go('portal-overview'); Online.view(el); };
}
