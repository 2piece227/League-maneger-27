// 프로 경기 실데이터 조회 (data/champ-stats.json · data/items.json, tools/scrape/champ-stats.mjs · items.mjs)
// - 챔피언 승률 · 경기 시간대별 승률(파워 커브) · 라인 매치업 · 조합 시너지 · 아이템 빌드 · 소환사 주문
// 표본이 적은 값은 50% 쪽으로 당겨서(수축) 쓴다.
const Stats = {
  champs: {}, mu: {}, syn: {}, items: {}, meta: {}, made: {},
  K: 12,   // 수축 강도: 12판 분량의 50%를 섞는다
  load() {
    if (!this._p) this._p = Promise.all([
      fetch('data/champ-stats.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/items.json').then(r => r.ok ? r.json() : null).catch(() => null),
      Champions.load().then(() => typeof Traits !== 'undefined' ? Traits.load() : null),
      fetch('data/draft-model.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/soloq-meta.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/item-builds.json').then(r => r.ok ? r.json() : null).catch(() => null),
      typeof CStats !== 'undefined' ? CStats.load() : null,
    ]).then(([s, it, , dm, sq, ib]) => {
      if (ib) this.made = ib.builds; this._kin = null;
      this.soloq = sq;
      if (typeof Draft !== 'undefined') Draft._meta = null;
      if (dm && typeof Draft !== 'undefined') Draft.M = dm;
      if (s) { this.champs = s.champs; this.mu = s.matchups; this.syn = s.synergy; this.meta = s.meta; }
      if (it) this.items = it.items;
      if (typeof Style !== 'undefined') Style.cache = {};
    });
    return this._p;
  },
  name(c) { const M = this._nm || (this._nm = new Map()); let n = M.get(c); if (n !== undefined) return n; const ch = Champions.byId[c]; n = ch ? ch.nameEn : c; if (ch) M.set(c, n); return n; },   // 챔피언 이름은 바뀌지 않으니 기억해 둔다
  of(c) { return this.champs[this.name(c)] || null; },
  shrink(w, g, k = this.K) { return (w + k * .5) / (g + k); },
  wr(c) { const x = this.of(c); return x ? this.shrink(x.w, x.g) : .5; },
  // 시간대별 승률 [27분 미만, 27~33분, 33분 이상] (수축)
  curve(c) { const x = this.of(c); return x ? x.len.map(([g, w]) => this.shrink(w, g)) : [.5, .5, .5]; },
  // 라인 매치업: a가 b를 상대로 (같은 포지션)
  matchup(role, a, b) {
    const x = this.mu[`${role}|${this.name(a)}|${this.name(b)}`];
    if (!x) return { g: 0, wr: .5, cs: 0, gd: 0 };
    const [g, w, cs, gd] = x, f = g / (g + 8);
    return { g, wr: this.shrink(w, g, 8), cs: cs * f, gd: gd * f };
  },
  PAIRS: [['BOT', 'SUP'], ['JGL', 'MID'], ['JGL', 'TOP'], ['MID', 'SUP']],
  synergy(r1, c1, r2, c2) {
    for (const [a, b] of this.PAIRS) {
      let x = null;
      if (r1 === a && r2 === b) x = this.syn[`${a}-${b}|${this.name(c1)}|${this.name(c2)}`];
      if (r1 === b && r2 === a) x = this.syn[`${a}-${b}|${this.name(c2)}|${this.name(c1)}`];
      if (x) return { g: x[0], wr: this.shrink(x[1], x[0], 8) };
    }
    return null;
  },
  // 텔레포트를 드는 챔피언인지 (실제 경기 30% 이상)
  tp(c) { const x = this.of(c); if (!x) return false; const t = (x.spells.find(([s]) => /Teleport/.test(s)) || [, 0])[1]; return t / x.g >= .3; },
  SHIELD: ['KSante', 'Sion', 'Ornn', 'Shen', 'Malphite', 'Poppy', 'Chogath', 'Gragas', 'Zac', 'Maokai', 'TahmKench', 'DrMundo', 'Galio'],
  it(n) { const x = this.items[n]; return x ? { n, ...x } : null; },
  // ---------- 빌드 채우기: 기록이 적거나 다른 포지션에서 쓰는 챔피언도 끝까지 산다 (2026-12-24) ----------
  // 같은 종류는 하나만 (주문 검 · 히드라 · 생명선 · 방어구 관통 · 불타는 갑옷 · 주문 보호막 · 마법 관통)
  ONE: [['Trinity Force', 'Iceborn Gauntlet', 'Lich Bane', 'Essence Reaver', 'Dusk and Dawn'], ['Ravenous Hydra', 'Titanic Hydra', 'Profane Hydra', 'Stridebreaker'], ["Sterak's Gage", 'Immortal Shieldbow', 'Maw of Malmortius', "Seraph's Embrace", 'Protoplasm Harness'],
    ["Lord Dominik's Regards", 'Mortal Reminder', "Serylda's Grudge", 'Black Cleaver', 'Terminus'], ['Sunfire Aegis', 'Hollow Radiance'], ['Edge of Night', "Banshee's Veil"], ['Void Staff', 'Cryptbloom'], ["Luden's Echo", "Luden's Companion"], ["Seraph's Embrace", 'Muramana', 'Fimbulwinter', 'Rod of Ages']],
  // 아군을 돕는 아이템: 서폿이 아닌 자리에서는 사지 않는다
  ALLY: ['Locket of the Iron Solari', 'Redemption', "Mikael's Blessing", "Zeke's Convergence", "Knight's Vow", "Shurelya's Battlesong", 'Imperial Mandate', 'Moonstone Renewer', 'Ardent Censer', 'Staff of Flowing Water', 'Echoes of Helia', 'Dawncore', 'Diadem of Songs', 'Trailblazer', 'Bandlepipes', 'Whispering Circlet'],
  clash(a, L) { return L.some((x) => x.n === a || this.ONE.some((g) => g.includes(a) && g.includes(x.n))); },
  // 그 포지션에서 비슷한 챔피언들이 많이 간 핵심 아이템 순서 (피해 종류 → 역할군 → 근접/원거리)
  kin(c, role) {
    const k = c + '@' + role, M = (this._kin ||= {}); if (M[k]) return M[k];
    const ch = Champions.byId[c] || {}, R = ch.roles || [], W = {};
    (Champions.list || []).map((o) => { const x = o.id !== c && this.champs[this.name(o.id)], g = x && x.roles && x.roles[role] ? x.roles[role].g : 0;
      return g < 20 ? null : { x, s: (o.damageType === ch.damageType ? 3 : 0) + (o.roles || []).filter((r) => R.includes(r)).length * 1.5 + (o.attackType === ch.attackType ? 1 : 0) + Math.min(g, 300) / 1000 }; })
      .filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 5).forEach(({ x }) => x.items.forEach(([n, cnt]) => { const i = this.items[n]; if (i && i.gold >= 2000 && !i.boots) W[n] = (W[n] || 0) + cnt / x.g; }));
    return (M[k] = Object.keys(W).sort((a, b) => W[b] - W[a]));
  },
  // 핵심 아이템 5개 + 신발: 기록이 20판 미만이면 정리해 둔 빌드 → 실제 기록 → 비슷한 챔피언 기록으로 빈칸을 채운다
  full(c, role, x, legend, boots) {
    const g = x && x.roles && x.roles[role] ? x.roles[role].g : 0, T = g < 20 ? this.made[c + '@' + role] || this.made[c] : null, own = new Set(legend.map((i) => i.n));
    // 함께 살 수 없는 것끼리는 더 많이 간 쪽만 (새 구조 game/core.ts와 같은 규칙 — 서버 다시 돌리기가 이 파일을 읽는다)
    const L0 = []; for (const i of legend) { if (L0.length >= 5) break; if (i.n === 'Rod of Ages' || !this.clash(i.n, L0.filter(o => o.n !== 'Rod of Ages'))) L0.push(i); }
    let L = L0;
    if (T) { L = T.slice(1).map((n) => this.it(n)).filter(Boolean); boots = this.it(T[0]) || boots; }
    else if (role !== 'SUP' && g < 10) L = L.filter((i) => !this.ALLY.includes(i.n));
    const more = [...own, ...this.kin(c, role)];
    for (const n of more) { if (L.length >= 5) break; if (this.clash(n, L) || (role !== 'SUP' && this.ALLY.includes(n))) continue; const i = this.it(n); if (i) L.push(i); }
    return { L, boots };
  },
  // 아이템 빌드 (실제로 많이 간 순서)
  // start: 시작 아이템 (라이너 도란 · 정글 펫 · 서폿 세계 지도집), sup: 서폿 퀘스트 완성 아이템, core: 핵심 아이템(신발 포함) 최대 6개
  build(c, role) {
    const x = this.of(c), ch = Champions.byId[c] || { roles: [] };
    const list = x ? x.items.map(([n, cnt]) => ({ n, cnt, ...(this.items[n] || {}) })).filter(i => i.id) : [];
    let start = null, sup = null;
    if (role === 'JGL') start = this.it((ch.roles || []).some(r => ['TANK', 'VANGUARD', 'WARDEN', 'JUGGERNAUT'].includes(r)) ? 'Mosstomper Seedling' : (ch.roles || []).some(r => ['ASSASSIN', 'SKIRMISHER', 'DIVER'].includes(r)) ? 'Gustwalker Hatchling' : 'Scorchclaw Pup');
    else if (role === 'SUP') { start = this.it('World Atlas'); sup = list.find(i => (i.tags || []).includes('GoldPer') && i.depth >= 2) || this.it('Celestial Opposition'); }
    else start = list.find(i => /^Doran|Dark Seal|Cull|Tear/.test(i.n) && i.gold <= 500) || this.it(ch.damageType === 'MAGIC_DAMAGE' ? "Doran's Ring" : (ch.roles || []).includes('MARKSMAN') ? "Doran's Blade" : "Doran's Blade");
    // 탱커 탑(선봉 · 수호자 · 크산테 · 사이온 · 오른 · 쉔 · 말파이트 등)은 도란의 방패로 시작 (베타 제보: 크산테 · 사이온이 도란의 검으로 시작했다)
    if (role === 'TOP' && start && /^Doran's (Blade|Ring)/.test(start.n) && ((ch.roles || []).some(r => ['VANGUARD', 'WARDEN'].includes(r)) || this.SHIELD.includes(c))) start = this.it("Doran's Shield") || start;
    const legend = list.filter(i => i.gold >= 2000 && !i.boots), { L: core, boots } = this.full(c, role, x, legend, list.find(i => i.boots && i.gold >= 600) || this.it('Plated Steelcaps'));
    if (boots) core.splice(Math.min(1, core.length), 0, boots);
    return { start, sup, core: core.slice(0, 6), trinket: this.it(role === 'SUP' ? 'Oracle Lens' : 'Stealth Ward'), ward: this.it('Control Ward'), pot: this.it('Health Potion') };
  },
  icon(it) { return it ? `<img class="it-ic" src="assets/items/${it.id}.png" alt="" title="${UI.esc(it.ko || it.n)}">` : ''; },
};
