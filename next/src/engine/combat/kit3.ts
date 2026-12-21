// @ts-nocheck — 5단계 1차 옮김: 옛 js/kit3.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(Sim3 · Kit3 · Items3 · Champs3)를 채운다
//   훅 · Kit3.add 등록 순서가 결과를 정하므로, 설치 순서는 옛 index.html 순서 그대로 (engine/combat/index.ts)
// 챔피언 스킬 층 Kit3 (설계: docs/kit3-design.md) — v3 경기에서만
//  챔피언마다 명세(js/kits3/*.js, Kit3.def)로 스킬의 효과 · 시전 방식 · 쓰는 때를 적는다. 명세가 있는 챔피언은 옛 층(Skills.T/FIX ·
//  Champs3 훅 · OH · ADJ · DISP · AMMO)을 쓰지 않고 여기를 탄다. 명세가 없는 챔피언은 그대로 옛 층
//  시간: 엔진 1초 = 게임 1초 (교전은 0.25초씩). 거리: 명세는 게임 단위(유닛), 맵 단위로 바꿀 때 /150
//
//  명세 모양 (요약 — 자세한 것은 docs/kit3-design.md 4절)
//   Kit3.def('Poppy', {
//     dm: { Q2: { t, b, r } },                 // 데이터에 없는 피해 표 (형식은 data/skill-dmg.json)
//     P: { hit(g, a, v, ctx), tick(g, a), take(g, a, v, ctx), revive(g, v, rv, src) → false면 부활 취소, kill(g, a, v), cast(g, a, sk, hits), init(g, a), fight(g, a, f), amp(g, a, v, skill) },
//     Q: { shape: 'line', r: 430, w: 160, spd, hit: 'sure', fx: [ {dmg:'Q'}, {slow:.2, dur:1} ], self: [...], after: [...], use: 'always' },
//     R: { modes: { tap: {...}, full: {...} } } · { toggle: {...} } · { stages: [ {...}, {...} ], win: 4 } · { chan: 2.5, tick: [...] } · { ammo: { n: 2, re: [..] } }
//   });
import { DMath } from '../../core/dmath';
import { def } from './def';

export const ENV = ["Sim", "Sim3", "Rift", "Vision", "Skills", "CStats", "Kit3", "Champs3", "G"] as const;

export const install = (env) => {
  const { Sim, Sim3, Rift, Vision, Skills, CStats, Kit3, Champs3, G } = env;
  def(Kit3, {
    S: {}, T: {},
    def(c, s) { this.S[c] = s; },
    has(c) { return !!this.S[c]; },
    U: 150,
    t(g) { return g.tt ?? g.t; },

    // ---------- 상태 (버프 · 디버프 · 상태이상) ----------
    //  상태이상이 막는 것: mv 이동 · atk 평타 · sk 스킬 · dash 돌진. 하드 CC는 엔진의 p.cc(행동 불가)에도 적는다
    CCT: {
      stun: { hard: 1 }, knockup: { hard: 1, air: 1 }, knockback: { hard: 1, air: 1 }, pull: { hard: 1, air: 1 }, suppress: { hard: 1, nocl: 1 },
      fear: { hard: 1 }, taunt: { hard: 1 }, charm: { hard: 1 }, sleep: { hard: 1, wake: 1 }, stasis: {},
      root: { mv: 1, dash: 1 }, silence: { sk: 1 }, polymorph: { sk: 1, atk: 1 }, ground: { dash: 1 }, blind: { atk: 1 }, disarm: { atk: 1 },
    },
    // 엔진 가치표 (Sim2.CC와 같은 눈금: 기절 1.25초)
    CCV: { stun: 1.25, knockup: 1, knockback: .6, pull: .75, suppress: 1.4, fear: 1.1, taunt: 1.15, charm: 1.15, sleep: 1.1, root: .7, silence: .45, polymorph: .9, ground: .2, blind: .25, disarm: .3, stasis: 0 },
    st(p) {
      if (p.k3) return p.k3;
      const S = this.S[p.c] || {};
      return (p.k3 = { st: [], stk: {}, mk: {}, re: {}, tog: {}, ammo: {}, n: {}, form: S.form0 || '', res: S.res0 || 0, last: {}, units: [], next: [] });
    },
    live(p, t) { const k = this.st(p), L = k.st; for (let i = 0; i < L.length; i++) if (L[i].until <= t) { k.st = L.filter(x => x.until > t); break; } return k.st; },   // 끝난 상태가 있을 때만 새 목록 (예전과 같음)
    is(p, type, t) { return !!p.k3 && this.live(p, t).some(x => x.type === type); },
    sum(p, type, t) { if (!p.k3) return 0; let v = 0; for (const x of this.live(p, t)) if (x.type === type) v += x.v; return v; },
    max(p, type, t) { if (!p.k3) return 0; let v = 0; for (const x of this.live(p, t)) if (x.type === type) v = Math.max(v, x.v); return v; },
    // 상태 걸기. id가 같으면 새로 건다(중첩 안 함). 반환: 걸렸는지
    add(g, q, type, v, dur, src, o = {}) {
      if (!q || q.dead || !(dur > 0)) return false;
      const t = this.t(g), C = this.CCT[type], k = this.st(q);
      if (C && src && src.side !== q.side) {
        if (this.live(q, t).some(x => x.type === 'unstop' && (type !== 'suppress' || x.v === 'full'))) return false;   // 저지 불가는 제압을 못 막는다 (v: 'full'이면 막음 — 모르가나 E 같은 상태이상 면역)
        const ss = this.live(q, t).find(x => x.type === 'sshield');
        if (ss) { k.st = k.st.filter(x => x !== ss); return false; }   // 주문 보호막: 첫 상태이상을 막고 사라진다
        if (!C.air) dur *= 1 - Math.min(.6, this.sum(q, 'ten', t));
      }
      const id = o.id || (src ? src.c + ':' : '') + type;
      k.st = k.st.filter(x => !(x.id === id && x.type === type));
      k.st.push({ id, type, v, until: t + dur, src, tags: o.tags, ...(this.curKey && this.curKey[0] === 'R' && src === q && dur >= .9 ? { ult: 1, t0: t } : this.curKey && 'QWE'.includes(this.curKey[0]) && src === q && dur >= 1.2 && type !== 'ms' ? { sk: this.curKey[0], t0: t }
        : !this.curKey && !this.inTick && (!this.curRK || this.curRK === 'P') && src === q && dur >= 1.2 && dur <= 20 && !['ms', 'stealth', 'unseen', 'untarget', 'disarm'].includes(type) && !this.CCT[type] ? { sk: 'P', t0: t } : {}) });   // 패시브로 자신에게 건 효과 (다리우스 녹서스의 힘 · 트런들 등): 화면 P 아이콘   // 궁으로 자신에게 건 효과: 화면 궁 아이콘에 남은 시간 (올라프 R처럼 늘어나면 같이)
      if (C && C.hard) { q.cc = Math.max(q.cc || 0, t + dur); if (q.chan || (q.k3 && q.k3.chan)) { q.chan = null; if (q.k3) q.k3.chan = null; q.castUntil = 0; } }
      if (type === 'root') { q.slow = Math.max(q.slow || 0, g.t + dur); q.slowV = Math.max(q.slow > g.t ? q.slowV || 0 : 0, .95); }
      if (type === 'stasis') q.stasis = Math.max(q.stasis || 0, t + dur);
      if (type === 'ms' && v < 0) { q.slow = Math.max(q.slow || 0, g.t + dur); q.slowV = Math.max(q.slow > g.t ? q.slowV || 0 : 0, -v); }
      return true;
    },
    clear(q, pred) { if (q.k3) q.k3.st = q.k3.st.filter(x => !pred(x)); },
    canAct(p, t, what) { if (!p.k3) return true; for (const x of this.live(p, t)) { const C = this.CCT[x.type]; if (C && (C.hard || C[what])) return false; } return true; },
    // 받는 몸이 맞을 수 있나 (대상 지정 불가 · 무적 · 은신)
    // 은신 · 위장 · 투명 (stealth): 평타 · 대상 지정 스킬 · 소환수만 못 노린다. 범위 · 직선 스킬과 지역은 맞는다. reveal(드러남)이면 풀림
    hidden(q, t) { return !!q.k3 && this.live(q, t).some(x => x.type === 'stealth') && !this.live(q, t).some(x => x.type === 'reveal'); },
    noTarget(q, t) { return this.untargetable(q, t) || this.hidden(q, t); },
    // 빙의 (비에고 R 패시브): dur초 동안 챔피언 c의 기본 스킬 · 평타 효과를 쓴다. 스탯 · 패시브 · R은 자기 것, 비용 없음
    //  자기 기본 스킬 재사용 대기는 따로 두었다가 돌려준다. R을 쓰거나 죽으면 끝
    possess(g, p, c, dur = 10) {
      if (!this.S[c] || p.dead) return false;
      if (p.vgC) this.unpossess(g, p);
      if (c === p.c) return false;
      p.vgCd = Object.fromEntries(Object.entries(p.cd2 || {}).filter(([k]) => k[0] !== 'R'));
      for (const k of Object.keys(p.vgCd)) delete p.cd2[k];
      p.vgC = p.c; p.c = c; p.k2 = null; p._csk = null; p.vgUntil = this.t(g) + dur;
      try { const P = this.S[c].P; if (P && P.init) P.init(g, p); } catch (e) { this.unpossess(g, p); return false; }
      const tok = p.vgTok = (p.vgTok || 0) + 1; this.later(g, this.t(g) + dur, () => { if (p.vgTok === tok) this.unpossess(g, p); });
      return true;
    },
    unpossess(g, p) {
      if (!p.vgC) return;
      p.vgLast = p.c; p.c = p.vgC; p.vgC = null; p.k2 = null; p._csk = null; p.vgTok = (p.vgTok || 0) + 1; p.vgUntil = 0;
      for (const k of Object.keys(p.cd2 || {})) if (k[0] !== 'R') delete p.cd2[k];
      Object.assign(p.cd2, p.vgCd || {}); p.vgCd = null;
    },
    // 패시브 명세: 빙의(비에고 R)로 다른 챔피언 킷을 쓰는 동안에도 패시브는 자기 것 (p.vgC = 원래 챔피언)
    P(p) { const S = this.S[p.vgC || p.c]; return S && S.P; },
    untargetable(q, t) { return !!q.k3 && this.live(q, t).some(x => x.type === 'untarget' || x.type === 'stasis'); },

    // ---------- 중첩 · 표식 ----------
    stk(p, name) { const s = this.st(p).stk[name]; return s ? s.n : 0; },
    addStk(g, p, name, n, max = 1e9, dur = 0) {
      const S = this.st(p).stk, t = this.t(g), s = S[name] && (!S[name].until || S[name].until > t) ? S[name] : (S[name] = { n: 0 });
      s.n = Math.max(0, Math.min(max, s.n + n)); s.until = dur ? t + dur : 0; return s.n;
    },
    mark(v, name, a) { const m = v.k3 && v.k3.mk[name + ':' + (a ? a.c + a.side : '')]; return m && m.until > (this.g ? this.t(this.g) : 0) ? m.n : 0; },
    addMark(g, a, v, name, n, max, dur) {
      const k = this.st(v), id = name + ':' + a.c + a.side, t = this.t(g), m = k.mk[id] && k.mk[id].until > t ? k.mk[id] : (k.mk[id] = { n: 0, src: a });
      m.n = Math.min(max || 99, m.n + n); m.until = t + (dur || 4); m.key ||= this.curRK || this.curKey || ''; m.max = max || m.max; return m.n;
    },
    takeMark(v, name, a) { if (v.k3) delete v.k3.mk[name + ':' + a.c + a.side]; },

    // ---------- 수치 ----------
    // 버프를 더한 지금 스탯 (CStats.now 복사본 + 상태)
    stat(p) {
      const A = CStats.now(p); if (!A || !p.k3 || !p.k3.st.length) return A;
      const t = this.t(this.g || { t: 0 });
      const ad = this.sum(p, 'ad', t), adF = this.sum(p, 'adF', t), ap = this.sum(p, 'ap', t), apF = this.sum(p, 'apF', t), cr = this.sum(p, 'crit', t), lt = this.sum(p, 'leth', t), arp = this.sum(p, 'armPen', t), mp = this.sum(p, 'mpenP', t);
      if (!ad && !adF && !ap && !apF && !cr && !lt && !arp && !mp) return A;
      const bonus = A.bonusAD + adF + (A.ad * ad);
      return { ...A, ad: A.ad * (1 + ad) + adF, bonusAD: bonus, ap: A.ap * (1 + ap) + apF, crit: Math.min(1, A.crit + cr), leth: A.leth + lt, armPen: Math.min(.9, A.armPen + arp), mpenP: Math.min(.9, A.mpenP + mp) };
    },
    data(p, ref) {
      if (ref && typeof ref === 'object') return ref;
      const own = p.vgC && /^[RP]/.test(String(ref));   // 빙의 중: R · 패시브 피해는 자기 것, 기본 스킬은 빌린 챔피언 것
      const c = own ? p.vgC : p.c, S = this.S[c] || {};
      if (S.dm && S.dm[ref]) return S.dm[ref];
      if (typeof Champs3 !== 'undefined') Champs3.patch(c);
      return ((own || !p.vgC) && p.dmgOv && p.dmgOv[ref]) || (CStats.dmg[c] || {})[ref] || (p.vgC && !own ? this.data({ c: p.vgC }, ref) : p.vgLast && !p.vgC ? this.data({ c: p.vgLast }, ref) : null);   // 빙의가 끝난 뒤 터지는 빌린 스킬 (잔나 Q 모으기 등)
    },
    // 스킬 한 방의 실제 피해 {p, m, t} (CStats.skillDmg와 같은 식, ADJ 없이 · 버프 스탯으로). rk: 랭크 기준 스킬 (기본: ref 첫 글자)
    amt(p, ref, v, rk) {
      const d = this.data(p, ref), A = this.stat(p), V = CStats.now(v), b = CStats.of(p.vgC || p.c); if (!d || !A || !V || !b) return null;
      const rank = Sim3.rank(p, rk || (typeof ref === 'string' ? ref[0] : 'Q')), at = x => Array.isArray(x) ? x[Math.min(x.length, rank) - 1] : x;
      const G = CStats.grow(p.lvl);
      const st = { ap: A.ap, ad: A.ad, bad: A.bonusAD, hp: A.maxHP, bhp: A.maxHP - (b.hp + b.hpL * G), arm: A.arm, barm: Math.max(0, A.arm - (b.arm + b.armL * G)), bmr: Math.max(0, A.mr - (b.mr + b.mrL * G)), mp: A.mpMax, lvl: p.lvl, as: A.as };
      const tHP = V.maxHP, tCur = Math.max(0, v.hp) * tHP;
      let x = at(d.b) || 0;
      for (const [val, k, ex] of d.r || []) {
        let pc = at(val); if (ex) for (const [ek, ev] of Object.entries(ex)) pc += ev / 100 * (st[ek] || 0);
        x += pc / 100 * (k === 'tmax' ? tHP : k === 'tmiss' ? tHP - tCur : k === 'tcur' ? tCur : (st[k] || 0));
      }
      x *= d.n || 1;
      return d.t === 'p' ? { p: x } : d.t === 't' ? { t: x } : d.t === 'x' ? { p: x / 2, m: x / 2 } : { m: x };
    },
    scale(d, k) { return d ? { p: (d.p || 0) * k, m: (d.m || 0) * k, t: (d.t || 0) * k } : d; },
    // 보호막 · 회복량 (절대값): ref가 키면 CStats.shield, 아니면 {b, r} 식 (대상 = 받는 사람)
    healAmt(p, ref, to, rk) {
      if (typeof ref === 'string') { const s = CStats.shield(p, ref, to); if (s) return s.v * CStats.now(to).maxHP; }
      const d = this.amt(p, typeof ref === 'string' ? ref : { t: 't', ...ref }, to, rk); return d ? (d.p || 0) + (d.m || 0) + (d.t || 0) : 0;
    },
    // 피해 주기 (엔진 deal, 스킬 배율 · 손맛). 반환: 넣은 비율
    hurt(g, a, q, d, f, tag, o = {}) {
      if (!d || q.dead) return 0;
      const fr = Sim3.frac(a, q, d) * Sim3.mul(g, a, q, o.auto ? false : true) * (o.auto ? 1 : Sim3.sx(a));
      return Sim3.deal(g, a, q, fr, f || g.fights.find(x => x.mem.has(q)), { tag, far: o.far });
    },

    // ---------- 효과 실행 ----------
    //  ctx: { g, a, f, sk, key, to, tg, foes, us, far, hits }. q: 지금 대상 (self 효과는 a)
    run(g, ctx, list, q) {
      if (!list) return;
      const cur0 = this.cur, ck0 = this.curRK; this.cur = ctx.a || cur0; this.curRK = ctx.key || ck0;   // 회복 · 보호막 출처 (닐라 패시브: 아군이 준 것만) · 표식을 남긴 스킬 (화면 아이콘)
      try { this.run0(g, ctx, list, q); } finally { this.cur = cur0; this.curRK = ck0; }
    },
    run0(g, ctx, list, q) {
      for (const e of list) {
        if (!e) continue;
        if (q && q.dead && !e.self && !e.always) return;
        if (e.delay) { const e2 = { ...e, delay: 0 }; this.later(g, this.t(g) + e.delay, () => { if (!ctx.a.dead || e.always) this.run(g, ctx, [e2], q); }); continue; }   // 조건(if)은 지연이 끝난 뒤에 본다
        if (e.if && !e.if(g, ctx, q)) continue;
        if (e.fx && e.p != null && g.r() >= e.p) continue;
        this.one(g, ctx, e, e.self ? ctx.a : q);
      }
    },
    one(g, ctx, e, q) {
      const a = ctx.a, t = this.t(g), D = Sim.dist, f = ctx.f;
      if (e.call) return e.call(g, ctx, q);
      if (e.dmg != null) {
        let d = this.amt(a, e.dmg === true ? ctx.key : e.dmg, q, e.rk || ctx.rk);
        if (!d) return;
        let x = (e.x ?? 1) * (typeof e.xf === 'function' ? e.xf(g, ctx, q) : 1);
        if (e.first && ctx.hits && ctx.hits[0] !== q) x *= e.first;
        d = this.scale(d, x);
        const k0 = q.dead;
        this.hurt(g, a, q, d, f, e.tag || 'skill:' + (ctx.key || '?')[0], { far: ctx.far });
        if (!k0 && q.dead) ctx.killed = (ctx.killed || 0) + 1;
        return;
      }
      if (e.dot != null) { const d = this.amt(a, e.dot === true ? ctx.key : e.dot, q, e.rk); if (d) Sim3.dot(g, a, q, this.scale(d, (e.x ?? 1) / (e.dur || 1)), e.dur || 1, e.id || a.c + ctx.key, 'skill:' + ctx.key[0]); return; }
      if (e.cc) { this.add(g, q, e.cc, 1, (e.dur ?? 1) * (e.durF ? e.durF(g, ctx, q) : 1), a, { id: e.id }); if (e.cc === 'pull' || e.cc === 'knockback') this.push(g, a, q, { dir: e.cc === 'pull' ? 'toward' : 'away', d: e.d ?? (e.cc === 'pull' ? 2.5 : 2) }, ctx); return; }
      if (e.slow != null) { this.add(g, q, 'ms', -e.slow, e.dur ?? 1.5, a, { id: e.id || a.c + ':slow' }); return; }
      if (e.move) { this.push(g, a, q, { dir: e.move, d: e.d ?? 2, up: e.up, wall: e.wall, coll: e.coll, from: e.from }, ctx); return; }
      if (e.dash) { this.dash(g, a, e, ctx); return; }
      if (e.ret) { const at0 = [...a.pos]; this.later(g, t + e.ret, () => { if (!a.dead && (!e.cond || e.cond(g, ctx))) Sim3.move(g, a, at0); }); return; }
      if (e.shield != null) { for (const w of this.who(g, ctx, e.to, q)) { const v = this.healAmt(a, e.shield, w, e.rk) * (e.x ?? 1); if (v > 0) Sim3.addShield(g, w, v / CStats.now(w).maxHP * (1 + this.sum(a, 'hsp', t)), e.dur || 2); } return; }
      if (e.heal != null) { for (const w of this.who(g, ctx, e.to, q)) { const v = e.heal === 'dealt' ? (ctx.dealt || 0) * (e.x ?? 1) : this.healAmt(a, e.heal, w, e.rk) * (e.x ?? 1); if (v > 0) Sim3.heal(g, w, v); } return; }
      if (e.buff) { for (const w of this.who(g, ctx, e.to || 'self', q)) this.add(g, w, e.buff, typeof e.v === 'function' ? e.v(g, ctx, w) : e.v ?? 1, e.dur || 3, a, { id: e.id || a.c + ':' + e.buff + ctx.key }); return; }
      if (e.debuff) { this.add(g, q, e.debuff, typeof e.v === 'function' ? e.v(g, ctx, q) : e.v ?? 1, e.dur || 3, a, { id: e.id || a.c + ':' + e.debuff }); return; }
      if (e.mark) { const n = this.addMark(g, a, q, e.mark, e.n ?? 1, e.max, e.dur); if (e.at && n >= e.at) { if (e.consume !== false) this.takeMark(q, e.mark, a); this.run(g, ctx, e.then, q); } return; }
      if (e.stack) { this.addStk(g, a, e.stack, e.n ?? 1, e.max, e.dur || 0); return; }
      if (e.reset) { [].concat(e.reset).forEach(k => { if (e.x != null && e.x < 1) a.cd2[k] = t + Math.max(0, (a.cd2[k] || 0) - t) * e.x; else a.cd2[k] = Math.min(a.cd2[k] || 0, t + (e.after || 0)); if (k === 'R') a.ultAt = Math.ceil(a.cd2.R); }); return; }
      if (e.cdr) { [].concat(e.cdr.k).forEach(k => { a.cd2[k] = Math.max(t, (a.cd2[k] || 0) - e.cdr.s); }); return; }
      if (e.execute != null) { const th = typeof e.execute === 'function' ? e.execute(g, ctx, q) : e.execute; if (q.hp <= th) Sim3.deal(g, a, q, q.hp + .01, f, { tag: 'skill:' + ctx.key[0] }); return; }
      if (e.form != null) { const k = this.st(a); k.form = e.form === 'toggle' ? (k.form ? '' : this.S[a.c].alt || 'B') : e.form; return; }
      if (e.res != null) { const k = this.st(a), S = this.S[a.c] || {}; k.res = Math.max(0, Math.min(S.resMax || 100, k.res + e.res)); return; }
      if (e.summon) { this.summon(g, a, e.summon, ctx); return; }
      if (e.zone) { this.zone(g, a, e.zone, ctx); return; }
      if (e.wall) { (g.k3w ||= []).push({ at: [...(ctx.to || a.pos)], from: [...a.pos], len: e.wall.len || 3, until: t + (e.wall.dur || 3), side: a.side }); return; }
      if (e.next) { this.st(a).next.push({ n: e.next.n || 1, fx: e.next.fx, add: e.next.add, until: t + (e.next.dur || 5), key: ctx.key }); return; }
      if (e.tog != null) { this.st(a).tog[e.tog] = e.on !== false; return; }
    },
    // 효과 대상 고르기 (보호막 · 회복 · 버프)
    who(g, ctx, to, q) {
      const a = ctx.a, R = 7;
      if (!to || to === 'self') return [a];
      if (to === 'target') return q ? [q] : [];
      if (to === 'ally') return [ctx.ally || this.pickAlly(g, a, ctx.us || Sim.alive(g, a.side), 8) || a];
      if (to === 'allies') return (ctx.us || Sim.alive(g, a.side)).filter(x => !x.dead && Sim.dist(x.pos, a.pos) < (ctx.rad || R));
      if (to === 'team') return Sim.alive(g, a.side);
      return [a];
    },
    pickAlly(g, a, us, R) {
      const L = us.filter(x => x !== a && !x.dead && Sim.dist(x.pos, a.pos) < R); if (!L.length) return null;
      return L.sort((x, y) => (x.hp - (Sim.isCarry(x) ? .15 : 0)) - (y.hp - (Sim.isCarry(y) ? .15 : 0)))[0];
    },
    // 날리기: 방향 · 거리(맵 단위). 벽에 막히면 wall 효과 (뽀삐 E 기절)
    push(g, a, q, D, ctx) {
      if (q.dead || q === a) return;
      if (this.is(q, 'unstop', this.t(g))) return;
      let dx, dy;
      const from = [...q.pos];
      if (D.from) { dx = q.pos[0] - D.from[0]; dy = q.pos[1] - D.from[1]; }
      else if (D.dir === 'home') { const h = Sim.fountain(q.side); dx = h[0] - q.pos[0]; dy = h[1] - q.pos[1]; }
      else if (D.dir === 'mine') { const h = Sim.fountain(a.side); dx = h[0] - q.pos[0]; dy = h[1] - q.pos[1]; }
      else if (D.dir === 'toward') { dx = a.pos[0] - q.pos[0]; dy = a.pos[1] - q.pos[1]; const L = DMath.hypot(dx, dy); D = { ...D, d: Math.min(D.d, Math.max(0, L - 1.2)) }; }
      else if (D.dir === 'ally') { const al = Sim.alive(g, a.side).filter(x => x !== a && Sim.dist(x.pos, a.pos) < 15), c = al.length ? [al.reduce((s, x) => s + x.pos[0], 0) / al.length, al.reduce((s, x) => s + x.pos[1], 0) / al.length] : Sim.fountain(a.side); dx = c[0] - q.pos[0]; dy = c[1] - q.pos[1]; }
      else if (D.dir === 'center') { const c = ctx.to || a.pos; dx = q.pos[0] - c[0]; dy = q.pos[1] - c[1]; if (DMath.hypot(dx, dy) < .1) { dx = q.pos[0] - a.pos[0]; dy = q.pos[1] - a.pos[1]; } }
      else if (D.dir === 'over') { dx = a.pos[0] - q.pos[0]; dy = a.pos[1] - q.pos[1]; D = { ...D, d: DMath.hypot(dx, dy) * 2 }; }   // 머리 위로 넘기기 (신지드 E · 리신 반대편)
      else { dx = q.pos[0] - a.pos[0]; dy = q.pos[1] - a.pos[1]; }
      const L = DMath.hypot(dx, dy) || 1;
      let full = true;
      for (const k of [1, .75, .5, .25]) { const to = Sim.clampP([q.pos[0] + dx / L * D.d * k, q.pos[1] + dy / L * D.d * k]); if (!this.blocked(g, to)) { Sim3.move(g, q, to); break; } full = false; }
      if (D.d > 0 && full && this.blocked(g, Sim.clampP([q.pos[0] + dx / L * .6, q.pos[1] + dy / L * .6]))) full = false;
      if (D.up) this.add(g, q, 'knockup', 1, D.up, a, { id: a.c + ':up' });
      if (!full && D.wall) this.run(g, ctx, D.wall, q);
      if (D.coll) (ctx.foes || []).forEach(x => { if (x === q || x.dead || Sim3.seg(from, q.pos, x.pos) > 1) return; this.run(g, ctx, D.coll, x); });
    },
    blocked(g, p) { return Rift.wall(p) || !!(g.k3w && g.k3w.some(w => w.until > g.t && Sim3.seg(this.wallEnds(w)[0], this.wallEnds(w)[1], p) < .6)); },
    // ---------- 지형 · 방향 · 영구 스탯 (근사 대신 쓰는 공통 도구) ----------
    //  벽: 협곡 지형 + 스킬 벽(애니비아 · 탈리야 등). 강: 미드 대각선을 가로지르는 띠(x ≈ y). 덤불: Vision.BUSH
    isWall(g, p) { return this.blocked(g, p); },
    wallNear(g, pos, r = 1.2, n = 12) { for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2; for (const k of [.5, 1]) if (this.isWall(g, [pos[0] + DMath.cos(an) * r * k, pos[1] + DMath.sin(an) * r * k])) return [pos[0] + DMath.cos(an) * r * k, pos[1] + DMath.sin(an) * r * k]; } return null; },
    // from → to 방향으로 d만큼 밀 때 처음 닿는 벽 자리 (없으면 null): 벽 쿵(베인 E · 판테온 W 등)
    wallHit(g, from, to, d, step = .25) { const dx = to[0] - from[0], dy = to[1] - from[1], L = DMath.hypot(dx, dy) || 1; for (let s = step; s <= d + 1e-6; s += step) { const q = [to[0] + dx / L * s, to[1] + dy / L * s]; if (this.isWall(g, q)) return [to[0] + dx / L * (s - step), to[1] + dy / L * (s - step)]; } return null; },
    inBush(pos) { return typeof Vision !== 'undefined' && Vision.bushAt && Vision.bushAt(pos) >= 0; },
    inRiver(pos) { return Math.abs(pos[0] - pos[1]) < 6.5 && DMath.hypot(pos[0] - 50, pos[1] - 50) < 40 && !Rift.wall(pos); },
    terrain(g, pos) { return this.inRiver(pos) ? 'river' : this.inBush(pos) ? 'bush' : this.wallNear(g, pos, 1.3) ? 'wall' : ''; },
    // 바라보는 방향: 방금 친 대상 → 이번 틱 움직인 방향 → 가장 가까운 적 쪽
    facing(g, p) {
      const t = g.t, v = p.hitTo && !p.hitTo.dead && (p.hitAt ?? -9) >= t - 1 ? p.hitTo.pos : null;
      let dx = 0, dy = 0;
      if (v) { dx = v[0] - p.pos[0]; dy = v[1] - p.pos[1]; }
      else if (p.trail && p.trail.length > 1) { const a = p.trail[0], b = p.trail[p.trail.length - 1]; dx = b[0] - a[0]; dy = b[1] - a[1]; }
      if (!dx && !dy) { const q = g.pl.filter(x => x.side !== p.side && !x.dead).sort((x, y) => Sim.dist(x.pos, p.pos) - Sim.dist(y.pos, p.pos))[0]; if (q) { dx = q.pos[0] - p.pos[0]; dy = q.pos[1] - p.pos[1]; } }
      const L = DMath.hypot(dx, dy); return L ? [dx / L, dy / L] : [1, 0];
    },
    // q가 at 쪽을 보고 있나 (cos 문턱: .5 = 앞쪽 120도)
    faces(g, q, at, cos = .5) { const f = this.facing(g, q), dx = at[0] - q.pos[0], dy = at[1] - q.pos[1], L = DMath.hypot(dx, dy) || 1; return (f[0] * dx + f[1] * dy) / L > cos; },
    // 뒤에서 치나 (a가 v의 등 뒤 120도 안)
    behind(g, a, v) { return !this.faces(g, v, a.pos, -.5); },
    // 영구 스탯 (사이온 W · 스웨인 영혼 · 초가스 포식 · 블라디미르 주문력→체력 등): CStats.now에 더해진다. 체력은 늘어난 만큼 채워 준다
    addX(g, p, k, n) {
      const X = p.k3x ||= { hp: 0, ad: 0, ap: 0, arm: 0, mr: 0, mp: 0, as: 0, ms: 0 };
      if (k === 'hp') { const M = CStats.now(p) ? CStats.now(p).maxHP : 1000; if (!p.dead) p.hp = Math.min(1, (p.hp * M + Math.max(0, n)) / Math.max(1, M + n)); }
      X[k] = (X[k] || 0) + n; p._csk = null;
    },
    setX(g, p, k, v) { const X = p.k3x ||= { hp: 0, ad: 0, ap: 0, arm: 0, mr: 0, mp: 0, as: 0, ms: 0 }; const d = v - (X[k] || 0); if (Math.abs(d) > 1e-9) this.addX(g, p, k, d); },
    wallEnds(w) { const dx = w.at[0] - w.from[0], dy = w.at[1] - w.from[1], L = DMath.hypot(dx, dy) || 1, px = -dy / L * w.len / 2, py = dx / L * w.len / 2; return [[w.at[0] - px, w.at[1] - py], [w.at[0] + px, w.at[1] + py]]; },
    // 내 이동: target 대상 앞까지 · behind 대상 뒤 · point 지점 · back 우리 본진 쪽 · away 가장 가까운 적 반대쪽 · ally 아군에게
    dash(g, a, e, ctx) {
      const t = this.t(g); if (!this.canAct(a, t, 'dash')) return;
      const D = Sim.dist, d = e.d ?? 3, tg = ctx.tg, mode = e.dash;
      if (mode === 'target' && tg) Sim3.moveToward(g, a, tg.pos, Math.min(d, D(tg.pos, a.pos) - (e.gap ?? 1)));
      else if (mode === 'behind' && tg) { const dx = tg.pos[0] - a.pos[0], dy = tg.pos[1] - a.pos[1], L = DMath.hypot(dx, dy) || 1; Sim3.move(g, a, [tg.pos[0] + dx / L * .8, tg.pos[1] + dy / L * .8]); }
      else if (mode === 'point') Sim3.moveToward(g, a, ctx.to || (tg && tg.pos) || a.pos, Math.min(d, D(ctx.to || a.pos, a.pos)));
      else if (mode === 'back') Sim3.moveToward(g, a, Sim.fountain(a.side), d);
      else if (mode === 'away') { const n = (ctx.foes || []).filter(q => !q.dead).sort((x, y) => D(x.pos, a.pos) - D(y.pos, a.pos))[0]; if (n) { const dx = a.pos[0] - n.pos[0], dy = a.pos[1] - n.pos[1], L = DMath.hypot(dx, dy) || 1; Sim3.move(g, a, Sim.clampP([a.pos[0] + dx / L * d, a.pos[1] + dy / L * d])); } else Sim3.moveToward(g, a, Sim.fountain(a.side), d); }
      else if (mode === 'ally') { const al = ctx.ally || this.pickAlly(g, a, ctx.us || [], d + 2); if (al) Sim3.moveToward(g, a, al.pos, Math.max(0, D(al.pos, a.pos) - .5)); }
    },
    // 지연 실행 (0.25초 단위로 처리)
    later(g, at, fn) { (g.k3q ||= []).push({ at, fn, key: this.curKey || this.curRK || null }); },   // key: 예약한 스킬 (늦게 걸리는 버프도 그 스킬 아이콘으로)
    flush(g, t) {
      if (!g.k3q || !g.k3q.length) return;
      const due = g.k3q.filter(x => x.at <= t + 1e-6); if (!due.length) return;
      g.k3q = g.k3q.filter(x => x.at > t + 1e-6);
      due.forEach(x => { const k0 = this.curKey; this.curKey = x.key || k0; try { x.fn(); } finally { this.curKey = k0; } });
    },

    // ---------- 소환수 · 지역 ----------
    //  소환수: { name, hp(최대 체력 대비 시전자 몫 or 절대), dmg(ref|fn), as, rng(맵), dur, follow, n }
    //  싸움 안에서 0.25초마다 가까운 적을 친다. 적이 근처에 있으면 몸으로 맞으며 줄어든다 (어림)
    summon(g, a, S, ctx) {
      const k = this.st(a), t = this.t(g), n = S.n || 1;
      if (S.max) { const mine = k.units.filter(u => u.name === S.name && u.until > t); while (mine.length + n > S.max) { const o = mine.shift(); o.until = 0; } }
      for (let i = 0; i < n; i++) {
        const at = S.at === 'target' && ctx.tg ? [...ctx.tg.pos] : S.at === 'to' && ctx.to ? [...ctx.to] : [...a.pos];
        k.units.push({ name: S.name, pos: Sim.clampP([at[0] + (g.r() - .5) * .8, at[1] + (g.r() - .5) * .8]), hp: S.hp ?? 1, until: t + (S.dur || 10), S, key: ctx.key || this.curKey, t0: t, c: a.c, acc: 0 });
      }
      k.units = k.units.filter(u => u.until > t);
    },
    unitTick(g, a, f, foes) {
      const k = a.k3; if (!k || !k.units.length) return;
      const t = this.t(g), D = Sim.dist, A = CStats.now(a); if (!A) return;
      k.units = k.units.filter(u => u.until > t && u.hp > 0);
      for (const u of k.units) {
        const S = u.S;
        if (S.follow) this.unitMove(g, a, u, foes, t);
        else if (S.run && u.dir) {   // 한 방향으로 달려가는 분신 (니코 W)
          const i = g.tt != null ? Math.min(3, Math.max(0, Math.round((g.tt - g.t + 1) * 4) - 1)) : 3;
          if (u.tr4T !== g.t) { u.tr4T = g.t; u.tr4 = [[i / 4, [...u.pos]]]; }
          u.pos = Sim.clampP([u.pos[0] + u.dir[0] * S.run * Sim3.DT, u.pos[1] + u.dir[1] * S.run * Sim3.DT]); u.tr4.push([(i + 1) / 4, [...u.pos]]);
        }
        if (!S.dmg) continue;
        const near = foes.filter(q => !q.dead && D(q.pos, u.pos) < (S.rng ?? 2) + 1.5 && !this.noTarget(q, t));
        if (!near.length) continue;
        if (S.tank !== false) { const pr = foes.filter(q => !q.dead && D(q.pos, u.pos) < 4).length; u.hp -= pr * (S.fragile ?? .04) * Sim3.DT * 4; }   // 몸으로 맞는 몫 (어림)
        u.acc += (typeof S.as === 'function' ? S.as(a, A) : S.as ?? .8) * Sim3.DT;
        while (u.acc >= 1) {
          u.acc -= 1;
          const v = near.sort((x, y) => x.hp - y.hp)[0]; if (!v || v.dead) break;
          const d = typeof S.dmg === 'function' ? S.dmg(a, A, v) : this.amt(a, S.dmg, v, S.rk || u.key);
          this.hurt(g, a, v, this.scale(d, S.x ?? 1), f, 'pet:' + (u.key || 'P')[0], { auto: true });
          if (S.on) this.run(g, { g, a, f, key: u.key, foes, us: [] }, S.on, v);
        }
      }
    },
    //  따라다니는 소환수의 걸음 (v3): 주인이 치는 적 → 주인 곁의 가장 가까운 적에게 걸어가 사거리에서 멈춘다. 적이 없으면 주인 곁으로
    //  S.ms: 맵 단위/초 (기본 2.4 ≈ 이동 속도 360). 주인에게서 9 넘게 떨어지면 두 배로 따라붙는다 (목줄)
    //  화면은 u.tr4(0.25초 걸음 기록)로 부드럽게 그린다
    unitMove(g, a, u, foes, t) {
      const D = Sim.dist, S = u.S, i = g.tt != null ? Math.min(3, Math.max(0, Math.round((g.tt - g.t + 1) * 4) - 1)) : 3;
      if (u.tr4T !== g.t) { u.tr4T = g.t; u.tr4 = [[Math.max(0, i) / 4, [...u.pos]]]; }
      if (!g.v3) { if (D(u.pos, a.pos) > 3) { const dx = a.pos[0] - u.pos[0], dy = a.pos[1] - u.pos[1], L = DMath.hypot(dx, dy) || 1; u.pos = [u.pos[0] + dx / L * 2, u.pos[1] + dy / L * 2]; } return; }
      const ok = q => q && !q.dead && foes.includes(q) && !this.noTarget(q, t) && D(q.pos, a.pos) < 9;
      const tg = [a.hitTo, a.ft].find(ok) || foes.filter(q => ok(q) && D(q.pos, a.pos) < 7).sort((x, y) => D(x.pos, u.pos) - D(y.pos, u.pos))[0];
      const leash = D(u.pos, a.pos) > 9, goal = !leash && tg ? tg.pos : a.pos, stop = !leash && tg ? Math.max(.4, (S.rng ?? 2) - .2) : 1.5;
      const d = D(u.pos, goal), step = Math.min(d - stop, (S.ms ?? 2.4) * Sim3.DT * (leash ? 2 : 1));
      if (step > 0) { const dx = goal[0] - u.pos[0], dy = goal[1] - u.pos[1]; u.pos = Sim.clampP([u.pos[0] + dx / d * step, u.pos[1] + dy / d * step]); }
      u.tr4.push([(i + 1) / 4, [...u.pos]]);
    },
    //  싸움 밖(1초 걸음): 따라다니는 소환수는 주인 곁으로
    unitWalk(g, a) {
      const k = a.k3; if (!k || !k.units.length) return;
      const D = Sim.dist, t = this.t(g);
      for (const u of k.units) {
        if (!u.S.follow || u.until <= t || u.hp <= 0) continue;
        const p0 = [...u.pos], d = D(u.pos, a.pos), step = Math.min(d - 1.5, (u.S.ms ?? 2.4) * (d > 9 ? 2 : 1.2));
        if (step > 0) u.pos = Sim.clampP([u.pos[0] + (a.pos[0] - u.pos[0]) / d * step, u.pos[1] + (a.pos[1] - u.pos[1]) / d * step]);
        u.tr4T = g.t; u.tr4 = [[0, p0], [1, [...u.pos]]];
      }
    },
    //  지역: { rad(유닛), dur, every(초), fx(적에게), ally(아군에게), at 'to'|'self'|'target', follow, unit(소환수를 따라감 · 소환수가 사라지면 끝), show(화면에 그릴 반경 · 0이면 안 그림 — 판정용 넓은 지역) }
    zoneAt(z) { return z.Z.unit ? z.Z.unit.pos : z.at || z.a.pos; },
    zone(g, a, Z, ctx) {
      const t = this.t(g);
      (g.k3z ||= []).push({ a, Z, at: Z.at === 'self' || Z.follow ? null : [...(Z.at === 'target' && ctx.tg ? ctx.tg.pos : ctx.to || a.pos)], until: t + (Z.dur || 3), next: t + (Z.first ?? 0), key: ctx.key, ctx, hitN: new Map() });
    },
    zoneTick(g, sub) {   // sub: 0.25초 틱에서 부를 때는 every가 1초보다 짧은 지역만
      if (!g.k3z || !g.k3z.length) return;
      const t = this.t(g), D = Sim.dist;
      g.k3z = g.k3z.filter(z => z.until > t && !(z.Z.chanOf && (z.a.dead || !z.a.k3 || !z.a.k3.chan)) && !(z.Z.unit && (z.Z.unit.until <= t || z.Z.unit.hp <= 0)));
      for (const z of g.k3z) {
        if (z.next > t + 1e-6 || (sub && !(z.Z.every < 1))) continue;
        z.next = t + (z.Z.every || .5);
        const c = this.zoneAt(z), R = (z.Z.rad || 300) / this.U + .6;
        const foes = g.pl.filter(q => q.side !== z.a.side && !q.dead && !q.recall && D(q.pos, c) < R && !this.untargetable(q, t));
        const ctx = { ...z.ctx, g, f: g.fights.find(x => x.mem.has(z.a)) || z.ctx.f, to: c, zone: z };
        for (const q of foes) { if (z.Z.once && z.hitN.get(q)) continue; z.hitN.set(q, (z.hitN.get(q) || 0) + 1); this.run(g, ctx, z.Z.fx, q); }
        if (z.Z.ally) g.pl.filter(q => q.side === z.a.side && !q.dead && D(q.pos, c) < R).forEach(q => this.run(g, { ...ctx, ally: q }, z.Z.ally, q));
        if (z.Z.self) this.run(g, ctx, z.Z.self, z.a);
      }
    },

    // ---------- 스킬 목록 (엔진 형식으로) ----------
    //  명세 스킬 하나가 엔진 스킬 하나 이상: 모드(tap/full) · 재시전 단계 · 폼마다 따로. key가 같으면 재사용 대기를 같이 쓴다
    SH: { line: 'line', circle: 'circle', cone: 'cone', target: 'target', self: 'aura', aura: 'aura', ally: 'target', global: 'global', point: 'circle', wall: 'wall', dash: 'dash', blink: 'blink' },
    kit(p) {
      if (p.k2) return p.k2;
      // 빙의 중(비에고): 상대의 기본 스킬(Q · W · E) + 자기 R
      if (p.vgC) { const v = p.vgC, c = p.c; p.vgC = null; p.c = v; p.k2 = null; const own = this.kit(p).filter(s => s.key[0] === 'R'); p.k2 = null; p.c = c; const vic = this.kit(p).filter(s => s.key[0] !== 'R'); p.vgC = v; return (p.k2 = [...vic, ...own]); }
      const S = this.S[p.c], base = Skills.of(p.c), out = [];
      const mk = (key, sp, extra = {}) => {
        const b0 = base.find(x => x.key === key[0]) || {}, F = (CStats.fx[p.c] || {})[key[0]] || [];
        const df = (key.length > 1 || sp.form) && F[1] ? F[1] : F[0] || {};
        const shape = sp.shape || (df.s === 'aura' ? 'self' : df.s) || 'target';
        const fx = { s: this.SH[shape] || 'target', r: sp.r ?? df.r ?? 600, w: sp.w ?? df.w, rad: sp.rad ?? df.rad, spd: sp.spd ?? (sp.hit === 'sure' ? 0 : df.spd), ang: sp.ang ?? df.ang, stop: sp.stop ?? df.stop, ch: sp.chan || 0 };
        if (shape === 'self') { fx.rad = sp.rad ?? df.rad ?? df.r ?? 300; fx.r = fx.rad; }
        const all = [...(sp.fx || []), ...(sp.self || []), ...(sp.after || [])];
        const dmg = all.some(e => e && (e.dmg != null || e.dot != null)) || !!sp.dmgEst;
        const ccE = all.find(e => e && e.cc) || (sp.fx || []).find(e => e && e.move && e.up);
        const cc = ccE ? (ccE.cc === 'knockup' || ccE.up ? 'up' : ccE.cc === 'knockback' ? 'back' : ccE.cc === 'pull' ? 'pull' : 'stun') : all.some(e => e && e.slow != null) ? 'slow' : '';
        const self = (sp.self || []).some(e => e && (e.dash)), allyT = sp.to === 'ally' || shape === 'ally';
        const kind = sp.kind || (allyT ? 'ally' : self && sp.esc ? 'esc' : self ? (key[0] === 'R' && cc && cc !== 'slow' ? 'init' : 'dash') : shape === 'self' && !dmg && !cc ? 'self' : key[0] === 'R' && cc && cc !== 'slow' ? 'init' : 'atk');
        const sh = all.some(e => e && (e.shield != null || e.heal != null));
        out.push({ key, name: sp.name || b0.name || key, icon: sp.icon || (key.length > 1 ? `assets/champions/spell/${p.c}_${key}.webp` : b0.icon), kind, shape: shape === 'self' ? '' : shape === 'point' ? 'circle' : shape, fx, cc, dmg, sh: false, k3sh: sh, oh: null, k3: sp, form: sp.form, ...extra });
      };
      for (const key of ['Q', 'W', 'E', 'R', 'Q2', 'W2', 'E2', 'R2']) {
        const sp = S[key]; if (!sp || sp.off) continue;
        if (sp.modes) for (const [m, ms] of Object.entries(sp.modes)) mk(key, { ...sp, ...ms, modes: null }, { mode: m });
        else if (sp.stages) sp.stages.forEach((st, i) => mk(key, { ...sp, ...st, stages: null }, { stage: i }));
        else mk(key, sp);
      }
      // 데이터에 없는 피해 표를 엔진 표에도 (라인 견제 · 예측이 같은 키로 읽는다)
      if (S.dm) { const D = (CStats.dmg[p.c] ||= {}); for (const [k, d] of Object.entries(S.dm)) if (!D[k]) D[k] = d; }
      return (p.k2 = out);
    },
    // 재사용 대기 (실제 초): 명세 cd(랭크별) 또는 데이터, 스킬 가속 적용
    cdOf(a, sk) {
      const sp = sk.k3, rank = Sim3.rank(a, sk.key[0]);
      let rc = typeof sp.cd === 'function' ? sp.cd(a, rank) : sp.cd ? (Array.isArray(sp.cd) ? sp.cd[Math.min(sp.cd.length, rank) - 1] : sp.cd) : (sp.ammo ? .5 : (CStats.cd(a, sk.key[0]) || ({ Q: 8, W: 12, E: 12, R: 100 })[sk.key[0]]));
      const A = CStats.now(a), ah = (A ? A.ah : 0) + Sim3.A(a, 'focus') * 3 + (Sim3.buffOn(a, 'blue') ? Sim3.BLUE_AH : 0) + this.sum(a, 'ah', this.g ? this.t(this.g) : 0);
      return (sp.cdFix ? rc : rc * 100 / (100 + Math.max(0, ah)));
    },
    ammoCd(a, sk) { const am = sk.k3.ammo, rank = Sim3.rank(a, sk.key[0]), re = Array.isArray(am.re) ? am.re[Math.min(am.re.length, rank) - 1] : am.re; const A = CStats.now(a); return re * 100 / (100 + Math.max(0, A ? A.ah : 0)); },
    ready(g, a, sk) {
      const t = this.t(g), sp = sk.k3, k = this.st(a);
      if (!this.canAct(a, t, 'sk')) return false;
      if (sk.kind === 'dash' && !this.canAct(a, t, 'dash')) return false;
      if (sk.key[0] === 'R' && a.lvl < (this.S[a.c].rLvl ?? 6)) return false;
      if (sk.key[0] === 'R' && g.v3 && (a.ultX || 0) > t && !this.S[a.c].rFree) return false;   // 운영 엔진이 합류 · 저격에 쓴 궁 (ultAt은 Kit3 자신의 재시전 · 초기화에도 바뀌어 따로 둔다)
      if (sp.lvl && a.lvl < sp.lvl) return false;
      const form = sp.form ?? (this.S[a.c].forms ? (sk.key.length > 1 ? this.S[a.c].alt : '') : null);
      if (form != null && form !== '*' && (k.form || '') !== form) return false;
      if (sp.need && !sp.need(a, g)) return false;
      // 재시전 단계
      if (sk.stage != null) {
        const re = k.re[sk.key];
        if (sk.stage === 0) { if (re && re.until > t) return false; }
        else { if (!re || re.until <= t || re.stage !== sk.stage || t < re.at + (sp.gap ?? .5)) return false; return true; }
      }
      if (sp.toggle && k.tog[sk.key]) return false;
      if (sp.ammo) {
        const am = (k.ammo[sk.key] ||= { n: sp.ammo.n0 ?? sp.ammo.n, next: 0 });
        while (am.n < sp.ammo.n && am.next && am.next <= t) { am.n++; am.next = am.n < sp.ammo.n ? am.next + this.ammoCd(a, sk) : 0; }
        if (am.n <= 0) return false;
        if ((a.cd2[sk.key] || 0) > t) return false;
      } else if ((a.cd2[sk.key] || 0) > t) return false;
      if (sp.res && k.res < sp.res) return false;
      if (sp.noCost) return true;
      if (a.mpMax && !sp.free && CStats.cost(a, sk.key[0]) > a.mpCur) return false;
      const c = sp.free ? null : Sim3.costOf(a, sk.key[0]);
      if (c) { if (c.r === 'ENERGY') return (a.en || 0) >= c.v; if (c.r === 'HEALTH') return a.hp * Sim3.maxHP(a) > c.v * 1.5; }
      return true;
    },

    // ---------- 쓰는 때 (use 규칙) ----------
    //  value: 엔진과 같은 눈금 (기대 피해 비율 × 명중 + 상태이상 가치). 규칙은 문턱(쓰지 않음) · 가산
    //  재시전 단계(2단 · 3단): 창이 곧 닫히면(REC.left초) 쓸 이유를 더한다 — 아무 판단도 서지 않으면 사거리 안 적에게라도 (아칼리 R2 · 요네 E · 리 신 Q2 …)
    REC: { left: 1.5, add: .25, min: .3 },
    value(g, f, a, sk, foes, us, low) {
      const r = this.value0(g, f, a, sk, foes, us, low);
      if (sk.stage == null || sk.stage === 0 || !a.k3) return r;
      const re = a.k3.re[sk.key], t = this.t(g); if (!re || re.until - t > this.REC.left) return r;
      if (r) return { ...r, v: Math.max(this.REC.min, (r.v || 0) + this.REC.add) };
      if (sk.kind === 'ally' || sk.kind === 'self') return null;
      const r2 = this.valueAtk(g, f, a, sk, foes.filter(q => !this.untargetable(q, t)), us, ['always']);
      return r2 ? { ...r2, v: Math.max(this.REC.min, r2.v || 0) } : null;
    },
    value0(g, f, a, sk, foes, us, low) {
      const sp = sk.k3, D = Sim.dist, t = this.t(g), fled = a.fled === f.id;
      const use = [].concat(sp.use || 'always'), U = n => use.includes(n);
      foes = foes.filter(q => !this.untargetable(q, t) && !(sk.fx && sk.fx.s === 'target' && this.hidden(q, t)));   // 은신한 적은 대상 지정 스킬로 못 노린다
      // 도주
      if (U('escape') || sk.kind === 'esc') {
        if (!(low || fled)) return U('escape') && use.length === 1 ? null : this.valueAtk(g, f, a, sk, foes, us, use);
        const th = foes.filter(q => D(q.pos, a.pos) < q.rng + 3).length; if (!th) return null;
        return { s: sk, v: .25 + th * .08, to: Sim.toward(a.pos, a.side, 5), hits: [], esc: true, tg: null };
      }
      if (fled && !U('fled')) return null;
      if (typeof sp.when === 'function') { const w = sp.when(g, f, a, foes, us); if (!w) return null; if (w.v != null) return { s: sk, hits: [], ...w }; }
      // 아군 · 본인 (보호막 · 회복 · 버프)
      if (sk.kind === 'ally' || sk.kind === 'self') return this.valueSup(g, f, a, sk, foes, us, use);
      return this.valueAtk(g, f, a, sk, foes, us, use);
    },
    valueSup(g, f, a, sk, foes, us, use) {
      const sp = sk.k3, D = Sim.dist, U = n => use.includes(n), t = this.t(g);
      const R = Math.max(5, (sk.fx.r || 600) / this.U + 1), cand = (sk.kind === 'ally' ? us : [a]).filter(q => !q.dead && D(q.pos, a.pos) <= R);
      const near = foes.filter(q => D(q.pos, a.pos) < Math.max(a.rng + 2, (sk.fx.rad || 0) / this.U + 1.5));
      let best = null;
      for (const q of cand) {
        const inc = Sim3.incoming(g, q, foes);
        let v = 0;
        if (sk.k3sh) { const e = [...(sp.fx || []), ...(sp.self || []), ...(sp.after || [])].find(x => x && (x.shield != null || x.heal != null)); const amt = e ? (e.heal === 'dealt' ? 0 : this.healAmt(a, e.shield ?? e.heal, q, e.rk) * (e.x ?? 1)) / CStats.now(q).maxHP : 0; v += inc > 0 ? Math.min(amt, inc * 3) * 1.2 + (q.hp < inc * 2.5 ? .15 : 0) : 0; if (e && e.heal != null && inc <= 0 && q.hp < .6) v += amt * .5; }
        if (U('save')) { if (q.hp > (sp.saveHp ?? .3) || inc <= 0) continue; v += .5; }
        if (U('onFight') || U('buff')) { if (!near.length) continue; v += sp.v ?? .35; }
        if (U('peel')) { const th = foes.filter(x => D(x.pos, q.pos) < 3).length; if (!th) continue; v += .2 + th * .1; }
        if (U('always') && !v) v = sp.v ?? .1;
        if (v > 0 && Sim.isCarry(q) && q !== a) v += .03;
        if (!best || v > best.v) best = { s: sk, v, tg: q, to: [...q.pos], hits: (sp.fx || []).length && sk.kind === 'self' ? near.filter(x => Sim.dist(x.pos, a.pos) < (sk.fx.rad || 300) / this.U + .8) : [], ally: sk.shape === 'circle' || sp.to === 'allies' ? us.filter(x => !x.dead) : [q] };
      }
      return best;
    },
    estDmg(g, a, sk, q) {
      const sp = sk.k3; let fr = 0;
      for (const e of [...(sp.fx || []), ...(sp.after || [])]) {
        if (!e) continue;
        if (e.dmg != null || e.dot != null) { if (e.if && e.ifEst === false) continue; const d = this.amt(a, (e.dmg ?? e.dot) === true ? sk.key : e.dmg ?? e.dot, q, e.rk); if (d) fr += Sim3.frac(a, q, d) * (e.x ?? 1) * (e.est ?? 1) * (e.delay && e.delay > 1.5 ? .7 : 1); }
        if (e.execute != null && typeof e.execute === 'number' && q.hp <= e.execute) fr += q.hp;
      }
      if (sp.dmgEst) fr += sp.dmgEst(g, a, q) || 0;
      if (sp.tick && sp.chan) for (const e of sp.tick) if (e && e.dmg != null) { const d = this.amt(a, e.dmg === true ? sk.key : e.dmg, q, e.rk); if (d) fr += Sim3.frac(a, q, d) * (e.x ?? 1) * Math.round(sp.chan / (sp.every || Sim3.DT)) * .6; }
      return fr * Sim3.mul(g, a, q, true) * Sim3.sx(a);
    },
    valueAtk(g, f, a, sk, foes, us, use) {
      const sp = sk.k3, fx = sk.fx, D = Sim.dist, U = n => use.includes(n), t = this.t(g);
      const R = Sim3.range(a, sk) + (sk.kind === 'dash' || sk.kind === 'init' ? .3 : 0), glob = fx.s === 'global';
      const cand = foes.filter(q => D(q.pos, a.pos) <= R + .3 && (glob || Rift.los(a.pos, q.pos))).sort((x, y) => D(x.pos, a.pos) - D(y.pos, a.pos)).slice(0, 4);
      if (!cand.length) return null;
      const ccE = [...(sp.fx || [])].find(e => e && (e.cc || (e.move && e.up)));
      let best = null;
      for (const tg of cand) {
        const to = [...tg.pos];
        let hits = this.hitsOf(a, sk, to, tg, foes);
        if (!hits.length) continue;
        let v = 0, kill = 0;
        for (const q of hits) {
          const ph = sp.hit === 'sure' ? 1 : Sim3.hitP(g, a, fx, q, sk);
          const fr = this.estDmg(g, a, sk, q), dv = Math.min(fr, Math.max(0, q.hp)) * (fr >= q.hp ? 1.6 : 1);
          if (fr >= q.hp) kill++;
          const ccv = ccE ? (this.CCV[ccE.cc || 'knockup'] || .8) * Math.min(2, (ccE.dur ?? ccE.up ?? 1) / 1.25) * (sk.key[0] === 'R' ? 1.2 : 1) * .2 * (Sim.isCarry(q) ? 1.2 : 1) * (us.length >= 2 ? 1.15 : .8) : sk.cc === 'slow' ? .03 : 0;
          v += ph * (dv * (1 + Sim3.A(a, 'teamfight') * (Sim.isCarry(q) ? .15 : 0)) + ccv);
        }
        if (sp.mark) v += sp.mark(g, a, hits) || 0;   // 명세가 더하는 가치 (표식 터뜨리기 등)
        if (U('finish') && !kill) continue;
        if (U('engage')) { const n = foes.filter(q => D(q.pos, to) < 6).length, m2 = us.filter(q => D(q.pos, to) < 9).length; if (m2 < Math.min(2, n) && foes.length > 1) continue; v += .08 * hits.length; }
        if (U('peel')) { const th = hits.filter(q => us.some(x => x !== a && Sim.isCarry(x) && D(x.pos, q.pos) < 3.5)); if (!th.length) continue; v += .2; }
        if (U('multi') && hits.length < (sp.multi || 2) && !(kill && U('finish'))) continue;
        if (U('kite')) { if (!foes.some(q => q.rng < 5 && D(q.pos, a.pos) < 3)) v *= .5; else v += .12; }
        if (U('combo') && sp.after0) { const L = this.st(a).last[sp.after0]; if (!L || t - L > (sp.win0 || 2)) v *= .4; else v += .15; }
        if (U('hold') && (g.t - (f.t0 || g.t)) < (sp.holdT ?? 1.5) && !kill) continue;
        if (sk.kind === 'dash' || sk.kind === 'init') { const n = foes.filter(q => D(q.pos, to) < 6).length, m2 = us.filter(q => D(q.pos, to) < 8).length; v -= Math.max(0, n - m2) * .06 * (a.kind === 'tank' ? .4 : 1) * (1.3 - a.hp); }
        if (sp.bonus) v += sp.bonus(g, a, tg, hits) || 0;
        if (!best || v > best.v) best = { s: sk, v, tg, to, hits };
      }
      return best;
    },
    hitsOf(a, sk, to, tg, foes) {
      const fx = sk.fx, sp = sk.k3;
      if (sp.hits) return sp.hits(a, to, tg, foes);
      if (fx.s === 'target') return Sim.dist(tg.pos, a.pos) <= (fx.r || 600) / this.U + 1.3 ? [tg] : [];
      if (fx.s === 'global') return sp.global === 'all' ? foes.slice() : foes.filter(q => Sim3.seg(a.pos, Sim3.past(a.pos, to, 150), q.pos) < (fx.w || 160) / 300 + .8);
      if (fx.s === 'aura') return foes.filter(q => Sim.dist(q.pos, a.pos) < (fx.rad || 300) / this.U + .8);
      return Skills.hits(a, { ...sk, kind: 'atk' }, fx, to, tg, foes, Sim3.seg);
    },
    // 궁 쓰는 문턱 (가치): 한타(4명 이상) · 소규모. 실제로는 거의 모든 교전에서 궁을 쓴다 (2026-12-12: 준비된 궁의 48%만 쓰던 것을 낮춤)
    R_NEED: { big: .14, small: .2 },
    choose(g, f, a, foes, us) {
      const low = a.hp < .3 || a.fled === f.id; let best = null;
      for (const s of this.kit(a)) {
        if (!this.ready(g, a, s)) continue;
        const o = this.value(g, f, a, s, foes, us, low); if (!o) continue;
        const R = s.key[0] === 'R' && !this.S[a.c].rFree;
        const need = s.k3.need0 ?? (R ? (f.size >= 4 ? this.R_NEED.big - Sim3.A(a, 'teamfight') * .05 - (s.kind === 'init' ? Sim3.A(a, 'engage') * .05 : 0) : this.R_NEED.small - Sim3.A(a, 'crack') * .06) : .03);
        if (o.v >= need && (!best || o.v - (R ? .08 : 0) > best.v)) best = o;
      }
      return best;
    },

    // ---------- 시전 ----------
    cast(g, f, a, o, foes, us, far) {
      const k0 = this.curKey; this.curKey = o.s.key;
      try { return this.cast0(g, f, a, o, foes, us, far); } finally { this.curKey = k0; }
    },
    // 궁 효과 남은 시간 (화면): [남은 초, 전체 초] — 궁으로 자신에게 건 상태 중 가장 오래 남은 것
    //  Q · W · E로 자신에게 건 효과 (이동 속도 빼고 1.2초 이상): 화면 얼굴 오른쪽에 그 스킬 아이콘 + 남은 시간. [[키, 남은, 전체], …] 최대 2개
    buffLeft(g, p) {
      if (!p.k3) return []; const t = this.t(g), by = {};
      for (const x of p.k3.st) if (x.sk && x.until > t) { const left = x.until - t, tot = Math.max(left, x.until - x.t0); if (!by[x.sk] || left > by[x.sk][1]) by[x.sk] = [x.sk, left, tot]; }
      return Object.values(by).sort((a, b) => b[1] - a[1]).slice(0, 2);
    },
    //  재시전 창 (화면): [[키, 다음 단계(1부터), 남은, 창 길이, 지금 쓸 수 있나], …]
    recastLeft(g, p) {
      if (!p.k3) return []; const t = this.t(g), out = [];
      for (const [key, r] of Object.entries(p.k3.re || {})) { if (!r || !(r.until > t) || key.length > 1) continue; const sk = this.kit(p).find(s => s.key === key && s.stage === r.stage); out.push([key, (r.stage || 1) + 1, r.until - t, Math.max(.1, r.until - r.at), !sk || t >= r.at + (sk.k3.gap ?? .5)]); }
      return out.slice(0, 2);
    },
    ultLeft(g, p) {
      if (!p.k3) return null; const t = this.t(g); let best = null;
      for (const x of p.k3.st) if (x.ult && x.until > t) { const left = x.until - t, tot = Math.max(left, x.until - x.t0); if (!best || left > best[0]) best = [left, tot]; }
      for (const u of p.k3.units || []) if (u.key && u.key[0] === 'R' && u.until > t && u.hp > 0 && u.t0 != null) { const left = u.until - t; if (!best || left > best[0]) best = [left, Math.max(left, u.until - u.t0)]; }
      return best;
    },
    // 화면: 늦게 터지는 범위 스킬(니코 R 1.25초 · 질리언 Q 등)은 모으는 동안 범위를 먼저 보여 주고, 그다음 터지는 모습
    teleOf(sk, sp, ctx) {
      const d = Math.max(sp.land || 0, ...(sp.fx || []).filter(x => x && x.delay && (x.dmg != null || x.cc || x.call)).map(x => x.delay));
      if (!(d >= .6)) return {};
      if (sp.shape === 'line' && sp.r) return { tele: d, tline: [sp.r, sp.w || 150] };   // 직선: 쏠 방향으로 길이 · 폭 (사이온 Q)
      const rad = sp.rad || (sk.fx && sk.fx.rad); if (!rad || !['self', 'circle', 'point'].includes(sp.shape)) return {};
      return { tele: d, trad: rad, tself: sp.shape === 'self' };
    },
    //  화면용 시전 표시: 차징(시전 뒤에도 묶여 있는 시간 — 크산테 W) · 저지 불가 · 피해 감소가 이번 시전으로 생겼으면 그 길이
    castMarks(a, sp, t) {
      const o = {}, L = this.live(a, t), un = L.filter(x => x.type === 'unstop').reduce((m, x) => Math.max(m, x.until - t), 0);
      const chg = !sp.chan && (a.castUntil || 0) - t; if (chg >= .3) o.chg = +chg.toFixed(2);
      if (un >= .25) o.unst = +un.toFixed(2);
      return o;
    },
    cast0(g, f, a, o, foes, us, far) {
      const sk = o.s, sp = sk.k3, t = this.t(g), k = this.st(a), D = Sim.dist, from = [...a.pos];
      this.g = g;
      // 재사용 대기 · 충전 · 재시전
      if (sk.stage != null) {
        const n = (this.S[a.c][sk.key].stages || []).length, last = sk.stage >= n - 1;
        if (sk.stage === 0) {
          const t0 = t; k.re[sk.key] = { stage: 1, at: t, until: t + (sp.win || 3), t0 };
          if (sp.cdFirst || last) a.cd2[sk.key] = t + this.cdOf(a, sk);
          if (!last) this.later(g, t + (sp.win || 3) + .01, () => { const r = k.re[sk.key]; if (r && r.t0 === t0) { if (!sp.cdFirst) a.cd2[sk.key] = Math.max(a.cd2[sk.key] || 0, t0 + this.cdOf(a, sk)); k.re[sk.key] = null; } });
          if (last) k.re[sk.key] = null;
        } else {
          const r = k.re[sk.key] || { t0: t };
          if (last) { if (!sp.cdFirst) a.cd2[sk.key] = r.t0 + this.cdOf(a, sk); k.re[sk.key] = null; }
          else k.re[sk.key] = { ...r, stage: sk.stage + 1, at: t, until: t + (sp.win || 3) };
        }
      } else if (sp.ammo) {
        const am = k.ammo[sk.key]; am.n--; if (!am.next) am.next = t + this.ammoCd(a, sk); a.cd2[sk.key] = t + (sp.gapA ?? .5);
      } else if (!sp.toggle || !k.tog[sk.key]) a.cd2[sk.key] = t + this.cdOf(a, sk);
      if (sk.key[0] === 'R' && sk.key.length === 1) a.ultAt = Math.ceil(a.cd2.R || 0);
      if (!sp.free) Sim3.pay(a, sk.key[0]);
      if (sp.res) k.res -= sp.resPay ?? sp.res;
      if (sp.ct) a.castUntil = Math.max(a.castUntil || 0, t + sp.ct);
      const ctx = { g, a, f, sk, key: sk.key, rk: sp.rk, to: o.to || (o.tg && [...o.tg.pos]) || [...a.pos], tg: o.tg, foes, us, far, mode: sk.mode, ally: o.ally && o.ally[0], hits: [] };
      // 도주
      if (o.esc) Sim3.move(g, a, o.to);
      // 시전자 효과 (돌진 · 버프)
      this.run(g, ctx, sp.self, a);
      if (sp.toggle) { k.tog[sk.key] = true; k.togAt = k.togAt || {}; k.togAt[sk.key] = t; k.togTo = [...ctx.to]; }
      // 맞는 대상 · 회피
      const hit = [], miss = [];
      (o.hits || []).forEach(q => { if (q.dead || this.untargetable(q, t) || (sk.fx && sk.fx.s === 'target' && this.hidden(q, t))) return; (sp.hit === 'sure' || g.r() < Sim3.hitP(g, a, sk.fx, q, sk) ? hit : miss).push(q); });
      ctx.hits = hit;
      if (sp.chan) { k.chan = { key: sk.key, until: t + sp.chan, f, ctx, tick: sp.tick, every: sp.every || Sim3.DT, next: t + (sp.every || Sim3.DT), hits: hit.slice(), R: Sim3.range(a, sk) + 1.5 }; a.castUntil = Math.max(a.castUntil || 0, t + sp.chan); }
      if (sp.land && sp.land > .3) {   // 늦게 떨어지는 스킬 (직스 R · 카서스 Q · 제라스 W): 그때 범위 안에 남아 있는 대상만
        const at = ctx.to, R = (sk.fx.rad || 200) / this.U + .8;
        this.later(g, t + sp.land, () => { const h2 = hit.filter(q => !q.dead && D(q.pos, at) < R + .8); ctx.hits = h2; h2.forEach(q => this.run(g, ctx, sp.fx, q)); this.run(g, ctx, sp.after, a); });
      } else {
        hit.forEach(q => this.run(g, ctx, sp.fx, q));
        this.run(g, ctx, sp.after, a);
      }
      // 마지막으로 쓴 시각 (연계 규칙)
      k.last[sk.key[0]] = t; k.last[sk.key] = t;
      // 계기: 시전 · 스킬 적중 (명세 패시브 + 엔진 훅)
      const P = this.P(a); if (P && P.cast) P.cast(g, a, sk, hit, ctx);
      if (Sim3.H.skill.length) { const c2 = { s: sk, hits: hit, f }; for (const fn of Sim3.H.skill) fn(g, a, null, c2); }
      const ix = q => g.pl.indexOf(q), ally = o.ally || [];
      (g.sk ||= []).push({ t: Sim.fxT(g), i: ix(a), key: sk.key[0], kind: sk.kind, shape: sk.shape, cc: sk.cc, name: sk.name, icon: sk.icon, form: sk.form || '', fx: sk.fx, from, to: ctx.to, hit: hit.map(ix), miss: miss.map(ix), ally: ally.map(ix), big: !!f && f.size >= 4, far: !!far, ...this.teleOf(sk, sp, ctx), ...this.castMarks(a, sp, t) });
      if (sk.key[0] === 'R' && hit.length >= 3 && sk.cc && sk.cc !== 'slow' && g.r() < .6) Sim.line(g, 'ccMulti', { p: a.name, u: sk.name, n: hit.length });
      return hit;
    },
    // 채널링 · 토글 · 소환수 (그 선수의 0.25초마다)
    sub(g, f, a, foes) {
      const k = a.k3; if (!k) return;
      const t = this.t(g), D = Sim.dist;
      if (k.chan) {
        const c = k.chan;
        if (a.dead || !this.canAct(a, t, 'sk') || (c.f && c.f !== f)) { k.chan = null; a.castUntil = Math.min(a.castUntil || 0, t); }
        else if (t >= c.next - 1e-6) {
          c.next = t + c.every;
          const tg = c.ctx.sk.k3.follow === false ? c.hits.filter(q => !q.dead) : foes.filter(q => !q.dead && (c.ctx.sk.fx.s === 'aura' ? D(q.pos, a.pos) < (c.ctx.sk.fx.rad || 300) / this.U + .8 : c.hits.includes(q) && D(q.pos, a.pos) < c.R));
          tg.forEach(q => this.run(g, { ...c.ctx, g, f }, c.tick, q));
          if (t >= c.until - 1e-6) { k.chan = null; if (c.ctx.sk.k3.end) this.run(g, c.ctx, c.ctx.sk.k3.end, a); }
        }
      }
      // 토글: 켜져 있는 동안 tick 효과 (주변 적) · 초당 비용 · 싸움이 끝나면 끈다
      for (const key of Object.keys(k.tog)) {
        if (!k.tog[key]) continue;
        const sk = this.kit(a).find(x => x.key === key), sp = sk && sk.k3; if (!sp || !sp.toggle) { k.tog[key] = false; continue; }
        const T = sp.toggle, R = (T.rad || sk.fx.rad || 300) / this.U + .8;
        const near = foes.filter(q => !q.dead && D(q.pos, T.at === 'to' ? (k.togTo || a.pos) : a.pos) < R);
        if (a.mpMax && T.cost) { a.mpCur -= T.cost * Sim3.DT; if (a.mpCur <= 0) { a.mpCur = 0; k.tog[key] = false; a.cd2[key] = t + this.cdOf(a, sk); continue; } }
        if (T.hp) a.hp = Math.max(.02, a.hp - T.hp * Sim3.DT);
        if (!near.length && t - ((k.togAt || {})[key] || 0) > (T.linger ?? 1)) { k.tog[key] = false; if (T.cdOff) a.cd2[key] = t + this.cdOf(a, sk); continue; }
        if (t >= ((k.togN ||= {})[key] || 0) - 1e-6) {
          k.togN[key] = t + (T.every || .5);
          const ctx = { g, a, f, sk, key, foes, us: [], to: a.pos };
          near.forEach(q => this.run(g, ctx, T.fx, q));
          if (T.self) this.run(g, ctx, T.self, a);
        }
      }
      this.unitTick(g, a, f, foes);
    },

    // ---------- 평타 ----------
    //  명세 P.hit(g, a, v, ctx) · 다음 n타 강화(next) · 실명(blind) · 무장 해제
    oneHit(g, a, v, f, opt, A0) {
      const t = this.t(g), k = this.st(a), A = this.stat(a) || A0;
      if (!this.canAct(a, t, 'atk')) return;
      if (this.noTarget(v, t)) return;
      const crit = A.crit > 0 && g.r() < A.crit;
      const ctx = { r: { p: A.ad * (crit ? 1 + A.critX : 1), m: 0, t: 0 }, crit, f, opt, n: (k.n.auto = (k.n.auto || 0) + 1), A };
      const S = this.S[a.c];
      if (k.next.length) {
        k.next = k.next.filter(x => x.until > t && x.n > 0);
        const nx = k.next[0];
        if (nx) { nx.n--; if (nx.add) { const d = this.amt(a, nx.add, v, nx.key); if (d) { ctx.r.p += d.p || 0; ctx.r.m += d.m || 0; ctx.r.t += d.t || 0; } } if (nx.fx) this.run(g, { g, a, f, key: nx.key, foes: [], us: [] }, nx.fx, v); ctx.emp = nx.key; }
      }
      const SP = this.P(a); if (SP && SP.hit) SP.hit(g, a, v, ctx);
      for (const fn of Sim3.H.hit) fn(g, a, v, ctx);
      if (ctx.miss) return;
      const fr = Sim3.frac(a, v, ctx.r) * Sim3.mul(g, a, v);
      Sim3.deal(g, a, v, fr, f, { ...opt, tag: 'auto' });
      if (SP && SP.after) SP.after(g, a, v, ctx);
    },
  });

  // ---------- 엔진에 잇기 (Sim3 메서드를 감싼다) ----------
  (() => {
    if (typeof Sim3 === 'undefined') return;
    const K = Kit3, on = p => !!(p && K.S[p.c]);
    const T = g => g.tt ?? g.t;
    const W = (name, fn) => { const old = Sim3[name]; Sim3[name] = function (...args) { return fn.call(this, old, ...args); }; };
    W('init', function (old, g) { K.g = g; old.call(this, g); g.pl.forEach(p => { p.k3 = null; p.k2 = null; if (on(p)) { K.st(p); const P = K.P(p); if (P && P.init) P.init(g, p); } }); });
    W('kit', function (old, p) { return on(p) ? K.kit(p) : old.call(this, p); });
    W('ready', function (old, g, a, s) { if (s && s.k3) return K.ready(g, a, s); if (!K.canAct(a, T(g), 'sk')) return false; return old.call(this, g, a, s); });
    W('choose', function (old, g, f, a, foes, us) { return on(a) ? K.choose(g, f, a, foes, us) : old.call(this, g, f, a, foes, us); });
    W('value', function (old, g, f, a, s, foes, us, low) { return s && s.k3 ? K.value(g, f, a, s, foes, us, low) : old.call(this, g, f, a, s, foes, us, low); });
    W('cast', function (old, g, f, a, o, foes, us, far) {
      if (o && o.s && o.s.k3 && a.vgC) {   // 빙의 중: R을 쓰면 빙의가 끝난다 · 빌린 킷이 터지면 빙의를 끝내고 넘어간다
        if (o.s.key[0] === 'R') K.unpossess(g, a);
        else { try { return K.cast(g, f, a, o, foes, us, far); } catch (e) { K.unpossess(g, a); return []; } }
      }
      if (o && o.s && o.s.k3) { const r = K.cast(g, f, a, o, foes, us, far); if (o.s.key[0] === 'R' && g.v3) a.ultAt = Math.max(a.ultAt || 0, a.cd2[o.s.key] || 0); return r; }   // 운영 엔진의 합류 궁 · 저격 궁과 재사용 대기를 같이 쓴다
      const hit = old.call(this, g, f, a, o, foes, us, far);
      // 옛 층 챔피언의 띄우기 · 밀기 · 끌기도 '공중' 상태로 남긴다 (야스오 R 같은 연계가 본다)
      const cc = o && o.s && o.s.cc; if (hit && (cc === 'up' || cc === 'back' || cc === 'pull')) hit.forEach(q => { if (!q.dead) K.add(g, q, 'knockup', 1, Math.max(.5, (q.cc || 0) - T(g)), null, { id: 'old:' + a.c }); });
      return hit;
    });
    W('oneHit', function (old, g, a, v, f, opt, A) { if (on(a)) return K.oneHit(g, a, v, f, opt, A); if (!K.canAct(a, T(g), 'atk') || K.noTarget(v, T(g))) return; return old.call(this, g, a, v, f, opt, A); });
    W('act', function (old, g, f, a, chasing) {
      K.g = g; K.flush(g, T(g)); K.zoneTick(g, 1);
      if (a.k3 && !a.dead) {
        if (a.k3.fid !== f.id) { a.k3.fid = f.id; const P = on(a) && K.P(a); if (P && P.fight) P.fight(g, a, f); }
        const foes = g.pl.filter(q => q.side !== a.side && !q.dead && !q.recall && (f.mem.has(q) || q.fled === f.id));
        K.sub(g, f, a, foes);
      }
      return old.call(this, g, f, a, chasing);
    });
    W('autoTarget', function (old, g, f, a, foes) { const t = T(g); return old.call(this, g, f, a, foes.filter(q => !K.noTarget(q, t))); });
    W('hitP', function (old, g, a, fx, q, s) { const t = T(g); if (q.k3 && K.live(q, t).some(x => x.type === 'root' || x.type === 'sleep' || x.type === 'polymorph')) return 1; return old.call(this, g, a, fx, q, s); });
    // 방어 · 관통 상태: 받는 쪽 방어 · 마저 증감(arm · mr, 비율) · 주는 쪽 관통
    W('frac', function (old, a, v, d) {
      if (!(a.k3 || v.k3) || !d) return old.call(this, a, v, d);
      const t = K.g ? T(K.g) : 0, A = K.stat(a), V = CStats.now(v); if (!A || !V) return 0;
      const sh = v.shred && v.shred.until > t ? v.shred.v : 0, msh = v.mshred && v.mshred.until > t ? v.mshred.v : 0;
      const arm = V.arm * (1 + K.sum(v, 'arm', t)) + K.sum(v, 'armF', t), mr = V.mr * (1 + K.sum(v, 'mr', t)) + K.sum(v, 'mrF', t);
      const ea = Math.max(0, arm * (1 - sh) * (1 - A.armPen) - A.leth), em = Math.max(0, mr * (1 - msh) * (1 - A.mpenP) - A.mpen);
      const P = (d.p || 0) * 100 / (100 + ea), M = (d.m || 0) * 100 / (100 + em), Tt = d.t || 0; Sim3.LD = { a, v, P, M, T: Tt };
      return (P + M + Tt) / V.maxHP;
    });
    // 처치: 관여한 모두에게 'kill' 계기 (초기화 · 중첩)
    W('slay', function (old, g, a, v, f, far) {
      const ctb = f && f.dmg.get(v), who = new Set([a, ...(ctb ? [...ctb.keys()] : [])].filter(x => x && x.side !== v.side));
      old.call(this, g, a, v, f, far);
      if (v.vgC) K.unpossess(g, v);
      for (const p of who) { const P = on(p) && K.P(p); if (P && P.kill) P.kill(g, p, v, p === a); }
      if (on(v)) { const P = K.P(v); if (P && P.death) P.death(g, v); }
    });
    // 죽을 피해: 부활(revive) · 죽지 않음(nodie)
    W('deal', function (old, g, a, v, fr, f, opt = {}) {
      if (v.k3 && fr >= v.hp && fr > 0) {
        const t = T(g);
        if (K.is(v, 'nodie', t)) fr = Math.max(0, v.hp - .01);
        else { const rv = K.live(v, t).find(x => x.type === 'revive');
          // 부활은 여기서 쓰인다: 패시브의 revive 계기(재사용 대기 시작 · 깨짐 판정)를 먼저 부른다. false면 부활 없이 죽는다
          //   (예전에는 애니비아가 맞는 쪽 계기(take)에서 대기를 셌는데, 부활이 여기서 먼저 쓰여 대기가 안 걸려 매번 부활했다 — 제보)
          if (rv) { const Pv = on(v) && K.P(v), ok = !(Pv && Pv.revive) || Pv.revive(g, v, rv, a) !== false; K.clear(v, x => x === rv);
            if (ok) { fr = 0; v.hp = rv.v; K.add(g, v, 'stasis', 1, 2, v, { id: 'rev:' + (rv.id || '') }); K.add(g, v, 'untarget', 1, 2, v); } } }
      }
      return old.call(this, g, a, v, fr, f, opt);
    });
    Sim3.hook('take', (g, a, v, ctx) => {
      const Pa = a && on(a) && K.P(a); if (Pa && Pa.deal) Pa.deal(g, a, v, ctx);   // 주는 쪽 계기 (제드 R 표식 · 요네 E에 쌓기) — 맞는 쪽 상태가 없어도
      if (!v.k3) return;
      const t = T(g);
      if (K.is(v, 'invuln', t) || K.is(v, 'stasis', t)) { ctx.fr = 0; return; }
      const dr = K.sum(v, 'dr', t); if (dr) ctx.fr *= Math.max(.1, 1 - dr);
      if (K.is(v, 'sleep', t) && ctx.fr > 0) { K.clear(v, x => x.type === 'sleep'); v.cc = Math.min(v.cc || 0, t); }
      const P = on(v) && K.P(v); if (P && P.take) P.take(g, a, v, ctx);
    });
    // 받는 회복 증가(healIn: 트런들 W 등) · 받는 회복 감소(healOut) · 회복 · 보호막 계기 (P.healed · P.shielded: 닐라 패시브 등)
    Sim3.hook('heal', (g, p, ctx) => {
      if (!p.k3) return; if (!ctx.src) ctx.src = K.cur; const t = T(g), k = 1 + K.sum(p, 'healIn', t) - K.sum(p, 'healOut', t); if (k !== 1) ctx.amt *= Math.max(0, k);
      const P = on(p) && K.P(p); if (P && P.healed) P.healed(g, p, ctx);
      for (const o of g.pl) if (o !== p && o.side === p.side && !o.dead && on(o)) { const Q = K.P(o); if (Q && Q.allyHealed) Q.allyHealed(g, o, p, ctx); }
    });
    Sim3.hook('shield', (g, q, ctx) => { if (!q.k3) return; if (!ctx.src) ctx.src = K.cur; const P = on(q) && K.P(q); if (P && P.shielded) P.shielded(g, q, ctx); for (const o of g.pl) if (o !== q && o.side === q.side && !o.dead && on(o)) { const Q = K.P(o); if (Q && Q.allyShielded) Q.allyShielded(g, o, q, ctx); } });
    Sim3.hook('amp', (g, a, v, skill) => {
      if (!a.k3 && !v.k3) return 1;
      const t = T(g); let k = 1 + K.sum(a, 'amp', t) + K.sum(v, 'vuln', t);
      if (skill) k += K.sum(a, 'ampS', t); else k += K.sum(a, 'ampA', t);
      const P = on(a) && K.P(a); if (P && P.amp) k *= P.amp(g, a, v, skill);
      return k;
    });
    Sim3.hook('tick', (g, p) => {
      K.g = g; K.flush(g, g.t); K.zoneTick(g);
      if (!on(p) || p.dead) return;
      const P = K.P(p); if (P && P.tick) { K.inTick = 1; try { P.tick(g, p); } finally { K.inTick = 0; } }   // inTick: 매초 갱신하는 상시 효과는 화면 패시브 버프로 치지 않는다
      if (p.k3 && !g.fights.some(f => f.mem.has(p))) { if (g.v3) K.unitWalk(g, p); p.k3.chan = null; p.k3.fid = null; for (const k of Object.keys(p.k3.tog)) p.k3.tog[k] = false; }
    });
    // 공격 속도 · 이동 속도 상태
    if (typeof Champs3 !== 'undefined') { const as0 = Champs3.as.bind(Champs3); Champs3.as = (a, A) => { let v = as0(a, A); if (a.k3 && K.g) { const t = T(K.g), b = K.sum(a, 'as', t); if (b) v = Math.min(K.is(a, 'asUncap', t) ? 5 : 2.5, v * (1 + b)); const P = on(a) && K.P(a); if (P && P.as) v = P.as(a, A, v); } return v; }; }
    W('pre', function (old, g) { old.call(this, g); for (const p of g.pl) { if (p.dead || !p.k3) continue; const ms = K.sum(p, 'ms', g.t); if (ms > 0) p.msF *= 1 + ms; if (!K.canAct(p, g.t, 'mv')) p.msF = 0; } });
    // 0.25초 큐는 싸움 밖에서도 돈다 (전역 궁 · 지연 효과)
    W('fightTick', function (old, g) { K.g = g; return old.call(this, g); });

    // ---------- 솔랭 경향 (data/soloq-casts.json, 800판) ----------
    //  share(c, k): 그 챔피언이 Q · W · E 중 k를 얼마나 쓰는지 (가장 많이 쓰는 스킬 = 1). 데이터가 없으면 1
    const SC = () => Sim3.SC || {};
    K.share = (c, k) => { const d = SC()[c]; if (!d || d.g < 8) return 1; const m = Math.max(d.perMin.Q, d.perMin.W, d.perMin.E, .01); return Math.max(.1, (d.perMin[k] || 0) / m); };
    // 라인 견제에 쓸 스킬: 솔랭에서 자주 쓰는 스킬일수록 잘 고른다 (예전: 쓸 수 있는 첫 스킬)
    Sim3.pokePick = function (g, a, cand) {
      if (cand.length < 2) return cand[0];
      const w = cand.map(s => DMath.pow(K.share(a.c, s.key[0]), 1.5)), sum = w.reduce((x, y) => x + y, 0); let r = g.r() * sum;
      for (let i = 0; i < cand.length; i++) { r -= w[i]; if (r <= 0) return cand[i]; }
      return cand[cand.length - 1];
    };
    // 웨이브 정리 · 정글 사냥에 스킬 쓰기 (1초마다): 피해는 없고 재사용 대기 · 마나만 쓴다 → 교전이 시작될 때 스킬이 빠져 있을 수 있다
    //  조건: 싸움 · 귀환 중이 아니고, 적이 바로 옆(라인 4 · 정글 9)에 없고, 라이너는 라인 위 · 정글은 라인 밖. 재사용 대기 14초 이하 · 쓰고 나서 마나 50% 이상
    //  빈도: 솔랭에서 그 스킬을 쓰는 비중(share) × FARM.p. 재시전 · 충전 · 토글 · 채널 · 폼 전용 스킬은 빼고
    //  솔랭 횟수 맞추기 (FARM.sq): 그 챔피언 · 스킬의 솔랭 분당 시전 × 지난 시간 = 목표. 지금까지 쓴 횟수(싸움 · 견제 · 정리 전부, a.nC)가 모자라면 정리에 쓴다
    //   이때는 재사용 대기 상한 cd2 · 마나 하한 mp2 (솔랭에서는 마나를 더 쓴다). 데이터가 없는 챔피언은 예전 확률(share × p)
    K.FARM = { p: .3, cd: 14, mp: .5, sq: 1, cd2: 30, mp2: .3, keep: 16, keepCd: 6 };
    K.castCount = function (g) {   // g.sk는 4초만 남으니 매 초 새 기록만 센다 (e.nc 표시)
      for (const e of g.sk || []) { if (e.nc) continue; e.nc = 1; const p = g.pl[e.i]; if (p && e.key && String(e.key).length <= 2) { const k = String(e.key)[0]; (p.nC ||= {})[k] = (p.nC[k] || 0) + 1; } }
    };
    //  정리에 쓸 수 있는 스킬 (스킬 목록과 솔랭 데이터 유무로만 정해지는 조건 — 예전에는 매초 스킬마다 다시 따졌다. 순서 · 결과는 같다)
    //   솔랭 맞추기에서는 피해 없는 스킬(돌진 · 분신 · 자기 강화)과 재시전 스킬 첫 단계도 쓴다 (재시전은 단계 수만큼 센다). 아군에게 거는 스킬은 빼고
    K.farmKit = function (a, q) {
      const kit = this.kit(a), f = q ? '_fq' : '_fn'; if (kit[f]) return kit[f];
      return (kit[f] = kit.filter(sk => { const sp = sk.k3, k = sk.key; return !(k.length > 1 || k === 'R' || (!sk.dmg && !(q && sk.kind !== 'ally')) || (sk.stage != null && !(q && sk.stage === 0)) || sk.mode && sk !== kit.find(x => x.key === k) || sp.ammo || sp.toggle || sp.chan || sp.form || sp.need || sp.noFarm); }));
    };
    K.farmTick = function (g) {
      const S = Sim, F = this.FARM, busy = S.busySet(g), t = g.t, SQ = Sim3.SC || {};
      this.castCount(g);
      for (const a of g.pl) {
        if (a.dead || a.recall || a.tpCh || busy.has(a) || !on(a) || (a.cc || 0) > t || g.t < 75) continue;
        if (a.role === 'JGL' ? S.inLane(a) : !S.inLane(a)) continue;
        if (S.dist(a.pos, S.fountain(a.side)) < 14) continue;
        // 가장 가까운 상대 거리 한 번만 (예전: 가까운 상대가 있나 + 가장 가까운 거리를 따로 — 같은 상대들 · 같은 거리라 결과는 같다)
        let dn = 99; for (const q of g.pl) if (q.side !== a.side && !q.dead && !q.recall) dn = Math.min(dn, S.dist(q.pos, a.pos));
        if (dn < (a.role === 'JGL' ? 9 : 4)) continue;   // 라인에서는 맞상대가 보여도 웨이브에 쓴다
        const q = F.sq && SQ[a.c] && SQ[a.c].g >= 8 ? SQ[a.c].perMin : null;   // 챔피언마다 한 번 (예전: 스킬마다 같은 값)
        for (const sk of this.farmKit(a, !!q)) {
          const sp = sk.k3, k = sk.key;
          const need = q && (q[k] || 0) * t / 60 * F.sq - ((a.nC || {})[k] || 0);
          if (q && !(need > 0)) continue;   // 이미 솔랭 횟수를 채웠으면 준비 확인(무겁다)을 건너뛴다 — 둘 다 그냥 넘어가는 조건이라 순서를 바꿔도 같다
          if (!this.ready(g, a, sk)) continue;
          const cd = this.cdOf(a, sk); if (cd > (q ? F.cd2 : F.cd)) continue;
          if (q && (!sk.dmg || cd > F.keepCd) && dn < F.keep) continue;   // 적이 가까우면 돌진 · 강화 · 긴 쿨 스킬은 싸움에 아낀다
          const co = Sim3.costOf ? Sim3.costOf(a, k) : null, close = dn < F.keep, mp = q && !close ? F.mp2 : F.mp;   // 상대가 가까우면 기력 · 마나를 싸움 몫으로 남긴다
          if (co && co.r === 'ENERGY' ? (a.en || 0) - co.v < (q && !close ? 60 : 120) : co && /HEALTH/.test(co.r) ? a.hp < .6 : a.mpMax && a.mpCur - CStats.cost(a, k) < a.mpMax * mp) continue;
          if (!q && g.r() > F.p * this.share(a.c, k)) continue;
          // 라이너: 근처(9) 상대 웨이브에 쓴다 (웨이브가 없으면 안 쓴다). 정글: 그 자리(캠프)
          let to = [...a.pos];
          if (a.role !== 'JGL') { const w = S.minNear(g, S.other(a.side), a.pos, 9).sort((x, y) => S.dist(x.p, a.pos) - S.dist(y.p, a.pos))[0]; if (!w) break; to = [...w.p]; }
          const nst = sk.stage === 0 ? new Set(this.kit(a).filter(x => x.key === k && x.stage != null).map(x => x.stage)).size : 1;
          a.cd2[k] = t + cd; Sim3.pay(a, k); (a.farmN ||= {})[k] = (a.farmN[k] || 0) + nst;
          if (nst > 1) (a.nC ||= {})[k] = (a.nC[k] || 0) + nst - 1;   // 나머지 단계 (화면에는 한 번)
          (g.sk ||= []).push({ t: g.t, i: g.pl.indexOf(a), key: k, kind: sk.kind, shape: sk.shape, cc: '', name: sk.name, icon: sk.icon, form: sk.form || '', fx: sk.fx, from: [...a.pos], to, hit: [], miss: [], ally: [], big: false, far: false, kit: true, farm: true });   // 화면: 웨이브 정리에 쓴 스킬도 그린다
          break;   // 1초에 한 번
        }
      }
    };
    // 운영 엔진이 궁을 쓰면 (합류 궁 · 저격) 명세 재사용 대기도 같이 돌린다. 몇 번 썼는지는 a.joinR
    if (typeof Sim !== 'undefined' && Sim.useUlt) { const uu = Sim.useUlt.bind(Sim); Sim.useUlt = (g, p) => { uu(g, p); if (g.v3 && on(p)) { const R = K.kit(p).find(s => s.key === 'R'); if (R) p.cd2.R = Math.max(p.cd2.R || 0, g.t + K.cdOf(p, R)); p.ultAt = Math.max(p.ultAt || 0, p.cd2.R || 0); p.ultX = p.cd2.R || 0; p.joinR = (p.joinR || 0) + 1; } }; }
    // 교전 판단에 궁: 궁이 준비된 쪽이 유리하다고 본다 (상대 궁이 빠졌으면 들어갈 근거). 1인당 .06, 묶는 궁(이니시)은 .09
    K.R_EDGE = { v: .06, init: .09 };
    const rEdge = (g, L) => { let e = 0; for (const p of L) { if (p.dead || p.lvl < 6 || !on(p)) continue; const R = K.kit(p).find(s => s.key === 'R'); if (!R || (p.cd2.R || 0) > g.t || (p.ultAt || 0) > g.t) continue; e += R.kind === 'init' || ['up', 'stun', 'pull', 'back'].includes(R.cc) ? K.R_EDGE.init : K.R_EDGE.v; } return e; };
    W('pWin', function (old, g, A, B, bonus = 0) { return old.call(this, g, A, B, g.v3 && A.length && B.length ? bonus + rEdge(g, A) - rEdge(g, B) : bonus); });
    W('laneTick', function (old, g) { const r = old.call(this, g); if (g.v3) K.farmTick(g); return r; });
    if (typeof fetch !== 'undefined') fetch('data/soloq-casts.json?v=2612122300').then(r => r.ok ? r.json() : null).then(d => { if (d && d.champs) Sim3.SC = d.champs; }).catch(() => {});
  })();
};
