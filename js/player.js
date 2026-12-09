// 선수: 프로필 창 · 재계약/영입 문의 창 · 로스터 > 선수 비교 · 계약 현황 · 컨디션·폼
// 연봉·이적료는 목업 추정치. TODO: 기능 연결 — 실제 계약 데이터·협상 시스템
const Player = {
  all() { if (!App.db) return []; return [...App.db.teams, ...(App.db.free ? [App.db.free] : [])].flatMap(t => [...t.players, ...(t.cl || []), ...(t.academy || []), ...(t.staff || [])].map(p => ({ p, t }))); },
  MILITARY: { exempt: ['병역 혜택', 'ok'], served: ['군필', 'ok'], none: ['미필', 'soon'] },
  MIL_WHY: { ag2022: '2022 아시안게임', ag2026: '2026 아시안게임', special: '특수 사유', abroad: '해외 리그 5년 이상' },
  military(p) { const m = this.MILITARY[p.military], D = typeof Life !== 'undefined' ? Life.deadline(p) : null; return m ? `<span class="ct-st ${m[1]}">${p.military === 'exempt' && this.MIL_WHY[p.militaryWhy] ? `면제 · ${this.MIL_WHY[p.militaryWhy]}` : D ? `미필 · ${D} 시즌 뒤 입대${(Life.st().mil[p.id] || {}).ext ? ' (연기)' : ''}` : m[0]}</span>` : ''; },
  // id → {p,t} 지도: 매번 전체 선수를 펼쳐 찾던 것(하루 진행 때 수천 번)을 지도로. 이적·승격으로 바뀌었으면 그 자리에서 다시 만듦
  _fm: null, _fdb: null,
  _hit(x) { const t = x.t; return t && (t.players.includes(x.p) || (t.cl || []).includes(x.p) || (t.academy || []).includes(x.p) || (t.staff || []).includes(x.p)); },
  find(id) {
    if (this._fdb !== App.db) { this._fm = null; this._fdb = App.db; }
    let x = this._fm && this._fm.get(id);
    if (x && this._hit(x) && (App.db.teams.includes(x.t) || x.t === App.db.free)) return x;
    if (x === undefined && this._fm && this._fmAt === this._ver()) return null;
    this._fm = new Map(this.all().map(e => [e.p.id, e])); this._fmAt = this._ver();
    return this._fm.get(id) || null;
  },
  _ver() { return App.db ? App.db.teams.reduce((s, t) => s + t.players.length + (t.cl || []).length * 7 + (t.academy || []).length * 13 + (t.staff || []).length * 17, 0) + (App.db.free ? App.db.free.players.length * 31 : 0) + '|' + Clock.today() : ''; },
  team() { return Roster.team(); },
  today() { return Clock.today(); },
  isMine(t) { return t && t.id === App.state.teamId; },
  shortlist() { return (App.state.shortlist ||= []); },

  // 연봉·시장가치(억 원)는 js/contract.js
  salary(p, t) { return Contract.of(p, t).salary; },
  value(p, t) { return Contract.value(p, t); },
  money(v) { return v >= 100 ? `${Math.round(v)}억` : `${(+v.toFixed(1)).toString()}억`; },
  days(p) { return p.contractEnd ? Fmt.daysBetween(this.today(), p.contractEnd) : null; },
  contractState(p) {
    if (p.free) return ['무소속', 'fa'];
    const d = this.days(p);
    if (d == null) return ['정보 없음', 'na'];
    if (d < 0) return ['계약 만료 (FA)', 'fa'];
    if (d <= 60) return [`D-${d} · 만료 임박`, 'soon'];
    if (d <= 365) return ['1년 이내 만료', 'mid'];
    return ['장기 계약', 'ok'];
  },
  roleLabel(p) { return p.role === 'COACH' ? '코칭스태프' : G.ROLE_KO[p.role] || p.role; },

  // ---------- 프로필 창 ----------
  async open(id) {
    if (/^fz-/.test(id || '') && typeof Fantasy !== 'undefined' && App.state.fantasy) { const c = Fantasy.card(id.slice(3)); if (c) { await Packs.load(); return Fantasy.show(c); } }   // 판타지 카드 선수 → 카드 프로필
    await Promise.all([Portal.ready, Mastery.load(), Traits.load()]);
    const hit = this.find(id);
    if (!hit) return;
    const { p, t } = hit;
    if (p.pa == null && p.attributes && p.role !== 'COACH') Squad.rate(p);   // FA · 무소속 선수도 잠재력 (팀 선수만 계산해서 FA는 평가 칸이 비었다)
    const st = p.role !== 'COACH' ? Roster.status(p) : null;
    const pool = Mastery.pool(p.id);
    const sq = (SoloQ.cache || SoloQ.build()).ladder.find(a => a.player && a.player.id === p.id);
    const [cs, cc] = this.contractState(p);
    const listed = this.shortlist().includes(p.id);
    document.querySelectorAll('.pp-back').forEach(x => x.remove());
    const back = document.createElement('div');
    back.className = 'pp-back';
    back.innerHTML = `
      <div class="pp" role="dialog" aria-modal="true">
        <button class="pp-x" aria-label="닫기">×</button>
        <div class="pp-head" style="--c:${t.color || '#555'}">
          <div class="pp-photo-wrap">${G.face(p, 'pp-photo')}<button class="pp-photo-edit" title="사진 바꾸기 (이미지 주소 · 파일)">사진 바꾸기</button></div>
          <div class="pp-id">
            <div class="pp-team">${G.team(p.level === 'cl' && t.clTeam ? { ...t.clTeam, color: t.color } : t, 'xs')}<span>${UI.esc(p.level === 'cl' && t.clTeam ? t.clTeam.name : p.level === 'academy' ? t.name + ' 아카데미' : t.name)}</span>${p.sub ? '<i class="sub-tag">후보</i>' : ''}</div>
            <h2>${G.ovr(p, 'xl')}${UI.esc(p.name)}</h2>
            <div class="pp-sub">${p.made ? '<span class="pp-made" title="실제 2군 데이터가 없어 게임이 만든 선수입니다">가상 선수</span> ' : ''}${UI.esc(p.nativeName || p.realName || '')}${p.realName && p.nativeName ? ` · ${UI.esc(p.realName)}` : ''}</div>
            <div class="pp-tags">${p.role !== 'COACH' ? G.pos(p.role, true) : '<span class="ch-tag">코칭스태프</span>'}<span class="nat">${G.flag(p.nation)} ${G.nationName(p.nation)}</span>${p.age ? `<span>${p.age}세</span>` : ''}</div>
          </div>
          <div class="pp-val"><span>시장 가치</span><b>${this.money(this.value(p, t))}</b></div>
        </div>
        <div class="pp-body">
          <div class="pp-col">
            <h4>계약</h4>
            <dl class="cr-dl">
              <dt>소속</dt><dd>${UI.esc(t.name)}${t.league ? ` (${t.league})` : ''}</dd>
              <dt>계약 만료</dt><dd>${Contract.label(Contract.of(p, t))} <span class="ct-st ${cc}">${cs}</span></dd>
              <dt>연봉</dt><dd>${this.money(this.salary(p, t))} 원</dd>
              ${!p.free && p.role !== 'COACH' ? `<dt>계약 종류</dt><dd>${UI.esc(Contract.clauseText(Contract.of(p, t)))}</dd>` : ''}
              ${!p.free && p.role !== 'COACH' && Persona.stance(p, t) && this.days(p) != null && this.days(p) <= 365 ? `<dt>재계약 입장</dt><dd>${UI.esc(Persona.stanceText(Persona.stance(p, t)))}</dd>` : ''}
              ${p.role !== 'COACH' ? `<dt>평판</dt><dd>${Fame.label(p)}${Fame.icon(p) ? ' <span class="ch-tag">종목 간판</span>' : ''}</dd>` : ''}
              <dt>생년월일</dt><dd>${p.birthdate ? p.birthdate.replace(/-/g, '.') : '-'}</dd>
              ${p.military ? `<dt>병역</dt><dd>${this.military(p)}</dd>` : ''}
            </dl>
            ${st ? `<h4>상태</h4>
              ${Career.meter('컨디션', st.condition)}
              <div class="pp-morale"><span>사기</span><b class="morale ${Roster.MORALE[st.morale][1]}">${Roster.MORALE[st.morale][0]}</b></div>
              ${this.isMine(t) && typeof Rel !== 'undefined' ? `<div class="pp-morale"><span>감독과의 관계</span><b>${Rel.word(p.id)}</b></div>` : ''}
              <div class="pp-morale"><span>최근 폼</span><span class="form-pts">${st.form.map(v => `<i class="${Roster.formCls(v)}">${v}</i>`).join('')}</span></div>` : ''}
            ${p.role !== 'COACH' && p.pa != null ? `<h4>평가 <small>${this.isMine(t) ? '코치진 평가' : '스카우트 추정'}</small></h4>
              <div class="pp-morale"><span>현재 기량</span><b>${UI.stars(Attributes.stars(p.ca))} <small>OVR ${p.ovr}</small></b></div>
              <div class="pp-morale"><span>잠재력</span><b>${UI.stars(Attributes.stars(p.pa))} <small>최고 OVR ${Squad.potRange(p, !this.isMine(t))} 예상</small></b></div>` : ''}
            ${p.role !== 'COACH' && typeof Persona !== 'undefined' ? `<h4>계약 성향 <small>${this.isMine(t) ? '코치진 평가' : '스카우트 보고'}</small></h4><p class="pp-line">${Persona.of(p).label ? `<b>${Persona.of(p).label}</b> — ` : ''}${UI.esc(Persona.line(p))}</p>` : ''}
            ${sq ? `<h4>솔랭</h4><p class="pp-line">${SoloQ.SERVER[t.league]} 서버 <b>${sq.rank}위</b> · ${sq.lpNow.toLocaleString()} LP · 승률 ${SoloQ.wr(sq)}%</p>` : ''}
          </div>
          <div class="pp-col">
            ${typeof Awards !== 'undefined' ? Awards.html(p) : ''}
            ${p.role !== 'COACH' ? `<h4>특성</h4>${Traits.rows(p.id)}` : ''}
            ${p.role !== 'COACH' ? `<h4>챔피언 폭 <small>최근 3시즌 프로 경기</small></h4>
              ${pool.length ? `<div class="ms-sigs pp-pool">${pool.slice(0, 8).map(e => Mastery.chip(e, true)).join('')}</div>` : '<p class="ms-none">프로 경기 기록이 없습니다.</p>'}
              <a class="pp-link" href="#roster-mastery">숙련도 자세히 →</a>` : `<h4>코칭 정보</h4>${Coach.statsHtml(p, t, true)}`}
          </div>
        </div>
        ${p.attributes && p.role !== 'COACH' ? `<div class="pp-attrs"><h4>능력치 <small>OVR ${p.ovr} · 기술 40% 운영 30% 멘탈 10% 특화 20%</small></h4>${Attributes.table(p.attributes, p.role)}</div>` : ''}
        <div class="pp-foot">
          ${this.isMine(t) && p.role !== 'COACH' ? `<span class="pp-mv" data-pid="${p.id}">${Squad.buttons(p)}</span>` : ''}
          ${this.isMine(t) && p.role !== 'COACH' ? '<button class="btn-ghost pp-meet">면담</button><button class="btn-ghost pp-mutual" title="양쪽이 모두 동의해야 해지됩니다">상호 해지</button>' : ''}
          <button class="btn-ghost pp-list">${listed ? '관심 목록에서 빼기' : '관심 목록에 추가'}</button>
          ${typeof Fantasy !== 'undefined' && Fantasy.on() ? '' : !this.isMine(t) && p.gen && p.level === 'academy' ? '<button class="btn-primary pp-poach">유망주 영입 제안</button>' : this.isMine(t) ? '<button class="btn-primary pp-talk">재계약 협상</button>' : (p.free || this.days(p) < 0 ? '<button class="btn-primary pp-ask">계약 협상</button>' : `${p.role === 'COACH' ? '' : '<button class="btn-ghost pp-trade">트레이드 제안</button>'}${(c => c.buyout ? `<button class="btn-primary pp-ask">바이아웃 영입 (${this.money(c.buyout)})</button>` : '<button class="btn-ghost pp-ask" title="바이아웃 조항이 없는 선수입니다">영입 문의</button>')(Contract.of(p, t))}`)}
        </div>
      </div>`;
    document.body.appendChild(back);
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', e => { if (e.target === back || e.target.closest('.pp-x') || e.target.closest('.pp-link')) close(); });
    Squad.bind(back, () => { close(); Router.go(Router.current()); });
    $('.pp-list', back).onclick = () => { this.toggleShortlist(p.id); close(); this.open(id); };
    { const mu = $('.pp-mutual', back); if (mu) mu.onclick = () => { close(); Mutual.ask(p); }; }
    const talk = $('.pp-talk', back), ask = $('.pp-ask', back);
    // 협상 창을 열면 프로필은 닫는다 (사인 뒤 예전 정보가 뒤에 남지 않게)
    if (talk) talk.onclick = () => { close(); this.contractModal(p.id); };
    if (ask) ask.onclick = () => { close(); this.inquiryModal(p.id); };
    const trd = $('.pp-trade', back); if (trd) trd.onclick = () => { close(); Trade.propose(p.id); };
    const mt = $('.pp-meet', back); if (mt) mt.onclick = () => { close(); Meet.open(p.id); };
    const pc = $('.pp-poach', back); if (pc) pc.onclick = () => { close(); Squad.poach(p.id); };
    const pe = $('.pp-photo-edit', back); if (pe && typeof Faces !== 'undefined') pe.onclick = e => { e.stopPropagation(); Faces.pick(`${p.name} 사진`, (Faces.st()[p.id]) || '', url => { Faces.set(p.id, url); close(); this.open(p.id); }); };
  },

  toggleShortlist(id) {
    const L = this.shortlist(), i = L.indexOf(id);
    if (i >= 0) L.splice(i, 1); else L.push(id);
    UI.toast(i >= 0 ? '관심 목록에서 뺐습니다' : '관심 목록에 추가했습니다');
  },

  // 재계약 협상 → js/negotiate.js (1군급은 에이전트 채팅, 2군·아카데미는 계약서)
  contractModal(id) { Neg.open(id, 'renew'); },
  // 영입 문의: FA는 바로 협상, 계약 중이면 바이아웃이 있을 때만 (선수와 합의 → 바이아웃 지급, js/transfer.js)
  inquiryModal(id) { Transfer.open(id); },

  // ---------- 로스터 > 선수 비교 ----------
  cmp: [null, null], cmpLv: [0, 0],
  // 강화 단계(+0~+10)를 반영한 능력치 · OVR (판타지 강화와 같은 식: 모든 능력치를 같은 비율로 — js/fantasy.js attrOf)
  cmpUP: [0, 1, 2, 4, 6, 8, 11, 14, 17, 21, 25],
  cmpAttr(p, lv) {
    const a = JSON.parse(JSON.stringify(p.attributes || {})); if (!lv || p.role === 'COACH') return a;
    const b = Attributes.ovrFree(a, p.role), k = (b + this.cmpUP[lv]) / (b || 1);
    ['physical', 'macro', 'mental', 'role'].forEach(g => Object.keys(a[g] || {}).forEach(q => { a[g][q] = a[g][q] * k; }));
    return a;
  },
  // 선수 비교: 그 선수의 이번 시즌 카드 (판타지 LIVE 카드 · 강화 단계 반영). 카드 풀에 없으면 선수 정보로 그린다
  cmpCard(p, t, lv) {
    if (typeof Packs === 'undefined' || !Packs.card) return '';
    let x = null; try { x = (Packs.pool().live || []).find(y => y.id === p.id); } catch (e) {}
    x = x ? { ...x } : { id: p.id, name: p.name, role: p.role, nation: p.nation, photo: p.photo, team: t, league: t && t.league };
    x.ovr = (x.ovr || p.ovr || 0) + this.cmpUP[lv || 0]; x.lv = lv || 0;
    try { return `<div class="cmp-pc">${Packs.card(x)}</div>`; } catch (e) { return ''; }
  },
  cmpOvr(p, lv) { return (p.ovr || 0) + this.cmpUP[lv || 0]; },
  // 능력치 비교표: 가운데 이름, 양쪽 값, 높은 쪽에 ▲차이 (막대로 크기도)
  cmpTable(A, B, la, lb) {
    if (!A || !B) return '';
    const f = v => (Math.round(v * 10) / 10).toFixed(1);
    const row = (name, a, b, cls = '', fmt = f) => {
      const d = Math.round((a - b) * 10) / 10, w = v => Math.max(4, Math.min(100, v / (cls ? 120 : 20) * 100));
      const up = x => `<em class="cmp-up">▲ ${cls ? Math.abs(Math.round(d)) : f(Math.abs(d))}</em>`;
      return `<div class="cmp-tr ${cls}"><span class="cmp-dl">${d > 0 ? up() : ''}</span><b class="${d > 0 ? 'win' : d < 0 ? 'lose' : ''}">${fmt(a)}</b><i class="cmp-bar l"><u style="width:${w(a)}%"></u></i>`
        + `<span class="cmp-n">${name}</span><i class="cmp-bar r"><u style="width:${w(b)}%"></u></i><b class="${d < 0 ? 'win' : d > 0 ? 'lose' : ''}">${fmt(b)}</b><span class="cmp-dr">${d < 0 ? up() : ''}</span></div>`;
    };
    const pa = A.p, pb = B.p, aa = this.cmpAttr(pa, la), ab = this.cmpAttr(pb, lb);
    let h = row('OVR', this.cmpOvr(pa, la), this.cmpOvr(pb, lb), 'ovr', v => String(v));
    Object.entries(Attributes.groups).forEach(([g, G0]) => {
      h += `<div class="cmp-gh">${G0.label}</div>`;
      Object.entries(G0.keys).forEach(([k, n]) => { h += row(n, (aa[g] || {})[k] || 0, (ab[g] || {})[k] || 0); });
    });
    const ra = Attributes.role[pa.role] || {}, rb = Attributes.role[pb.role] || {};
    h += `<div class="cmp-gh">특화${pa.role !== pb.role ? ' <small>(포지션이 달라 항목이 다릅니다)</small>' : ''}</div>`;
    if (pa.role === pb.role) Object.entries(ra).forEach(([k, n]) => { h += row(n, (aa.role || {})[k] || 0, (ab.role || {})[k] || 0); });
    else { const ka = Object.entries(ra), kb = Object.entries(rb); for (let i = 0; i < Math.max(ka.length, kb.length); i++) { const x = ka[i], y = kb[i]; h += `<div class="cmp-tr"><span class="cmp-dl"></span><b>${x ? f((aa.role || {})[x[0]] || 0) : '-'}</b><i class="cmp-bar l"><u style="width:${x ? Math.min(100, ((aa.role || {})[x[0]] || 0) * 5) : 0}%"></u></i><span class="cmp-n">${x ? x[1] : ''} · ${y ? y[1] : ''}</span><i class="cmp-bar r"><u style="width:${y ? Math.min(100, ((ab.role || {})[y[0]] || 0) * 5) : 0}%"></u></i><b>${y ? f((ab.role || {})[y[0]] || 0) : '-'}</b><span class="cmp-dr"></span></div>`; } }
    return `<div class="cmp-table"><h3>능력치 비교 <small>강화 단계 반영 · 높은 쪽에 ▲ 차이</small></h3>${h}</div>`;
  },
  async compare(el) {
    await Promise.all([Portal.ready, Mastery.load(), Traits.load()]);
    // 처음에는 아무도 고르지 않은 상태 (예전에는 우리 팀 1 · 2번이 미리 골라져 있었다)
    const all = App.db.teams.flatMap(t => t.players.map(p => ({ p, t })));
    const label = x => `${x.p.name} · ${x.t.short} ${G.ROLE_KO[x.p.role] || x.p.role}`;
    const dl = `<datalist id="cmp-names">${all.map(x => `<option value="${UI.esc(label(x))}"></option>`).join('')}</datalist>`;
    // 선수 고르기: 팀별 목록(드롭다운) + 아직 안 골랐으면 이름 검색창도
    const opts = sel => `<option value=""${sel ? '' : ' selected'}>선수 선택 (목록)</option>` + App.db.teams.map(t => `<optgroup label="${UI.esc(t.name)}">${t.players.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${UI.esc(p.name)} (${G.ROLE_KO[p.role] || p.role})</option>`).join('')}</optgroup>`).join('');
    const picker = (id, i) => `<div class="cmp-pick">
        <select class="ch-sort cmp-sel" data-i="${i}">${opts(id)}</select>
        ${id ? `<select class="ch-sort cmp-lv" data-i="${i}" title="강화 단계">${this.cmpUP.map((_, n) => `<option value="${n}"${n === (this.cmpLv[i] || 0) ? ' selected' : ''}>+${n}</option>`).join('')}</select><button class="btn-ghost sm cmp-x" data-i="${i}" title="선택 지우기">✕</button>` : ''}
      </div>${id ? '' : `<input class="cmp-q" data-i="${i}" list="cmp-names" placeholder="또는 선수 이름 검색" autocomplete="off" spellcheck="false">`}`;
    const card = (id, i) => {
      const hit = this.find(id);
      if (!hit) return `<div class="cmp-card empty">${picker(null, i)}<p class="cmp-empty">비교할 선수를 목록에서 고르거나 이름으로 검색하세요.</p></div>`;
      const { p, t } = hit, lv = this.cmpLv[i] || 0;
      const st = Roster.status(p);
      const pool = Mastery.pool(p.id);
      const sq = (SoloQ.cache || SoloQ.build()).ladder.find(a => a.player && a.player.id === p.id);
      return `
        <div class="cmp-card">
          ${picker(id, i)}
          <div class="cmp-head">${G.face(p, 'pl-ph')}<div><span class="ovr-b">${G.ovr({ ...p, ovr: this.cmpOvr(p, lv) })}${lv ? `<small class="cmp-lvb">+${lv}강</small>` : ''}</span><b>${UI.esc(p.name)}</b><span>${G.team(t, 'xs')} ${UI.esc(t.short)} · ${G.pos(p.role, true)}</span></div></div>
          <div class="cmp-info"><dl class="cr-dl">
            <dt>나이</dt><dd>${p.age || '-'}세</dd>
            ${typeof Growth !== 'undefined' && Growth.spark(p.id) ? `<dt>OVR 추이</dt><dd>${Growth.spark(p.id)}</dd>` : ''}
            <dt>국적</dt><dd>${G.flag(p.nation)} ${G.nationName(p.nation)}</dd>
            ${p.military ? `<dt>병역</dt><dd>${this.military(p)}</dd>` : ''}
            <dt>계약 만료</dt><dd>${p.contractEnd ? p.contractEnd.replace(/-/g, '.') : '-'}</dd>
            <dt>연봉</dt><dd>${this.money(this.salary(p, t))}</dd>
            <dt>평판</dt><dd>${Fame.label(p)}</dd>
            <dt>시장 가치</dt><dd>${this.money(this.value(p, t))}</dd>
            <dt>솔랭</dt><dd>${sq ? `${sq.rank}위 · ${SoloQ.wr(sq)}%` : '100위 밖'}</dd>
          </dl>${this.cmpCard(p, t, lv)}</div>
          ${Career.meter('컨디션', st.condition)}
          <h4>특성</h4>${Traits.chips(p.id, '<span class="ms-none">없음</span>')}
          <h4>시그니처·주력 챔피언</h4>
          <div class="ms-chips">${pool.slice(0, 6).map(e => Mastery.chip(e)).join('') || '<span class="ms-none">기록 없음</span>'}</div>
          <div class="cmp-stats">
            <div><span>챔피언 폭 (9+)</span><b>${pool.filter(e => e.m >= 9).length}</b></div>
            <div><span>시그니처</span><b>${pool.filter(e => e.sig).length}</b></div>
            <div><span>3시즌 판수</span><b>${pool.reduce((s, e) => s + e.g, 0)}</b></div>
          </div>
        </div>`;
    };
    el.innerHTML = `
      <div class="cr-page">
        ${dl}
        <div class="card cmp-one">
          <div class="cmp-title"><h2>선수 비교</h2><span>리그 전체 선수 중 두 명을 골라 비교합니다. 강화 단계를 바꾸면 능력치 비교표에 바로 반영됩니다.</span></div>
          <div class="cmp-grid">${card(this.cmp[0], 0)}<div class="cmp-vs">VS</div>${card(this.cmp[1], 1)}</div>
          ${this.cmpTable(this.find(this.cmp[0]), this.find(this.cmp[1]), this.cmpLv[0], this.cmpLv[1])}
        </div>
      </div>`;
    $$('.cmp-sel', el).forEach(s => s.onchange = () => { this.cmp[+s.dataset.i] = s.value || null; this.compare(el); });
    $$('.cmp-x', el).forEach(b => b.onclick = () => { this.cmp[+b.dataset.i] = null; this.cmpLv[+b.dataset.i] = 0; this.compare(el); });
    // 이름 검색: 목록에서 고르거나 이름만 쳐도 (정확히 같은 이름 → 앞부분이 같은 이름 → 포함) 찾는다
    const pick = (i, v) => {
      const q = String(v || '').trim().toLowerCase(); if (!q) return;
      const n = x => x.p.name.toLowerCase();
      const hit = all.find(x => label(x).toLowerCase() === q) || all.find(x => n(x) === q) || all.find(x => n(x).startsWith(q)) || all.find(x => n(x).includes(q) || (x.p.realName || '').toLowerCase().includes(q));
      if (!hit) return UI.toast('그 이름의 선수를 찾지 못했습니다');
      this.cmp[i] = hit.p.id; this.compare(el);
    };
    $$('.cmp-q', el).forEach(s => { s.onchange = () => pick(+s.dataset.i, s.value); s.onkeydown = e => { if (e.key === 'Enter') pick(+s.dataset.i, s.value); }; s.onfocus = () => s.select(); });
    $$('.cmp-lv', el).forEach(s => s.onchange = () => { this.cmpLv[+s.dataset.i] = +s.value; this.compare(el); });
  },

  // ---------- 로스터 > 계약 현황 ----------
  //   선수 카드: 계약 종류(핵심 플랜 / 로테이션) · 바이아웃 · 만료 · 연봉 · 재계약 입장과 사유. 위험한 것부터 (주전인데 바이아웃 있음 → 만료 임박)
  async contracts(el) {
    await Promise.all([Portal.ready, Mastery.load(), Traits.load()]);
    const t = this.team(), ps = [...t.players, ...(t.cl || [])], staff = t.staff || [];
    const total = t.players.reduce((s, p) => s + this.salary(p, t), 0);
    const info = p => { const c = Contract.of(p, t), d = this.days(p), st = Persona.stance(p, t), risk = Contract.starter(p) && c.buyout ? 2 : c.buyout && (p.ovr || 0) >= 75 ? 1 : 0; return { p, c, d, st, risk }; };
    const L = ps.map(info).sort((a, b) => b.risk - a.risk || (a.d ?? 9999) - (b.d ?? 9999));
    const soon = L.filter(x => x.d != null && x.d <= 60).length, exposed = L.filter(x => x.risk === 2).length;
    const card = x => { const { p, c, d, st, risk } = x, pct = d == null ? 0 : Math.max(2, Math.min(100, d / 1095 * 100)), lvl = p.level === 'cl' ? '2군' : p.sub ? '1군 후보' : '1군 주전';
      return `<div class="ct2 ${risk === 2 ? 'risk' : ''}" data-id="${p.id}">
        <div class="ct2-h">${G.face(p, 'pl-ph')}<div class="ct2-n">${G.ovr(p)}<b>${UI.esc(p.name)}</b><small>${G.pos(p.role)} ${lvl}${p.age ? ` · ${p.age}세` : ''}</small></div><span class="ct2-type ${c.core ? 'core' : 'rot'}">${c.core ? '핵심 플랜' : '로테이션'}</span></div>
        <div class="ct2-row"><span>바이아웃</span><b class="${c.buyout ? (risk === 2 ? 'warn' : '') : 'ok'}">${c.core ? '없음 (핵심 플랜)' : c.buyout ? this.money(c.buyout) : '없음'}</b></div>
        <div class="ct2-row"><span>연봉</span><b>${this.money(this.salary(p, t))}</b><span>만료</span><b>${c.end ? c.end.replace(/-/g, '.') : '-'}${c.option ? ` <small>+1 ${Contract.OPT[c.option]}</small>` : ''}</b></div>
        ${(c.bonus || []).length ? `<div class="ct2-row"><span>성과 보너스</span><b>${c.bonus.map(k => typeof Bonus !== 'undefined' ? `${Contract.BONUS[k]} ${this.money(Bonus.amount(c.salary, k))}` : Contract.BONUS[k]).join(' · ')}</b></div>` : ''}
        <div class="ct-bar"><i class="${d != null && d <= 60 ? 'warn' : ''}" style="width:${pct}%"></i></div>
        ${st ? `<div class="ct2-st"><i class="${st.cls}">${UI.esc(st.label)}</i><span>${UI.esc(st.why.join(' · ') || (st.k === 'early' ? '만족' : ''))}</span></div>${st.cond ? `<p class="ct2-cond">${UI.esc(Persona.stanceText(st).split(' — ')[1] || '')}</p>` : ''}` : ''}
        ${risk === 2 ? '<p class="ct2-warn">주전인데 바이아웃 조항이 있습니다. 다른 구단이 바이아웃을 내면 막을 수 없습니다.</p>' : ''}
        <div class="ct2-act"><button class="btn-primary btn-sm" data-neg="${p.id}">${risk === 2 ? '재계약 (바이아웃 없애기)' : d != null && d < 0 ? '재계약 제안' : '재계약 협상'}</button><button class="btn-ghost btn-sm" data-prof="${p.id}">프로필</button></div>
      </div>`; };
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>계약 현황 <small>${UI.esc(t.name)}</small></h2><span>계약 중인 선수는 바이아웃 조항이 있을 때만 다른 구단이 데려갈 수 있습니다. 핵심 플랜 계약은 바이아웃이 없고, 로테이션 계약의 바이아웃은 재계약 전까지 그대로입니다.</span></div>
          <div class="rs-stats">
            <div><span class="k">선수 연봉 합계</span><b>${this.money(total)}</b></div>
            <div><span class="k">60일 내 만료</span><b class="${soon ? 'warn' : ''}">${soon}</b></div>
            <div><span class="k">바이아웃 노출 주전</span><b class="${exposed ? 'warn' : ''}">${exposed}</b></div>
            <div><span class="k">계약 인원</span><b>${ps.length + staff.length}</b></div>
          </div>
        </div>
        ${(LP => LP.length ? `<div class="card ct-lapsed"><div class="card-head"><h3>계약 만료 선수 <small>FA가 됐지만 아직 다른 팀과 계약하지 않았습니다</small></h3></div>
          ${LP.map(x => `<div class="ct-lp" data-id="${x.p.id}">${G.face(x.p, 'pl-ph')}<div class="ct-lp-n">${G.ovr(x.p)}<b>${UI.esc(x.p.name)}</b><small>${G.ROLE_KO[x.p.role] || ''} · ${Fmt.dayLabel(x.date)} 만료 · ${Lapse.waits(x.p) ? '우리 제안을 기다리는 중' : '다른 팀 제안도 듣는 중'}</small></div>
            <button class="btn-primary btn-sm" data-re="${x.p.id}">재계약 협상</button><button class="btn-ghost btn-sm" data-ty="${x.p.id}">Thank you</button></div>`).join('')}</div>` : '')(Lapse.mine())}
        <div class="ct2-grid">${L.map(card).join('')}</div>
        ${staff.length ? `<div class="card" style="margin-top:14px"><div class="card-head"><h3>코칭스태프 <small>계약이 끝나면 사무국이 1년씩 연장합니다</small></h3></div>
          <div class="ct2-staff">${staff.map(p => { const c = Contract.of(p, t); return `<div class="ct2-sr" data-prof="${p.id}">${G.face(p, 'pl-ph')}<b>${UI.esc(p.name)}</b><span>${this.money(c.salary)}</span><span>${c.end ? c.end.replace(/-/g, '.') : '-'}</span><button class="btn-ghost btn-sm" data-neg="${p.id}">재계약</button></div>`; }).join('')}</div></div>` : ''}
      </div>`;
    el.querySelectorAll('[data-re]').forEach(b => b.onclick = () => Neg.open(b.dataset.re, 'fa'));
    el.querySelectorAll('[data-ty]').forEach(b => b.onclick = () => UI.modal({ title: 'Thank you', body: `${UI.esc((Player.find(b.dataset.ty) || { p: {} }).p.name)} 선수에게 작별 인사를 전하고 보냅니다. 이후에는 원 소속팀으로서 기다려 주지 않습니다.`,
      actions: [{ label: '취소' }, { label: '작별 인사', primary: true, onClick: () => { Lapse.thank(b.dataset.ty); this.contracts(el); } }] }));
    el.onclick = e => {
      const n = e.target.closest('[data-neg]'); if (n) { e.stopPropagation(); this.contractModal(n.dataset.neg); return; }
      const pr = e.target.closest('[data-prof]'); if (pr) { this.open(pr.dataset.prof); return; }
      const cd = e.target.closest('.ct2[data-id]'); if (cd && !e.target.closest('button')) this.open(cd.dataset.id);
    };
  },

  // ---------- 로스터 > 컨디션·폼 ----------
  async condition(el) {
    await Portal.ready;
    const t = this.team();
    // 피로도: 팀 훈련 피로(Training) + 개인 훈련 강도 · 훈련 부하는 개인 강도
    const F = typeof Training !== 'undefined' ? Training.st().fat : 30, IND = App.state.individual || {};
    const extra = p => { const it = (IND[p.id] || {}).int; return { fatigue: Math.max(0, Math.min(100, Math.round(F + (it === 'high' ? 12 : it === 'low' ? -10 : 0) + (G.rand(p.id, 'fat') - .5) * 10))), load: it === 'high' ? '높음' : it === 'low' ? '낮음' : '보통', sleep: (6 + G.rand(p.id, 'slp') * 2.5).toFixed(1) }; };
    el.innerHTML = `
      <div class="cr-page">
        ${Career.head('컨디션·폼', `${UI.esc(t.name)} 선수단 상태. 최근 폼은 공식전 최근 5경기 평점(10점 만점). 경기 오버롤 = 오버롤 + 컨디션 · 사기 · 감독 관계 보정 (오버롤 옆 ▲▼).`)}
        <div class="cd-grid">${t.players.map(p => {
          const st = Roster.status(p), x = extra(p);
          const avg = (st.form.reduce((s, v) => s + +v, 0) / st.form.length).toFixed(1);
          return `
          <div class="card cd-card" data-id="${p.id}">
            <div class="cd-head">${G.face(p, 'pl-ph')}<div>${G.ovr(p)}<b>${UI.esc(p.name)}</b>${G.pos(p.role, true)}${p.sub ? '<i class="sub-tag">후보</i>' : ''}</div><span class="morale ${Roster.MORALE[st.morale][1]}">${Roster.MORALE[st.morale][0]}</span></div>
            ${Career.meter('컨디션', st.condition)}
            ${(() => { const b = Cond.parts(p), e = Math.round(p.ovr + b.total), sg = v => (v >= 0 ? '+' : '') + v.toFixed(1), h = Cond.hist(p.id), a = Cond.amp(p);
              return `<div class="cd-eff"><span>경기 오버롤</span><b class="num">${p.ovr} → ${e}</b><small>컨디션 ${sg(b.form)} · 사기 ${sg(b.morale)} · 관계 ${sg(b.rel)}</small></div>
              <div class="cd-form"><span>컨디션 흐름</span>${h.length > 1 ? `<svg viewBox="0 0 100 30" preserveAspectRatio="none"><line x1="0" y1="15" x2="100" y2="15" stroke="#2a3550"/><polyline fill="none" stroke="#7fb0ff" stroke-width="2" points="${h.map((v, i) => `${(i / (h.length - 1) * 100).toFixed(1)},${(15 - v / a * 13).toFixed(1)}`).join(' ')}"/></svg>` : '<small class="cr-dim">경기를 치르면 쌓입니다</small>'}<b class="num">${Cond.word(p)}</b></div>`; })()}
            ${Career.meter('피로도', x.fatigue, 'inv')}
            <div class="cd-form"><span>최근 폼</span>
              <svg viewBox="0 0 100 30" preserveAspectRatio="none"><polyline fill="none" stroke="var(--gold)" stroke-width="2" points="${st.form.map((v, i) => `${i * 25},${30 - (+v - 3) * 4}`).join(' ')}"/></svg>
              <b class="num">${avg}</b></div>
            <div class="cd-meta"><span>훈련 부하 <b>${x.load}</b></span><span>평균 수면 <b>${x.sleep}h</b></span><span>부상 <b>없음</b></span></div>
          </div>`;
        }).join('')}</div>
      </div>`;
    $('.cd-grid', el).onclick = e => { const c = e.target.closest('.cd-card'); if (c) this.open(c.dataset.id); };
  },
};

Views['roster-compare'] = el => Player.compare(el);
Views['roster-contracts'] = el => Player.contracts(el);
Views['roster-condition'] = el => Player.condition(el);
