// 라커룸 (개편): 밴픽 · 전술과 같은 전용 화면.
//   왼쪽: 세트 리포트 (결과 · 오브젝트 · 라인 골드 · 선수 평점) + 고른 승리 공식이 얼마나 먹혔나
//   가운데: 회의 (코치 · 선수 대화, 감독의 선택은 카드로)
//   오른쪽: 다음 세트에 가져갈 결정 요약
//   대본 · 효과(script · react · choose · finish)는 locker.js 그대로 쓴다.
Object.assign(Locker, {
  // 이 세트에 쓴 우리 전술 (밴픽 기록에서)
  usedPlan(L) {
    const S = App.state.draft, g = S && S.series && S.series.key === L.key ? S.series.games.find(x => x.game === L.game) : null, T = g && g.tactics && g.tactics[L.us];
    return T && T.plan ? T.plan : null;
  },
  // 승리 공식 평가: [잘됨/보통/안됨, 문장]
  planCheck(L, P) {
    const W = Draft.WIN[P.win]; if (!W) return null;
    const m = Math.round(L.t / 60), key = P.key && L.pl.find(x => x.id === P.key);
    let v = 0, txt = '';
    if (P.win === 'early') { const d = L.early.us - L.early.them; v = d >= 3 ? 1 : d <= -2 ? -1 : 0; txt = `15분 전 킬 ${L.early.us} : ${L.early.them}${v > 0 ? ' — 초반을 잡았습니다' : v < 0 ? ' — 초반 주도권을 내줬습니다' : ''}`; }
    else if (P.win === 'drag') { const d = L.drag.us - L.drag.them; v = L.soul === 'us' || d >= 2 ? 1 : L.soul === 'them' || d <= -2 ? -1 : 0; txt = `드래곤 ${L.drag.us} : ${L.drag.them}${L.soul ? ` · 영혼 ${L.soul === 'us' ? '확보' : '내줌'}` : ''}`; }
    else if (P.win === 'pick') { const d = L.kills.us - L.kills.them; v = d >= 6 ? 1 : d <= -4 ? -1 : 0; txt = `킬 ${L.kills.us} : ${L.kills.them}${v > 0 ? ' — 잘 끊어 냈습니다' : v < 0 ? ' — 오히려 우리가 잘렸습니다' : ''}`; }
    else if (P.win === 'split') { const d = L.towers.us - L.towers.them; v = d >= 3 ? 1 : d <= -2 ? -1 : 0; txt = `포탑 ${L.towers.us} : ${L.towers.them}${(L.lanes.TOP || 0) > 800 ? ' · 탑이 앞섰습니다' : ''}`; }
    else if (P.win === 'late') { v = m >= 30 ? (L.won ? 1 : 0) : L.won ? 0 : -1; txt = `${m}분 경기${m >= 30 ? ' — 원하던 후반까지 갔습니다' : ' — 후반까지 못 버텼습니다'}`; }
    const kt = key ? `핵심 ${key.name} 평점 ${key.r.toFixed(1)}${key.r >= 7.5 ? ' — 제 몫을 했습니다' : key.r < 5.5 ? ' — 막혔습니다' : ''}` : '';
    return { n: W.n, v, txt, kt, aggr: (Draft.AGGR.find(a => a[0] === P.aggr) || [])[1], custom: P.custom };
  },
  report(L) {
    const my = Roster.team(), opp = Schedule.team(L.oppTeam), m = Math.floor(L.t / 60), s = String(L.t % 60).padStart(2, '0');
    const mine = L.pl.filter(x => x.side === L.us).sort((a, b) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role)), mvp = mine.slice().sort((a, b) => b.r - a.r)[0];
    const star = L.pl.filter(x => x.side === L.them).sort((a, b) => b.r - a.r)[0];
    const stat = (l, a, b) => `<div class="l4-st"><b class="${a > b ? 'w' : ''}">${a}</b><span>${l}</span><b class="${b > a ? 'w' : ''}">${b}</b></div>`;
    const lane = r => { const v = L.lanes[r] || 0, w = Math.min(50, Math.abs(v) / 120); return `<div class="l4-ln"><span>${G.pos(r)}</span><div><i class="${v >= 0 ? 'p' : 'n'}" style="width:${w}%;${v >= 0 ? 'left:50%' : `right:50%`}"></i></div><em class="${v >= 0 ? 'p' : 'n'}">${v >= 0 ? '+' : '−'}${(Math.abs(v) / 1000).toFixed(1)}K</em></div>`; };
    const P = this.usedPlan(L), pc = P && this.planCheck(L, P);
    return `
      <div class="l4-res ${L.won ? 'win' : 'lose'}"><small>${L.game}${L.scrim ? '판' : '세트'} · ${m}:${s}</small><b>${L.won ? '승리' : '패배'}</b><span>${UI.esc(my.short)} ${L.kills.us} : ${L.kills.them} ${UI.esc(opp.short)}</span></div>
      <div class="l4-sts">${stat('드래곤', L.drag.us, L.drag.them)}${stat('바론', L.baron.us, L.baron.them)}${stat('포탑', L.towers.us, L.towers.them)}${stat('15분 전 킬', L.early.us, L.early.them)}</div>
      ${pc ? `<div class="l4-plan ${pc.v > 0 ? 'good' : pc.v < 0 ? 'bad' : ''}"><h5>승리 공식 · ${UI.esc(pc.n)}${pc.custom ? ' (세부 수정)' : ''} <em>${pc.v > 0 ? '먹혔다' : pc.v < 0 ? '안 먹혔다' : '반반'}</em></h5><p>${UI.esc(pc.txt)}</p>${pc.kt ? `<p>${UI.esc(pc.kt)}</p>` : ''}</div>` : ''}
      <h5 class="l4-h">라인 골드 차이</h5>${['TOP', 'JGL', 'MID', 'BOT', 'SUP'].map(lane).join('')}
      <h5 class="l4-h">선수 평점</h5>
      <div class="l4-pls">${mine.map(x => `<div class="l4-pl ${x === mvp ? 'mvp' : ''}">${SoloQ.ic(x.c)}<span>${G.pos(x.role)}${UI.esc(x.name)}${x === mvp ? '<em>MVP</em>' : ''}</span><small>${x.k}/${x.d}/${x.a}</small><b class="${x.r >= 7.5 ? 'hi' : x.r < 5.5 ? 'lo' : ''}">${x.r.toFixed(1)}</b></div>`).join('')}</div>
      ${star ? `<div class="l4-star">상대 최고: ${SoloQ.ic(star.c)} <b>${UI.esc(star.name)}</b> ${star.k}/${star.d}/${star.a} · 평점 ${star.r.toFixed(1)}</div>` : ''}`;
  },
  // 다음 세트로 가져갈 결정
  summary(L) {
    const sc = L.sc || {}, out = [];
    (sc.topics || []).forEach(tp => {
      const v = L.picks[tp.id]; const o = v != null && tp.opts.find(x => x[0] === v);
      const label = tp.id === 'talk' || tp.id === 'praise' ? `${(L.pl.find(x => x.id === tp.pid) || {}).name || '선수'}에게` : tp.id === 'plan' ? `다음 ${L.scrim ? '판' : '세트'} 방향` : tp.id === 'side' ? '진영' : tp.id;
      out.push(`<div class="l4-dc ${o ? 'done' : ''}"><small>${UI.esc(label)}</small><b>${o ? UI.esc(o[1]) : '회의 중…'}</b></div>`);
    });
    return out.join('') || '<p class="cr-dim">정할 것이 없습니다.</p>';
  },
  async render(el) {
    el.innerHTML = '<div class="placeholder-view"><p>라커룸 준비 중…</p></div>';
    await Promise.all([Portal.ready, Champions.load(), Mastery.load()]);
    const L = this.st();
    if (!L) { if (MatchLock.on()) return Router.go('match-draft'); el.innerHTML = `<div class="cr-page">${Career.head('라커룸', '진행 중인 회의가 없습니다.')}</div>`; return; }
    this.el = el; L.sc ||= this.script(L);
    const my = Roster.team(), opp = Schedule.team(L.oppTeam), S = App.state.draft, sc = S && S.series ? Season.seriesScore(S.series) : {};
    el.innerHTML = `<div class="d2 l4">
      <header class="d2-top">
        <div class="d2-tm">${G.team(my, 'lg')}<b>${UI.esc(my.name)}</b><small>우리</small>${L.bo > 1 ? `<span class="d2-sc">${sc[my.id] || 0}</span>` : ''}</div>
        <div class="d2-mid"><div class="d2-ev">${L.game}${L.scrim ? '판' : '세트'} ${L.won ? '승리' : '패배'} 후</div><div class="d2-ph"><span>라커룸</span></div></div>
        <div class="d2-tm r">${L.bo > 1 ? `<span class="d2-sc">${sc[opp.id] || 0}</span>` : ''}<b>${UI.esc(opp.name)}</b>${G.team(opp, 'lg')}</div>
      </header>
      <main class="l4-main">
        <section class="l4-left">${this.report(L)}</section>
        <section class="l4-mid"><div class="lk-chat"></div><div class="lk-opts"></div></section>
        <aside class="l4-right"><h4>다음 ${L.scrim ? '판' : '세트'}에 가져갈 것</h4><div class="l4-dcs"></div>
          <p class="l4-note">고른 내용은 숫자로 보이지 않고 다음 ${L.scrim ? '판' : '세트'}에만 작게 반영됩니다. 선수에게 한 말은 집중과 사기, 방향은 코치의 밴 추천과 정글 동선에 들어갑니다.</p>
          <button class="btn-ghost lk-skip">회의 건너뛰고 코치에게 맡기기</button></aside>
      </main></div>`;
    $('.lk-skip', el).onclick = () => this.finish(true);
    this.chat = $('.lk-chat', el); this.opts = $('.lk-opts', el); this.dcs = $('.l4-dcs', el);
    this.dcs.innerHTML = this.summary(L);
    L.log.forEach(x => this.bubble(x, false));
    this.run();
  },
});

// 선택지를 카드로: 회의 진행(run)은 그대로 두고, 선택지를 그린 뒤 모양을 바꾼다
(() => {
  const run0 = Locker.run, choose0 = Locker.choose, end0 = Locker.end;
  const deco = () => {
    const L = Locker.st(), o = Locker.opts; if (!L || !o || !o.children.length || o.querySelector('.lk-go')) return;
    const tp = L.sc.topics[L.step - L.sc.say.length]; if (!tp) return;
    o.classList.add('l4-cards');
    [...o.querySelectorAll('button[data-v]')].forEach(b => {
      const opt = tp.opts.find(x => x[0] === b.dataset.v), plan = tp.plans && tp.plans.find(x => x[0] === b.dataset.v);
      const desc = plan ? plan[2] : opt ? opt[2] : '';
      b.className = `l4-opt ${b.dataset.v === tp.rec ? 'rec' : ''}`;
      b.innerHTML = `<b>${UI.esc(opt ? opt[1] : b.textContent)}${b.dataset.v === tp.rec ? '<em>코치 추천</em>' : ''}</b><small>${UI.esc(desc)}</small>`;
    });
  };
  Locker.run = async function () {
    const p = run0.call(this);
    const L = this.st();   // 대본이 끝나 선택지가 뜨면 꾸민다
    const iv = setInterval(() => { if (this.st() !== L || !document.body.contains(this.el || document.body)) return clearInterval(iv); if (this.opts && this.opts.children.length) { deco(); clearInterval(iv); } }, 120);
    return p;
  };
  Locker.choose = function (tp, v) { choose0.call(this, tp, v); if (this.opts) this.opts.classList.remove('l4-cards'); const L = this.st(); if (L && this.dcs) this.dcs.innerHTML = this.summary(L); };
  // 마지막 선택에 코치 · 선수가 대답한 뒤에 마무리 말이 나오게 (예전엔 순서가 뒤바뀌었다)
  Locker.end = function () { const L = this.st(); setTimeout(() => { if (this.st() !== L) return; end0.call(this); if (this.opts) this.opts.classList.remove('l4-cards'); }, 1100); };
})();
