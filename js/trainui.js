// 훈련 화면 개편 + 코치에게 맡기기, 다음 상대 확정 알림
//   팀 훈련: 위 팔레트에서 활동을 고르고 칸을 눌러 칠한다 (예전에는 칸을 누를 때마다 활동이 돌아가며 바뀌었다). 요일마다 이번 주 경기 · 스크림 · 일정 표시
//   코치에게 맡기기: 매일 시기(스토브 · 시즌 · 결전 주간)와 피로를 보고 코치가 주간 계획을 고르고, 개인 훈련(집중 분야 · 강도)도 정한다
//   다음 상대 확정: 플레이오프 · 국제대회에서 우리 다음 경기 상대가 정해지면 진행을 멈추고 알린다 (상위 시드라 기다리는 경우 등)
(() => {
  const T = Training;
  // ---------- 코치에게 맡기기 ----------
  T.autoPick = function () {
    const today = Clock.today(), F = this.st(), my = App.state.teamId;
    if (typeof Market !== 'undefined' && Market.stove(today)) return ['stove', '비시즌이라 쉬면서 개인 기량을 다집니다'];
    const nx = Schedule.next(my, today), e = nx && Schedule.eventOf(nx), soon = nx && Fmt.daysBetween(today, nx.t.slice(0, 10)) <= 7;
    if (soon && e && (e.kind === 'playoffs' || e.kind === 'intl' || e.league === 'INTL')) return ['big', '중요한 경기가 다가와 스크림 · 리뷰 위주로 갑니다'];
    if (F.fat > 62) return ['light', '피로가 쌓여 저녁 스크림을 휴식으로 바꿨습니다'];
    return ['season', '정규 시즌 기본 계획입니다'];
  };
  T.PRESETS.light = { label: '회복 주간 (피로 관리)', grid: T.PRESETS.season.grid.map(r => r.split(',').map((a, i) => i === 2 && (a === 'scrim' || a === 'soloq') ? 'rest' : a).join(',')) };
  const plan = T.plan.bind(T);
  T.plan = function () {
    const s = plan();
    if (s.auto) { const [k, why] = this.autoPick(); if (s.preset !== k || !s.grid) { s.preset = k; s.grid = this.PRESETS[k].grid.map(r => r.split(',')); } s.why = why; }
    return s;
  };
  // 개인 훈련 자동: 가장 약한 능력치 묶음을 집중, 컨디션이 낮으면 가볍게
  T.GROUP_FOCUS = { physical: 'mechanics', macro: 'macro', mental: 'mental', role: 'lane' };
  T.autoInd = function () {
    const t = Roster.team(), s = (App.state.individual ||= {}); if (!t) return;
    t.players.filter(p => p.role !== 'COACH').forEach(p => {
      const A = p.attributes || {}, avg = g => { const v = Object.values(A[g] || {}).filter(x => typeof x === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 99; };
      const g = Object.keys(this.GROUP_FOCUS).sort((a, b) => avg(a) - avg(b))[0], cond = (Cond.st().f[p.id] || 0);
      s[p.id] = { ...(s[p.id] || {}), focus: this.GROUP_FOCUS[g] || 'teamfight', int: cond < -.3 ? 'low' : cond > .3 ? 'high' : 'mid' };
    });
  };
  const daily = T.daily.bind(T);
  T.daily = function (today) { const s = this.plan(); if (s.auto && this.dayIdx(today) === 0) this.autoInd(); return daily(today); };

  // ---------- 팀 훈련 화면 ----------
  T.brush = 'scrim';
  T.weekInfo = function () {
    const today = Clock.today(), mon = Store.addDays(today, -this.dayIdx(today)), my = App.state.teamId;
    return this.DAYS.map((d, j) => {
      const day = Store.addDays(mon, j), m = Schedule.forTeam(my).find(x => x.t.slice(0, 10) === day), sc = (App.state.scrims || []).find(x => x.on === day && x.status === 'accepted');
      const ev = typeof Away !== 'undefined' && Away.teamOn(day);
      return { day, today: day === today, tag: m ? `vs ${(Schedule.opponent(m, my) || {}).short || '?'}` : ev ? '일정' : sc ? `스크림 ${(Schedule.team(sc.team) || {}).short || ''}` : '', kind: m ? 'match' : ev ? 'ev' : sc ? 'scrim' : '' };
    });
  };
  T.schedule = async function (el) {
    await Portal.ready;
    const s = this.plan(), keys = Object.keys(this.ACT), F = this.st(), w = this.weekFx(s.grid), W = this.weekInfo();
    const count = {}; s.grid.flat().forEach(a => count[a] = (count[a] || 0) + 1);
    const delta = (v, unit = '') => v > .05 ? `<em class="pos">▲ ${v.toFixed(1)}${unit}</em>` : v < -.05 ? `<em class="neg">▼ ${(-v).toFixed(1)}${unit}</em>` : '<em>–</em>';
    el.innerHTML = `
      <div class="cr-page tr2">
        <div class="card tr2-head">
          <div><h2>팀 훈련</h2><span>${s.auto ? `코치가 맡고 있습니다 · ${UI.esc(s.why || '')}` : '활동을 고른 뒤 칸을 눌러 칠하세요 · 매일 그날 요일 계획대로 효과가 납니다'}</span></div>
          <div class="tr2-tools">
            <select class="ch-sort tr-preset" ${s.auto ? 'disabled' : ''}>${Object.entries(this.PRESETS).map(([k, p]) => `<option value="${k}" ${s.preset === k ? 'selected' : ''}>${p.label}</option>`).join('')}</select>
            <button class="tr2-auto ${s.auto ? 'on' : ''}"><i></i>코치에게 맡기기</button>
          </div>
        </div>
        <div class="tr2-main">
          <div class="card tr2-board ${s.auto ? 'locked' : ''}">
            <div class="tr2-pal">${keys.map(k => `<button data-a="${k}" class="${this.brush === k ? 'on' : ''}" style="--c:${this.ACT[k][1]}"><i></i>${this.ACT[k][0]}<small>${count[k] || 0}</small></button>`).join('')}</div>
            <div class="tr2-grid">
              <div></div>${W.map((x, j) => `<div class="tr2-day ${x.today ? 'today' : ''}"><b>${this.DAYS[j]}</b><small>${x.day.slice(5).replace('-', '.')}</small>${x.tag ? `<i class="${x.kind}">${UI.esc(x.tag)}</i>` : '<i></i>'}</div>`).join('')}
              ${this.SLOTS.map((sl, i) => `<div class="tr2-slot">${sl}</div>${s.grid.map((day, j) => { const a = day[i], [l, c] = this.ACT[a]; return `<button class="tr2-cell ${W[j].today ? 'today' : ''}" data-d="${j}" data-s="${i}" style="--c:${c}">${l}</button>`; }).join('')}`).join('')}
            </div>
            <p class="tr2-hint">${s.auto ? '직접 고치려면 "코치에게 맡기기"를 끄세요.' : '팁: 칸을 누른 채 옆으로 끌면 여러 칸을 한 번에 칠합니다.'}</p>
          </div>
          <div class="tr2-side">
            <div class="card"><h3>지금 상태</h3>
              <div class="tr2-kv"><span>팀워크</span><b>${F.tw.toFixed(1)} <small>/ 10</small></b>${delta(Math.max(0, Math.min(10, F.tw + w.tw)) - F.tw, ' · 1주 뒤')}</div>
              <div class="tr2-bar"><i style="width:${F.tw * 10}%"></i></div>
              <div class="tr2-kv"><span>피로</span><b>${Math.round(F.fat)} <small>/ 100</small></b>${delta(Math.max(0, Math.min(100, F.fat + w.fat)) - F.fat, ' · 1주 뒤').replace('pos', 'tmp').replace('neg', 'pos').replace('tmp', 'neg')}</div>
              <div class="tr2-bar fat ${F.fat > 60 ? 'hot' : ''}"><i style="width:${F.fat}%"></i></div>
              <p>${F.fat > 60 ? '피로가 60을 넘어 매일 컨디션이 깎입니다. 휴식을 늘리세요.' : '피로가 60을 넘으면 매일 컨디션이 깎입니다.'} 팀워크는 6이 평균이고 경기력에 더해집니다.</p></div>
            <div class="card"><h3>활동 효과 <small>(1칸마다)</small></h3>
              ${[['scrim'], ['review'], ['soloq', '연습 챔피언 숙련도'], ['ind', '개인 훈련 효과'], ['meet'], ['media'], ['rest']].map(([k, extra]) => { const E = Training.EFF[k] || {}, sg = v => (v > 0 ? '+' : '−') + Math.abs(v), d = [extra, E.tw ? `팀워크 ${sg(E.tw)}` : '', E.mor ? `사기 ${sg(E.mor)}` : '', E.cond ? `컨디션 ${sg(E.cond)}` : '', E.fat ? `피로 ${sg(E.fat)}` : ''].filter(Boolean).join(' · '); return [k, d]; }).map(([k, d]) => `<div class="tr2-fx"><i style="background:${this.ACT[k][1]}"></i><b>${this.ACT[k][0]}</b><span>${d}</span></div>`).join('')}<p class="tr2-fxn">활동과 상관없이 하루마다 팀워크 −0.03 · 피로 −3</p></div>
          </div>
        </div>
      </div>`;
    $('.tr-preset', el).onchange = e => { s.preset = e.target.value; s.touched = true; s.grid = this.PRESETS[s.preset].grid.map(r => r.split(',')); this.schedule(el); };
    $('.tr2-auto', el).onclick = () => { s.auto = !s.auto; if (s.auto) { s.preset = null; s.touched = false; this.plan(); this.autoInd(); } UI.toast(s.auto ? '코치가 팀 훈련 · 개인 훈련을 맡습니다' : '훈련을 직접 정합니다'); this.schedule(el); };
    $('.tr2-pal', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.brush = b.dataset.a; $$('.tr2-pal button', el).forEach(x => x.classList.toggle('on', x === b)); };
    if (s.auto) return;
    let down = false;
    const paint = c => { if (!c) return; const row = s.grid[+c.dataset.d], i = +c.dataset.s; if (row[i] === this.brush) return; row[i] = this.brush; s.touched = true; const [l, col] = this.ACT[this.brush]; c.textContent = l; c.style.setProperty('--c', col); };
    const grid = $('.tr2-grid', el);
    grid.onpointerdown = e => { const c = e.target.closest('.tr2-cell'); if (!c) return; down = true; paint(c); e.preventDefault(); };
    grid.onpointerover = e => { if (down) paint(e.target.closest('.tr2-cell')); };
    const up = () => { if (down) { down = false; this.schedule(el); } };
    grid.onpointerup = up; grid.onpointerleave = up;
  };
  // 개인 훈련: 맡겼으면 표 위에 안내, 바꾸면 맡기기가 풀린다
  const ind = T.individual.bind(T);
  T.individual = async function (el) {
    await ind(el);
    const s = this.plan(), pg = el.querySelector('.cr-page'); if (!pg) return;
    const box = document.createElement('div'); box.className = 'card tr2-indbar';
    box.innerHTML = `<span>${s.auto ? '코치가 매주 월요일 선수별로 가장 약한 분야를 집중 훈련하고, 컨디션에 맞춰 강도를 정합니다.' : '개인 훈련을 직접 정하고 있습니다.'}</span><button class="tr2-auto ${s.auto ? 'on' : ''}"><i></i>코치에게 맡기기</button>`;
    pg.insertBefore(box, pg.children[1] || null);
    box.querySelector('button').onclick = () => { s.auto = !s.auto; if (s.auto) this.autoInd(); this.individual(el); };
    el.querySelector('.in-table') && el.querySelector('.in-table').addEventListener('change', e => { if (e.target.dataset.k !== 'prac' && s.auto) { s.auto = false; UI.toast('직접 바꿔서 코치 맡기기를 껐습니다'); } }, true);
  };

  // ---------- 다음 상대 확정 알림 ----------
  Engine.on(today => {
    try {
      const my = App.state.teamId; if (!my || App.state.unemployed || !Schedule.matches) return;
      const S = (App.state.oppSeen ||= { init: false, ids: {} });
      const L = Schedule.forTeam(my).filter(m => m.t1 && m.t2 && m.t.slice(0, 10) >= today && !Season.st()[m.id]);
      if (!S.init) { L.forEach(m => { S.ids[m.id] = m.t1 + m.t2; }); S.init = true; return; }
      L.forEach(m => {
        const k = m.t1 + m.t2; if (S.ids[m.id] === k) return; S.ids[m.id] = k;
        const e = Schedule.eventOf(m); if (!e || !(e.kind === 'playoffs' || e.kind === 'intl' || e.league === 'INTL' || /po|playoff|final/i.test(e.base || ''))) return;
        const o = Schedule.opponent(m, my); if (!o) return;
        Inbox.push({ from: { name: '분석관', role: 'coach' }, subject: `다음 상대 확정 — ${o.name}`, priority: 'urgent', stop: true, link: 'match-next',
          body: `${e.label || ''} 다음 경기 상대가 ${Sim.josa(o.name, '으로', '로')} 정해졌습니다.\n\n${Fmt.dayLabel(m.t.slice(0, 10))} · ${m.bo ? `${m.bo}판 ${Math.ceil(m.bo / 2)}선승` : ''}\n\n상대 분석과 훈련 계획을 점검해 보세요.` });
      });
    } catch (e) { console.warn('[oppSeen]', e); }
  });
})();
Views['training-schedule'] = el => Training.schedule(el);
