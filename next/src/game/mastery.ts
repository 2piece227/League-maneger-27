// 챔피언 숙련도 · 솔랭 (3.0.0 7단계): 옛 js/mastery-model.js + mastery.js + soloq.js
//   그대로 감싸는 것: practice(SoloQ.pracOn · render · Mastery.soloDay) · genpool(Mastery.mains · load · refresh) · online-match(Mastery.pool) — 그 파일을 옮길 때 편다. 화면(Views)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Dict } from '../engine/types';
let $: any = {};
export const ENV = ['$', '$$', 'App', 'Attributes', 'Champions', 'Clock', 'Coach', 'Contract', 'Draft', 'Engine', 'Fantasy', 'Fmt', 'G', 'Market', 'Packs', 'Player', 'Portal', 'Roster', 'Schedule', 'Store', 'Traits', 'UI', 'Views'] as const;
export function link(env: any) { $ = env; }

// ---------- js/mastery-model.js ----------
export const MasteryModel: Dict = {
  A: 3.83,
  K: 10,
  SOLO_XP: 0.2,   // 솔랭 1판
  PRO_XP: 16,     // 대회 1판 (경기력 계수 0.6~1.4 곱함)
  MAX: 20,

  // 실제 솔랭 기록이 없으므로 대회에서 꺼낸 챔피언은 그만큼 솔랭으로도 연습했다고 추정한다.
  // TODO: 기능 연결 — 게임 안 솔랭·스크림 시뮬레이션 결과로 누적
  estSoloGames(proGames: any) { return 30 + proGames * 8; },

  // 경기력 계수: 승률(표본 보정)과 KDA
  perf(g: any, w: any, k: any, d: any, a: any) {
    const wr = (w + 5) / (g + 10);
    const kda = (k + a) / Math.max(1, d);
    return Math.max(0.6, Math.min(1.4, 1 + (wr - 0.5) * 1.6 + Math.max(-0.2, Math.min(0.2, (kda - 3) * 0.07))));
  },

  xpOf(e: any, mods: any = {}) {
    const solo = e.solo != null ? e.solo : this.estSoloGames(e.g);
    return solo * this.SOLO_XP * (mods.soloMul || 1)
      + e.g * this.PRO_XP * this.perf(e.g, e.w, e.k, e.d, e.a) * (mods.proMul || 1);
  },
  level(xp: any) { return Math.min(this.MAX, this.A * Math.log1p(xp / this.K)); },
  xpFor(level: any) { return this.K * Math.expm1(level / this.A); },

  // e: { g, w, k, d, a, solo? } → { xp, value, level, next(0~1), need }
  calc(e: any, mods: any) {
    const xp = this.xpOf(e, mods);
    const value = this.level(xp);
    const level = Math.floor(value);
    if (level >= this.MAX) return { xp, value, level, next: 1, need: 0 };
    const lo = this.xpFor(level), hi = this.xpFor(level + 1);
    return { xp, value, level, next: (xp - lo) / (hi - lo), need: Math.ceil(hi - xp) };
  },

  // 시그니처: 숙련도 18 이상, 선수당 최대 2개
  SIG_MIN: 18,
  SIG_MAX: 2,
};

// ---------- js/mastery.js ----------
export const Mastery: Dict = {
  _pools: null,
  get pools() { this.sync(); return this._pools; },   // 어디서 읽어도 지금 커리어 기록과 맞춘다
  set pools(v: any) { this._pools = v; },
  meta: null,
  selId: null,
  sort: 'm',

  load() {
    if (!this._p) {
      this._p = Promise.all([
        $.Champions.load(),
        fetch('data/champion-pools.json').then((r: any) => r.ok ? r.json() : { pools: {}, meta: {} }).catch(() => ({ pools: {}, meta: {} })),
      ]).then(([, d]: any) => { this.base = d.pools || {}; this.meta = d.meta; this.merge(); this.recalc(); });
    }
    return this._p;
  },

  // 원본 기록 → 숙련도(솔랭+대회)와 시그니처. 솔랭·대회 결과가 쌓이면 다시 호출한다.
  // 특성: 솔랭의 제왕(솔랭 경험치) · 백호/북부대곰(포지션 챔피언 경험치) · 빠른 엔딩(원딜 17까지 빠르게) · 역천괴(모든 챔피언 +1)
  recalc() {
    const M = MasteryModel, T = typeof $.Traits !== 'undefined' && $.Traits.cfg ? $.Traits : null;
    for (const [pid, list] of Object.entries(this.pools)) {
      const solo = T ? T.fx(pid, 'soloqXp', 1) : 1, xr = T && T.fx(pid, 'xpRole', null), fast = T && T.fx(pid, 'xpFast17', null), plus = T ? T.fx(pid, 'mastery', 0) : 0;
      (list as any).forEach((e: any) => {
        const pos = (($.Champions.byId[e.c] || {}).positions || [])[0];
        let mul = xr && pos === xr[0] ? xr[1] : 1;
        if (fast && pos === fast[0] && M.calc(e).value < 17) mul *= fast[1];
        const r = M.calc(e, { soloMul: solo * mul, proMul: mul });
        e.xp = r.xp; e.mv = Math.min(M.MAX, r.value + plus); e.m = Math.min(M.MAX, r.level + plus); e.next = r.next; e.need = r.need; e.sig = false;
      });
      (list as any).sort((a: any, b: any) => b.mv - a.mv || b.g - a.g);
      (list as any).filter((e: any) => e.m >= M.SIG_MIN).slice(0, M.SIG_MAX).forEach((e: any) => { e.sig = true; });
    }
  },

  // 다음 단계까지 진행도
  progress(e: any) {
    if (e.m >= MasteryModel.MAX) return '<div class="ms-next max"><i style="width:100%"></i></div>';
    return `<div class="ms-next" title="다음 단계(${e.m + 1})까지 ${Math.round(e.next * 100)}% · 대회 약 ${Math.max(1, Math.ceil(e.need / MasteryModel.PRO_XP))}판 필요"><i style="width:${Math.round(e.next * 100)}%"></i></div>`;
  },

  // ---------- 게임 안에서 쌓이는 기록 (공식전 · 솔랭) ----------
  //   원본(data/champion-pools.json, 2024년 이후 실제 기록)은 그대로 두고, 게임에서 쌓인 판수를 App.state.mx에 따로 모아 합친다.
  //   예전에는 숙련도가 처음 계산된 뒤로 공식전 · 솔랭을 아무리 해도 그대로였다 (베타 제보)
  extra() { return ($.App.state.mx ||= {}); },
  slot(pid: any, c: any) { return ((this.extra()[pid] ||= {})[c] ||= { g: 0, w: 0, k: 0, d: 0, a: 0, s: 0 }); },
  addPro(pid: any, c: any, win: any, k: any = 0, d: any = 0, a: any = 0) { if (!pid || !c) return; const x = this.slot(pid, c); x.g++; if (win) x.w++; x.k += k; x.d += d; x.a += a; this.dirty = true; },
  addSolo(pid: any, c: any, n: any = 1) { if (!pid || !c) return; this.slot(pid, c).s += n; this.dirty = true; },
  merge() {
    const base = this.base || {}, X = this.extra(), out: Dict = {};
    for (const [pid, list] of Object.entries(base)) out[pid] = (list as any).map((e: any) => ({ ...e }));
    for (const [pid, cs] of Object.entries(X)) {
      const L = out[pid] ||= [];
      for (const [c, x] of Object.entries((cs as any))) {
        let e = L.find((y: any) => y.c === c);
        if (!e) { e = { c, g: 0, w: 0, k: 0, d: 0, a: 0, g26: 0 }; L.push(e); }
        const g0 = e.g; e.g += (x as any).g; e.w += (x as any).w; e.k += (x as any).k; e.d += (x as any).d; e.a += (x as any).a; e.g26 = (e.g26 || 0) + (x as any).g;
        e.solo = (g0 ? MasteryModel.estSoloGames(g0) : 0) + (x as any).s;   // 원본 기록이 있으면 그만큼 추정한 솔랭 + 게임 안 솔랭
      }
    }
    this.pools = out; this._st = $.App.state;
  },
  // 불러오기 · 새 커리어로 App.state가 통째로 바뀌었으면 게임 기록(mx)을 다시 합친다
  //   (타이틀 화면에서 이미 계산된 숙련도가 그대로 남아, 불러온 뒤 숙련도가 처음 값으로 보이던 문제 — 새로고침해야 돌아왔다)
  sync() { if (this.base && this._st !== $.App.state) { this.merge(); this.recalc(); this.dirty = false; } },
  refresh() { this.sync(); if (!this.dirty || !this.base) return; this.dirty = false; this.merge(); this.recalc(); if (typeof $.Contract !== 'undefined') $.App.db && $.App.db.teams.forEach((t: any) => t.players.forEach((p: any) => { delete p._sc; })); },
  // 주력 챔피언 (기록이 없는 선수는 포지션 챔피언 6개를 시드로 고정)
  mains(p: any) {
    const L = this.pool(p.id); if (L.length) return L.map((e: any) => [e.c, e.g + (e.g26 || 0) * 2 + (e.solo || 0) * .05 + 1]);
    const cs = $.Champions.list.filter((c: any) => (c.positions || []).includes(p.role)); if (!cs.length) return [];
    const r = (k: any) => $.G.rand(p.id, 'mx' + k), pick: any[] = []; for (let i = 0; pick.length < Math.min(6, cs.length) && i < 40; i++) { const c = cs[Math.floor(r(i) * cs.length)].id; if (!pick.includes(c)) pick.push(c); }
    return pick.map((c: any, i: any) => [c, 6 - i]);
  },
  wpick(list: any, x: any) { const tot = list.reduce((s: any, e: any) => s + e[1], 0); let v = x * tot; for (const e of list) { v -= e[1]; if (v <= 0) return e[0]; } return list.length ? list[0][0] : null; },
  // 공식전 한 시리즈: 우리 경기(정밀 엔진)는 실제로 쓴 챔피언, 다른 팀끼리의 간이 경기는 주력 챔피언 중에서
  fromSeries(series: any, m: any) {
    (series.games || []).forEach((x: any, gi: any) => {
      const res = x.result; if (!res) return;
      if (res.stats && res.stats.length) res.stats.forEach(([pid, c, k, d, a]: any) => { const h = $.Player.find(pid); this.addPro(pid, c, !!h && h.t.id === res.win, k, d, a); });
      else [m.t1, m.t2].forEach((tid: any) => { const t = $.Schedule.team(tid); if (!t) return; $.Draft.lineup(t).forEach((p: any) => { if (!p) return; const c = this.wpick(this.mains(p), $.G.rand(p.id + m.id + gi, 'mxp')); this.addPro(p.id, c, tid === res.win); }); });
    });
  },

  // 다른 화면(프로필·밴픽)에서도 쓰는 조회 함수
  pool(pid: any) {
    if (/^fz-/.test(pid || '') && typeof $.Fantasy !== 'undefined' && $.App.state.fantasy) { const c = $.Fantasy.card(pid.slice(3)); if (c) return c.icon ? this.iconPool(c) : this.pool(c.pid || c.id); }   // 판타지 카드: ICON은 전부 20 · 라이브 · RS는 원래 선수 기록 (RS 카드 id는 rs27-선수id라 pid로)
    return (this.pools && this.pools[pid]) || [];
  },
  // ICON 카드: 모든 챔피언 숙련도 20 (대표 챔피언 2개는 시그니처)
  iconPool(c: any) {
    const k = c.id + ':' + ($.Champions.list || []).length; if ((this._ic ||= {})[k]) return this._ic[k];
    const ib = (typeof $.Packs !== 'undefined' && $.Packs.iconData ? $.Packs.pool().icon.find((x: any) => x.id === c.id) : null) || {}, sig = (ib.champs || []).slice(0, MasteryModel.SIG_MAX), M = MasteryModel.MAX;
    const L = ($.Champions.list || []).map((ch: any) => ({ c: ch.id, g: 0, w: 0, k: 0, d: 0, a: 0, m: M, mv: M, next: 1, need: 0, sig: sig.includes(ch.id), icon: true }));
    L.sort((a: any, b: any) => b.sig - a.sig || (((($.Champions.byId[b.c] || {}).positions || []).includes(c.role)) - ((($.Champions.byId[a.c] || {}).positions || []).includes(c.role))));   // 시그니처 → 자기 포지션 챔피언 먼저
    return (this._ic[k] = L);
  },
  signatures(pid: any) { return this.pool(pid).filter((e: any) => e.sig); },

  tier(m: any) { return m >= MasteryModel.SIG_MIN ? 'm4' : m >= 13 ? 'm3' : m >= 9 ? 'm2' : 'm1'; },
  wr(e: any) { return e.g ? Math.round(e.w / e.g * 100) : 0; },
  kda(e: any) { return ((e.k + e.a) / Math.max(1, e.d)).toFixed(1); },

  chip(e: any, big: any = false) {
    const c = $.Champions.byId[e.c];
    if (!c) return '';
    return `
      <div class="ms-chip ${e.sig ? 'sig' : ''} ${big ? 'big' : ''}" title="${$.UI.esc(c.name)} · ${e.icon ? 'ICON 숙련도 20' : `${e.g}판 ${this.wr(e)}% · KDA ${this.kda(e)}`}">
        <div class="ms-ic"><img src="${c.icon}" alt="" loading="lazy">${e.sig ? '<i class="ms-sig">SIG</i>' : ''}</div>
        <b class="ms-m ${this.tier(e.m)} num">${e.m}</b>
        ${big ? `<span>${$.UI.esc(c.name)}</span>` : ''}
      </div>`;
  },

  async render(el: any) {
    el.innerHTML = '<div class="placeholder-view"><p>챔피언 숙련도를 불러오는 중…</p></div>';
    await Promise.all([$.Portal.ready, this.load()]);
    const t = $.Roster.team();
    const ps = t.players.filter((p: any) => p.role !== 'COACH')
      .sort((a: any, b: any) => (a.sub - b.sub) || $.G.ROLES.indexOf(a.role) - $.G.ROLES.indexOf(b.role));
    if (!ps.some((p: any) => p.id === this.selId)) this.selId = ps[0] && ps[0].id;

    const sigs = ps.flatMap((p: any) => this.signatures(p.id).map((e: any) => ({ p, e })));
    const uniq = new Set(ps.flatMap((p: any) => this.pool(p.id).filter((e: any) => e.m >= 13).map((e: any) => e.c)));
    const from = (this.meta.from || '2024').slice(0, 4);

    el.innerHTML = `
      <div class="ms-page">
        <div class="ms-main">
          <div class="card rs-head">
            <div class="rs-title">
              <h2>챔피언 숙련도 <small>${$.UI.esc(t.name)}</small></h2>
              <span>${from}~${(this.meta.scrapedAt || '').slice(0, 4)} 프로 공식 경기 기록 기준 · 숙련도 0~20 · 단계가 오를수록 필요한 경험이 커짐</span>
            </div>
            <div class="rs-stats">
              <div><span class="k">시그니처</span><b>${sigs.length}</b></div>
              <div><span class="k">숙련 챔피언 (13+)</span><b>${uniq.size}</b></div>
            </div>
          </div>
          <div class="ms-legend">
            <span><i class="ms-m m4">18+</i>최상급</span><span><i class="ms-m m3">13+</i>숙련</span>
            <span><i class="ms-m m2">9+</i>사용 가능</span><span><i class="ms-m m1">~8</i>미숙</span>
            <span><i class="ms-sig static">SIG</i>시그니처 — 리그 최상급 장인 챔피언 (숙련도 18+, 선수당 최대 2개)</span>
          </div>
          <div class="ms-list">${ps.map((p: any) => {
            const pool = this.pool(p.id);
            return `
            <div class="card ms-row ${p.id === this.selId ? 'sel' : ''}" data-id="${p.id}">
              <div class="ms-pl">
                ${$.G.face(p, 'pl-ph')}
                <div>${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b>${p.sub ? '<i class="sub-tag">후보</i>' : ''}<div class="ms-pl-pos">${$.G.pos(p.role, true)}<small>${pool.length}개 챔피언 · ${pool.reduce((s: any, e: any) => s + e.g, 0)}판</small></div></div>
              </div>
              <div class="ms-chips">${pool.length ? pool.slice(0, 10).map((e: any) => this.chip(e)).join('') : '<span class="ms-none">최근 3시즌 프로 경기 기록 없음</span>'}</div>
            </div>`;
          }).join('')}</div>
        </div>
        <aside class="card ms-detail"></aside>
      </div>`;

    $.$('.ms-list', el).addEventListener('click', (e: any) => {
      const row = e.target.closest('.ms-row');
      if (!row) return;
      this.selId = row.dataset.id;
      $.$$('.ms-row', el).forEach((r: any) => r.classList.toggle('sel', r === row));
      this.drawDetail(el, ps);
      if (matchMedia('(max-width: 1023px)').matches) $.$('.ms-detail', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    this.drawDetail(el, ps);
  },

  drawDetail(el: any, ps: any) {
    const p = ps.find((x: any) => x.id === this.selId);
    const box = $.$('.ms-detail', el);
    if (!p) { box.innerHTML = ''; return; }
    const pool = [...this.pool(p.id)];
    const by = ({ m: (a: any, b: any) => b.mv - a.mv || b.g - a.g, g: (a: any, b: any) => b.g - a.g, wr: (a: any, b: any) => this.wr(b) - this.wr(a) || b.g - a.g, g26: (a: any, b: any) => b.g26 - a.g26 || b.g - a.g } as Dict)[this.sort];
    pool.sort(by);
    const th = (k: any, label: any) => `<th class="num sortable ${this.sort === k ? 'desc' : ''}" data-sort="${k}">${label}</th>`;
    const sig = this.signatures(p.id);
    box.innerHTML = `
      <div class="ms-d-head">
        ${$.G.face(p, 'pl-ph')}
        <div><h3>${$.G.ovr(p, 'lg')}${$.UI.esc(p.name)}</h3><div class="ms-pl-pos">${$.G.pos(p.role, true)}<small>${$.UI.esc(p.nativeName || p.realName || '')}</small></div></div>
      </div>
      ${sig.length ? `<h4>시그니처</h4><div class="ms-sigs">${sig.map((e: any) => this.chip(e, true)).join('')}</div>` : ''}
      <h4>챔피언 풀 <small>${pool.length}개</small></h4>
      ${pool.length ? `
      <div class="ms-table-wrap"><table class="rs-table ms-table">
        <thead><tr><th>챔피언</th>${th('m', '숙련도')}<th>다음 단계</th>${th('g', '판수')}${th('wr', '승률')}<th class="num">KDA</th>${th('g26', (this.meta.recentFrom || '').slice(0, 4) || '최근')}</tr></thead>
        <tbody>${pool.map((e: any) => {
          const c = $.Champions.byId[e.c];
          return `<tr>
            <td><div class="ms-c"><img src="${c.icon}" alt="" loading="lazy">${$.UI.esc(c.name)}${e.sig ? '<i class="ms-sig static">SIG</i>' : ''}</div></td>
            <td class="num"><b class="ms-m ${this.tier(e.m)}">${e.m}</b></td>
            <td>${this.progress(e)}</td>
            <td class="num">${e.g}</td>
            <td class="num ${this.wr(e) >= 60 ? 'good' : this.wr(e) < 45 ? 'bad' : ''}">${this.wr(e)}%</td>
            <td class="num">${this.kda(e)}</td>
            <td class="num dim">${e.g26 || '-'}</td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : '<p class="ms-none">기록이 없어 숙련도를 계산할 수 없습니다. <!-- TODO: 기능 연결 — 솔랭·스크림 기반 숙련도 --></p>'}`;
    $.$$('th[data-sort]', box).forEach((h: any) => h.onclick = () => { this.sort = h.dataset.sort; this.drawDetail(el, ps); });
  },
};

// ---------- js/soloq.js ----------
export const SoloQ: Dict = {
  DAYS: 45,          // 시즌 시작부터 시뮬레이션하는 일수
  HISTORY: 20,       // 전적으로 남기는 최근 판수
  PRACTICE_DAYS: 7,
  filter: 'all',
  q: '',
  selId: null,
  cache: null,

  SERVER: { LCK: '한국', LPL: '중국', LEC: '유럽 서부', LCS: '북미' },
  TYPES: { pro: ['프로', 'pro'], streamer: ['스트리머', 'str'], amateur: ['일반인', 'ama'], otp: ['장인', 'otp'] },

  // 시드 고정 난수 (mulberry32)
  rng(seed: any) {
    let a = Math.floor($.G.rand(seed) * 4294967296) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  pick(r: any, arr: any) { return arr[Math.floor(r() * arr.length)]; },
  weighted(r: any, items: any) { // [[value, weight]]
    const sum = items.reduce((s: any, x: any) => s + x[1], 0);
    let v = r() * sum;
    for (const [val, w] of items) { if ((v -= w) <= 0) return val; }
    return items[items.length - 1][0];
  },

  // 가상 닉네임: 실제 상위 랭커 닉네임에서 흔한 형태(키보드 난타+숫자, 이름+생일, 짧은 단어·문장)를 흉내 낸다.
  NICK: {
    keys: 'qwertasdfgzxcvbhjklnmuiopy',
    ko: {
      names: ['jun', 'min', 'hyun', 'seo', 'woo', 'jin', 'hoon', 'sung', 'jae', 'yoon', 'dong', 'ho', 'kyu', 'won', 'tae', 'gyu', 'han', 'joon', 'sang', 'ji'],
      words: ['밤하늘', '감자칩', '돌고래', '새벽세시', '귤', '한강', '여름밤', '고양이', '라면', '파도', '별빛', '구름', '소나기', '초코', '복숭아', '겨울잠', '노을', '연필', '모래성', '바람'],
      phrases: ['한판만 더', '오늘은 이긴다', '잠은 죽어서', '롤 접을까', '아 진짜', '조용히 캐리', '천천히 가자', '내일 출근', '그냥 하는 사람', '배고프다', '마지막 판', '집에 가고싶다'],
      jamo: ['ㅇㅇ', 'ㅁㄴㅇㄹ', 'ㅎㅎ', 'ㅋㅋㅋ', 'ㅂㅂ', 'ㄱㄱ'],
    },
    en: {
      names: ['alex', 'leo', 'max', 'theo', 'nico', 'luca', 'kai', 'sam', 'finn', 'jay', 'noah', 'eli', 'oscar', 'milo', 'ryan', 'ivan', 'hugo', 'adam', 'enzo', 'tom'],
      words: ['velvet', 'mango', 'orbit', 'pluto', 'echo', 'lumen', 'cobalt', 'drift', 'nova', 'ember', 'cactus', 'pixel', 'zephyr', 'onyx', 'koi', 'tofu', 'atlas', 'juno', 'sable', 'quartz'],
      phrases: ['sleep is luxury', 'no flash no fun', 'one more game', 'just vibing', 'i hate this game', 'lag spike', 'quiet carry', 'not a smurf', 'why am i here', 'gg go next'],
      jamo: ['xx', 'zz', 'qq', 'ez'],
    },
  },

  // 같은 형태라도 한두 글자를 바꿔 비슷하지만 다른 이름으로
  tweak(r: any, s: any) {
    if (r() < .5) return s;
    const i = Math.floor(r() * s.length), c = s[i];
    if (/\d/.test(c)) return s.slice(0, i) + ((+c + 1 + Math.floor(r() * 8)) % 10) + s.slice(i + 1);
    if (/[a-z]/.test(c)) return s.slice(0, i) + this.NICK.keys[Math.floor(r() * this.NICK.keys.length)] + s.slice(i + 1);
    return s;
  },

  nick(r: any, lang: any, type: any, champ: any) {
    const N = this.NICK[lang], K = this.NICK.keys;
    const digits = (n: any) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');
    const mash = (n: any) => Array.from({ length: n }, () => K[Math.floor(r() * K.length)]).join('');
    const yy = () => String(r() < .5 ? 95 + Math.floor(r() * 5) : Math.floor(r() * 10)).padStart(2, '0');
    const mmdd = () => String(1 + Math.floor(r() * 12)).padStart(2, '0') + String(1 + Math.floor(r() * 28)).padStart(2, '0');
    if (type === 'otp' && r() < .3) return this.tweak(r, `${champ.nameEn.replace(/[^A-Za-z]/g, '').toLowerCase().slice(0, 6)}${digits(2 + Math.floor(r() * 2))}`);
    const kind = this.weighted(r, [['mash', 30], ['name', 22], ['word', 18], ['phrase', 14], ['jamo', 4], ['short', 12]]);
    let s: any;
    if (kind === 'mash') s = mash(3 + Math.floor(r() * 4)) + (r() < .8 ? digits(1 + Math.floor(r() * 3)) : '');
    else if (kind === 'name') s = this.pick(r, N.names) + (r() < .5 ? this.pick(r, N.names) : '') + (r() < .5 ? mmdd() : yy());
    else if (kind === 'word') s = this.pick(r, N.words) + (r() < .35 ? digits(1 + Math.floor(r() * 2)) : '');
    else if (kind === 'phrase') s = this.pick(r, N.phrases);
    else if (kind === 'jamo') s = this.pick(r, N.jamo) + (r() < .6 ? digits(1 + Math.floor(r() * 3)) : '');
    else s = mash(2 + Math.floor(r() * 2)).toUpperCase() + (r() < .5 ? digits(1) : '');
    return this.tweak(r, s);
  },
  today() { return $.Clock.today(); },
  practice() { return ($.App.state.practice ||= {}); },
  // 지난 연습 지시 기록 (전적이 지난 날의 지시대로 남도록)
  practiceLog() { return ($.App.state.practiceLog ||= {}); },
  setPractice(pid: any, c: any) {
    const cur = this.practice()[pid], today = this.today();
    if (cur && cur.from < today) (this.practiceLog()[pid] ||= []).push({ ...cur, to: today });
    if (c) this.practice()[pid] = { c, from: today }; else delete this.practice()[pid];
    this.cache = null;
  },
  // 그 날짜에 효과가 있는 연습 챔피언: 지정한 다음 날부터 PRACTICE_DAYS일
  pracOn(pid: any, date: any) {
    const cur = this.practice()[pid];
    const list = [...(this.practiceLog()[pid] || []), ...(cur ? [cur] : [])];
    for (let i = list.length - 1; i >= 0; i--) {
      const x = list[i], end = $.Store.addDays(x.from, this.PRACTICE_DAYS);
      if (date > x.from && date <= end && (!x.to || date <= x.to)) return x.c;
    }
    return null;
  },
  offers() { return ($.App.state.testOffers ||= {}); },

  // 계정 목록: 리그 프로 + 가상 일반 계정
  accounts(league: any) {
    const r = this.rng('accounts:' + league);
    const lang = league === 'LCK' ? 'ko' : 'en';
    const byPos = (role: any) => $.Champions.list.filter((c: any) => c.positions.includes(role));
    const out: any[] = [];
    $.App.db.teams.filter((t: any) => t.league === league).forEach((t: any) => t.players.filter((p: any) => p.role !== 'COACH' && $.G.role(p.role)).forEach((p: any) => {   // 포지션이 이상한 선수(데이터 오류)는 건너뛴다: 하나만 있어도 솔랭 전체가 멈췄다 (팀 정보 화면 오류)

      const pr = this.rng('pro:' + p.id);
      const pool = Mastery.pool(p.id).filter((e: any) => $.Champions.byId[e.c]);
      out.push({
        id: 'pro:' + p.id, type: 'pro', player: p, team: t, name: p.name, role: $.G.role(p.role),
        skill: 58 + pr() * 18 + (p.sub ? -4 : 0),
        games: [4, 9], // 스토브 시즌이라 하루 판수가 많다
        pool: pool.length ? pool.map((e: any) => [e.c, e.g + e.g26 * 2 + 1]) : byPos($.G.role(p.role)).slice(0, 8).map((c: any) => [c.id, 1]),
      });
    }));
    const n = 130 - out.length;
    for (let i = 0; i < n; i++) {
      const type = this.weighted(r, [['amateur', 66], ['streamer', 26], ['otp', 8]]);
      const role = this.pick(r, $.G.ROLES);
      const cands = byPos(role);
      const main = this.pick(r, cands);
      const size = type === 'otp' ? 1 : type === 'streamer' ? 9 : 5;
      const pool = [[main.id, type === 'otp' ? 30 : 5]];
      while (pool.length < size + (type === 'otp' ? 2 : 0)) {
        const c = this.pick(r, cands).id;
        if (!pool.some((x: any) => x[0] === c)) pool.push([c, 1 + r() * 3]);
      }
      const id = `${type}:${league}:${i}`;
      const g = this.genAbility(id, type, role);
      out.push({
        id, type, role, name: this.nick(r, lang, type, main),
        ...g,
        skill: 46 + g.ca * 1.8 + (g.pa - g.ca) * .6 + r() * 6,
        age: type === 'streamer' ? 21 + Math.floor(r() * 9) : 16 + Math.floor(r() * (g.pa >= 14 ? 4 : 9)),
        games: type === 'streamer' ? [7, 13] : type === 'otp' ? [5, 10] : [2, 8],
        pool,
      });
    }
    return out;
  },

  // 생성 선수 능력: 현재 기량 ca / 잠재력 pa (1~20). 잠재력이 아주 높은 솔랭 괴물은 1%.
  // prodigy(유망주)는 스카우트 사이의 소문일 뿐이라 틀릴 때도 있다. 실제 수치는 테스트 후에 보인다.
  genAbility(id: any, type: any, role: any) {
    const r = this.rng('gen:' + id);
    const ca = type === 'streamer' ? 8 + r() * 4 : type === 'otp' ? 7 + r() * 4 : 5 + r() * 5;
    const roll = r();
    let pa = type === 'streamer' ? ca + r() * 1.5
      : roll < .01 ? 17 + r() * 3
      : roll < .08 ? 14 + r() * 3
      : roll < .40 ? 11 + r() * 3
      : ca + r() * 3;
    pa = Math.max(pa, ca);
    const round = (v: any) => Math.round(v * 10) / 10;
    return { ca: round(ca), pa: round(pa), attrs: $.Attributes.generate(role, ca, pa, r), prodigy: type !== 'streamer' && (pa >= 14 ? r() < .75 : r() < .06) };
  },

  // 한 계정의 시즌 시뮬레이션
  simulate(acc: any, avgSkill: any) {
    const res: Dict = { lp: 0, w: 0, l: 0, lpYesterday: 0, champs: {}, roles: {}, history: [] };
    const all = $.Champions.list, today = this.today();
    for (let day = this.DAYS; day >= 1; day--) {
      // 날짜마다 고정 시드: 날이 지나도 그날 전적은 그대로
      const date = $.Store.addDays(today, 1 - day);
      const r = this.rng('sim:' + acc.id + ':' + date);
      // 챔피언 선택은 별도 난수: 연습 지시가 있어도 승패·LP 흐름은 그대로 두고 픽만 바뀌게
      const rc = this.rng('pick:' + acc.id + ':' + date);
      const pc = acc.player ? this.pracOn(acc.player.id, date) : null, prac = pc && { c: pc };
      const n = acc.games[0] + Math.floor(r() * (acc.games[1] - acc.games[0] + 1));
      for (let i = 0; i < n; i++) {
        // 라인: 대부분 주 라인, 가끔 튄다
        const offRole = r() < (acc.type === 'otp' ? .06 : .14);
        const role = offRole ? this.pick(r, $.G.ROLES.filter((x: any) => x !== acc.role)) : acc.role;
        const pracRoll = rc(), offPick = (this.pick(rc, all.filter((c: any) => c.positions.includes(role))) || {}).id, mainPick = this.weighted(rc, acc.pool);
        const champ = prac && pracRoll < .45 ? prac.c : offRole ? offPick : mainPick;
        // 승률: 실력 차는 작게, 팀운은 크게
        const p = Math.max(.45, Math.min(.62, .5 + (acc.skill - avgSkill) * .006 - (offRole ? .05 : 0)));
        const win = r() < p;
        const lp = win ? 17 + Math.floor(r() * 7) : -(15 + Math.floor(r() * 7));
        res.lp += lp;
        if (day > 1) res.lpYesterday += lp;
        win ? res.w++ : res.l++;
        const cs = res.champs[champ] ||= { g: 0, w: 0 };
        cs.g++; if (win) cs.w++;
        res.roles[role] = (res.roles[role] || 0) + 1;
        const k = Math.floor(r() * (win ? 10 : 6) + (acc.skill - 50) / 10);
        res.history.push({
          day, champ, role, win, lp,
          k: Math.max(0, k), d: Math.floor(r() * (win ? 5 : 8)) + (win ? 0 : 1), a: Math.floor(r() * 14),
          min: 22 + Math.floor(r() * 16), practice: !!(prac && champ === prac.c),
        });
        if (res.history.length > this.HISTORY) res.history.shift();
      }
    }
    res.history.reverse();
    return res;
  },

  build() {
    const team = $.Roster.team();
    const key = team.league + '|' + this.today() + '|' + JSON.stringify(this.practice()) + JSON.stringify(this.practiceLog());
    if (this.cache && this.cache.key === key) return this.cache;
    const accs = this.accounts(team.league);
    const avg = accs.reduce((s: any, a: any) => s + a.skill, 0) / accs.length;
    accs.forEach((a: any) => Object.assign(a, this.simulate(a, avg)));
    const base = 900; // 챌린저 컷 근처에서 출발
    accs.forEach((a: any) => { a.lpNow = base + a.lp; a.lpPrev = base + a.lpYesterday; });
    const prevRank = [...accs].sort((x: any, y: any) => y.lpPrev - x.lpPrev).reduce((m: any, a: any, i: any) => (m[a.id] = i + 1, m), {});
    const ladder = accs.sort((x: any, y: any) => y.lpNow - x.lpNow).slice(0, 100);
    ladder.forEach((a: any, i: any) => { a.rank = i + 1; a.delta = prevRank[a.id] - a.rank; });
    this.cache = { key, ladder, team };
    return this.cache;
  },

  // 서버 상위 100명은 모두 챌린저 (챌린저 정원 300명)
  tier() { return ['챌린저', 'ch']; },
  wr(a: any) { return Math.round(a.w / Math.max(1, a.w + a.l) * 100); },
  topChamps(a: any, n: any) { return Object.entries(a.champs).sort((x: any, y: any) => y[1].g - x[1].g).slice(0, n); },
  ic(c: any, cls: any = '') { const ch = $.Champions.byId[c]; return ch ? `<img class="sq-ic ${cls}" src="${ch.icon}" alt="" title="${$.UI.esc(ch.name)}" loading="lazy">` : ''; },
  dayLabel(d: any) { return d === 1 ? '오늘' : d === 2 ? '어제' : `${d - 1}일 전`; },

  async render(el: any) {
    el.innerHTML = '<div class="placeholder-view"><p>솔랭 순위를 불러오는 중…</p></div>';
    await Promise.all([$.Portal.ready, Mastery.load()]);
    const { ladder, team } = this.build();
    const mine = ladder.filter((a: any) => a.team && a.team.id === team.id);
    if (!ladder.some((a: any) => a.id === this.selId)) this.selId = (mine[0] || ladder[0]).id;
    const count = (t: any) => ladder.filter((a: any) => a.type === t).length;
    const F = [['all', '전체'], ['mine', `우리 팀 ${mine.length}`], ['pro', `프로 ${count('pro')}`], ['streamer', `스트리머 ${count('streamer')}`], ['amateur', `일반인 ${count('amateur')}`], ['otp', `장인 ${count('otp')}`], ['prodigy', '유망주']];

    el.innerHTML = `
      <div class="sq-page">
        <div class="sq-main">
          <div class="card rs-head">
            <div class="rs-title">
              <h2>솔랭 순위 <small>${this.SERVER[team.league]} 서버 상위 100</small></h2>
              <span>${this.today().replace(/-/g, '.')} 기준 · ${$.Schedule.season()} 시즌 ${$.UI.esc(($.Schedule.eventsOn(team.league, this.today()).find((e: any) => !e.past) || { short: '' }).short)}</span>
            </div>
            <div class="rs-stats">
              <div><span class="k">우리 팀 최고 순위</span><b>${mine.length ? mine[0].rank + '위' : '-'}</b></div>
              <div><span class="k">100위 내 우리 선수</span><b>${mine.length}</b></div>
              <div><span class="k">유망주</span><b>${ladder.filter((a: any) => a.prodigy).length}</b></div>
            </div>
          </div>
          <div class="ch-bar">
            <div class="seg sq-filter">${F.map(([k, l]: any) => `<button class="${this.filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
            <input class="ch-search sq-search" type="search" placeholder="소환사명 검색" value="${$.UI.esc(this.q)}">
          </div>
          <div class="card rs-table-wrap sq-wrap">
            <table class="rs-table sq-table">
              <thead><tr><th class="num">#</th><th>소환사</th><th>라인</th><th>티어</th><th class="num">LP</th><th>승패</th><th>모스트</th><th>최근 10판</th></tr></thead>
              <tbody></tbody>
            </table>
          </div>
        </div>
        <aside class="card sq-detail"></aside>
      </div>`;

    $.$('.sq-filter', el).onclick = (e: any) => {
      const b = e.target.closest('button'); if (!b) return;
      this.filter = b.dataset.f;
      $.$$('.sq-filter button', el).forEach((x: any) => x.classList.toggle('on', x === b));
      this.drawTable(el);
    };
    $.$('.sq-search', el).oninput = (e: any) => { this.q = e.target.value; this.drawTable(el); };
    $.$('.sq-table tbody', el).onclick = (e: any) => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return;
      this.selId = tr.dataset.id;
      $.$$('.sq-table tbody tr', el).forEach((x: any) => x.classList.toggle('sel', x === tr));
      this.drawDetail(el);
      if (matchMedia('(max-width: 1023px)').matches) $.$('.sq-detail', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    this.drawTable(el);
    this.drawDetail(el);
  },

  drawTable(el: any) {
    const { ladder, team } = this.cache;
    const q = this.q.trim().toLowerCase();
    const rows = ladder.filter((a: any) =>
      (this.filter === 'all' || (this.filter === 'mine' ? a.team && a.team.id === team.id : this.filter === 'prodigy' ? a.prodigy : a.type === this.filter)) &&
      (!q || a.name.toLowerCase().includes(q)));
    $.$('.sq-table tbody', el).innerHTML = rows.map((a: any) => {
      const [tl, tc] = this.tier(a);
      const [typeLabel, typeCls] = this.TYPES[a.type];
      const wr = this.wr(a);
      return `
        <tr data-id="${a.id}" class="${a.id === this.selId ? 'sel' : ''} ${a.team && a.team.id === team.id ? 'mine' : ''}">
          <td class="num"><b class="sq-rank">${a.rank}</b><small class="sq-delta ${a.delta > 0 ? 'up' : a.delta < 0 ? 'down' : ''}">${a.delta > 0 ? '▲' + a.delta : a.delta < 0 ? '▼' + -a.delta : '-'}</small></td>
          <td><div class="sq-name">${a.team ? $.G.team(a.team, 'xs') : ''}${a.player ? $.G.ovr(a.player) : ''}<b>${$.UI.esc(a.name)}</b><i class="sq-type ${typeCls}">${typeLabel}</i>${a.prodigy ? '<i class="sq-type prodigy">유망주</i>' : ''}${this.offers()[a.id] ? '<i class="sq-type offered">제의함</i>' : ''}</div></td>
          <td>${$.G.pos(a.role)}</td>
          <td><span class="sq-tier ${tc}">${tl}</span></td>
          <td class="num"><b>${a.lpNow.toLocaleString()}</b></td>
          <td><div class="sq-wl"><span>${a.w}승 ${a.l}패</span><div class="sq-wr"><i style="width:${wr}%"></i></div><b class="${wr >= 58 ? 'good' : ''}">${wr}%</b></div></td>
          <td><div class="sq-most">${this.topChamps(a, 3).map(([c]: any) => this.ic(c)).join('')}</div></td>
          <td><div class="sq-form">${a.history.slice(0, 10).map((h: any) => `<i class="${h.win ? 'w' : 'l'}"></i>`).join('')}</div></td>
        </tr>`;
    }).join('') || '<tr><td colspan="8" class="ms-none" style="text-align:center;padding:30px">해당하는 소환사가 없습니다.</td></tr>';
  },

  drawDetail(el: any) {
    const a = this.cache.ladder.find((x: any) => x.id === this.selId);
    const box = $.$('.sq-detail', el);
    if (!a) { box.innerHTML = ''; return; }
    const mine = a.team && a.team.id === this.cache.team.id;
    const [typeLabel, typeCls] = this.TYPES[a.type];
    const total = a.w + a.l;
    const prac = a.player && this.practice()[a.player.id];
    const offered = this.offers()[a.id];

    box.innerHTML = `
      <div class="sq-d-head">
        ${a.player ? $.G.face(a.player, 'pl-ph') : `<div class="pl-ph pl-ph-empty sq-anon">${$.G.pos(a.role)}</div>`}
        <div>
          <h3>${a.player ? $.G.ovr(a.player, 'lg') : ''}${$.UI.esc(a.name)}</h3>
          <div class="sq-d-sub"><i class="sq-type ${typeCls}">${typeLabel}</i>${a.team ? `${$.G.team(a.team, 'xs')}<span>${$.UI.esc(a.team.name)}</span>` : `<span>${a.age}세</span>`}${a.prodigy ? '<i class="sq-type prodigy">유망주</i>' : ''}</div>
        </div>
        <div class="sq-d-rank"><b>${a.rank}</b><span>위</span></div>
      </div>
      <div class="sq-d-stats">
        <div><span>LP</span><b class="num">${a.lpNow.toLocaleString()}</b></div>
        <div><span>승률</span><b class="num">${this.wr(a)}%</b></div>
        <div><span>${this.DAYS}일 판수</span><b class="num">${total}</b></div>
      </div>

      ${mine ? `
        <div class="sq-box">
          <div class="sq-box-head"><b>연습 챔피언 지시</b><small>지정하면 다음 날부터 ${this.PRACTICE_DAYS}일 동안 그 챔피언 판수가 늘어납니다</small></div>
          <div class="sq-prac">
            <select class="sq-prac-sel">
              <option value="">지시 없음</option>
              ${$.Champions.list.filter((c: any) => c.positions.includes(a.role)).map((c: any) => `<option value="${c.id}" ${prac && prac.c === c.id ? 'selected' : ''}>${$.UI.esc(c.name)}</option>`).join('')}
            </select>
            ${prac ? `${this.ic(prac.c)}<span class="sq-prac-on">${prac.from === this.today() ? '내일부터 연습' : this.pracDaysLeft(a.player.id) > 0 ? `연습 중 · ${this.pracDaysLeft(a.player.id)}일 남음` : '연습 끝'}</span>` : ''}
          </div>
        </div>` : ''}

      ${!a.team && a.type !== 'streamer' ? `
        <div class="sq-box ${a.prodigy ? 'hot' : ''}">
          <div class="sq-box-head"><b>테스트 제의</b><small>${a.prodigy ? '스카우트 팀이 주목하는 유망주입니다' : '프로 경력이 없는 일반 소환사입니다'}</small></div>
          <div class="sq-offer">
            <span>${a.age}세 · ${$.G.ROLE_KO[a.role]} · ${offered && offered.status === 'done' && offered.ca != null ? `현재 기량 ${$.UI.stars($.Attributes.stars(offered.ca))} 잠재력 ${$.UI.stars($.Attributes.stars(offered.pa))}` : '능력치는 테스트 후 확인'}</span>
            <button class="btn-primary sq-offer-btn" ${offered ? 'disabled' : ''}>${offered ? '제의 완료' : '테스트 제의'}</button>
          </div>
        </div>
        ${offered && offered.status === 'done' && offered.attrs ? `<h4>테스트 평가 <small>${$.UI.esc(offered.grade)}</small></h4>${$.Attributes.table(offered.attrs, a.role)}` : ''}` : ''}

      <h4>라인 분포</h4>
      <div class="sq-roles">${$.G.ROLES.map((r: any) => {
        const v = Math.round((a.roles[r] || 0) / total * 100);
        return `<div class="${r === a.role ? 'main' : ''}">${$.G.pos(r)}<div class="sq-bar"><i style="width:${v}%"></i></div><span class="num">${v}%</span></div>`;
      }).join('')}</div>

      <h4>솔랭 챔피언 <small>${this.DAYS}일</small></h4>
      <div class="sq-champs">${this.topChamps(a, 6).map(([c, s]: any) => `
        <div>${this.ic(c)}<b>${$.UI.esc($.Champions.byId[c].name)}</b><span class="num">${s.g}판</span><span class="num ${s.w / s.g >= .6 ? 'good' : ''}">${Math.round(s.w / s.g * 100)}%</span></div>`).join('')}
      </div>

      <h4>최근 전적 <small>${this.HISTORY}판</small></h4>
      <div class="sq-hist">${a.history.map((h: any) => `
        <div class="sq-game ${h.win ? 'w' : 'l'}">
          <b class="sq-res">${h.win ? '승' : '패'}</b>
          ${this.ic(h.champ)}
          <span class="sq-g-role ${h.role !== a.role ? 'off' : ''}" title="${h.role !== a.role ? '라인 튐' : ''}">${$.G.pos(h.role)}</span>
          <span class="sq-kda num">${h.k} / <em>${h.d}</em> / ${h.a}</span>
          <span class="sq-lp num">${h.lp > 0 ? '+' : ''}${h.lp}</span>
          <span class="sq-when">${h.min}분 · ${this.dayLabel(h.day)}</span>
          ${h.practice ? '<i class="sq-type prac">연습</i>' : ''}
        </div>`).join('')}
      </div>`;

    const sel = $.$('.sq-prac-sel', box);
    if (sel) sel.onchange = () => {
      // TODO: 기능 연결 — 날짜 진행 시 만료, 솔랭 판수를 숙련도 경험치로 누적
      this.setPractice(a.player.id, sel.value || null);
      this.build();
      this.drawTable(el);
      this.drawDetail(el);
    };
    const offer = $.$('.sq-offer-btn', box);
    if (offer) offer.onclick = () => $.UI.modal({
      title: '테스트 제의',
      body: `<p><b>${$.UI.esc(a.name)}</b> (${a.age}세 · ${$.G.ROLE_KO[a.role]})에게 입단 테스트를 제의합니다.</p><p style="color:var(--muted);font-size:12px">수락하면 챌린저스 팀과 함께 일주일간 테스트를 진행합니다. 결과는 메시지로 전달됩니다.</p>`,
      actions: [{ label: '취소' }, {
        label: '제의 보내기', primary: true,
        onClick: () => { this.offers()[a.id] = { date: this.today(), name: a.name, role: a.role, age: a.age, type: a.type, rank: a.rank, ca: a.ca, pa: a.pa, attrs: a.attrs }; this.drawTable(el); this.drawDetail(el); }, // TODO: 기능 연결 — 수락 여부·테스트 결과 메시지
      }],
    });
  },
};

// js/mastery-model.js 자리
export function install1() {

}
// js/mastery.js 자리
export function install2() {

$.Views['roster-mastery'] = (el: any) => Mastery.render(el);
// 매일: 솔랭 숙련도 · 그날 쌓인 기록 반영
document.addEventListener('DOMContentLoaded', () => $.Engine.on((today: any) => { if (!$.App.state.teamId || !Mastery.base) return; Mastery.soloDay(today); Mastery.refresh(); }));   // engine.js가 뒤에 읽힌다
}
// js/soloq.js 자리
export function install3() {

$.Views['training-soloq'] = (el: any) => SoloQ.render(el);

// 솔랭 래더는 처음 열 때 수천 판을 시뮬레이션해서 1초 가까이 멈춤 (상대 분석·솔랭 화면).
// 게임이 뜬 뒤 한가할 때 미리 만들어 둔다 — 결과는 build()의 캐시에 남고, 날짜·연습이 바뀌면 다시 계산됨.
(function prewarm() {
  const idle = window.requestIdleCallback || ((f: any) => setTimeout(f, 1));
  setTimeout(() => idle(() => { try { if ($.Roster.team()) SoloQ.build(); } catch (e: any) {} }, { timeout: 4000 }), 2500);
})();
}
