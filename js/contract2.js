// 계약 개편 연결부: 선수가 팀을 떠날 때 경력 기록(js/persona.js leave) · 재계약 입장 이적설 기사
//   떠난 방식: expired 계약 만료 · released 계약 기간 중 방출 · moved 바이아웃 · 이적 · traded 트레이드
(() => {
  const teamOf = pid => { const h = Player.find(pid); return h && !h.p.free ? h : null; };
  // 우리 팀 방출 · 계약 만료 (Contract.release)
  const rel0 = Contract.release.bind(Contract);
  Contract.release = pid => { const h = teamOf(pid); if (h) Persona.leave(h.p, h.t, Player.days(h.p) != null && Player.days(h.p) > 1 ? 'released' : 'expired'); return rel0(pid); };
  // 계약 확정: 다른 팀 선수와 계약하면 (바이아웃 · 이적) 원 소속팀을 떠난 기록
  const sign0 = Contract.sign;
  Contract.sign = function (pid, teamId, c) { const h = teamOf(pid); if (h && h.t.id !== teamId) Persona.leave(h.p, h.t, 'moved'); return sign0.call(this, pid, teamId, c); };
  // AI 구단: 재계약 안 함 · 계약 기간 중 방출 (Market.free), 다른 팀 선수 영입 (Market.write)
  const free0 = Market.free.bind(Market);
  Market.free = p => { const h = teamOf(p.id); if (h) Persona.leave(p, h.t, Player.days(p) != null && Player.days(p) > 1 ? 'released' : 'expired'); return free0(p); };
  const write0 = Market.write.bind(Market);
  Market.write = (p, t, c) => { const h = teamOf(p.id); if (h && h.t.id !== t.id) Persona.leave(p, h.t, 'moved'); return write0(p, t, c); };
  // 트레이드
  if (typeof Trade !== 'undefined') { const sw0 = Trade.swap.bind(Trade); Trade.swap = (a, b) => { [a, b].forEach(x => { const h = teamOf(x.id); if (h) Persona.leave(x, h.t, 'traded'); }); return sw0(a, b); }; }
})();

// 재계약 입장 이적설: 우리 리그 정상급 선수(OVR 80 이상)가 계약 만료 45일 안쪽인데 시장 평가 · 떠날 생각이면 한 번 기사
Engine.on(today => {
  const my = Roster.team(); if (!my || App.state.unemployed) return;
  App.db.teams.filter(t => t.league === my.league).forEach(t => t.players.forEach(p => {
    if ((p.ovr || 0) < 80 || p.free) return;
    const d = Player.days(p); if (d == null || d > 45 || d < 0) return;
    const S = Persona.stance(p, t); if (!S || !['market', 'leave'].includes(S.k)) return;
    if (!Engine.once('stance:' + p.id + ':' + (p.contractEnd || ''))) return;
    if (t.id === my.id) {
      Inbox.push({ from: { name: `${Neg.agent(p).name} (${p.name} 에이전트)`, role: 'agent' }, subject: `${p.name} 측: ${S.k === 'market' ? '재계약은 시장 평가 뒤에' : '재계약 의사 없음'}`, priority: 'todo', link: 'roster-contracts', ctx: { pid: p.id, player: p.name },
        body: S.k === 'market' ? `${p.name} 선수는 계약이 끝나면 FA 시장에서 평가를 받아 보고 싶어 합니다. ${S.why.length ? `(${S.why.join(' · ')})` : ''}\n\n지금 재계약하려면 웃돈이 필요하고, FA로 나간 뒤에도 우리 제안을 들어 볼 수는 있습니다.`
          : `${p.name} 선수는 이번 계약을 끝으로 팀을 떠나고 싶어 합니다. 사유: ${S.why.join(' · ') || '본인 결정'}.\n\n사유가 해결되지 않으면 재계약은 어렵습니다.` });
      return;
    }
    Market.post(S.k === 'market' ? `[이적설] ${p.name}, ${t.short}와 재계약 보류… "시장 평가 받아 보겠다"` : `[이적설] ${p.name}, ${t.short}와 결별 수순?`,
      `${t.name}의 ${G.ROLE_KO[p.role] || ''} ${p.name}의 계약이 ${Fmt.dayLabel(p.contractEnd)}에 끝난다. ${S.k === 'market' ? '선수 측은 재계약 협상을 미루고 FA 시장에서 평가를 받아 보겠다는 입장으로 알려졌다.' : '선수 측이 재계약에 소극적이라는 이야기가 흘러나온다.'}${S.why.length ? ` 업계에서는 ${S.why.join(' · ')} 문제를 이유로 꼽는다.` : ''}`, p.id);
  }));
});
