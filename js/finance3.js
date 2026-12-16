// 재정 3단계 (1.1.0): 구단 명성 → 돈
//   1) 모기업 투자: 해마다 스토브리그 시작일(11/16)에 모기업이 지원 규모를 다시 정한다
//      지난 1년 명성 변화 · 우승 · 국제대회 진출을 보고 증액 · 삭감 (대기업 지원형 ±20%, 투자 유치형 ±35%, 자립형 없음)
//      지원 배율은 모기업 지원금 전체에, 그 절반이 영입 예산(Club.budget)에 붙는다. 해마다 30%씩 보통(1.0) 쪽으로 돌아간다
//   2) 스폰서 성적 조항: 계약 중에도 구단 가치(명성으로 정한 지금 시세)가 크게 떨어지면 감액(−20%) · 해지, 재정 위기면 더 쉽게
//   3) 스폰서 증액 · 연장: 구단 가치가 크게 오르면 지금 스폰서가 증액 · 1년 연장을 제안한다 (우리 구단은 수락 · 거절)
//   4) 경쟁 업체: 계약이 올해 끝나는 칸에 같은 업종 경쟁 업체가 더 큰 금액으로 접근한다 (우리 구단은 연말에 갈아탈지 고른다)
//   큰 일은 소식 + 커뮤니티 반응 (js/community.js POOLS: inv · spon*)
//   한 칸에 1년에 한 번만 (감액 · 증액 · 경쟁 제안 중 하나). 판타지는 없음
(() => {
  if (typeof Fin === 'undefined') return;
  const F3 = {
    RANGE: { parent: [.8, 1.2, 1], investor: [.65, 1.35, 1.75] },
    // 시작할 때 모기업 · 투자사 지원 배율 (기본 1.0): 디플러스 기아는 재정이 위태로운 편 (2026-12-16 사용자 결정) — 적자를 다 메워 주지 않고, 영입 예산도 조금 깎인다. 해마다 30%씩 1.0 쪽으로 돌아간다
    INV0: { 'dplus-kia': .85 },
    st() { const s = Fin.st(); s.inv ||= {}; s.invF ||= {}; return s; },
    inv(t) { return (t && this.st().inv[t.id]) || 1; },
    on() { return !!(App.state && App.state.teamId && App.db && App.db.teams && !(typeof Fantasy !== 'undefined' && Fantasy.on && Fantasy.on())); },
    mine(t) { return t && t.id === App.state.teamId && !App.state.unemployed; },
    post(title, body, fk) { if (typeof FameDyn !== 'undefined') FameDyn.post(title, body, null, fk); else Market.post(title, body, null); },
    pick(arr, k) { return arr[Math.floor(G.rand(k + Clock.today(), 'f3') * arr.length)]; },

    // ---------- 1) 모기업 투자 ----------
    review(today) {
      const s = this.st(), Y = +today.slice(0, 4);
      if (s.invY == null) { s.invY = today.slice(5) >= '11-16' ? Y : Y - 1; App.db.teams.forEach(t => { s.invF[t.id] = Fin.fame(t); if (this.INV0[t.id] && s.inv[t.id] == null) s.inv[t.id] = this.INV0[t.id]; }); return; }   // 처음(새 커리어 · 예전 세이브): 기준 명성만 기록
      if (s.invY >= Y) return; s.invY = Y; const first = false;
      App.db.teams.forEach(t => {
        const own = Fin.owner(t), R = this.RANGE[own], f = Fin.fame(t);
        const f0 = s.invF[t.id] ?? Fame.base(t); s.invF[t.id] = f;
        if (!R || first) return;                                       // 자립형 · 첫해(기준만 기록)
        const P = Fin.perf(t, Y), prev = this.inv(t);
        let d = (Math.max(-6, Math.min(6, f - f0)) * .02 + (P.won && P.intl ? .04 : 0) + (P.intl && f < 80 ? .03 : 0) - (!P.intl && f >= 85 ? .04 : 0)) * R[2];   // 국제대회 진출은 기대가 낮던 팀만 · 강팀이 못 가면 감점
        let tag = null;
        if (App.state.econV2) {
          // 1.1.0 새 커리어 (디스코드 피드백): 강팀이 해마다 증액받지 않게, 대신 부자 구단의 '반등 투자'와 가난한 구단의 '긴축'
          //   · 이미 최정상(명성 90+)이면 우승해도 증액 보너스 없음 — 우승 상금 · 스폰서 보너스로 충분 (매년 우승 → 매년 증액 방지)
          //   · 재정 4~5 구단이 국제대회를 못 가면: 감점 대신 3년에 한 번 '반등 투자' +8% (그 뒤 2년은 예전처럼 감점)
          //   · 재정 1~2 구단이 리그 하위권(전력 하위 30%)이면 '긴축' −7% (재정 위기 구단의 탱킹) · 3년에 한 번
          //   · 국제대회 진출 보너스는 작년에 못 갔던 팀만
          const fin = Math.round(t.fin || 2), rb = (s.reb ||= {}), rk = typeof Persona !== 'undefined' ? Persona.rank(t) : .5;
          if (P.won && P.intl && f >= 90) d -= .04 * R[2];
          // 국제대회 진출 보너스는 '작년에는 못 갔던' 팀만: 해마다 나가는 LEC · LCS 상위 팀이 매년 증액받아 상한(+35%)에 붙어 있던 문제 (3시즌 시뮬)
          if (P.intl && f < 80 && Fin.perf(t, Y - 1).intl) d -= .03 * R[2];
          if (!P.intl && fin >= 4 && f >= 70 && !(rb[t.id] && Y - rb[t.id] < 3)) { d += ((f >= 85 ? .04 : 0) + .08) * R[2]; rb[t.id] = Y; tag = 'reb'; }
          else if (fin <= 2 && rk >= .7 && !P.intl && !((s.cut ||= {})[t.id] && Y - s.cut[t.id] < 3)) { d -= .07 * R[2]; s.cut[t.id] = Y; tag = 'cut'; }   // 3년에 한 번 (해마다 깎이면 바닥에 붙어 약팀이 계속 약해진다)
        }
        let nv = Math.round(Math.max(R[0], Math.min(R[1], 1 + (prev - 1) * .7 + d)) * 100) / 100;
        // 우승한 해에는 지원을 줄이지 않는다 (베타 제보: 그랜드슬램을 해도 '우승의 홍보 효과'를 이유로 지원 축소 — 명성이 100에 막혀 오를 수 없고, 작년 증액분이 보통 쪽으로 돌아가며 깎였다)
        if (P.won && nv < prev) nv = prev;
        s.inv[t.id] = nv;
        const ch = nv - prev; if (Math.abs(ch) < .06) return;
        const loud = Math.abs(ch) >= .1 || this.mine(t) || (t.league === App.state.leagueId && Math.abs(ch) >= .08);   // 소식은 큰 변화 · 우리 리그 위주
        const up = ch > 0, who = own === 'parent' ? '모기업' : '투자사', pct = Math.round(Math.abs(nv - 1) * 100);
        const why = tag === 'reb' ? '부진 탈출을 위한 반등 투자' : tag === 'cut' ? '계속된 부진과 재정 부담' : P.won ? '우승의 홍보 효과' : P.intl ? '국제무대 진출' : f > f0 + 1 ? '높아진 구단 위상' : f < f0 - 1 ? '떨어진 구단 위상' : !P.intl && f >= 85 ? '국제대회 진출 실패' : '최근 성적';
        const head = up ? this.pick([`${t.short} ${who}, 지원 확대 결정`, `${t.short}, ${who} 지갑 열었다`, `${t.short} ${who} "다음 시즌 더 투자한다"`], t.id)
          : this.pick([`${t.short} ${who}, 지원 축소`, `${t.short}, ${who} 투자 기조 '긴축'`, `${t.short} ${who} 지원 줄어든다`], t.id);
        if (loud) this.post(`[구단] ${head}`, `${Sim.josa(why, '을', '를')} 이유로 ${t.name}의 ${Sim.josa(who, '이', '가')} 다음 시즌 지원 규모를 ${up ? '늘리기' : '줄이기'}로 했습니다. 지원 규모는 평소보다 ${nv >= 1 ? pct + '% 많은' : pct + '% 적은'} 수준이 될 전망입니다.`, up ? 'invUp' : 'invDown');
        if (this.mine(t)) Inbox.push({ from: { name: '재무 담당', role: 'board' }, subject: `${who} 지원 ${up ? '확대' : '축소'}: 평소의 ${Math.round(nv * 100)}%`, priority: up ? 'normal' : 'todo', link: 'club-finance',
          body: `${Sim.josa(who, '이', '가')} ${Sim.josa(why, '을', '를')} 보고 다음 시즌 지원 규모를 정했습니다.\n\n모기업 지원금 평소의 ${Math.round(prev * 100)}% → ${Math.round(nv * 100)}%\n영입 예산 ${up ? '+' : '−'}${Math.round(Math.abs(nv - 1) * 50)}% 안팎\n\n구단 명성과 국제무대 성적이 다음 해 지원 규모를 좌우합니다.` });
      });
    },

    // ---------- 2~4) 스폰서 ----------
    fair(t, i) { return Fin.slotValue(t, i, Fin.perf(t, Clock.year()).mul); },
    named(d, i) { return !!d && (d.name || i < Fin.CORE); },
    sponsors(today) {
      const crisis = (App.state.fameS && App.state.fameS.crisis) || {};
      App.db.teams.forEach(t => {
        const L = Fin.ensure(t);
        L.forEach((d, i) => {
          if (!this.named(d, i) || d.swap || (d.touch && d.touch > Store.addDays(today, -365))) return;
          const fv = this.fair(t, i), r = d.value ? fv / d.value : 1, R = G.rand(t.id + i + today, 'f3s'), nm = Fin.label(t, d), main = i === 0;
          // 2) 성적 조항: 감액 · 해지
          const deep = !!crisis[t.id];
          if ((r < .8 || (deep && r < .95)) && R < (deep ? .35 : .2)) {
            d.touch = today;
            if (r < .6 && i >= 1) {                       // 해지 (메인 파트너는 감액까지만)
              L[i] = null;
              this.post(`[스폰서] ${nm}, ${Sim.josa(t.short, '과', '와')} 계약 조기 해지`, `${Sim.josa(nm, '이', '가')} ${Sim.josa(t.name, '과', '와')}의 ${Fin.SLOTS[i][0]} 계약을 기한 전에 끝냈습니다. 떨어진 구단 가치${deep ? '와 재정 불안' : ''}이 이유로 꼽힙니다.`, 'sponCut');
              if (this.mine(t)) Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `${nm} 계약 해지 통보`, priority: 'todo', link: 'club-sponsors', body: `${Sim.josa(nm, '이', '가')} 계약서의 성적 조항을 들어 ${Fin.SLOTS[i][0]} 계약을 해지했습니다 (연 ${Fin.money(d.value)}).\n\n빈 슬롯은 스폰서 화면에서 새 스폰서를 찾을 수 있습니다. 구단 명성이 회복되면 조건도 좋아집니다.` });
            } else {
              const old = d.value; d.value = Math.round(d.value * .8 * 10) / 10; d.bonus = { intl: Math.round(d.bonus.intl * .8 * 10) / 10, won: Math.round(d.bonus.won * .8 * 10) / 10 };
              if (main || this.mine(t)) this.post(`[스폰서] ${nm}, ${t.short} 후원 규모 축소`, `${Sim.josa(nm, '이', '가')} 계약서의 성적 조항에 따라 ${t.name} 후원 금액을 줄였습니다.`, 'sponCut');
              if (this.mine(t)) Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `${nm} 후원 금액 조정 (${Fin.money(old)} → ${Fin.money(d.value)})`, link: 'club-sponsors', body: `${Sim.josa(nm, '이', '가')} 성적 조항에 따라 ${Fin.SLOTS[i][0]} 후원 금액을 20% 줄였습니다.\n\n연 ${Fin.money(old)} → ${Fin.money(d.value)} · 계약 기간은 그대로 (${d.end.slice(0, 4)}년 말까지)` });
            }
            return;
          }
          // 3) 증액 · 1년 연장 제안
          if (r > 1.2 && R < .25) {
            d.touch = today;
            const nd = { ...d, value: Math.round(fv * .95 * 10) / 10, end: `${+d.end.slice(0, 4) + 1}-12-31` }; nd.bonus = { intl: Math.round(nd.value * .15 * 10) / 10, won: Math.round(nd.value * .25 * 10) / 10 };
            if (this.mine(t)) Inbox.push({ from: { name: `${nm} 마케팅팀`, role: 'board' }, subject: `${nm} — 후원 증액 · 연장 제안`, priority: 'todo', link: 'club-sponsors', ctx: { slot: i, deal: nd },
              body: `${t.name}의 높아진 위상을 보고 ${Sim.josa(nm, '이', '가')} 계약을 고쳐 쓰자고 제안했습니다.\n\n연 ${Fin.money(d.value)} → ${Fin.money(nd.value)} · 기간 ${d.end.slice(0, 4)}년 말 → ${nd.end.slice(0, 4)}년 말 (1년 연장)\n\n거절하면 지금 계약 그대로 갑니다. 만료 때 시세로 다시 협상할 수 있습니다.`,
              choices: [{ label: '수락한다', act: 'f3Raise', reply: '증액 · 연장 계약을 맺었습니다.' }, { label: '지금 계약 유지', act: 'f3Keep', reply: '지금 계약을 유지합니다.' }] });
            else { L[i] = nd; if (main) this.post(`[스폰서] ${nm}, ${t.short} 후원 증액 · 연장`, `${Sim.josa(nm, '이', '가')} ${Sim.josa(t.name, '과', '와')}의 계약을 1년 연장하고 후원 금액을 늘렸습니다.`, 'sponUp'); }
            return;
          }
          // 4) 경쟁 업체 접근: 올해 끝나는 칸 · 업종 슬롯만
          if (i < Fin.CORE && d.end.slice(0, 4) === today.slice(0, 4) && today.slice(5) >= '06' && r > 1.1 && R < .3) {
            d.touch = today;
            const bid = Fin.mkDeal(t, i, null, `${+today.slice(0, 4) + 1}-01-01`, Fin.perf(t, Clock.year()).mul, 'rival'); bid.value = Math.round(Math.max(bid.value, d.value * 1.15) * 1.05 * 10) / 10; bid.bonus = { intl: Math.round(bid.value * .15 * 10) / 10, won: Math.round(bid.value * .25 * 10) / 10 }; bid.rival = 1;
            const rn = `${Fin.SLOTS[i][1]} 업계의 경쟁 업체`;
            if (this.mine(t)) Inbox.push({ from: { name: '마케팅 담당', role: 'board' }, subject: `${Fin.SLOTS[i][0]} — 경쟁 업체가 접근했습니다`, priority: 'todo', link: 'club-sponsors', ctx: { slot: i, deal: bid },
              body: `${Sim.josa(nm, '과', '와')}의 ${Fin.SLOTS[i][0]} 계약이 올해 말 끝납니다. ${rn}가 더 큰 금액으로 자리를 원합니다.\n\n지금: ${nm} 연 ${Fin.money(d.value)}\n제안: 연 ${Fin.money(bid.value)} · ${bid.end.slice(0, 4)}년 말까지 (내년 1월부터)\n\n갈아타면 ${Sim.josa(nm, '과', '와')}는 올해 말로 끝납니다. 남으면 연말에 ${Sim.josa(nm, '과', '와')} 평소대로 재계약 협상을 합니다.`,
              choices: [{ label: '연말에 경쟁 업체로 갈아탄다', act: 'f3Swap', reply: '연말에 새 스폰서로 바꾸기로 했습니다.' }, { label: `${Sim.josa(nm, '과', '와')} 간다`, act: 'f3Keep', reply: `${Sim.josa(nm, '과', '와')}의 관계를 지키기로 했습니다.` }] });
            else { d.swap = bid; if (main) this.post(`[스폰서] ${t.short} 메인 스폰서 바뀐다`, `${Sim.josa(nm, '과', '와')} ${t.name}의 동행이 올해로 끝납니다. 같은 업종 경쟁 업체가 더 큰 금액을 내걸고 자리를 차지했습니다.`, 'sponRival'); }
          }
        });
      });
    },
  };
  window.F3 = F3;

  // 모기업 지원 · 영입 예산에 투자 배율
  const ann = Fin.annual.bind(Fin);
  Fin.annual = function (t) { const A = ann(t), k = F3.inv(t); if (k !== 1 && A.inc.parent) { A.inc.parent *= k; A.ti = Object.values(A.inc).reduce((a, b) => a + b, 0); } return A; };
  const bm = Fin.budgetMul.bind(Fin);
  Fin.budgetMul = function (t) { return bm(t) * (1 + (F3.inv(t) - 1) * .5); };
  // 연말: 경쟁 업체로 갈아타기로 한 칸부터 바꾼다
  const ye = Fin.yearEnd.bind(Fin);
  Fin.yearEnd = function (today) {
    App.db.teams.forEach(t => { const L = Fin.ensure(t); L.forEach((d, i) => { if (d && d.swap && d.end <= today) { const nd = { ...d.swap }; delete nd.rival; L[i] = nd; } }); });
    return ye(today);
  };
  Engine.ACTS.f3Raise = m => { const t = Roster.team(), L = t && Fin.ensure(t), i = m.ctx.slot; if (L && L[i] && m.ctx.deal) L[i] = { ...m.ctx.deal, touch: Clock.today() }; };
  Engine.ACTS.f3Swap = m => { const t = Roster.team(), L = t && Fin.ensure(t), i = m.ctx.slot; if (L && L[i] && m.ctx.deal) L[i].swap = m.ctx.deal; };
  Engine.ACTS.f3Keep = () => {};
  Engine.on(today => {
    if (!F3.on()) return;
    try {
      if (today.slice(5) === '11-16' || F3.st().invY == null) F3.review(today);
      if (today.slice(8) === '01' && App.state.fin) F3.sponsors(today);
    } catch (e) { console.warn('[fin3]', e); }
  });
})();
