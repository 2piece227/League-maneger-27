// 랭킹 (Supabase · supabase/migrations/20261207000000_rankings.sql)
//   fz_value  판타지 구단 가치 — 가진 카드(재료 제외)의 판매가 합
//   fz_duel   판타지 온라인 대련 — 승 × 1000 + 승률(0~999)
//   career    커리어 감독 점수 — 우승(대회 무게) + 국제대회 출전 + 경기 승리
//   참여는 선택: 처음 '내 기록 올리기'를 누르면 랭킹 이름을 정하고 익명 계정을 만든다. 그 뒤로는 5분마다 · 대련이 끝날 때 자동으로 올린다
const Ranking = {
  BOARDS: [
    ['fz_value', '판타지 구단 가치', '가진 카드(재료 제외)의 판매가 합'],
    ['fz_duel', '판타지 대련', '온라인 대련 승수 (같으면 승률)'],
    ['career', '커리어 감독 점수', '우승 · 국제대회 출전 · 경기 승리'],
  ],
  TROPHY: { worlds: 100, msi: 60, fs: 40, ewc: 40, league: 40, cup: 25, kespa: 15, other: 10 },
  KEY: 'lm27.rank', EVERY: 5 * 60 * 1000,
  _last: {}, _t: 0, _el: null,
  pref() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (e) { return {}; } },
  setPref(p) { try { localStorage.setItem(this.KEY, JSON.stringify(p)); } catch (e) {} },
  on() { return typeof Cloud !== 'undefined' && Cloud.on(); },
  joined() { return this.on() && !!this.pref().on; },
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
      const ovr = line.length ? Math.round(line.reduce((s, c) => s + Fantasy.cur(c), 0) / line.length) : 0;
      out.push({ board: 'fz_value', team: F.team, score: value, detail: { ovr, n: cards.length } });
      const d = F.duel || { w: 0, l: 0 };
      if (d.w + d.l > 0) out.push({ board: 'fz_duel', team: F.team, score: d.w * 1000 + Math.min(999, Math.round(d.w / (d.w + d.l) * 999)), detail: { w: d.w, l: d.l } });
    } else if (App.state.manager && typeof Career !== 'undefined') {
      let S; try { S = Career.stats(); } catch (e) { return out; }
      const cur = (S.ten || []).find(x => !x.to) || (S.ten || []).slice(-1)[0] || {};
      const intl = new Set((S.intl || []).map(e => e.year + ':' + e.base.replace('-playin', ''))).size;
      const score = S.titles.reduce((s, t) => s + (this.TROPHY[t.kind] || 10), 0) * 10 + intl * 30 + S.won.length;
      out.push({ board: 'career', team: cur.team || '', score, detail: { t: S.titles.length, i: intl, w: S.won.length, g: S.games.length, s: S.seasons || 0 } });
    }
    return out;
  },
  name() { const p = this.pref(); return p.name || (App.state && App.state.manager && App.state.manager.name) || ''; },
  // ---------- 올리기 ----------
  async submit(force) {
    if (!this.joined()) return 0;
    const rows = this.mine(), name = this.pref().name; if (!rows.length || !name) return 0;
    await Cloud.ensure();
    let n = 0;
    for (const r of rows) {
      const k = JSON.stringify(r);
      if (!force && this._last[r.board] === k) continue;
      await Cloud.call('submit_score', { p_board: r.board, p_name: name, p_team: r.team, p_score: r.score, p_detail: r.detail });
      this._last[r.board] = k; n++;
    }
    return n;
  },
  async join() {
    const p = this.pref(), cur = p.name || this.name();
    const name = (prompt('랭킹에 표시할 이름 (1~16자)', cur) || '').trim().slice(0, 16);
    if (!name) return false;
    try {
      this.setPref({ ...p, on: true, name });
      await Cloud.ensure();
      if (p.on && p.name !== name) await Cloud.call('rename_ranker', { p_name: name });
      const n = await this.submit(true);
      UI.toast(n ? '랭킹에 내 기록을 올렸습니다' : '랭킹에 참여했습니다. 게임을 진행하면 기록이 올라갑니다', 3000);
      return true;
    } catch (e) { this.setPref(p); UI.toast('랭킹 연결 실패: ' + e.message, 4500); return false; }
  },
  async leave() {
    if (!confirm('랭킹에서 내 기록을 모두 지울까요?')) return false;
    try { await Cloud.call('leave_ranking'); } catch (e) { UI.toast('지우지 못했습니다: ' + e.message, 4000); return false; }
    this.setPref({ ...this.pref(), on: false }); this._last = {}; UI.toast('랭킹에서 빠졌습니다'); return true;
  },
  tick() { if (!this.joined() || document.hidden) return; this.submit().catch(e => console.warn('[ranking]', e)); },
  // ---------- 읽기 ----------
  async top(board, limit = 50) {
    const sb = await Cloud.sb(); if (!sb) throw new Error('서버에 연결하지 못했습니다');
    const { data, error, count } = await sb.from('rankings').select('user_id,name,team,score,detail,updated_at', { count: 'exact' }).eq('board', board).order('score', { ascending: false }).order('updated_at').limit(limit);
    if (error) throw new Error(error.message);
    return { rows: data || [], total: count || 0 };
  },
  async myRank(board) {
    const sb = await Cloud.sb(), u = Cloud.user(); if (!sb || !u) return null;
    const { data } = await sb.from('rankings').select('name,team,score,detail,updated_at').eq('board', board).eq('user_id', u.id).maybeSingle();
    if (!data) return null;
    const { count } = await sb.from('rankings').select('user_id', { count: 'exact', head: true }).eq('board', board).gt('score', data.score);
    return { ...data, rank: (count || 0) + 1 };
  },
  fmt(board, r) {
    const d = r.detail || {};
    if (board === 'fz_value') return [`🪙 ${Number(r.score).toLocaleString('ko-KR')}`, `주전 OVR ${d.ovr || '-'} · 카드 ${d.n || 0}장`];
    if (board === 'fz_duel') { const g = (d.w || 0) + (d.l || 0); return [`${d.w || 0}승 ${d.l || 0}패`, `승률 ${g ? Math.round(d.w / g * 100) : 0}%`]; }
    return [`${Number(r.score).toLocaleString('ko-KR')}점`, `우승 ${d.t || 0} · 국제대회 ${d.i || 0} · ${d.w || 0}승 / ${d.g || 0}경기`];
  },
  teamCell(id) {
    const t = this.team(id);
    if (!t) return `<span class="rk-team"></span>`;
    return `<span class="rk-team">${t.logo ? `<img src="${UI.esc(t.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${UI.esc(t.short || t.name || '')}</span>`;
  },
  // ---------- 화면 ----------
  open(board) {
    if (!this.on()) return UI.toast('랭킹 서버가 아직 연결되지 않았습니다');
    const def = board || (this.fz() ? 'fz_value' : App.state && App.state.manager ? 'career' : 'fz_value');
    UI.modal({ title: '랭킹', body: `<div class="rk"><div class="rk-tabs">${this.BOARDS.map(([k, n]) => `<button data-rk="${k}"${k === def ? ' class="on"' : ''}>${n.replace(/^(판타지|커리어) /, '<small>$1 </small>')}</button>`).join('')}</div><div class="rk-body"></div><div class="rk-foot"></div></div>`, actions: [{ label: '닫기' }] });
    const el = [...document.querySelectorAll('.modal-back .rk')].pop(); if (!el) return;
    el.closest('.modal').classList.add('rk-modal');
    el.querySelectorAll('[data-rk]').forEach(b => b.onclick = () => { el.querySelectorAll('[data-rk]').forEach(x => x.classList.toggle('on', x === b)); this.draw(el, b.dataset.rk); });
    this.draw(el, def);
  },
  async draw(el, board) {
    const body = el.querySelector('.rk-body'), foot = el.querySelector('.rk-foot'), B = this.BOARDS.find(b => b[0] === board);
    el.dataset.board = board;
    body.innerHTML = `<p class="rk-desc">${B[2]}</p><div class="rk-load">불러오는 중…</div>`;
    this.footDraw(el, board);
    try {
      if (this.joined()) await this.submit().catch(() => {});
      const [{ rows, total }, me] = await Promise.all([this.top(board), this.myRank(board).catch(() => null)]);
      if (el.dataset.board !== board) return;
      const uid = (Cloud.user() || {}).id;
      const row = (r, i) => { const [a, b] = this.fmt(board, r); return `<li class="${r.user_id === uid ? 'me' : ''}${i < 3 ? ' top' + (i + 1) : ''}"><b class="rk-n">${i + 1}</b><span class="rk-name">${UI.esc(r.name)}</span>${this.teamCell(r.team)}<span class="rk-sc"><b>${a}</b><small>${UI.esc(b)}</small></span></li>`; };
      body.innerHTML = `<p class="rk-desc">${B[2]} · 참여 ${total.toLocaleString('ko-KR')}명</p>`
        + (rows.length ? `<ol class="rk-list">${rows.map(row).join('')}</ol>` : `<div class="rk-load">아직 기록이 없습니다. 첫 번째로 올려 보세요!</div>`)
        + (me && !rows.some(r => r.user_id === uid) ? `<ol class="rk-list rk-mine"><li class="me"><b class="rk-n">${me.rank}</b><span class="rk-name">${UI.esc(me.name)}</span>${this.teamCell(me.team)}<span class="rk-sc"><b>${this.fmt(board, me)[0]}</b><small>${UI.esc(this.fmt(board, me)[1])}</small></span></li></ol>` : '');
    } catch (e) { if (el.dataset.board === board) body.innerHTML = `<p class="rk-desc">${B[2]}</p><div class="rk-load">랭킹을 불러오지 못했습니다: ${UI.esc(e.message)}</div>`; }
  },
  footDraw(el, board) {
    const foot = el.querySelector('.rk-foot'), p = this.pref(), can = this.mine().some(r => r.board === board);
    const note = can ? '' : `<small>${board === 'career' ? '커리어 저장을 플레이하는 중에' : '판타지 저장을 플레이하는 중에'} 기록이 올라갑니다.</small>`;
    foot.innerHTML = this.joined()
      ? `<span>랭킹 이름 <b>${UI.esc(p.name)}</b> ${note}</span><span class="rk-btns"><button class="btn-ghost sm" data-rf="name">이름 바꾸기</button><button class="btn-ghost sm" data-rf="leave">빠지기</button></span>`
      : `<span>랭킹 참여는 선택입니다. 이름만 정하면 되고 가입은 필요 없습니다. ${note}</span><span class="rk-btns"><button class="btn-primary sm" data-rf="join">내 기록 올리기</button></span>`;
    foot.querySelectorAll('[data-rf]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      const ok = b.dataset.rf === 'leave' ? await this.leave() : await this.join();
      b.disabled = false; if (ok) this.draw(el, board);
    });
  },
  // 판타지 온라인 대련 화면 위쪽 한 줄
  box(board) {
    if (!this.on()) return '';
    const F = this.fz() ? Fantasy.F() : null, d = (F && F.duel) || { w: 0, l: 0 };
    return `<div class="card cl-acct rk-box"><span>🏆 대련 전적 <b>${d.w}승 ${d.l}패</b>${this.joined() ? ' · 랭킹 참여 중' : ''}</span><button class="btn-ghost sm" data-rk-open="${board}">랭킹 보기</button></div>`;
  },
  bind(el) { el.querySelectorAll('[data-rk-open]').forEach(b => b.onclick = () => this.open(b.dataset.rkOpen)); },
};
setInterval(() => Ranking.tick(), Ranking.EVERY);
// 대련이 끝나면 바로 올린다
if (typeof Online !== 'undefined' && Online.record) { const rec = Online.record.bind(Online); Online.record = function (w) { rec(w); setTimeout(() => Ranking.tick(), 500); }; }
