// 밴픽 화면 (개편): 전용 전체 화면 · 픽 순서대로 채우는 칸(선수 이름) · 메타 등급 챔피언 목록 · 정보 카드 · 코치 노트 · 픽 연출 · 로딩 전환
//   진행 규칙(act · aiAct · drive · suggest)은 draft.js 그대로 쓰고, 화면만 바꾼다.
//   포지션은 고르지 않는다. 고를 때마다 Draft.assign이 그럴듯한 포지션에 배치하고, 최종 배치는 전술 화면(픽창 스왑)에서 바꾼다.
//   코치 노트는 S.notes에 쌓아 화면을 다시 그려도 남는다. 상대 포지션은 경기 시작 직전(로딩 화면)에 공개된다.
Object.assign(Draft, {
  sort: 'meta',
  // ---------- 코치 노트 ----------
  nm(c) { return (Champions.byId[c] || {}).name || c; },
  J(w, a, b) { return Sim.josa(w, a, b).slice(String(w).length); },   // 조사만 (은/는 · 을/를 · 이/가 · 으로/로)
  pick1(S, key, arr) { return arr[Math.floor(G.rand(S.id + ':' + key, 'nt') * arr.length) % arr.length]; },
  // 두 장 연속 차례 (블루 2·3픽 · 레드 1·2픽 등): 실제 대회처럼 두 챔피언을 같이 고르고 한 번에 확정한다
  pairAt(S, i = S.step) { const a = this.ORDER[i], b = this.ORDER[i + 1]; return !!(a && b && a[1] === 'pick' && b[1] === 'pick' && a[0] === b[0] && !(this.ORDER[i - 1] && this.ORDER[i - 1][0] === a[0] && this.ORDER[i - 1][1] === 'pick')); },
  pairTurn(S) { return false; },   // 직접 할 때는 연속 픽도 한 장씩 고르고 확정한다 (AI · 위임 코치의 연속 픽은 두 장을 같이 공개)
  sels: [],
  // 코치의 두 장 추천: 1순위를 고른 셈 치고 그다음 1순위
  pairSuggest(S, k) {
    const a = this.suggest(S, k, 4); if (!a.length) return null;
    const c1 = a[0].c, S2 = { ...S, step: S.step + 1, picks: { ...S.picks, [k]: [...S.picks[k], { c: c1, role: a[0].role || this.bestRole(S, k, c1) }] } };
    const b = this.suggest(S2, k, 3).filter(x => x.c !== c1);
    return b.length ? { c1, c2: b[0].c, why1: a[0].why, why2: b[0].why, alt: [...a.slice(1, 3).map(x => x.c), ...b.slice(1, 2).map(x => x.c)].filter(c => c !== b[0].c) } : null;
  },
  addNote(S, n) { (S.notes ||= []).push(n); if (S.notes.length > 30) S.notes.shift(); },
  opp(S) { return S.us === 'B' ? 'R' : 'B'; },
  // 이 팀 선수 중 이 챔피언을 가장 잘 다루는 사람
  bestWho(S, k, c) { let b = null; this.lineup(this.side(S, k)).forEach((p, i) => { if (!p) return; const m = this.mast(p, c); if (!b || m.m + (m.sig ? 5 : 0) > b.m + (b.sig ? 5 : 0)) b = { p, r: G.ROLES[i], ...m }; }); return b; },
  // 픽이 끝날 때마다 (우리 밴픽에서만) 코치가 한마디
  afterAct(S, k, kind, c) {
    if (!S.us || kind !== 'pick') return;
    const o = this.opp(S), r20 = this.coachR(S, S.us) / 20, nm = this.nm(c), when = `${k === S.us ? '우리' : '상대'} ${S.picks[k].length}픽`;
    if (k === o) {
      const who = this.bestWho(S, o, c), meta = this.M ? this.metaNow(c) : this.meta(c);
      let cand = this.roleGuess(S, o, c);
      if (cand.length > 1 && G.rand(S.id + c, 'gs') < (1 - r20) * .5) cand = [cand[1], cand[0], ...cand.slice(2)];   // 역량이 낮으면 추측이 틀리기도
      const R = r => G.ROLE_KO[r], pl = r => { const p = this.lineup(this.side(S, o))[G.ROLES.indexOf(r)]; return p ? p.name : R(r); };
      if (meta < .06 && who && who.m >= 10) this.addNote(S, { t: 'react', when, x: this.pick1(S, 'jk' + c, [
        `<b>${nm}</b>? 요즘 대회에서 거의 안 나오는 카드입니다. ${UI.esc(who.p.name)} 선수가 개인적으로 많이 연습한 챔피언이라 노림수로 보입니다.`,
        `예상 밖의 <b>${nm}</b>입니다. 메타 밖이지만 ${UI.esc(who.p.name)} 선수 숙련이 높아서 가볍게 볼 수는 없습니다.`]) });
      else if (cand.length >= 2) this.addNote(S, { t: 'guess', when, x: this.pick1(S, 'g2' + c, [
        `<b>${nm}</b>${this.J(nm, '은', '는')} 여러 자리에 갈 수 있습니다. <b>${UI.esc(pl(cand[0]))} ${R(cand[0])}</b> 쪽이 유력하지만 <b>${UI.esc(pl(cand[1]))} ${R(cand[1])}</b>일 수도 있습니다.`,
        `상대가 <b>${nm}</b>${this.J(nm, '으로', '로')} 포지션을 숨겼습니다. 제 생각엔 ${R(cand[0])}, 아니면 ${R(cand[1])}입니다. 다음 픽을 보면 확실해집니다.`]) });
      else if (cand.length === 1) this.addNote(S, { t: 'guess', when, x: this.pick1(S, 'g1' + c, [
        `<b>${nm}</b>${this.J(nm, '은', '는')} ${UI.esc(pl(cand[0]))} 선수의 ${R(cand[0])}${this.J(R(cand[0]), '으로', '로')} 보입니다.`,
        `${R(cand[0])} 자리가 정해졌네요. <b>${nm}</b>, ${UI.esc(pl(cand[0]))} 선수 차례입니다.`]) });
    } else {
      const meta = this.M ? this.metaNow(c) : this.meta(c), x = S.picks[k].find(y => y.c === c), p = x && Player.find(x.pid)?.p, m = p ? this.mast(p, c) : { m: 0 };
      if (meta < .06) this.addNote(S, { t: 'react', when, x: m.m >= 10 ? `<b>${nm}</b>, 과감하네요. ${UI.esc(p.name)} 선수가 잘 다루는 챔피언이라 상대가 대비하기 어려울 겁니다.` : `<b>${nm}</b>${this.J(nm, '은', '는')} 연습이 덜 된 카드입니다. 지금이라도 다른 조합으로 받쳐 줘야 합니다.` });
    }
  },
  // 우리 차례가 시작될 때: 추천 (밴 · 픽) · 2차 밴 직전 경고
  turnNotes(S) {
    if (!S.us || S.done || S.noteStep === S.step) return; S.noteStep = S.step;
    const [k, kind] = this.ORDER[S.step], prev = this.ORDER[S.step - 1];
    if (S.step === 12) {   // 2차 밴: 상대 남은 포지션 선수의 주력 챔피언
      const o = this.opp(S), taken = this.taken(S), line = this.lineup(this.side(S, o));
      const tg = this.openRoles(S, o).map(r => { const p = line[G.ROLES.indexOf(r)]; if (!p) return null; const e = Mastery.pool(p.id).filter(x => !taken.has(x.c)).sort((a, b) => (b.m + (b.sig ? 4 : 0)) - (a.m + (a.sig ? 4 : 0)))[0]; return e ? { p, r, c: e.c, m: e.m } : null; }).filter(Boolean).sort((a, b) => b.m - a.m).slice(0, 2);
      if (tg.length) this.addNote(S, { t: 'warn', when: '2차 밴 대비', x: (() => { const rs = tg.map(t => G.ROLE_KO[t.r]).join('·'), last = this.nm(tg[tg.length - 1].c); return `상대는 ${rs}${this.J(rs, '이', '가')} 남았습니다. ${tg.map(t => `${UI.esc(t.p.name)} 선수의 <b>${this.nm(t.c)}</b>`).join(', ')}${this.J(last, '이', '가')} 아직 열려 있습니다.`; })(), chips: tg.map(t => t.c) });
    }
    if (k === S.us && kind === 'pick' && prev && prev[0] === k && prev[1] === 'pick' && this.pairAt(S, S.step - 1)) {   // 연속 픽의 두 번째: 조합 마무리
      const last = (S.notes || []).slice().reverse().find(n => n.pair), followed = last && S.picks[k].some(x => x.c === last.pair[0]), want = followed && last.pair[1], taken = this.taken(S);
      const c2 = want && !taken.has(want) ? want : (this.suggest(S, k, 1)[0] || {}).c; if (!c2) return;
      const nm2 = this.nm(c2), alt = this.suggest(S, k, 3).map(x => x.c).filter(c => c !== c2).slice(0, 2);
      this.addNote(S, { t: 'rec', when: `우리 ${S.picks[k].length + 1}픽`, x: want && c2 === want ? `이어서 <b>${nm2}</b>${this.J(nm2, '으로', '로')} 조합을 마무리하죠.` : followed ? `생각했던 카드가 막혔습니다. 대신 <b>${nm2}</b>${this.J(nm2, '을', '를')} 권합니다.` : `두 번째 픽은 <b>${nm2}</b>${this.J(nm2, '이', '가')} 지금 고른 챔피언과 잘 어울립니다.`, chips: [c2, ...alt] });
      return;
    }
    if (k !== S.us || (prev && prev[0] === k && prev[1] === kind)) return;   // 연속 차례의 첫 번째에만
    if (kind === 'pick' && this.pairAt(S)) {
      const P = this.pairSuggest(S, k); if (!P) return;
      const n = S.picks[k].length + 1, a = this.nm(P.c1), b = this.nm(P.c2);
      this.addNote(S, { t: 'rec', when: `우리 ${n}·${n + 1}픽`, x: this.pick1(S, 'pp' + S.step, [
        `연속 픽입니다. 먼저 <b>${a}</b>, 이어서 <b>${b}</b>${this.J(b, '을', '를')} 가져오는 조합을 권합니다. ${UI.esc(P.why1[0] || '')}${P.why2[0] ? ', ' + UI.esc(P.why2[0]) : ''}.`,
        `연속 픽입니다. <b>${a}</b>${this.J(a, '과', '와')} <b>${b}</b>${this.J(b, '을', '를')} 함께 묶는 그림이 좋아 보입니다. ${UI.esc(P.why1[0] || '')}.`]),
        pair: [P.c1, P.c2], chips: P.alt });
      return;
    }
    const sug = this.suggest(S, k, 3); if (!sug.length) return;
    const n = kind === 'ban' ? S.bans[k].length + 1 : S.picks[k].length + 1;
    const f = this.nm(sug[0].c), eul = this.J(f, '을', '를'), ga = this.J(f, '이', '가');
    this.addNote(S, { t: 'rec', when: `우리 ${n}${kind === 'ban' ? '밴' : '픽'}`, x: kind === 'ban'
      ? this.pick1(S, 'rb' + S.step, [`이번 밴은 <b>${f}</b>부터 보겠습니다. ${UI.esc(sug[0].why.join(' · '))}.`, `<b>${f}</b>${eul} 지우는 게 좋겠습니다. ${UI.esc(sug[0].why.join(' · '))}.`])
      : this.pick1(S, 'rp' + S.step, [`<b>${f}</b>${eul} 권합니다. ${UI.esc(sug[0].why.join(' · '))}.`, `지금은 <b>${f}</b>${ga} 가장 좋아 보입니다. ${UI.esc(sug[0].why.join(' · '))}.`]),
      chips: sug.map(x => x.c) });
  },
  noteHtml(S) {
    const L = { guess: '추측', rec: '추천', react: '반응', warn: '주의' };
    const ns = (S.notes || []).slice().reverse(), taken = this.taken(S);
    return ns.length ? ns.map(n => `<div class="dn-note"><div class="dn-k ${n.t}"><i>${L[n.t]}</i><small>${UI.esc(n.when || '')}</small></div><p>${n.x}</p>${n.pair ? `<button class="dn-pair ${n.pair.some(c => taken.has(c)) ? 'off' : ''}" data-pair="${n.pair.join(',')}">${n.pair.map(c => SoloQ.ic(c) + UI.esc(this.nm(c))).join('<i>+</i>')}<em>${S.picks[S.us] && this.ourTurn(S) ? '첫 장 고르기' : '추천 조합'}</em></button>` : ''}${n.chips ? `<div class="dn-chips">${n.chips.map(c => Champions.byId[c] ? `<button class="dn-chip ${taken.has(c) ? 'off' : ''}" data-c="${c}">${SoloQ.ic(c)}${UI.esc(this.nm(c))}</button>` : '').join('')}</div>` : ''}</div>`).join('')
      : '<p class="dn-empty">밴픽이 시작되면 코치가 상대 의도와 추천을 여기에 적습니다.</p>';
  },

  // ---------- 칸 · 밴 ----------
  slot(S, k, i) {
    const t = this.side(S, k), x = S.picks[k][i], p = this.lineup(t)[i];
    const st = this.ORDER[S.step], len = S.picks[k].length, pair = !S.done && this.pairAt(S);
    const cur = !S.done && st[0] === k && st[1] === 'pick' && (len === i || (pair && len + 1 === i));
    const hover = cur && k === S.us && this.ourTurn(S) ? (pair ? this.sels[i - len] : this.sel) || null : null, c = x ? x.c : hover, ch = c && Champions.byId[c];
    const who = x && Player.find(x.pid)?.p, ms = x && who ? this.mast(who, x.c) : null;
    return `<div class="d2-slot ${cur ? 'cur' : ''} ${x ? '' : 'empty'} ${hover ? 'hover' : ''}">${ch ? `<div class="d2-art" style="background-image:url('${new URL(ch.splash, location.href).href}')"></div>` : ''}
      ${x && k === S.us && ms ? `<span class="d2-m ${ms.sig ? 'sig' : ''}" title="${UI.esc(who.name)} 숙련">${ms.sig ? 'SIG' : '숙련 ' + ms.m}</span>` : ''}
      <div class="d2-in"><span class="d2-pl">${x ? (who ? UI.esc(who.name) : '') : S.done ? (p ? UI.esc(p.name) : '공석') : `${i + 1}픽`}</span><b class="d2-ch">${ch ? UI.esc(ch.name) : cur ? '고르는 중…' : '대기'}</b></div></div>`;
  },
  banRow(S, k) {
    const cur = !S.done && this.ORDER[S.step][0] === k && this.ORDER[S.step][1] === 'ban';
    return Array.from({ length: 5 }, (_, i) => { const c = S.bans[k][i], hv = cur && i === S.bans[k].length && k === S.us && this.sel, id = c || (hv ? this.sel : null);
      return `<div class="d2-ban ${c ? 'x' : ''} ${cur && i === S.bans[k].length ? 'cur' : ''} ${i === 2 ? 'gap' : ''}">${id ? SoloQ.ic(id) : ''}</div>`; }).join('');
  },

  // ---------- 정보 카드 ----------
  card(S) {
    const c = this.sel || (S.us && this.ORDER[S.step] && this.ORDER[S.step][0] === S.us ? (this.suggest(S, S.us, 1)[0] || {}).c : null);
    const ch = c && Champions.byId[c];
    if (!ch) return '<div class="d2-card empty"><p>챔피언을 누르면 메타 · 숙련 정보가 여기에 나옵니다.</p></div>';
    const pr = this.M ? this.metaNow(c) : this.meta(c), wr = typeof Stats !== 'undefined' ? Stats.wr(c) : .5, tr = this.tier(c), o = this.opp(S);
    const roles = Object.entries(this.share(c)).filter(([, v]) => v >= .15).sort((a, b) => b[1] - a[1]).map(([r]) => G.ROLE_KO[r]).join(' · ') || '-';
    const list = k => this.lineup(this.side(S, k)).map((p, i) => p ? { p, r: G.ROLES[i], ...this.mast(p, c) } : null).filter(Boolean).sort((a, b) => b.m + (b.sig ? 5 : 0) - a.m - (a.sig ? 5 : 0));
    const row = (x, th, x3) => `<div class="d2-who ${th ? 'th' : ''} ${x3 ? 'x3' : ''}"><span class="d2-ps">${G.ROLE_KO[x.r]}</span><span>${UI.esc(x.p.name)}<div class="d2-mb"><i style="width:${x.m * 5}%"></i></div></span><b class="${x.sig ? 'sig' : ''}">${x.sig ? 'SIG ' : ''}${x.m}</b></div>`;
    const mine = this.ourTurn(S), kind = this.ORDER[S.step] ? this.ORDER[S.step][1] : 'pick', avail = !this.taken(S).has(c), pair = this.pairTurn(S), ok2 = pair && this.sels.length === 2 && !this.sels.some(x => this.taken(S).has(x));
    return `<div class="d2-card">
      <div class="d2-cart" style="background-image:url('${new URL(ch.splash, location.href).href}')"><div><b>${UI.esc(ch.name)}</b><em>${tr !== 'C' ? tr + '급 메타' : '비주류'} · 프로 승률 ${Math.round(wr * 100)}%</em></div></div>
      <div class="d2-col"><h5>메타 · 이번 패치</h5>
        <div class="d2-rate">밴픽률<div class="d2-bb"><i style="width:${Math.round(pr * 100)}%"></i></div><b>${Math.round(pr * 100)}%</b></div>
        <div class="d2-rate">승률<div class="d2-bb wr"><i style="width:${Math.round(wr * 100)}%"></i></div><b>${Math.round(wr * 100)}%</b></div>
        <h5>갈 수 있는 포지션</h5><div class="d2-roles">${roles}</div></div>
      <div class="d2-col"><h5>우리 팀 — 누가 할 수 있나</h5>${S.us ? list(S.us).slice(0, 3).map((x, i) => row(x, 0, i === 2)).join('') : ''}
        <h5>상대 — 위협</h5>${S.us ? list(o).slice(0, 2).map(x => row(x, 1)).join('') : ''}</div>
      <div class="d2-go">${pair ? `<div class="d2-two">${[0, 1].map(j => this.sels[j] ? `<span>${SoloQ.ic(this.sels[j])}</span>` : '<span class="e">?</span>').join('')}</div><button class="btn-primary dr-lockin" ${ok2 ? '' : 'disabled'}>두 장 확정</button><small>${this.sels.length < 2 ? `챔피언 두 개를 고르세요 (${this.sels.length}/2)` : '다시 누르면 빠집니다'}</small>` : `<button class="btn-primary dr-lockin" ${mine && this.sel && avail ? '' : 'disabled'}>${kind === 'ban' ? '밴 확정' : '픽 확정'}</button><small>${mine ? (this.sel ? (avail ? '확정하면 되돌릴 수 없습니다' : '이미 나온 챔피언입니다') : `코치 추천이나 챔피언 목록에서 하나를 눌러 고른 뒤 ${kind === 'ban' ? '밴' : '픽'} 확정을 누르세요`) : S.mode === 'delegate' && S.us ? '코치에게 맡긴 상태입니다' : '상대 차례입니다'}</small>`}</div></div>`;
  },

  // ---------- 보드 ----------
  board(el, S) {
    const B = this.side(S, 'B'), R = this.side(S, 'R'), step = this.ORDER[Math.min(S.step, this.ORDER.length - 1)], mine = this.ourTurn(S);
    const keep = (el.querySelector('.d2-grid') || {}).scrollTop || 0, feedKeep = (el.querySelector('.d2-feed') || {}).scrollTop || 0;
    const actK = step[0], actT = this.side(S, actK), sc = Season.seriesScore(S.series), us = S.us, o = us ? this.opp(S) : 'R', ct = this.coach(this.side(S, us || 'B'));
    this.turnNotes(S);
    const left = k => `<section class="d2-team ${k === 'B' ? 'b' : 'r'}"><h4>${k === 'B' ? `<span>${UI.esc(B.short)} · 블루</span>` : `<span>레드 · ${UI.esc(R.short)}</span>`}</h4>${[0, 1, 2, 3, 4].map(i => this.slot(S, k, i)).join('')}
      <p class="d2-hint">${k === us ? '포지션은 밴픽이 끝난 뒤 전술 화면에서 바꿀 수 있습니다.' : us ? '상대 포지션은 경기 시작 직전에 공개됩니다. 지금은 픽 순서대로 놓여 있습니다.' : ''}</p></section>`;
    el.innerHTML = `
      <div class="d2 dr-board">
        <header class="d2-top">
          <div class="d2-tm">${G.team(B, 'lg')}<b>${UI.esc(B.name)}</b><small>블루${us === 'B' ? ' · 우리' : ''}</small>${S.series.bo > 1 ? `<span class="d2-sc">${sc[B.id] || 0}</span>` : ''}</div>
          <div class="d2-mid">
            <div class="d2-ev">${S.series.bo > 1 ? UI.esc(Season.tag(S.series, S.game)) : '단판'}${S.fearless.length ? ' · 피어리스' : ''}${S.official ? '' : S.scrim ? ' · 스크림' : ' · 연습'}</div>
            <div class="d2-ph"><span>${this.PHASE(S.step)}</span><b class="${actK === 'B' ? 'b' : 'r'}">${UI.esc(actT.short)} ${step[1] === 'ban' ? '밴' : '픽'}${S.mode === 'delegate' && actK === us ? ' · 코치' : ''}</b><em class="dr-timer ${mine && this.timerOn ? '' : 'off'}">${mine && this.timerOn ? this.left : mine ? '시간 제한 없음' : ''}</em></div>
            <div class="d2-steps">${this.ORDER.map(([k, kind], i) => `<i class="${i < S.step ? k.toLowerCase() : i === S.step ? 'now' : ''} ${kind}"></i>`).join('')}</div>
          </div>
          <div class="d2-tm r">${S.series.bo > 1 ? `<span class="d2-sc">${sc[R.id] || 0}</span>` : ''}<small>${us === 'R' ? '우리 · ' : ''}레드</small><b>${UI.esc(R.name)}</b>${G.team(R, 'lg')}</div>
          ${MatchLock.on() ? '' : '<button class="d2-exit" title="밴픽 화면 닫기">✕</button>'}
        </header>
        <div class="d2-bans"><div class="d2-bside">${this.banRow(S, 'B')}</div><div class="d2-lock">${S.fearless.length ? `<b>${S.fearless.length}</b>피어리스로 잠김` : ''}</div><div class="d2-bside r">${this.banRow(S, 'R')}</div></div>
        <main class="d2-main">
          ${left('B')}
          <section class="d2-pool">
            <div class="d2-bar">
              <div class="d2-tabs">${['ALL', ...G.ROLES].map(r => `<button class="${this.roleF === r ? 'on' : ''}" data-r="${r}">${r === 'ALL' ? '전체' : G.pos(r) + G.ROLE_KO[r]}</button>`).join('')}</div>
              <input class="d2-q" type="search" placeholder="챔피언 검색" value="${UI.esc(this.q)}">
              <select class="d2-sort">${[['meta', '메타 등급'], ['us', '우리 숙련도'], ['opp', '상대 숙련도'], ['name', '이름']].map(([v, l]) => `<option value="${v}" ${this.sort === v ? 'selected' : ''}>정렬: ${l}</option>`).join('')}</select>
            </div>
            <div class="d2-legend"><span><i class="d2-t S">S</i> 메타 등급</span><span><i class="d2-s">SIG</i> 우리 시그니처</span><span><i class="d2-o"></i> 상대가 잘함</span><span>어두운 칸 = 밴 · 픽 · 피어리스</span></div>
            <div class="d2-grid"></div>
            ${this.card(S)}
          </section>
          ${left('R')}
          <aside class="d2-coach">
            <div class="d2-ch-h">${ct.p ? G.face(ct.p, 'pl-ph') : '<div class="pl-ph pl-ph-empty">?</div>'}<div><b>${UI.esc(ct.name)} 코치의 노트</b><small>밴픽 ${ct.r}/20 · ${this.grade(ct.r)}</small></div></div>
            ${S.mode === 'delegate' && us ? `<div class="d2-dg">위임 중 · ${UI.esc(ct.name)} 코치가 우리 차례를 고르고 전술도 추천대로 채워 둡니다.</div>` : ''}
            <div class="d2-feed">${this.noteHtml(S)}</div>
            <div class="d2-ft">
              <div class="d2-tools">밴픽 타이머<div class="seg d2-tseg">${this.TIMES.map(v => `<button class="${(this.timerOn ? this.TIME : 0) === v ? 'on' : ''}" data-v="${v}">${v ? v + '초' : '없음'}</button>`).join('')}</div></div>
              <div class="d2-dgb">${S.mode === 'direct' ? `<button class="pri dr-deleg">${UI.esc(ct.name)} 코치에게 맡기기</button>` : us ? '<button class="pri dr-take">직접 하기</button>' : ''}${S.official || S.scrim ? '<button class="dr-result">결과만 보기</button>' : '<button class="dr-quit">밴픽 그만두기</button>'}</div>
              <p>${S.mode === 'delegate' && us ? '언제든 직접 하기로 돌아올 수 있습니다.' : '추천 칩을 누르면 그 챔피언을 고릅니다. 코치의 밴픽 역량이 낮을수록 추측이 틀릴 때가 많습니다.'}</p>
            </div>
          </aside>
        </main>
      </div>`;
    if (this._intro) this.overlay(this.introHtml(S), 2600); else if (this._reveal) this.overlay(this.revealHtml(S), this._reveal.length > 1 ? 2400 : 1900);
    this._reveal = null; this._intro = null;
    this.drawGrid(S); $('.d2-grid', el).scrollTop = keep; $('.d2-feed', el).scrollTop = feedKeep;
    $('.d2-tabs', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.roleF = b.dataset.r; this.reboard(el, S); };
    $('.d2-q', el).oninput = e => { this.q = e.target.value; this.drawGrid(S); };
    $('.d2-sort', el).onchange = e => { this.sort = e.target.value; this.drawGrid(S); };
    const choose = c => { if (this.pairTurn(S)) { const i = this.sels.indexOf(c); if (i >= 0) this.sels.splice(i, 1); else { this.sels.push(c); if (this.sels.length > 2) this.sels.shift(); } } this.sel = c; this.reboard(el, S); };
    $('.d2-grid', el).onclick = e => { const b = e.target.closest('[data-c]'); if (!b || b.classList.contains('off')) return; choose(b.dataset.c); };   // 상대 차례에도 눌러서 정보를 볼 수 있다 (확정은 우리 차례만)
    $('.d2-feed', el).onclick = e => { const pb = e.target.closest('[data-pair]'); if (pb && mine) { const c = pb.dataset.pair.split(',').find(x => !this.taken(S).has(x)); if (c) { this.sel = c; return this.reboard(el, S); } return; }
      const b = e.target.closest('[data-c]'); if (!b || b.classList.contains('off')) return; choose(b.dataset.c); };
    const lk = $('.dr-lockin', el); if (lk) lk.onclick = () => {
      if (this.pairTurn(S)) { const [a, b] = this.sels; if (!a || !b || this.taken(S).has(a) || this.taken(S).has(b)) return; this.act(S, a); this.act(S, b); return this.next(el, S); }
      if (!mine || !this.sel || this.taken(S).has(this.sel)) return; this.act(S, this.sel); this.next(el, S); };
    $('.d2-tseg', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; const nx = +b.dataset.v; this.timerOn = nx > 0; if (nx) this.TIME = nx; try { localStorage.setItem('lm27.drtime', String(nx)); } catch (x) {} this.left = this.TIME; this.board(el, S); };
    const dg = $('.dr-deleg', el); if (dg) dg.onclick = () => { S.mode = 'delegate'; this.next(el, S); };
    const tk = $('.dr-take', el); if (tk) tk.onclick = () => { clearTimeout(this._ai); S.mode = 'direct'; S.mode0 = 'direct'; this.left = this.TIME; this.next(el, S); };
    const rs = $('.dr-result', el); if (rs) rs.onclick = async () => {
      if (S.scrim) { if (!(await UI.ask('남은 판을 코치가 치르고 결과만 볼까요?', '결과만 보기'))) return; clearInterval(this._tick); clearTimeout(this._ai); const sc2 = Scrim.find(S.scrim); Scrim.autoPlayAsync(sc2, S.series).then(r => { Scrim.finish(S.scrim, r);  UI.toast(`스크림 ${sc2.result}`, 3500); Router.go('training-scrims'); }); return; }
      const m = Schedule.all.find(x => x.id === S.series.key); if (!m || !(await UI.ask('남은 세트를 코치가 치르고 결과만 볼까요?', '결과만 보기'))) return;
      clearInterval(this._tick); clearTimeout(this._ai);
      const my = Roster.team(); Season.delegateAsync(m).then(s2 => { const sc2 = Season.seriesScore(s2), op = Schedule.opponent(m, my.id);
      UI.toast(`${my.short} ${sc2[my.id] || 0} : ${sc2[op.id] || 0} ${op.short} — 코치가 치른 결과입니다`, 4000); Router.go('match-history'); });
    };
    const qt = $('.dr-quit', el); if (qt) qt.onclick = async () => { if (!(await UI.ask('진행 중인 밴픽을 그만둘까요?', '그만두기'))) return; clearInterval(this._tick); clearTimeout(this._ai); App.state.draft = null; Router.go('portal-overview'); };
    const ex = $('.d2-exit', el); if (ex) ex.onclick = () => { clearInterval(this._tick); clearTimeout(this._ai); Router.go(S.scrim ? 'training-scrims' : 'portal-overview'); };
    this.drive(el, S);
  },
  fit() {},
  // 로딩 전환 · 픽 연출: 보드를 다시 그려도 끊기지 않게 body에 따로 띄운다
  overlay(html, ms) {
    const d = document.createElement('div'); d.className = 'd2-ov'; d.innerHTML = html; document.body.appendChild(d);
    setTimeout(() => d.remove(), ms + 100);
    const gone = () => { if (!document.querySelector('.d2')) d.remove(); }; setTimeout(gone, 300);
  },
  // 픽 연출 · 로딩 전환이 떠 있는 동안 AI가 기다린다
  hold(ms) { this._holdUntil = Math.max(this._holdUntil || 0, Date.now() + ms); },
  drawGrid(S) {
    const q = this.q.trim().toLowerCase(), taken = this.taken(S), us = S.us || 'B', o = us === 'B' ? 'R' : 'B';
    const lu = this.lineup(this.side(S, us)), lo = this.lineup(this.side(S, o)), TO = { S: 0, A: 1, B: 2, C: 3 };
    const best = (line, c) => line.reduce((b, p) => { if (!p) return b; const m = this.mast(p, c); return m.m + (m.sig ? 5 : 0) > b.m + (b.sig ? 5 : 0) ? m : b; }, { m: 0, sig: false });
    const rows = Champions.list.filter(c => (this.roleF === 'ALL' || (this.M ? this.fitsR(c.id, this.roleF) : (c.positions || []).includes(this.roleF))) && (!q || c.name.toLowerCase().includes(q) || c.nameEn.toLowerCase().includes(q)))
      .map(c => ({ c, t: this.tier(c.id), u: best(lu, c.id), o: best(lo, c.id), off: taken.has(c.id) }));
    const by = { meta: (a, b) => TO[a.t] - TO[b.t] || (this.M ? this.metaNow(b.c.id) - this.metaNow(a.c.id) : 0), us: (a, b) => b.u.m + (b.u.sig ? 5 : 0) - a.u.m - (a.u.sig ? 5 : 0), opp: (a, b) => b.o.m + (b.o.sig ? 5 : 0) - a.o.m - (a.o.sig ? 5 : 0), name: () => 0 }[this.sort] || (() => 0);
    rows.sort((a, b) => (a.off - b.off) || by(a, b) || a.c.name.localeCompare(b.c.name, 'ko'));
    $('.d2-grid', this.el).innerHTML = rows.map(x => `<button class="d2-c ${x.off ? 'off' : ''} ${(this.pairTurn(S) ? this.sels.includes(x.c.id) : this.sel === x.c.id) ? 'sel' : ''}" data-c="${x.c.id}" title="${UI.esc(x.c.name)} · ${x.t}등급${x.u.m ? ` · 우리 최고 숙련 ${x.u.m}` : ''}${x.o.m ? ` · 상대 최고 숙련 ${x.o.m}` : ''}">
      <img src="${x.c.icon}" alt="" loading="lazy">${x.t !== 'C' ? `<i class="d2-t ${x.t}">${x.t}</i>` : ''}${S.us && x.u.sig ? '<i class="d2-s">SIG</i>' : ''}${S.us && (x.o.sig || x.o.m >= 14) ? '<i class="d2-o"></i>' : ''}<span>${UI.esc(x.c.name)}</span></button>`).join('');
  },

  // ---------- 픽 연출 ----------
  revealHtml(S) {
    const L = this._reveal, two = L.length > 1;
    return `<div class="d2-reveal ${two ? 'two' : ''}">${L.map(({ c, k, n }) => { const ch = Champions.byId[c]; if (!ch) return '';
      const pr = Math.round((this.M ? this.metaNow(c) : this.meta(c)) * 100), wr = Math.round((typeof Stats !== 'undefined' ? Stats.wr(c) : .5) * 100), t = this.side(S, k);
      return `<div class="d2-rv ${k === 'B' ? 'b' : 'r'}" style="background-image:url('${new URL(ch.splash, location.href).href}')"><div class="d2-rvt"><small>${UI.esc(t.short)} ${n}픽</small><b>${UI.esc(ch.name)}</b>
      <div class="d2-rr">밴픽률<div class="d2-rbb"><i style="--w:${pr}%"></i></div><span>${pr}%</span></div>
      <div class="d2-rr">프로 승률<div class="d2-rbb wr"><i style="--w:${wr}%"></i></div><span>${wr}%</span></div></div></div>`; }).join('')}</div>`;
  },
  // ---------- 밴픽 완료 → 전술 회의 ----------
  doneHtml(S) {
    const row = k => { const t = this.side(S, k), mine = k === S.us, L = mine ? S.picks[k].slice().sort((a, b) => G.ROLES.indexOf(a.role) - G.ROLES.indexOf(b.role)) : S.picks[k];
      return `<div class="d2-dn-row ${k === 'B' ? 'b' : 'r'}"><div class="d2-dn-tm">${G.team(t, 'lg')}<b>${UI.esc(t.name)}</b><small>${k === 'B' ? '블루' : '레드'}${mine ? ' · 우리' : ''}</small></div>
        <div class="d2-dn-cards">${L.map((x, i) => { const ch = Champions.byId[x.c] || {}, p = mine && Player.find(x.pid)?.p;
          return `<div class="d2-dn-c" style="background-image:url('${new URL(ch.splash || '', location.href).href}');animation-delay:${(k === 'B' ? 0 : .35) + i * .08}s"><span>${mine ? G.pos(x.role) + UI.esc(p ? p.name : '') : '포지션 비공개'}</span><b>${UI.esc(ch.name || x.c)}</b></div>`; }).join('')}</div></div>`; };
    return `<div class="d2-done"><div class="d2-dn-h"><small>${S.series.bo > 1 ? UI.esc(Season.tag(S.series, S.game)) : '단판'}</small><b>밴픽 완료</b></div>${row('B')}${row('R')}<div class="d2-dn-f">전술 회의로 넘어갑니다…</div></div>`;
  },
  // ---------- 로딩 전환 (세트 시작) ----------
  introHtml(S) {
    const B = this.side(S, 'B'), R = this.side(S, 'R'), sc = Season.seriesScore(S.series);
    const m = S.official && Schedule.all.find(x => x.id === S.series.key), ev = m ? Schedule.eventOf(m) : null;
    return `<div class="d2-intro"><div class="d2-vs">
      <div class="d2-vsd">${G.team(B, 'xl')}<b>${UI.esc(B.name)}</b><small>블루 진영</small></div>
      <div class="d2-vsc"><small>${ev ? UI.esc(ev.label) : S.scrim ? '스크림' : '연습 밴픽'}</small>${S.series.bo > 1 ? `<b>${sc[B.id] || 0} : ${sc[R.id] || 0}</b><em>${UI.esc(Season.tag(S.series, S.game))}</em>` : '<b>VS</b><em>단판</em>'}</div>
      <div class="d2-vsd r">${G.team(R, 'xl')}<b>${UI.esc(R.name)}</b><small>레드 진영</small></div>
    </div><div class="d2-lt">밴픽 준비 중…</div><div class="d2-lbar"><i></i></div></div>`;
  },
});

// act를 감싸 픽 연출 · 코치 반응을 붙인다 (AI끼리 치르는 경기는 그대로)
(() => {
  const act0 = Draft.act;
  Draft.act = function (S, c, role) {
    const st = this.ORDER[S.step]; act0.call(this, S, c, role);
    if (!S.us || !st || S !== this.st()) return;   // 화면에 띄운 밴픽만 (결과만 보기 · AI 경기는 그대로)
    this.sels = [];
    if (st[1] === 'pick') { (this._reveal ||= []).push({ c, k: st[0], n: S.picks[st[0]].length }); this.hold(this._reveal.length > 1 ? 2400 : 1900); }
    try { this.afterAct(S, st[0], st[1], c); } catch (e) { console.warn(e); }
  };
  // AI(상대 · 위임한 우리 코치)의 두 장 연속 픽도 한 번에 공개한다
  const ai0 = Draft.aiAct;
  Draft.aiAct = function (S) {
    const first = S.us && S === this.st() && this.pairAt(S);
    ai0.call(this, S);
    if (first && !S.done && !this.ourTurn(S)) ai0.call(this, S);
  };
  // 연출이 떠 있는 동안 AI가 기다리도록 drive의 상대 차례 예약을 늦춘다
  const drive0 = Draft.drive;
  Draft.drive = function (el, S) {
    const wait = (this._holdUntil || 0) - Date.now();
    if (wait > 0 && !this._noDrive && !S.done) { clearInterval(this._tick); clearTimeout(this._ai); this._ai = setTimeout(() => { if (this.st() === S && document.body.contains(el)) drive0.call(this, el, S); }, wait); return; }
    drive0.call(this, el, S);
  };
  // 밴픽 화면에 들어올 때 (세트 첫 화면) 로딩 전환을 띄운다
  const render0 = Draft.render;
  Draft.render = async function (el) {
    const S0 = this.st();
    if (S0 && S0.phase === 'draft' && S0.us && S0.step === 0 && S0.intro !== S0.id) { S0.intro = S0.id; this._intro = true; this.hold(2600); }
    return render0.call(this, el);
  };
  // 밴픽이 끝나면 (전술 화면으로 넘어가기 전) 마지막 픽 연출이 끝날 때까지 기다린다
  // 밴픽이 끝나면: 마지막 픽 연출 → 밴픽 완료 화면(양 팀 조합) → 전술 화면
  const next0 = Draft.next;
  Draft.next = function (el, S) {
    if (!S.done || !S.us || S.doneShown) return next0.call(this, el, S);
    S.doneShown = true;
    const go = () => { if (this.st() !== S || !document.body.contains(el)) return; this.overlay(this.doneHtml(S), 3000); setTimeout(() => { if (this.st() === S && document.body.contains(el)) next0.call(this, el, S); }, 900); };
    const wait = (this._holdUntil || 0) - Date.now();
    this.board(el, S);
    if (wait > 0) setTimeout(go, wait); else go();
  };
})();
