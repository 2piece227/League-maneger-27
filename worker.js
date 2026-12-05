// lm27.party 라우팅 (Cloudflare Workers · 정적 파일은 ASSETS)
//   /            → 소개 페이지 (site/index.html)
//   /img/…       → 소개 페이지 이미지 (site/img/…)
//   /play/…      → 게임 (저장소 루트 그대로 — 게임은 상대 경로만 쓰므로 하위 경로에서도 동작)
//   /api/online   → 지금 접속자 수 (WebSocket · Durable Object 하나)
//   /api/room/코드 → 판타지 온라인 대련 방 (WebSocket · Durable Object 하나가 방 하나)
//   그 밖        → 소개 페이지 쪽 파일, 없으면 404
import { DurableObject } from 'cloudflare:workers';

const CODE = /^[A-HJ-NP-Z2-9]{6}$/;   // 헷갈리는 글자(I · O · 0 · 1) 없는 6자리

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    let p = u.pathname;
    // 지금 접속자 수: /api/online?r=play (게임) · ?r=view (소개 페이지, 세기만 하고 받기만 한다)
    if (/^\/(?:play\/)?api\/online$/.test(p)) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
      return env.PRESENCE.get(env.PRESENCE.idFromName('global')).fetch(req);
    }
    const api = p.match(/^\/(?:play\/)?api\/room\/([^/]+)$/);
    if (api) {
      const code = api[1].toUpperCase();
      if (!CODE.test(code)) return new Response('bad code', { status: 400 });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
      return env.ROOM.get(env.ROOM.idFromName(code)).fetch(req);
    }
    if (p === '/play') return Response.redirect(u.origin + '/play/' + u.search, 301);
    const game = p.startsWith('/play/');
    if (game) p = p.slice(5);
    else if (p === '/' || p === '/index.html') p = '/site/';
    else if (!p.startsWith('/site/')) p = '/site' + p;
    u.pathname = p;
    const res = await env.ASSETS.fetch(new Request(u, req));
    // 자산 쪽 리다이렉트(…/index.html → …/ 등)는 바깥 주소 기준으로 돌려준다
    const loc = res.headers.get('Location');
    if (loc && res.status >= 300 && res.status < 400) {
      const L = new URL(loc, u);
      const out = game ? '/play' + L.pathname : L.pathname.startsWith('/site/') ? L.pathname.slice(5) : L.pathname;
      return Response.redirect(new URL(out + L.search, req.url).toString(), res.status);
    }
    return res;
  },
};

// ---------- 온라인 대련 방 ----------
//   서버는 방 상태(두 자리 · 준비 · 룰 · 단계)와 채팅만 들고 있고, 밴픽 · 관전 조작은 순서만 매겨 상대에게 그대로 전달한다 (경기는 두 화면이 같은 시드로 각자 계산)
//   메시지 (클라이언트 → 서버, JSON): hello { id, name, team, cards } · ready { v } · rules { rules } (방장) · chat { text } · start (방장) · relay { kind, data } · leave
//   메시지 (서버 → 클라이언트): state { room } · chat { slot, name, text, at } · relay { from, n, kind, data } · err { msg }
const RULES = { sets: [1, 3, 5], fearless: [false, true], enh: [true, false], timer: [30, 60, 0] };
const DEF = { sets: 3, fearless: false, enh: true, timer: 30 };
const IDLE_MS = 2 * 60 * 60 * 1000;   // 2시간 아무 일 없으면 방을 지운다

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => { this.room = (await this.ctx.storage.get('room')) || null; this.log = (await this.ctx.storage.get('log')) || []; this.rl = (await this.ctx.storage.get('rl')) || []; });
  }
  fresh() { return { host: null, seats: { 1: null, 2: null }, rules: { ...DEF }, phase: 'lobby', seed: null, n: 0 }; }
  async fetch(req) {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id: null, last: 0 });
    return new Response(null, { status: 101, webSocket: client });
  }
  async save() { await this.ctx.storage.put('room', this.room); await this.ctx.storage.setAlarm(Date.now() + IDLE_MS); }
  async alarm() { await this.ctx.storage.deleteAll(); this.room = null; this.log = []; this.rl = []; this.ctx.getWebSockets().forEach(ws => { try { ws.close(1000, 'expired'); } catch (e) {} }); }
  send(ws, o) { try { ws.send(JSON.stringify(o)); } catch (e) {} }
  all(o) { const s = JSON.stringify(o); this.ctx.getWebSockets().forEach(ws => { try { ws.send(s); } catch (e) {} }); }
  online() { const on = new Set(this.ctx.getWebSockets().filter(ws => ws.readyState === 1).map(ws => (ws.deserializeAttachment() || {}).id).filter(Boolean)); return on; }
  view() { const on = this.online(), R = this.room; return { ...R, seats: Object.fromEntries(Object.entries(R.seats).map(([k, v]) => [k, v && { ...v, on: on.has(v.id) }])) }; }
  slotOf(id) { const S = this.room && this.room.seats; return S ? (S[1] && S[1].id === id ? 1 : S[2] && S[2].id === id ? 2 : 0) : 0; }
  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object' || typeof raw !== 'string' || raw.length > 60000) return;
    const at = ws.deserializeAttachment() || {};
    if (m.t === 'hello') {
      const id = String(m.id || '').slice(0, 40); if (!/^[a-z0-9-]{8,40}$/i.test(id)) return this.send(ws, { t: 'err', msg: '잘못된 접속입니다' });
      if (!this.room) this.room = this.fresh();
      const R = this.room; let s = this.slotOf(id);
      if (!s) { s = !R.seats[1] ? 1 : !R.seats[2] ? 2 : 0; if (!s) return this.send(ws, { t: 'err', msg: '방이 가득 찼습니다', full: 1 }); }
      const old = R.seats[s] || {};
      R.seats[s] = { id, name: String(m.name || '감독').slice(0, 20), team: String(m.team || '').slice(0, 40), cards: Array.isArray(m.cards) ? m.cards.slice(0, 12) : [], ready: R.phase === 'lobby' ? !!old.ready && old.id === id : !!old.ready };
      if (!R.host) R.host = id;
      ws.serializeAttachment({ id, last: 0 });
      await this.save();
      this.send(ws, { t: 'hi', slot: s, chat: this.log.slice(-40), relays: R.phase === 'lobby' ? [] : this.rl });   // 다시 들어오면 이번 대련의 밴픽 · 결과를 처음부터 다시 맞춘다
      return this.all({ t: 'state', room: this.view() });
    }
    const s = this.slotOf(at.id), R = this.room; if (!s || !R) return;
    if (m.t === 'chat') {
      const now = Date.now(); if (now - (at.last || 0) < 500) return; ws.serializeAttachment({ ...at, last: now });
      const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 200); if (!text) return;
      const c = { t: 'chat', slot: s, name: R.seats[s].name, text, at: now }; this.log.push(c); if (this.log.length > 60) this.log = this.log.slice(-60);
      await this.ctx.storage.put('log', this.log);
      return this.all(c);
    }
    if (m.t === 'ready' && R.phase === 'lobby') { R.seats[s].ready = !!m.v; await this.save(); return this.all({ t: 'state', room: this.view() }); }
    if (m.t === 'rules' && R.phase === 'lobby' && R.host === at.id && m.rules) {
      for (const [k, opts] of Object.entries(RULES)) if (k in m.rules && opts.includes(m.rules[k])) R.rules[k] = m.rules[k];
      R.seats[1] && (R.seats[1].ready = false); R.seats[2] && (R.seats[2].ready = false);   // 룰이 바뀌면 준비를 다시
      await this.save(); return this.all({ t: 'state', room: this.view() });
    }
    if (m.t === 'start' && R.phase === 'lobby' && R.host === at.id) {
      if (!R.seats[1] || !R.seats[2] || !R.seats[1].ready || !R.seats[2].ready) return this.send(ws, { t: 'err', msg: '두 사람 모두 준비해야 시작할 수 있습니다' });
      R.phase = 'meta'; R.seed = crypto.randomUUID(); R.n = 0; R.startAt = Date.now(); this.rl = []; await this.ctx.storage.put('rl', this.rl);
      await this.save(); return this.all({ t: 'state', room: this.view() });
    }
    if (m.t === 'phase' && R.host === at.id && ['lobby', 'meta', 'draft', 'match', 'result'].includes(m.v)) {
      R.phase = m.v; if (m.v === 'lobby') { R.seats[1] && (R.seats[1].ready = false); R.seats[2] && (R.seats[2].ready = false); this.rl = []; await this.ctx.storage.put('rl', this.rl); }
      await this.save(); return this.all({ t: 'state', room: this.view() });
    }
    if (m.t === 'relay') {   // 밴픽 한 수 · 관전 조작: 서버가 번호를 매겨 두 화면이 같은 순서로 처리한다
      R.n++; await this.ctx.storage.put('room', this.room);
      const out = { t: 'relay', from: s, n: R.n, kind: String(m.kind || '').slice(0, 20), data: m.data ?? null };
      if (['meta', 'mv', 'res', 'nx'].includes(out.kind) && this.rl.length < 600) { this.rl.push(out); await this.ctx.storage.put('rl', this.rl); }   // 다시 접속한 사람에게 보낼 기록
      return this.all(out);
    }
    if (m.t === 'leave') {
      R.seats[s] = null; if (R.host === at.id) R.host = (R.seats[1] || R.seats[2] || {}).id || null;
      if (R.seats[1] === null && R.seats[2]) { R.seats[1] = R.seats[2]; R.seats[2] = null; }   // 남은 사람이 1P(방장)
      R.phase = 'lobby'; if (R.seats[1]) R.seats[1].ready = false;
      ws.serializeAttachment({ id: null, last: 0 });
      await this.save(); this.all({ t: 'state', room: this.view() });
      try { ws.close(1000, 'leave'); } catch (e) {}
    }
  }
  async webSocketClose(ws) { if (this.room) this.all({ t: 'state', room: this.view() }); }
  async webSocketError(ws) { if (this.room) this.all({ t: 'state', room: this.view() }); }
}

// ---------- 지금 접속자 수 ----------
//   게임을 연 사람마다 WebSocket 하나(태그 play). 소개 페이지는 태그 view로 숫자만 받는다
//   휴면(hibernation) WebSocket + 자동 ping 응답이라 연결을 유지하는 동안 서버를 깨우지 않는다 (무료 플랜 요청 수 아끼기)
export class Presence extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async fetch(req) {
    const r = new URL(req.url).searchParams.get('r') === 'play' ? 'play' : 'view';
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [r]);
    this.push();
    return new Response(null, { status: 101, webSocket: client });
  }
  count(skip) { return this.ctx.getWebSockets('play').filter(ws => ws !== skip && ws.readyState <= 1).length; }
  push(skip) { const s = JSON.stringify({ t: 'n', n: this.count(skip) }); this.ctx.getWebSockets().forEach(ws => { if (ws !== skip) try { ws.send(s); } catch (e) {} }); }
  async webSocketMessage() {}
  async webSocketClose(ws) { try { ws.close(1000); } catch (e) {} this.push(ws); }
  async webSocketError(ws) { this.push(ws); }
}
