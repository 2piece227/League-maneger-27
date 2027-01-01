// lm27.party 라우팅 (Cloudflare Workers)
//   정적 파일 (/ 소개 페이지 · /play/ 게임)은 build.sh가 만든 dist/에서 워커 없이 바로 나간다
//   /api/online   → 지금 접속자 수 (WebSocket · Durable Object 하나)
//   /api/room/코드 → 판타지 온라인 대련 방 (WebSocket · Durable Object 하나가 방 하나)
//   /api/save…     → 로그인 계정별 클라우드 세이브 (R2 버킷 SAVES · 아래 cloudSave)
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
    if (/^\/(?:play\/)?api\/save(?:\/|$)/.test(p)) return cloudSave(req, env, p.replace(/^\/play/, ''));
    const api = p.match(/^\/(?:play\/)?api\/room\/([^/]+)$/);
    if (api) {
      const code = api[1].toUpperCase();
      if (!CODE.test(code)) return new Response('bad code', { status: 400 });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
      return env.ROOM.get(env.ROOM.idFromName(code)).fetch(req);
    }
    return env.ASSETS.fetch(req);   // 정적 파일은 보통 여기까지 오지 않는다 (run_worker_first는 /api/…만)
  },
};

// ---------- 클라우드 세이브 ----------
//   로그인(Supabase: 디스코드 · 구글)한 계정마다 R2 버킷 SAVES의 '<ns>/<계정 id>/<칸>'에 세이브 파일을 둔다
//   ns: live(lm27.party · 라이브 복사본) · dev(관리자 빌드) — 개발 중인 세이브가 라이브 게임에 섞이지 않게
//   칸: fz(판타지) · c-<커리어 id> — 계정마다 ns별 최대 SAVE_MAX칸(꽉 차면 가장 오래된 커리어 칸을 비운다), 한 칸 최대 SAVE_SIZE
//   GET /api/save?ns=live → 목록 · GET/PUT/DELETE /api/save/<ns>/<칸> → 받기 · 올리기 · 지우기
//   저장 번호(rev): 저장할 때마다 바뀐다 (R2 etag). 목록 · 받기 · 올리기 답에 준다. 올릴 때 X-Save-Base에 '알고 있던 번호'(처음이면 none)를 보내면
//     서버 것이 그 번호일 때만 바꾸고, 아니면 409 conflict + 지금 서버 것(cur) → 다른 기기의 진행을 모르고 덮어쓰지 않는다. 안 보내면 예전처럼 바로 덮어쓴다 (예전 게임)
//   토큰 확인은 Supabase에 직접 묻는다 (/auth/v1/user). 공개 키(publishable)만 쓴다 — 비밀 키는 여기 두지 않는다
const SB_URL = 'https://hehqavwgpeuwlzehwtst.supabase.co', SB_KEY = 'sb_publishable_kusdYrAnhdngNNM3hK5Jqw_wLadC6nr';
const SAVE_ORIGIN = /^(https:\/\/(localhost|(www\.|beta\.)?lm27\.party|2piece227\.github\.io|[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev)|http:\/\/localhost:5527)$/;
const SAVE_NS = /^(live|dev)$/, SAVE_SLOT = /^(fz|c-[\w-]{1,48})$/, SAVE_MAX = 20, SAVE_SIZE = 12 << 20;
const authCache = new Map();   // 토큰 → { uid, until } (같은 워커 안에서 잠깐만)
async function saveUser(req) {
  const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!tok || tok.length > 4096) return null;
  const c = authCache.get(tok); if (c && c.until > Date.now()) return c;
  const r = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + tok } });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  if (!u || !u.id || u.is_anonymous) return null;   // 익명 계정(예전 투표용)은 세이브를 못 둔다
  const v = { uid: u.id, until: Date.now() + 5 * 60 * 1000 };
  if (authCache.size > 500) authCache.clear();
  authCache.set(tok, v); return v;
}
function saveInfo(x) { let meta = null; try { meta = JSON.parse((x.customMetadata || {}).meta || 'null'); } catch (e) {} return { slot: x.key.split('/').pop(), size: x.size, at: x.uploaded, rev: x.etag, meta }; }
async function cloudSave(req, env, p) {
  const o = req.headers.get('Origin') || '', cors = { 'Access-Control-Allow-Origin': SAVE_ORIGIN.test(o) ? o : 'https://lm27.party', 'Access-Control-Allow-Methods': 'GET,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Authorization,Content-Type,X-Save-Meta,X-Save-Base', 'Access-Control-Expose-Headers': 'X-Save-Rev', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
  const out = (body, status = 200, h = {}) => new Response(typeof body === 'string' || body instanceof ReadableStream ? body : JSON.stringify(body), { status, headers: { 'Cache-Control': 'no-store', ...(typeof body === 'object' && !(body instanceof ReadableStream) ? { 'Content-Type': 'application/json' } : {}), ...cors, ...h } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!env.SAVES) return out({ error: 'off' }, 503);
  const me = await saveUser(req); if (!me) return out({ error: 'login' }, 401);
  const u = new URL(req.url), m = p.match(/^\/api\/save\/([^/]+)\/([^/]+)$/);
  if (!m) {
    if (req.method !== 'GET' || !/^\/api\/save\/?$/.test(p)) return out({ error: 'bad' }, 400);
    const ns = u.searchParams.get('ns') || 'live'; if (!SAVE_NS.test(ns)) return out({ error: 'bad' }, 400);
    const L = await env.SAVES.list({ prefix: `${ns}/${me.uid}/`, include: ['customMetadata'] });
    return out({ v: 2, max: SAVE_MAX, saves: L.objects.map(saveInfo) });
  }
  const [, ns, slot] = m; if (!SAVE_NS.test(ns) || !SAVE_SLOT.test(slot)) return out({ error: 'bad' }, 400);
  const key = `${ns}/${me.uid}/${slot}`;
  if (req.method === 'GET') { const ob = await env.SAVES.get(key); return ob ? out(ob.body, 200, { 'Content-Type': 'application/octet-stream', 'X-Save-Rev': ob.etag }) : out({ error: 'none' }, 404); }
  if (req.method === 'DELETE') { await env.SAVES.delete(key); return out({ ok: true }); }
  if (req.method !== 'PUT') return out({ error: 'bad' }, 405);
  const n = +(req.headers.get('Content-Length') || 0); if (n > SAVE_SIZE) return out({ error: 'big' }, 413);
  const body = await req.arrayBuffer(); if (!body.byteLength || body.byteLength > SAVE_SIZE) return out({ error: body.byteLength ? 'big' : 'bad' }, body.byteLength ? 413 : 400);
  let meta = '{}'; try { const x = JSON.parse(decodeURIComponent(req.headers.get('X-Save-Meta') || '%7B%7D')); meta = JSON.stringify({ label: String(x.label || '').slice(0, 80), date: String(x.date || '').slice(0, 10), savedAt: String(x.savedAt || '').slice(0, 30), team: String(x.team || '').slice(0, 12), fantasy: !!x.fantasy, k: /^lm27\.save\.[\w.-]{1,90}$/.test(x.k || '') ? x.k : '' }); } catch (e) {}
  const base = req.headers.get('X-Save-Base'), cur = await env.SAVES.head(key);
  if (base && (cur ? cur.etag : 'none') !== base) return out({ error: 'conflict', cur: cur && saveInfo(cur) }, 409);
  if (!cur) { const L = await env.SAVES.list({ prefix: `${ns}/${me.uid}/` }); if (L.objects.length >= SAVE_MAX) { const old = L.objects.filter(x => !x.key.endsWith('/fz')).sort((a, b) => new Date(a.uploaded) - new Date(b.uploaded)).slice(0, L.objects.length - SAVE_MAX + 1); if (!old.length) return out({ error: 'full', max: SAVE_MAX }, 409); await env.SAVES.delete(old.map(x => x.key)); } }   // 꽉 차면 가장 오래된 커리어 칸을 비운다
  const put = await env.SAVES.put(key, body, { customMetadata: { meta }, ...(base ? { onlyIf: new Headers(cur ? { 'If-Match': cur.httpEtag } : { 'If-None-Match': '*' }) } : {}) });   // 확인한 뒤 그 사이에 다른 기기가 올렸으면 null
  if (!put) { const now = await env.SAVES.head(key); return out({ error: 'conflict', cur: now && saveInfo(now) }, 409); }
  return out({ ok: true, size: body.byteLength, rev: put.etag });
}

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
      if (['meta', 'mv', 'tac', 'res', 'nx'].includes(out.kind) && this.rl.length < 600) { this.rl.push(out); await this.ctx.storage.put('rl', this.rl); }   // 다시 접속한 사람에게 보낼 기록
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
//   게임 · 소개 페이지를 연 사람마다 WebSocket 하나 (태그 play · view, 둘 다 센다)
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
  count(skip) { return this.ctx.getWebSockets().filter(ws => ws !== skip && ws.readyState <= 1).length; }
  push(skip) { const s = JSON.stringify({ t: 'n', n: this.count(skip) }); this.ctx.getWebSockets().forEach(ws => { if (ws !== skip) try { ws.send(s); } catch (e) {} }); }
  async webSocketMessage() {}
  async webSocketClose(ws) { try { ws.close(1000); } catch (e) {} this.push(ws); }
  async webSocketError(ws) { this.push(ws); }
}
