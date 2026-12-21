/* LM 27 — 시상 포스터 · 올프로 감독 투표 (2.0.5)
   · 시상 기사(올프로 1st · 2nd · 3rd 팀, 올해의 선수 · 신인상 · 올해의 감독 · 파이널 MVP)는 글 대신 포스터로 보여 준다
     기사에 aw: { k, y, i?, ids[], tm[], label? } 가 붙어 있으면 뉴스 카드 · 기사 화면에서 이 포스터를 그린다 (js/news.js)
   · 올프로 투표: LCK 플레이오프(시즌 결승)가 끝나면 LCK 감독에게 투표 용지가 온다. 3일 뒤 발표
     미디어 20표 + LCK 10개 팀 감독 10표, 포지션마다 1위 5점 · 2위 3점 · 3위 1점. 감독은 자기 팀 선수를 뽑을 수 없다
     감독(사용자)이 투표하지 않거나 기권하면 우리 팀 표는 다른 감독들과 같은 방식으로 정해진다 */
const AwardPost = {
  TITLE: {
    allpro: ['ALL-PRO TEAM', '올프로'], poy: ['PLAYER OF THE YEAR', '올해의 선수'], roty: ['ROOKIE OF THE YEAR', '신인상'],
    fmvp: ['FINALS MVP', '파이널 MVP'], coy: ['COACH OF THE YEAR', '올해의 감독'],
  },
  team(id) { return (id && App.db && (App.db.teams.find(t => t.id === id) || (Schedule.team && Schedule.team(id)))) || null; },
  logo(t, cls = 'awp-lg') { return t && t.logo ? `<img class="${cls}" src="${t.logo}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.remove()">` : ''; },
  photo(p) {
    const ini = `<b class="awp-ini">${UI.esc((p && p.name || '?').slice(0, 1))}</b>`;
    return p && p.photo ? `<img src="${p.photo}" alt="" referrerpolicy="no-referrer" loading="lazy" data-fb="${UI.esc(ini)}" onerror="this.outerHTML=this.dataset.fb">` : ini;
  },

  poster(aw, size = '') {
    try {
      const [en, ko] = this.TITLE[aw.k] || ['AWARD', '시상'], Y = aw.y || '';
      if (aw.k === 'allpro') {
        const tag = `${(aw.i || 0) + 1}${['ST', 'ND', 'RD'][aw.i || 0]}`;
        return `<div class="awp awp-team r${(aw.i || 0) + 1} ${size}">
          <div class="awp-head"><small>${Y} LCK</small><b>ALL-PRO ${tag} TEAM</b></div>
          <div class="awp-row">${(aw.ids || []).map((id, j) => {
            const h = Player.find(id), p = h ? h.p : { name: id }, t = this.team(aw.tm && aw.tm[j]) || (h && h.t);
            return `<div class="awp-p" style="--c:${(t && t.color) || '#334'}"><div class="awp-ph">${this.photo(p)}</div><i>${G.ROLE_KO[p.role] || ''}</i><b>${UI.esc(p.name)}</b><span>${this.logo(t)}${UI.esc(t ? t.short : '')}</span></div>`;
          }).join('')}</div></div>`;
      }
      const t = this.team(aw.tm && aw.tm[0]);
      if (aw.k === 'coy') {
        return `<div class="awp awp-one k-coy ${size}" style="--c:${(t && t.color) || '#334'}"><div class="awp-ph awp-tl">${this.logo(t, '') || `<b class="awp-ini">${UI.esc(t ? t.short : '?')}</b>`}</div>
          <div class="awp-txt"><small>${Y} LCK</small><b>${en}</b><strong>${UI.esc(aw.label || '')}</strong><span>${UI.esc(t ? t.name : '')}</span></div></div>`;
      }
      const h = Player.find((aw.ids || [])[0]), p = h ? h.p : { name: (aw.ids || [])[0] || '-' }, tt = t || (h && h.t);
      return `<div class="awp awp-one k-${aw.k} ${size}" style="--c:${(tt && tt.color) || '#334'}"><div class="awp-ph">${this.photo(p)}</div>
        <div class="awp-txt"><small>${aw.k === 'fmvp' ? UI.esc(aw.label || '') : `${Y} LCK`}</small><b>${en}</b><em>${ko}</em><strong>${UI.esc(p.name)}</strong><span>${this.logo(tt)}${UI.esc(tt ? tt.name : '')}${G.ROLE_KO[p.role] ? ` · ${G.ROLE_KO[p.role]}` : ''}</span></div></div>`;
    } catch (e) { console.warn('[awardpost]', e); return ''; }
  },

  // ---------- 올프로 투표 ----------
  PTS: [5, 3, 1],
  MEDIA: 20,
  cands(R, role, n = 8) { return R.filter(x => x.p.role === role).slice(0, n); },
  // R: Awards.ranked 결과, mine: { TOP: [pid, pid, pid], ... } (우리 팀 감독 표)
  count(Y, R, mine) {
    const lck = App.db.teams.filter(t => t.league === 'LCK'), my = App.state.teamId, pts = {};
    const voters = [...Array.from({ length: this.MEDIA }, (_, i) => ({ id: 'm' + i })), ...lck.map(t => ({ id: 'c' + t.id, tid: t.id }))];
    G.ROLES.forEach(role => {
      const C = this.cands(R, role);
      voters.forEach(v => {
        const ok = C.filter(x => !v.tid || x.t.id !== v.tid);
        let order = ok.map(x => ({ x, s: x.s + (G.rand(Y + v.id + x.pid, 'apv') - .5) * .6 })).sort((a, b) => b.s - a.s).map(o => o.x);
        if (mine && v.tid === my && mine[role] && mine[role].length) {   // 감독이 고른 순서 → 빈 자리는 같은 방식으로 채운다
          const picked = mine[role].map(pid => ok.find(x => x.pid === pid)).filter(Boolean);
          order = [...picked, ...order.filter(x => !picked.includes(x))];
        }
        order.slice(0, 3).forEach((x, i) => { pts[x.pid] = (pts[x.pid] || 0) + this.PTS[i]; });
      });
    });
    return pts;
  },
  eligible() {
    const t = App.db && App.db.teams.find(x => x.id === App.state.teamId);
    return !!(t && t.league === 'LCK' && !App.state.unemployed);
  },
  st(Y) { return ((Awards.st().apVote ||= {})[Y] ||= {}); },

  ballot(Y, mid) {
    const R = Awards.ranked(Y, 'LCK'), my = App.state.teamId, V = this.st(Y), picks = {};
    G.ROLES.forEach(r => { picks[r] = ((V.mine || {})[r] || []).slice(); });
    let sent = false;
    const body = `<div class="apb">
      <p class="apb-how">포지션마다 최대 3명을 순서대로 누르세요 (1위 5점 · 2위 3점 · 3위 1점). 우리 팀 선수에게는 투표할 수 없습니다. 미디어 20표와 LCK 감독 10표를 합쳐 ${Fmt.dayLabel(V.due)}에 발표합니다.</p>
      ${G.ROLES.map(role => `<section class="apb-r" data-r="${role}"><h4>${G.ROLE_KO[role]}</h4><div class="apb-list">${this.cands(R, role, 9).filter(x => x.t.id !== my).slice(0, 6).map(x =>
        `<button type="button" class="apb-c" data-p="${x.pid}"><i class="apb-n"></i><span class="apb-ph">${this.photo(x.p)}</span><b>${UI.esc(x.p.name)}</b><small>${UI.esc(x.t.short)} · ${UI.esc(Awards.why(x.pid, Y))}</small></button>`).join('') || '<small class="muted">후보가 없습니다</small>'}</div></section>`).join('')}
    </div>`;
    const back = UI.modal({ title: `${Y} LCK 올프로 투표`, body, actions: [
      { label: '나중에', onClick: () => cancel() },
      { label: '투표 제출', primary: true, onClick: () => {
        if (G.ROLES.some(r => !picks[r].length)) { UI.toast('포지션마다 적어도 1위는 골라 주세요'); return false; }
        sent = true; V.mine = picks; const m = Inbox.find(mid); if (m) m.reply = '투표를 제출했습니다. 결과는 발표 날 뉴스로 확인할 수 있습니다.';
        UI.toast('올프로 투표를 제출했습니다'); setTimeout(() => Portal.renderMessages && Portal.renderMessages(), 50);
      } },
    ] });
    const paint = () => back.querySelectorAll('.apb-r').forEach(sec => { const L = picks[sec.dataset.r]; sec.querySelectorAll('.apb-c').forEach(b => { const i = L.indexOf(b.dataset.p); b.classList.toggle('on', i >= 0); b.querySelector('.apb-n').textContent = i >= 0 ? i + 1 : ''; }); });
    back.querySelectorAll('.apb-c').forEach(b => b.onclick = () => {
      const L = picks[b.closest('.apb-r').dataset.r], i = L.indexOf(b.dataset.p);
      if (i >= 0) L.splice(i, 1); else if (L.length < 3) L.push(b.dataset.p); else UI.toast('포지션마다 3명까지 고를 수 있습니다');
      paint();
    });
    paint();
    // 제출하지 않고 닫으면 메시지를 다시 답할 수 있게 되돌린다
    const cancel = () => { if (sent) return; const m = Inbox.find(mid); if (m && !m.expired) { m.answered = null; m.done = false; m.reply = ''; } setTimeout(() => Portal.renderMessages && Portal.renderMessages(), 50); };
    back.addEventListener('click', e => { if (e.target === back) cancel(); });
  },
};

// LCK 플레이오프 우승팀이 정해지면: LCK 감독이면 투표 용지 → 3일 뒤 발표, 아니면 바로 발표
Awards.apStart = function (Y) {
  const s = this.st(); if (s.allpro[Y]) return;
  if (!AwardPost.eligible() || this.ranked(Y, 'LCK').length < 15) return this.allPro(Y);
  const V = AwardPost.st(Y); if (V.due) return;
  V.due = Store.addDays(Clock.today(), 3);
  const m = Inbox.push({ from: { name: 'LCK 운영사무국', role: 'media' }, subject: `${Y} LCK 올프로 투표 — 감독 투표권`, priority: 'todo', link: 'portal-news',
    body: `${Y} 시즌 LCK 올프로 투표에 감독 투표권이 주어졌습니다.\n\n포지션마다 최대 3명을 순서대로 뽑습니다 (1위 5점 · 2위 3점 · 3위 1점). 자기 팀 선수에게는 투표할 수 없습니다.\n미디어 20표와 LCK 10개 팀 감독 표를 합쳐 ${Fmt.dayLabel(V.due)}에 1st · 2nd · 3rd 팀을 발표합니다.`,
    choices: [{ label: '투표 용지 열기', act: 'apVote', arg: Y }, { label: '기권한다', act: 'apSkip', arg: Y, reply: '이번 올프로 투표는 기권했습니다.' }] });
  V.msg = m.id;
};
Engine.ACTS.apVote = (m, Y) => { setTimeout(() => AwardPost.ballot(Y, m.id), 80); };
Engine.ACTS.apSkip = (m, Y) => { AwardPost.st(Y).skip = true; };
Engine.on(today => {
  const s = App.state.aw; if (!s || !s.apVote) return;
  Object.entries(s.apVote).forEach(([Y, V]) => { if (V.due && today >= V.due && !(s.allpro || {})[Y]) { try { Awards.allPro(Y); } catch (e) { console.warn('[allpro]', e); } } });
});
