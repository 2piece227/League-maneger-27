// 랭킹 (Supabase · supabase/migrations/20261207000000_rankings.sql)
//   fz_value  판타지 구단 가치 — 가진 카드(재료 제외)의 판매가 합
//   fz_duel   판타지 온라인 대련 — 승 × 1000 + 승률(0~999)
//   career    커리어 감독 점수 — 우승(대회 무게) + 국제대회 출전 + 경기 승리
//   디스코드 · 구글로 로그인하면 자동 참여 (이름 = 계정 이름, 바꿀 수 있음). 5분마다 · 대련이 끝날 때 올린다. '빠지기'로 그만둘 수 있다
const Ranking = {
  BOARDS: [
    ['fz_value', '판타지 구단 가치', '가진 카드(재료 제외)의 판매가 합'],
    ['fz_duel', '판타지 대련', '온라인 대련 승수 (같으면 승률)'],
    ['career', '커리어 감독 점수', '우승 포인트 + 과제 포인트 (커리어 → 과제) + 국제대회 · 승리'],
  ],
  TROPHY: { worlds: 100, msi: 60, fs: 40, ewc: 40, league: 40, cup: 25, kespa: 15, other: 10 },
  KEY: 'lm27.rank', EVERY: 5 * 60 * 1000,
  _last: {}, _t: 0, _el: null,
  pref() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (e) { return {}; } },
  setPref(p) { try { localStorage.setItem(this.KEY, JSON.stringify(p)); } catch (e) {} },
  on() { return typeof Cloud !== 'undefined' && Cloud.on(); },
  joined() { return this.on() && typeof Cloud !== 'undefined' && Cloud.member() && !this.pref().off; },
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
      const intl = new Set((S.intl || []).map(e => e.year + ':' + e.base.replace('-playin', ''))).size;
      const R = typeof Chal !== 'undefined' ? Chal.eval() : null, cp = R ? R.total : 0;   // 과제 포인트 (js/challenges.js)
      const score = S.titles.reduce((s, t) => s + (this.TROPHY[t.kind] || 10), 0) * 10 + intl * 30 + S.won.length + cp;
      out.push({ board: 'career', team: '', score,   // 커리어는 감독 전체 기록 — 팀을 붙이지 않는다
        detail: { t: S.titles.length, i: intl, w: S.won.length, g: S.games.length, s: S.seasons || 0, cp, gr: R ? R.grade : '', tt: R && R.titles.length ? R.titles[R.titles.length - 1] : '' } });
    }
    return out;
  },
  // 이름: 직접 바꾼 이름이 있으면 그것, 없으면 로그인 계정 이름 (디스코드 표시 이름 · 구글 이름)
  name() { const p = this.pref(); return (p.name || (typeof Cloud !== 'undefined' && Cloud.name()) || '감독').slice(0, 16); },
  // ---------- 올리기: 로그인하면 자동 (빠지기를 누르기 전까지) ----------
  async submit(force) {
    if (!this.joined()) return 0;
    const rows = this.mine(); if (!rows.length) return 0;
    let n = 0;
    for (const r of rows) {
      const k = JSON.stringify(r);
      if (!force && this._last[r.board] === k) continue;
      const t = this.team(r.team);
      await Cloud.call('submit_score', { p_board: r.board, p_name: this.name(), p_team: r.team, p_score: r.score, p_detail: { ...r.detail, tn: t ? (t.short || t.name || '') : '' } });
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
    const name = (prompt('랭킹에 표시할 이름 (1~16자, 비우면 계정 이름)', this.pref().name || '') ?? null); if (name == null) return false;
    const v = name.trim().slice(0, 16), p = this.pref(); this.setPref({ ...p, name: v });
    try { await Cloud.call('rename_ranker', { p_name: v || Cloud.name() }); return true; } catch (e) { UI.toast('이름을 바꾸지 못했습니다: ' + e.message, 4000); return false; }
  },
  async leave() {
    if (!confirm('랭킹에서 내 기록을 모두 지울까요? (다시 참여하기 전까지 자동으로 올라가지 않습니다)')) return false;
    try { await Cloud.call('leave_ranking'); } catch (e) { UI.toast('지우지 못했습니다: ' + e.message, 4000); return false; }
    this.setPref({ ...this.pref(), off: true }); this._last = {}; UI.toast('랭킹에서 빠졌습니다'); return true;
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
    return [`${Number(r.score).toLocaleString('ko-KR')}점`, `${d.gr ? d.gr + ' · ' : ''}우승 ${d.t || 0} · 과제 ${(d.cp || 0).toLocaleString('ko-KR')}점 · ${d.w || 0}승`];
  },
  teamCell(id) {
    const t = this.team(id);
    if (!t) return `<span class="rk-team"></span>`;
    return `<span class="rk-team">${t.logo ? `<img src="${UI.esc(t.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${UI.esc(t.short || t.name || '')}</span>`;
  },
  // ---------- 화면 ----------
  ICON: { fz_value: '💎', fz_duel: '⚔️', career: '🏆' },
  open(board) {
    if (!this.on()) return UI.toast('랭킹 서버가 아직 연결되지 않았습니다');
    const def = board || (this.fz() ? 'fz_value' : App.state && App.state.manager ? 'career' : 'fz_value');
    UI.modal({ title: '랭킹', body: `<div class="rk"><div class="rk-acct"></div><div class="rk-tabs">${this.BOARDS.map(([k, n]) => `<button data-rk="${k}"${k === def ? ' class="on"' : ''}><i>${this.ICON[k]}</i><span>${n.replace(/^(판타지|커리어) /, '<small>$1 </small>')}</span></button>`).join('')}</div><div class="rk-body"></div></div>`, actions: [{ label: '닫기' }] });
    const el = [...document.querySelectorAll('.modal-back .rk')].pop(); if (!el) return;
    el.closest('.modal').classList.add('rk-modal');
    el.querySelectorAll('[data-rk]').forEach(b => b.onclick = () => { el.querySelectorAll('[data-rk]').forEach(x => x.classList.toggle('on', x === b)); this.draw(el, b.dataset.rk); });
    Cloud.sb().then(() => this.draw(el, def));
  },
  avatar(name, url) { return url ? `<img class="rk-av" src="${UI.esc(url)}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('i'),{className:'rk-av',textContent:'${UI.esc(String(name || '?').slice(0, 1))}'}))">` : `<i class="rk-av">${UI.esc(String(name || '?').slice(0, 1))}</i>`; },
  acctDraw(el) {
    const box = el.querySelector('.rk-acct'); if (!box) return;
    if (!Cloud.member()) {
      box.innerHTML = `<div class="rk-ac out"><div><b>로그인하면 내 기록이 자동으로 올라갑니다</b><small>디스코드 · 구글 계정 하나에 한 자리 · 이름은 계정 이름으로 (바꿀 수 있음)</small></div>${Cloud.loginBtns('rank')}</div>`;
      Cloud.bindLogin(box); return;
    }
    const m = (Cloud.user() || {}).user_metadata || {}, on = this.joined();
    box.innerHTML = `<div class="rk-ac">${this.avatar(this.name(), m.avatar_url)}<div><b>${UI.esc(this.name())}</b><small>${UI.esc(Cloud.via())} 계정 · ${on ? '<em class="on">랭킹 참여 중 · 자동으로 올라갑니다</em>' : '<em>랭킹에서 빠져 있음</em>'}</small></div>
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
      const pod = (r, i) => { if (!r) return '<div class="rk-pd empty"></div>'; const [a, b] = this.fmt(board, r); return `<div class="rk-pd p${i + 1}${r.user_id === uid ? ' me' : ''}"><span class="rk-medal">${i + 1}</span>${this.avatar(r.name)}<b>${UI.esc(r.name)}</b><small>${UI.esc(team(r))}</small><em>${a}</em><span class="rk-sub">${UI.esc(b)}</span></div>`; };
      const row = (r, i) => { const [a, b] = this.fmt(board, r); return `<li class="${r.user_id === uid ? 'me' : ''}"><b class="rk-n">${i + 1}</b><span class="rk-name">${UI.esc(r.name)}<small>${UI.esc(team(r))}</small></span><span class="rk-sc"><b>${a}</b><small>${UI.esc(b)}</small></span></li>`; };
      const mineCard = me ? `<div class="rk-me"><span>내 순위</span><b>${me.rank}<small>위</small></b><span>${this.fmt(board, me)[0]} · 참여 ${total.toLocaleString('ko-KR')}명 중</span></div>` : '';
      body.innerHTML = `<p class="rk-desc">${B[2]} · 참여 ${total.toLocaleString('ko-KR')}명</p>${note}${mineCard}`
        + (rows.length ? `<div class="rk-podium">${pod(rows[1], 1)}${pod(rows[0], 0)}${pod(rows[2], 2)}</div>${rows.length > 3 ? `<ol class="rk-list" start="4">${rows.slice(3).map((r, i) => row(r, i + 3)).join('')}</ol>` : ''}`
          : `<div class="rk-load">아직 기록이 없습니다. ${Cloud.member() ? '게임을 진행하면 첫 번째로 올라갑니다!' : '로그인하고 첫 번째로 올라가 보세요!'}</div>`);
    } catch (e) { if (el.dataset.board === board) body.innerHTML = `<p class="rk-desc">${B[2]}</p><div class="rk-load">랭킹을 불러오지 못했습니다: ${UI.esc(e.message)}</div>`; }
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
// 대련이 끝나면 바로 올린다
if (typeof Online !== 'undefined' && Online.record) { const rec = Online.record.bind(Online); Online.record = function (w) { rec(w); setTimeout(() => Ranking.tick(), 500); }; }
// 로그인하면 바로 한 번 올린다
if (typeof Cloud !== 'undefined' && Cloud.sub) { let was = null; Cloud.sub(() => { const m = Cloud.member(); if (m && was === false) setTimeout(() => Ranking.tick(), 1500); was = m; }); }
