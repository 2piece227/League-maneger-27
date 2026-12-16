// 메타 화면 (0.5.0): 상태 바 · 티어 / 기록 / 패치 노트 탭 · 주목할 흐름
//   티어는 '우리 팀이 인식하는 메타'(분석력에 따라 실제보다 늦다), 기록은 실제 공식전 픽 · 밴 · 승률
const MetaView = {
  tab: 'tier', lg: null, scope: 'patch', role: 'ALL', sort: 'pb', sel: null,
  // 포지션별 등급: 그 포지션에서 쓰이는 챔피언을 우리 인식 메타 순으로 S 2 · A 4 · B 6 · C 나머지 (상위 16)
  roleTiers(t = Roster.team()) {
    const out = {};
    G.ROLES.forEach(r => {
      const L = Champions.list.filter(ch => (Draft.share(ch.id)[r] || 0) >= .15).map(ch => { let v = Meta2.seen(t, ch.id) * (.55 + .45 * Math.min(1, Draft.share(ch.id)[r] * 1.4)); const x = Meta2.sl(ch.id, r); if (x) v = Math.max(v, Meta2.seenKey(t, x) * 1.1); return { c: ch.id, v, hot: !!x && ['emerged', 'rising', 'dominant'].includes(x.stage), sec: !!x && x.stage === 'hidden' }; })
        .sort((a, b) => b.v - a.v).slice(0, 16);
      out[r] = L.map((x, i) => ({ ...x, t: i < 2 ? 'S' : i < 6 ? 'A' : i < 12 ? 'B' : 'C' }));
    });
    return out;
  },
  flat() { const m = {}; Object.entries(this.roleTiers()).forEach(([r, L]) => L.forEach(x => { m[x.c + '@' + r] = x.t; })); return m; },
  ic(c, t) { const ch = Champions.byId[c]; return ch ? `<img src="${ch.icon}" alt="" loading="lazy"${t ? ` title="${UI.esc(t)}"` : ''}>` : ''; },
  nm(c) { return (Champions.byId[c] || { name: c }).name; },
  pct(a, b) { return b ? Math.round(a / b * 1000) / 10 + '%' : '-'; },
  // ---------- 상태 바 ----------
  bar() {
    const S = Patch.st(), st = Patch.state(), last = S.list.at(-1), since = last ? Fmt.daysBetween(last.date, Clock.today()) : null, nx = S.next;
    const chip = (cls, t) => `<span class="mv-chip ${cls}">${t}</span>`;
    return `<div class="card mv-bar">
      <div class="mv-cur"><small>현재 패치</small><b>${UI.esc(Patch.cur())}</b>${last ? `<span>${Fmt.dayLabel(last.date)} 적용${last.big ? ' · 프리시즌' : ''}</span>` : '<span>시즌 기본 메타</span>'}</div>
      <div class="mv-chips">
        ${since != null && since < 12 ? chip('warm', `메타 정립 중 · ${since}일째`) : chip('', '메타 안정')}
        ${st.wLock ? chip('lock', `월즈 패치 — ${UI.esc(st.wLock.name)} 종료까지 고정`) : st.lock ? chip('lock', `${UI.esc(st.lock.short || st.lock.name)} 기간 패치 고정`) : ''}
        ${nx ? `<button class="mv-chip next" data-pv="1">다음 패치 ${UI.esc(nx.v)} · D-${Fmt.daysBetween(Clock.today(), nx.date)} · 예고 보기</button>` : st.next && !st.wLock ? chip('', `다음 패치 D-${st.days}${st.next.worlds ? ' (월즈 패치)' : ''}`) : st.wLock ? '' : chip('', '올해 패치 끝')}
        ${chip('iq', `분석력 ${Math.round(Meta2.iq(Roster.team()) * 100)}`)}
      </div></div>`;
  },
  // ---------- 티어 ----------
  tierTab() {
    const T = this.roleTiers(), snap = Meta2.st().snap || {}, R = { S: 0, A: 1, B: 2, C: 3 };
    return `<p class="mv-note">우리 팀(코칭스태프 · 분석관)이 보는 지금 메타입니다. 실제 강도보다 늦게 따라가며, 분석력이 높을수록 빨리 맞춥니다.</p><p class="mv-note"><small>▲▼: 지난 패치 직전과 비교</small></p>
      <div class="mv-tiers">${G.ROLES.map(r => `<div class="mv-role"><h4>${G.pos(r, true)} ${G.ROLE_KO[r]}</h4>${['S', 'A', 'B', 'C'].map(tr => { const L = T[r].filter(x => x.t === tr); return L.length ? `<div class="mv-trow"><i class="mt-tier t${tr}">${tr}</i><div class="mv-ics">${L.map(x => { const p = snap[x.c + '@' + r], d = p ? R[p] - R[tr] : 0; return `<span class="mv-ic${x.hot ? ' hot' : ''}${x.sec ? ' sec' : ''}" title="${UI.esc(this.nm(x.c))}${x.sec ? ' — 우리만 아는 숨은 카드' : x.hot ? ' — 떠오르는 픽' : ''}">${this.ic(x.c)}${d ? `<em class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}</em>` : ''}${x.hot ? '<em class="fire">🔥</em>' : ''}${x.sec ? '<em class="fire">🔒</em>' : ''}</span>`; }).join('')}</div></div>` : ''; }).join('')}</div>`).join('')}</div>`;
  },
  // ---------- 기록 ----------
  recTab() {
    const my = Roster.team(); this.lg ||= ['LCK', 'LPL', 'LEC', 'LCS'].includes(my && my.league) ? my.league : 'LCK';
    const { games, list } = Meta2.table(this.lg, this.scope), f = this.role === 'ALL' ? list : list.filter(x => x.role === this.role);
    const key = { pb: x => x.p + x.b, p: x => x.p, b: x => x.b, w: x => x.p >= 3 ? x.w / x.p : -1, n: x => x.p }[this.sort];
    const rows = f.sort((a, b) => key(b) - key(a)).slice(0, 40), btn = (k, v, l) => `<button class="${this[k] === v ? 'on' : ''}" data-${k}="${v}">${l}</button>`;
    const th = (k, l) => `<th class="num mv-sort${this.sort === k ? ' on' : ''}" data-sort="${k}">${l}</th>`;
    return `<div class="mv-filters">
        <div class="mv-seg">${['LCK', 'LPL', 'LEC', 'LCS', 'INTL', 'ALL'].map(l => btn('lg', l, l === 'INTL' ? '국제전' : l === 'ALL' ? '전체' : l)).join('')}</div>
        <div class="mv-seg">${btn('scope', 'patch', `이번 패치 ${UI.esc(Patch.cur())}`)}${btn('scope', 'season', '이번 시즌')}</div>
        <div class="mv-seg">${btn('role', 'ALL', '전체')}${G.ROLES.map(r => btn('role', r, G.ROLE_KO[r])).join('')}</div>
      </div>
      <p class="mv-note">공식전 ${games}세트 기록${games < 10 ? ' — 아직 표본이 적습니다' : ''}. 픽밴률 = (픽 + 밴) ÷ 세트 수.</p>
      ${rows.length ? `<div class="rs-table-wrap"><table class="rs-table mv-table"><thead><tr><th>챔피언</th><th>포지션</th>${th('pb', '픽밴률')}${th('p', '픽')}${th('b', '밴')}${th('w', '승률')}</tr></thead><tbody>
        ${rows.map(x => `<tr><td><div class="ms-c">${SoloQ.ic(x.c)}${UI.esc(this.nm(x.c))}${Meta2.sl(x.c, x.role) ? ' <small class="mv-hot">🔥</small>' : ''}</div></td><td>${x.role ? G.pos(x.role) : ''}</td><td class="num"><b>${this.pct(x.p + x.b, games)}</b></td><td class="num">${x.p} <small>${this.pct(x.p, games)}</small></td><td class="num">${x.b} <small>${this.pct(x.b, games)}</small></td><td class="num ${x.p >= 3 ? (x.w / x.p >= .55 ? 'mv-g' : x.w / x.p <= .45 ? 'mv-r' : '') : ''}">${x.p ? this.pct(x.w, x.p) : '-'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="ms-none">아직 이 조건의 공식전 기록이 없습니다.</p>'}`;
  },
  // ---------- 패치 노트 ----------
  notesTab() {
    const S = Patch.st(), L = [...(S.next ? [{ ...S.next, pre: true }] : []), ...S.list.slice().reverse()];
    if (!L.length) return '<p class="ms-none">아직 패치가 없습니다. 첫 패치는 프리시즌(스토브리그 4주 차)에 나옵니다.</p>';
    const cur = L.find(x => x.v === this.sel) || L[0];
    const tag = x => `${x.pre ? '<i class="mv-tag pre">예고</i>' : ''}${x.big ? '<i class="mv-tag big">프리시즌</i>' : ''}${x.worlds ? '<i class="mv-tag w">월즈</i>' : ''}`;
    const ch = x => `<div class="mv-chg ${x.d > 0 ? 'up' : 'dn'}">${SoloQ.ic(x.c)}<div><b>${UI.esc(this.nm(x.c))} <span>${x.d > 0 ? '상향' : '하향'}${x.big ? ' (대폭)' : ''}${x.sleeper ? ` · ${G.ROLE_KO[x.sleeper]}` : ''}</span></b>
        <ul>${(x.lines || (x.txt ? [{ txt: x.txt }] : [])).map(l => `<li>${UI.esc(l.txt)}</li>`).join('')}</ul><p>${UI.esc(Patch.noteOf(x))}</p></div></div>`;
    const dn = cur.changes.filter(x => x.d < 0), up = cur.changes.filter(x => x.d > 0);
    return `<div class="mv-notes">
      <div class="mv-plist">${L.map(x => `<button class="${x === cur ? 'on' : ''}" data-sel="${UI.esc(x.v)}"><b>${UI.esc(x.v)}</b>${tag(x)}<small>${Fmt.dayLabel(x.date)} · ${x.changes.length}건</small></button>`).join('')}</div>
      <div class="mv-pdet"><h3>패치 ${UI.esc(cur.v)} ${tag(cur)}</h3><p class="mv-note">${cur.pre ? `${Fmt.dayLabel(cur.date)} 적용 예정입니다. 내용은 바뀌지 않습니다.` : `${Fmt.dayLabel(cur.date)} 적용`}${cur.worlds ? ' · 월드 챔피언십이 이 패치로 치러집니다.' : ''}</p>
        ${dn.length ? `<h4 class="mv-h dn">하향 ${dn.length}</h4>${dn.map(ch).join('')}` : ''}${up.length ? `<h4 class="mv-h up">상향 ${up.length}</h4>${up.map(ch).join('')}` : ''}</div></div>`;
  },
  // ---------- 주목할 흐름 ----------
  side() {
    const t = Roster.team(), iq = Meta2.iq(t), ris = Meta2.rising();
    const hint = (() => {
      if (iq < .3) return '<p class="mv-note">분석력이 낮아 리포트가 없습니다. 통찰력 코치를 영입하거나 분석관 출신 감독이면 받아볼 수 있습니다.</p>';
      const hid = Meta2.live().find(x => x.stage === 'hidden' && !Meta2.knows(t, x)), wk = Math.floor(Fmt.daysBetween('2026-01-05', Clock.today()) / 7);
      if (!hid) return '<p class="mv-note">특이 동향 없음 — 지금 메타는 대부분 드러나 있습니다.</p>';
      // 약 70%만 정확: 나머지는 엉뚱한 조합을 짚는다
      let c = hid.c, r = hid.role;
      if (G.rand(App.state.seed + ':hint:' + wk, 'mh') > .7) { const L = Champions.list.filter(ch => (ch.positions || []).length > 1); const ch = L[Math.floor(G.rand(App.state.seed + ':hint2:' + wk, 'mh') * L.length)]; c = ch.id; r = ch.positions.find(p => (Draft.share(ch.id)[p] || 0) < .15) || ch.positions[1]; }
      return `<p class="mv-rep">"솔랭 상위권과 해외 스크림에서 <b>${G.ROLE_KO[r]} ${UI.esc(this.nm(c))}</b> 얘기가 조금씩 나옵니다. 확실하진 않지만 지켜볼 만합니다."</p>`;
    })();
    const last = Patch.st().list.at(-1), imp = [];
    if (t && last) t.players.filter(p => !p.sub).forEach(p => { const pool = Mastery.pool(p.id); last.changes.forEach(x => { const e = pool.find(q => q.c === x.c); if (e && e.m >= 12) imp.push({ p, x }); }); });
    return `<div class="card mv-side"><div class="card-head"><h3>주목할 흐름</h3></div>
      <h4>떠오르는 픽</h4>${ris.length ? ris.map(x => `<div class="mv-ris">${SoloQ.ic(x.c)}<b>${x.role ? G.ROLE_KO[x.role] + ' ' : ''}${UI.esc(this.nm(x.c))}</b><small>${x.hot ? '🔥 ' : ''}${UI.esc(x.why)}</small></div>`).join('') : '<p class="mv-note">아직 눈에 띄는 변화가 없습니다.</p>'}
      <h4>분석관 리포트</h4>${hint}
      <h4>우리 팀 영향 <small>${last ? '패치 ' + UI.esc(last.v) : ''}</small></h4>${imp.length ? imp.slice(0, 6).map(({ p, x }) => `<div class="mv-ris">${SoloQ.ic(x.c)}<b>${UI.esc(p.name)}</b><small class="${x.d > 0 ? 'mv-g' : 'mv-r'}">${UI.esc(this.nm(x.c))} ${x.d > 0 ? '▲ 상향' : '▼ 하향'}</small></div>`).join('') : '<p class="mv-note">주전의 주력 챔피언은 이번 패치에서 바뀌지 않았습니다.</p>'}
    </div>`;
  },
  async render(el) {
    await Match.ready(); await Champions.load(); await Stats.load();
    const tabs = [['tier', '티어'], ['rec', '기록'], ['notes', '패치 노트']];
    // 한 부분이 오류가 나도 화면 전체가 멈추지 않게 (예전: 이전 화면이 그대로 남았음)
    const safe = (f, what) => { try { return f(); } catch (e) { console.error('[meta] ' + what, e); return `<p class="ms-none">${what}을(를) 불러오지 못했습니다.</p>`; } };
    el.innerHTML = `<div class="cr-page mv-page">${safe(() => this.bar(), '상태 바')}
      <div class="mv-grid"><div class="card mv-main"><div class="mv-tabs">${tabs.map(([k, l]) => `<button class="${this.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="mv-body">${safe(() => this.tab === 'rec' ? this.recTab() : this.tab === 'notes' ? this.notesTab() : this.tierTab(), '내용')}</div></div>${safe(() => this.side(), '주목할 흐름')}</div></div>`;
    el.onclick = e => {
      const b = e.target.closest('[data-tab],[data-lg],[data-scope],[data-role],[data-sort],[data-sel],[data-pv]'); if (!b) return; const d = b.dataset;
      if (d.tab) this.tab = d.tab; if (d.lg) this.lg = d.lg; if (d.scope) this.scope = d.scope; if (d.role) this.role = d.role; if (d.sort) this.sort = d.sort; if (d.sel) this.sel = d.sel;
      if (d.pv) { this.tab = 'notes'; this.sel = Patch.st().next && Patch.st().next.v; }
      this.render(el);
    };
  },
};
Views['match-meta'] = el => MetaView.render(el);
// 지난 패치 대비 등급: 포지션별 등급을 저장
Meta2.snapshot = function () { try { this.st().snap = MetaView.flat(); } catch (e) { console.warn('[meta]', e); } };
