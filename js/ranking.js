// 랭킹 (Supabase · supabase/migrations/20261207000000_rankings.sql)
//   fz_value  판타지 평균 OVR — 주전 5명(강화 포함) 평균 detail.ovr 순, 같으면 구단 가치 score(가진 카드 판매가 합)
//   fz_duel   판타지 온라인 대련 — 승 × 1000 + 승률(0~999)
//   career    커리어 감독 점수 — 우승(대회 무게) + 국제대회 출전 + 경기 승리
//   디스코드 · 구글로 로그인하면 자동 참여 (이름 = 계정 이름, 바꿀 수 있음). 5분마다 · 대련이 끝날 때 올린다. '빠지기'로 그만둘 수 있다
const Ranking = {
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
  tier(score, rank) {
    score = Number(score) || 0; const T = this.TIERS; let i = 0; while (i + 1 < T.length && score >= T[i + 1][2]) i++;
    const [k, name, lo, color] = T[i];
    if (k === 'master') {
      const top = rank ? [...this.TOP].reverse().find(x => rank <= x[2]) : null;   // 챌린저 먼저
      const t = top || T[i];
      return { k: t[0], name: t[1], short: t[1], div: '', color: t[3], lp: Math.floor(score - lo), label: `${t[1]} ${Math.floor(score - lo).toLocaleString('ko-KR')}LP`, next: null };
    }
    const hi = T[i + 1][2], step = (hi - lo) / 4, d = Math.min(3, Math.floor((score - lo) / step)), lp = Math.min(99, Math.floor((score - lo - d * step) / step * 100));
    const div = ['IV', 'III', 'II', 'I'][d], nx = d < 3 ? `${name} ${['IV', 'III', 'II', 'I'][d + 1]}` : `${T[i + 1][1]} IV`;
    return { k, name, short: `${name} ${div}`, div, color, lp, label: `${name} ${div} · ${lp}LP`, next: nx, need: Math.ceil(lo + (d + 1) * step - score) };
  },
  // 티어 엠블럼: 날개 모양 문장 (SVG). 티어가 오를수록 뿔 · 가운데 창 · 큰 날개가 붙는다. size: sm | md | lg | xl
  EMB: { iron: ['#a89a93', '#5e504a', '#2a211e'], bronze: ['#f0b090', '#a8634a', '#43241a'], silver: ['#f2f7ff', '#93a2b8', '#36404f'], gold: ['#ffe6a0', '#cf963c', '#563510'],
    plat: ['#b5f6ff', '#36a9c4', '#0e3c48'], emerald: ['#9ff5bf', '#1fa35e', '#09361d'], dia: ['#d4e0ff', '#5b7be6', '#18215c'], master: ['#f5c4ff', '#a64fd6', '#36114c'],
    gm: ['#ffc0b0', '#d6402c', '#470c08'], chal: ['#fff5cc', '#e3b84e', '#1f4f9e'] },
  emblem(t, size = 'sm') {
    const k = this.EMB[t.k] ? t.k : 'iron', [hi, mid, lo] = this.EMB[k], lv = ['iron', 'bronze', 'silver', 'gold', 'plat', 'emerald', 'dia', 'master', 'gm', 'chal'].indexOf(k), id = 'rke' + k;
    const wing = lv >= 7 ? 'M50 66 L33 52 L12 46 L0 12 L20 24 L34 18 L50 32 L66 18 L80 24 L100 12 L88 46 L67 52 Z' : 'M50 64 L35 50 L13 43 L4 18 L22 27 L36 23 L50 35 L64 23 L78 27 L96 18 L87 43 L65 50 Z';
    const horns = lv >= 4 ? `<path d="M39 27 L${lv >= 7 ? 24 : 29} ${lv >= 7 ? -2 : 2} L46 22 Z M61 27 L${lv >= 7 ? 76 : 71} ${lv >= 7 ? -2 : 2} L54 22 Z" fill="url(#${id})" stroke="${lo}" stroke-width="1.2" stroke-linejoin="round"/>` : '';
    const flare = lv >= 7 ? `<path d="M12 46 L-4 30 L8 34 Z M88 46 L104 30 L92 34 Z" fill="url(#${id})" stroke="${lo}" stroke-width="1"/>` : '';
    const spear = lv >= 6 ? `<path d="M50 30 L45 14 L50 0 L55 14 Z" fill="url(#${id}h)" stroke="${lo}" stroke-width="1"/>` : '';
    const blue = k === 'chal' ? `<path d="${wing}" fill="none" stroke="#7fc4ff" stroke-width="1.6" opacity=".9"/>` : '';
    return `<i class="rk-emb ${size} t-${k}" title="${UI.esc(t.short || t.name)}"><svg viewBox="0 -2 100 70" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
        <linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${k === 'chal' ? '#7fc4ff' : hi}"/></linearGradient></defs>
      ${flare}${horns}${spear}<path d="${wing}" fill="url(#${id})" stroke="${lo}" stroke-width="1.6" stroke-linejoin="round"/>${blue}
      <path d="M50 60 L39 49 L24 44 L19 31 L34 35 L50 45 L66 35 L81 31 L76 44 L61 49 Z" fill="${lo}" opacity=".45"/>
      <path d="M20 34 L36 38 M23 41 L38 44 M80 34 L64 38 M77 41 L62 44" stroke="${hi}" stroke-width="1" opacity=".55" fill="none"/>
      <path d="M50 58 L40 47 L50 38 L60 47 Z" fill="url(#${id}h)" stroke="${lo}" stroke-width="1.2"/><path d="M50 52 L45 47 L50 42 L55 47 Z" fill="${k === 'chal' ? '#7fc4ff' : '#fff'}" opacity=".75"/>
      <path d="M14 40 L9 24 L24 31 M86 40 L91 24 L76 31" fill="none" stroke="${hi}" stroke-width="1.2" opacity=".7"/></svg></i>`;
  },
  // 지금 커리어 저장의 감독 점수 (랭킹에 올리는 값과 같다)
  careerScore() {
    if (!App.state || !App.state.manager || typeof Career === 'undefined') return null;
    let S; try { S = Career.stats(); } catch (e) { return null; }
    const intl = new Set((S.intl || []).map(e => e.year + ':' + e.base.replace('-playin', ''))).size;
    const R = typeof Chal !== 'undefined' ? Chal.eval() : null, cp = R ? R.total : 0;   // 업적 포인트 (js/challenges.js)
    const trophy = S.titles.reduce((s, t) => s + (this.TROPHY[t.kind] || 10), 0) * 10;
    return { S, R, intl, cp, trophy, score: trophy + intl * 30 + S.won.length + cp };
  },
  KEY: 'lm27.rank', EVERY: 5 * 60 * 1000,
  _last: {}, _at: {}, _t: 0, _el: null,
  pref() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (e) { return {}; } },
  setPref(p) { try { localStorage.setItem(this.KEY, JSON.stringify(p)); } catch (e) {} },
  on() { return typeof Cloud !== 'undefined' && Cloud.on(); },
  joined() { return this.on() && typeof Cloud !== 'undefined' && Cloud.member() && !this.pref().off && !(typeof CloudSave !== 'undefined' && CloudSave.ns() === 'dev'); },   // 관리자 빌드(개발 중 · 관리자 기능)는 라이브 랭킹에 올리지 않는다
  team(id) { return ((App.db && App.db.teams) || []).find(t => t.id === id) || null; },
  fz() { return typeof Fantasy !== 'undefined' && Fantasy.on && Fantasy.on() && App.state && App.state.fantasy; },
  // ---------- 지금 저장에서 점수 계산 ----------
  mine() {
    const out = [];
    if (!App.state) return out;
    if (this.fz()) {
      const F = Fantasy.F(); if (!F || F.admin || F.exAdmin) return out;   // 관리자 이름(무제한 코인)은 랭킹에 올리지 않는다
      const cards = (F.cards || []).filter(c => !c.mat);
      const value = cards.reduce((s, c) => s + (Fantasy.SELL(c) || 0), 0);
      const line = Fantasy.ROLES.map(r => Fantasy.card(F.lineup[r])).filter(Boolean);
      const ovr = Math.round(line.reduce((s, c) => s + Fantasy.cur(c), 0) / Fantasy.ROLES.length * 10) / 10;   // 빈 자리는 0 (한 명만 두고 평균을 높이지 못하게)
      const ln = line.map(c => [c.role, c.icon ? 'icon' : c.rs ? 'rs' : c.lc ? 'lc' : c.ap ? 'ap' : 'live', c.id, c.name, Fantasy.cur(c), c.lv || 0, c.uid]);   // 주전 명단: 순위표에서 누르면 보인다
      out.push({ board: 'fz_value', team: F.team, score: value, detail: { ovr, n: cards.length, ln } });
      const d = F.duel || { w: 0, l: 0 };
      if (d.w + d.l > 0) out.push({ board: 'fz_duel', team: F.team, score: d.w * 1000 + Math.min(999, Math.round(d.w / (d.w + d.l) * 999)), detail: { w: d.w, l: d.l, ovr, ln } });
    } else if (App.state.manager && typeof Career !== 'undefined') {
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
  chosen() { const p = this.pref(), m = (typeof Cloud !== 'undefined' && (Cloud.user() || {}).user_metadata) || {}; return String(p.name || m.lm_name || '').trim().slice(0, 16); },
  defName() {
    const u = (typeof Cloud !== 'undefined' && Cloud.user()) || {}, m = u.user_metadata || {}, c = m.custom_claims || {};
    const prov = u.app_metadata && u.app_metadata.provider;
    const nick = prov === 'discord' ? (c.global_name || m.user_name || m.name || '') : '';
    return String(nick || `감독${String(u.id || '').replace(/-/g, '').slice(0, 4).toUpperCase()}`).slice(0, 16);
  },
  name() { return (this.chosen() || this.defName() || '감독').slice(0, 16); },
  // 기기 번호 (랭킹 전용 · 플레이 통계 번호와 따로): 여러 기기에서 같은 계정으로 할 때 어느 기기 기록인지 구분
  dev() { try { let d = localStorage.getItem('lm27.rankDev'); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('lm27.rankDev', d); } return d; } catch (e) { return 'x'; } },
  // 서버에 올라가 있는 내 기록 (판마다 한 번만 읽는다)
  _srv: {},
  async srv(board) {
    if (board in this._srv) return this._srv[board];
    const sb = await Cloud.sb(), u = Cloud.user(); if (!sb || !u) return null;
    const { data } = await sb.from('rankings').select('score,detail').eq('board', board).eq('user_id', u.id).maybeSingle();
    return (this._srv[board] = data || null);
  },
  // ---------- 올리기: 로그인하면 자동 (빠지기를 누르기 전까지) ----------
  async submit(force) {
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
      const dv = this.dev(), cid = this.fz() ? 'fz' : SaveSystem.cid(), cur = await this.srv(r.board).catch(() => null), cd = cur && cur.detail;
      const same = cd && (cd.cid ? cd.cid === cid : cd.dv === dv);
      if (cur && !same && this.below(r, cur)) { this._last[r.board] = k; continue; }
      const t = this.team(r.team), detail = { ...r.detail, tn: t ? (t.short || t.name || '') : '', dv, cid };
      this._at[r.board] = Date.now();
      await Cloud.call('submit_score', { p_board: r.board, p_name: this.name(), p_team: r.team, p_score: r.score, p_detail: detail });
      this._srv[r.board] = { score: r.score, detail };
      this._last[r.board] = k; n++;
    }
    return n;
  },
  async join() {
    if (!Cloud.member()) { Cloud.login('discord', 'rank'); return false; }
    const p = this.pref(); this.setPref({ ...p, off: false });
    try { const n = await this.submit(true); UI.toast(n ? '랭킹에 내 기록을 올렸습니다' : '랭킹에 참여했습니다. 게임을 진행하면 기록이 올라갑니다', 3000); return true; }
    catch (e) { UI.toast('랭킹 연결 실패: ' + e.message, 4500); return false; }
  },
  async rename() {
    const name = (prompt('랭킹에 표시할 이름 (1~16자 · 비우면 기본 이름 ' + this.defName() + ')', this.chosen()) ?? null); if (name == null) return false;
    const v = name.trim().slice(0, 16), p = this.pref(); this.setPref({ ...p, name: v, asked: true });
    try {
      const sb = await Cloud.sb(); if (sb) await sb.auth.updateUser({ data: { lm_name: v } }).catch(() => {});   // 다른 기기에서도 같은 이름
      await Cloud.call('rename_ranker', { p_name: v || this.defName() }); return true;
    } catch (e) { UI.toast('이름을 바꾸지 못했습니다: ' + e.message, 4000); return false; }
  },
  async leave() {
    if (!confirm('랭킹에서 내 기록을 모두 지울까요? (다시 참여하기 전까지 자동으로 올라가지 않습니다)')) return false;
    try { await Cloud.call('leave_ranking'); } catch (e) { UI.toast('지우지 못했습니다: ' + e.message, 4000); return false; }
    this.setPref({ ...this.pref(), off: true }); this._last = {}; UI.toast('랭킹에서 빠졌습니다'); return true;
  },
  tick(retry) { if (!this.joined() || (document.hidden && !retry)) return; this.submit().then(n => { const el = [...document.querySelectorAll('.modal-back .rk')].pop(); if (n && retry && el && el.dataset.board) this.draw(el, el.dataset.board); }).catch(e => console.warn('[ranking]', e)); },   // 미뤘다 올린 뒤 랭킹 창이 열려 있으면 다시 그린다
  // 순위 기준: 판타지 평균 OVR은 detail.ovr 먼저, 같으면 점수(구단 가치). 나머지는 점수
  below(a, b) { const o = x => Number((x.detail || {}).ovr) || 0, d = a.board === 'fz_value' ? o(a) - o(b) : 0; return d ? d < 0 : a.score < b.score; },
  // ---------- 읽기 ----------
  async top(board, limit = 50) {
    const sb = await Cloud.sb(); if (!sb) throw new Error('서버에 연결하지 못했습니다');
    let q = sb.from('rankings').select('user_id,name,team,score,detail,updated_at', { count: 'exact' }).eq('board', board);
    if (board === 'fz_value') q = q.order('detail->ovr', { ascending: false, nullsFirst: false });
    const { data, error, count } = await q.order('score', { ascending: false }).order('updated_at').limit(limit);
    if (error) throw new Error(error.message);
    return { rows: data || [], total: count || 0 };
  },
  async myRank(board) {
    const sb = await Cloud.sb(), u = Cloud.user(); if (!sb || !u) return null;
    const { data } = await sb.from('rankings').select('name,team,score,detail,updated_at').eq('board', board).eq('user_id', u.id).maybeSingle();
    if (!data) return null;
    const from = () => sb.from('rankings').select('user_id', { count: 'exact', head: true }).eq('board', board), o = (data.detail || {}).ovr;
    if (board === 'fz_value' && o != null) { const [hi, tie] = await Promise.all([from().gt('detail->ovr', o), from().eq('detail->ovr', o).gt('score', data.score)]); return { ...data, rank: (hi.count || 0) + (tie.count || 0) + 1 }; }
    const { count } = await from().gt('score', data.score);
    return { ...data, rank: (count || 0) + 1 };
  },
  fmt(board, r) {
    const d = r.detail || {};
    if (board === 'fz_value') return [`OVR ${d.ovr == null ? '-' : Number(d.ovr).toFixed(1)}`, `🪙 ${Number(r.score).toLocaleString('ko-KR')}`];
    if (board === 'fz_duel') { const g = (d.w || 0) + (d.l || 0); return [`${d.w || 0}승 ${d.l || 0}패`, `승률 ${g ? Math.round(d.w / g * 100) : 0}%`]; }
    return [`${Number(r.score).toLocaleString('ko-KR')}점`, `우승 ${d.t || 0} · 업적 ${(d.cp || 0).toLocaleString('ko-KR')}점 · ${d.w || 0}승`];
  },
  teamCell(id) {
    const t = this.team(id);
    if (!t) return `<span class="rk-team"></span>`;
    return `<span class="rk-team">${t.logo ? `<img src="${UI.esc(t.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${UI.esc(t.short || t.name || '')}</span>`;
  },
  // 순위표에서 누른 구단의 주전: 포지션마다 카드 (예전 기록에는 명단이 없다 → null)
  lineOf(r) {
    const ln = (r.detail || {}).ln; if (!Array.isArray(ln) || !ln.length) return null;
    return Fantasy.ROLES.map(role => { const x = ln.find(y => Array.isArray(y) && y[0] === role); if (!x) return { role };
      const [, k, id, name, ovr, lv] = x, c = Fantasy.findCard({ id, icon: k === 'icon' ? 1 : 0 }) || {};
      return { role, icon: k === 'icon', name: String(name), ovr: Number(ovr) || 0, lv: Number(lv) || 0, photo: c.photo, team: c.team }; });
  },
  teamPop(r, rank) {
    const E = UI.esc, d = r.detail || {}, t = this.team(r.team), line = this.lineOf(r);
    const li = p => `<li class="${p.icon ? 'icon' : ''}${p.name ? '' : ' none'}"><em>${G.ROLE_KO[p.role] || p.role}</em>${this.avatar(p.name || '-', p.photo)}<b>${E(p.name || '빈 자리')}${p.lv > 0 ? `<i>+${p.lv}</i>` : ''}</b><small>${p.icon ? 'ICON' : E((p.team || {}).short || '')}</small>${p.name ? `<strong>${p.ovr}</strong>` : ''}</li>`;
    UI.modal({ title: `${E(r.name)}의 팀`, actions: [{ label: '닫기' }], body: `<div class="rk-club"><div class="rk-club-top">${t && t.logo ? `<img src="${E(t.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<div><b>${E(t ? t.name : d.tn || '-')}</b><small>${rank}위${d.w != null ? ` · 대련 ${Number(d.w) || 0}승 ${Number(d.l) || 0}패` : ` · 카드 ${Number(d.n) || 0}장`}</small></div>${d.ovr != null ? `<span><small>주전 평균</small><b>${(Number(d.ovr) || 0).toFixed(1)}</b></span>` : ''}</div>
      ${line ? `<ul>${line.map(li).join('')}</ul>` : '<p class="rk-note">아직 주전 명단이 올라오지 않았어요. 이 감독이 다시 접속하면 보여요.</p>'}</div>` });
  },
  // ---------- 화면 ----------
  ICON: { fz_value: '⭐', fz_duel: '⚔️', career: '🏆' },
  // 지금 모드의 순위표만: 판타지 안 → 판타지 순위표, 커리어 안 → 커리어 순위표, 타이틀 등 모드 밖 → 전부
  boards() {
    if (this.fz()) return this.BOARDS.filter(b => b[0].startsWith('fz_'));
    if (App.careerActive && App.state && App.state.manager) return this.BOARDS.filter(b => b[0] === 'career');
    return this.BOARDS;
  },
  // 순위표 HTML (창 · 화면 공용)
  rkHtml(BS, def) { return `<div class="rk"><div class="rk-acct"></div><div class="rk-tabs">${BS.map(([k, n]) => `<button data-rk="${k}"${k === def ? ' class="on"' : ''}><i>${this.ICON[k]}</i><span>${n.replace(/^(판타지|커리어) /, '<small>$1 </small>')}</span></button>`).join('')}</div><div class="rk-body"></div></div>`; },
  rkBind(el, def) {
    el.querySelectorAll('[data-rk]').forEach(b => b.onclick = () => { el.querySelectorAll('[data-rk]').forEach(x => x.classList.toggle('on', x === b)); this.draw(el, b.dataset.rk); });
    Cloud.sb().then(() => this.draw(el, def));
  },
  open(board) {
    if (!this.on()) return UI.toast('랭킹 서버가 아직 연결되지 않았습니다');
    const BS = this.boards(); let def = board || (this.fz() ? 'fz_value' : App.state && App.state.manager ? 'career' : 'fz_value');
    if (!BS.some(b => b[0] === def)) def = BS[0][0];
    UI.modal({ title: '랭킹', body: this.rkHtml(BS, def), actions: [{ label: '닫기' }] });
    const el = [...document.querySelectorAll('.modal-back .rk')].pop(); if (!el) return;
    el.closest('.modal').classList.add('rk-modal');
    this.rkBind(el, def);
  },
  avatar(name, url) { return url ? `<img class="rk-av" src="${UI.esc(url)}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('i'),{className:'rk-av',textContent:'${UI.esc(String(name || '?').slice(0, 1))}'}))">` : `<i class="rk-av">${UI.esc(String(name || '?').slice(0, 1))}</i>`; },
  acctDraw(el) {
    const box = el.querySelector('.rk-acct'); if (!box) return;
    if (!Cloud.member()) {
      box.innerHTML = `<div class="rk-ac out"><div><b>로그인하면 내 기록이 자동으로 올라갑니다</b><small>디스코드 · 구글 계정 하나에 한 자리 · 구글 실명은 올라가지 않고 이름은 직접 정할 수 있음</small></div>${Cloud.loginBtns('rank')}</div>`;
      Cloud.bindLogin(box); return;
    }
    const m = (Cloud.user() || {}).user_metadata || {}, on = this.joined();
    box.innerHTML = `<div class="rk-ac">${this.avatar(this.name(), m.avatar_url)}<div><b>${UI.esc(this.name())}</b><small>${UI.esc(Cloud.via())} 계정 · 랭킹 이름${this.chosen() ? '' : ' (기본)'} · ${on ? '<em class="on">랭킹 참여 중 · 자동으로 올라갑니다</em>' : '<em>랭킹에서 빠져 있음</em>'}</small></div>
      <span class="rk-btns">${on ? '<button class="btn-ghost sm" data-rf="name">이름</button><button class="btn-ghost sm" data-rf="leave">빠지기</button>' : '<button class="btn-primary sm" data-rf="join">다시 참여</button>'}<button class="btn-ghost sm" data-rf="out">로그아웃</button></span></div>`;
    box.querySelectorAll('[data-rf]').forEach(b => b.onclick = async () => {
      b.disabled = true; const k = b.dataset.rf;
      const ok = k === 'leave' ? await this.leave() : k === 'name' ? await this.rename() : k === 'out' ? (await Cloud.logout(), true) : await this.join();
      b.disabled = false; if (ok) this.draw(el, el.dataset.board);
    });
  },
  async draw(el, board) {
    const body = el.querySelector('.rk-body'), B = this.BOARDS.find(b => b[0] === board);
    el.dataset.board = board; this.acctDraw(el);
    const can = this.mine().some(r => r.board === board);
    const note = Cloud.member() && !can ? `<p class="rk-note">${board === 'career' ? '커리어 저장을 플레이하는 동안' : '판타지 저장을 플레이하는 동안'} 이 랭킹에 기록이 올라갑니다.</p>` : '';
    body.innerHTML = `<p class="rk-desc">${B[2]}</p>${note}<div class="rk-load">불러오는 중…</div>`;
    try {
      if (this.joined()) await this.submit().catch(() => {});
      const [{ rows, total }, me] = await Promise.all([this.top(board), this.myRank(board).catch(() => null)]);
      if (el.dataset.board !== board) return;
      const uid = (Cloud.user() || {}).id, team = r => board === 'career' ? [r.detail && r.detail.tt ? `🎖 ${r.detail.tt}` : '', r.detail && r.detail.s ? `감독 ${r.detail.s}시즌` : ''].filter(Boolean).join(' · ') : (r.detail && r.detail.tn) || ((this.team(r.team) || {}).short) || '';
      const cr = board === 'career', T = (r, i) => this.tier(r.score, i + 1);
      const tg = t => `<span class="rk-tg" style="--tc:${t.color}">${UI.esc(t.short)}</span>`;
      const tap = i => cr ? '' : ` data-rk-row="${i}" role="button" tabindex="0" title="팀 보기"`;   // 판타지: 누르면 그 구단의 주전
      const pod = (r, i) => { if (!r) return '<div class="rk-pd empty"></div>'; const [a, b] = this.fmt(board, r), t = cr && T(r, i); return `<div class="rk-pd p${i + 1}${r.user_id === uid ? ' me' : ''}${t ? ` t-${t.k}` : ' tap'}"${tap(i)}${t ? ` style="--tc:${t.color}"` : ''}><span class="rk-medal">${i + 1}</span>${this.avatar(r.name)}<b>${UI.esc(r.name)}</b>${t ? tg(t) : ''}<small>${UI.esc(team(r))}</small><em>${a}</em><span class="rk-sub">${UI.esc(b)}</span></div>`; };
      const row = (r, i) => { const [a, b] = this.fmt(board, r), t = cr && T(r, i); return `<li class="${r.user_id === uid ? 'me' : ''}${cr ? '' : ' tap'}"${tap(i)}><b class="rk-n">${i + 1}</b>${t ? this.emblem(t) : ''}<span class="rk-name">${UI.esc(r.name)}${t ? tg(t) : ''}<small>${UI.esc(team(r))}</small></span><span class="rk-sc"><b>${a}</b><small>${UI.esc(b)}</small></span></li>`; };
      const mineCard = cr ? this.myTier(me, total) : me ? `<div class="rk-me"><span>내 순위</span><b>${me.rank}<small>위</small></b><span>${this.fmt(board, me)[0]} · 참여 ${total.toLocaleString('ko-KR')}명 중</span></div>` : '';
      body.innerHTML = `<p class="rk-desc">${B[2]} · 참여 ${total.toLocaleString('ko-KR')}명</p>${note}${mineCard}${cr ? this.legend() : ''}`
        + (rows.length ? `<div class="rk-podium">${pod(rows[1], 1)}${pod(rows[0], 0)}${pod(rows[2], 2)}</div>${rows.length > 3 ? `<ol class="rk-list" start="4">${rows.slice(3).map((r, i) => row(r, i + 3)).join('')}</ol>` : ''}`
          : `<div class="rk-load">아직 기록이 없습니다. ${Cloud.member() ? '게임을 진행하면 첫 번째로 올라갑니다!' : '로그인하고 첫 번째로 올라가 보세요!'}</div>`);
      body.querySelectorAll('[data-rk-row]').forEach(x => { const i = +x.dataset.rkRow, go = () => this.teamPop(rows[i], i + 1); x.onclick = go; x.onkeydown = e => { if (e.key === 'Enter') go(); }; });
    } catch (e) { if (el.dataset.board === board) body.innerHTML = `<p class="rk-desc">${B[2]}</p><div class="rk-load">랭킹을 불러오지 못했습니다: ${UI.esc(e.message)}</div>`; }
  },
  // 커리어: 내 티어 카드 (지금 저장 점수 → 다음 단계까지)
  myTier(me, total) {
    const C = this.careerScore(), score = C ? C.score : me ? Number(me.score) : null; if (score == null) return '';
    const t = this.tier(score, me && me.rank), pct = t.div ? t.lp : 100;
    return `<div class="rk-mt" style="--tc:${t.color}">${this.emblem(t, 'lg')}<div class="rk-mt-in"><small>내 감독 티어</small><b>${UI.esc(t.short)}${t.div ? ` <em>${t.lp}LP</em>` : ` <em>${t.lp.toLocaleString('ko-KR')}LP</em>`}</b>
      <i class="rk-mt-bar"><u style="width:${pct}%"></u></i><span>${t.next ? `${UI.esc(t.next)}까지 ${t.need.toLocaleString('ko-KR')}점` : t.k === 'master' ? '10위 안에 들면 그랜드마스터 · 3위 안은 챌린저' : '최상위 티어'} · 감독 점수 ${score.toLocaleString('ko-KR')}${me ? ` · ${me.rank}위 / ${total.toLocaleString('ko-KR')}명` : ''}</span></div></div>`;
  },
  legend() {
    return `<div class="rk-leg">${this.TIERS.map(x => { const t = { k: x[0], name: x[1], short: x[1], color: x[3] }; return `<span>${this.emblem(t)}<small>${x[2] ? (x[2] >= 10000 ? `${x[2] / 10000}만` : x[2].toLocaleString('ko-KR')) : '0'}</small></span>`; }).join('')}${this.TOP.map(x => `<span>${this.emblem({ k: x[0], name: x[1], short: x[1], color: x[3] })}<small>${x[2]}위</small></span>`).join('')}</div>`;
  },
  // 판타지 온라인 대련 화면 위쪽 한 줄
  box(board) {
    if (!this.on()) return '';
    const F = this.fz() ? Fantasy.F() : null, d = (F && F.duel) || { w: 0, l: 0 };
    return `<div class="card cl-acct rk-box"><span>🏆 대련 전적 <b>${d.w}승 ${d.l}패</b>${this.joined() ? ' · 랭킹 참여 중' : Cloud.member() ? '' : ' · 로그인하면 랭킹에 자동 등록'}</span><button class="btn-ghost sm" data-rk-open="${board}">랭킹 보기</button></div>`;
  },
  bind(el) { el.querySelectorAll('[data-rk-open]').forEach(b => b.onclick = () => this.open(b.dataset.rkOpen)); },
};
setInterval(() => Ranking.tick(), Ranking.EVERY);
setTimeout(() => Ranking.tick(), 30000);   // 켠 뒤 30초에 한 번 (예전에는 첫 업로드까지 5분 — 짧게 하고 끄면 갱신이 안 됐다)
document.addEventListener('visibilitychange', () => { if (document.hidden) Ranking.tick(true); });   // 다른 탭으로 가거나 창을 닫기 전에도
// 대련이 끝나면 바로 올린다
if (typeof Online !== 'undefined' && Online.record) { const rec = Online.record.bind(Online); Online.record = function (w) { rec(w); setTimeout(() => Ranking.tick(), 500); }; }
// 로그인하면 바로 한 번 올린다
if (typeof Cloud !== 'undefined' && Cloud.sub) { let was = null; Cloud.sub(() => { const m = Cloud.member(); if (m && was === false) setTimeout(() => Ranking.tick(), 1500); was = m; }); }

// 모드 안 랭킹 화면 (커리어 > 랭킹 · 판타지 > 랭킹): 창을 띄우지 않고 화면에 바로 순위표 (지금 모드 순위표만)
Ranking.page = function (el, def) {
  const head = typeof Career !== 'undefined' && Career.head ? Career.head('랭킹', (Ranking.fz() ? '주전 평균 OVR · 대련 순위를 비교해요. 이름을 누르면 그 구단의 주전을 볼 수 있어요.' : '다른 감독들과 순위를 비교해요.') + ' 디스코드 · 구글로 로그인하면 자동으로 참여합니다.') : '<h2>랭킹</h2>';
  if (!Ranking.on()) { el.innerHTML = `<div class="cr-page rk-page">${head}<div class="card"><p>랭킹 서버가 아직 연결되지 않았습니다</p></div></div>`; return; }
  const BS = Ranking.boards(); if (!BS.some(b => b[0] === def)) def = BS[0][0];
  el.innerHTML = `<div class="cr-page rk-page">${head}<div class="card rk-inline">${Ranking.rkHtml(BS, def)}</div></div>`;
  Ranking.rkBind(el.querySelector('.rk'), def);
};
Views['career-ranking'] = el => Ranking.page(el, 'career');
Views['fantasy-ranking'] = el => Ranking.page(el, 'fz_value');
