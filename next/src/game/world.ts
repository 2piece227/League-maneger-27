// 시계 · 밴픽(진행 · 화면) · 뉴스 · 하루 진행 · 대회 결과 · 라커룸 (3.0.0 7단계): 옛 js/clock.js + draft.js + news.js + engine.js + results.js + locker.js
//   하루 진행(World · Engine · Proc · Events)과 받은 편지함(Inbox). 뒤 파일 · 옮긴 모듈이 감싸는 것은 그쪽 install에 (2차에서 정리). 화면(Views · render)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Dict } from '../engine/types';
import { install as installDraft } from '../draft';
let $: any = {};
export const ENV = ['$', '$$', 'App', 'Attributes', 'AwardPost', 'Career', 'Champions', 'Coach', 'Community', 'Contract', 'CupDraft', 'Data', 'Faces', 'Fantasy', 'Fmt', 'G', 'Icons', 'Links', 'Live', 'Manager', 'Mastery', 'Match', 'MatchLock', 'Meta2', 'Music', 'Nav', 'Patch', 'Player', 'Portal', 'Register', 'Rel', 'Results', 'Rivalry', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Scrim', 'Season', 'Sim', 'SoloQ', 'Squad', 'Stats', 'Store', 'Traits', 'Transfer', 'Tutorial', 'UI', 'Views'] as const;
export function link(env: any) { $ = env; }

// ---------- js/clock.js ----------
export const Clock: Dict = {
  START: '2026-11-16', // 커리어 시작일: 2026 월즈 결승(11월 15일 한국 시간 새벽) 다음 날 = 스토브리그 첫날
  today() { return (typeof $.App !== 'undefined' && $.App.state && $.App.state.date) || this.START; },
  year(this: any, d: any = this.today()) { return +d.slice(0, 4); },
  // 계속 버튼(Engine.continue)이 하루씩 넘긴다
  set(ymd: any) { $.App.state.date = ymd; },
};

// ---------- js/draft.js ----------
export const Style: Dict = {
};

// ---------- js/draft.js ----------
export const Draft: Dict = {
  // 밴픽 타이머: 30 · 60 · 90초 · 끄기 (베타 건의: 30초는 고민하기에 짧다). 고른 값은 다음 밴픽에도
  TIMES: [30, 60, 90, 0],
  TIME: (() => { try { const v = localStorage.getItem('lm27.drtime'); return v == null ? 30 : +v || 30; } catch (e: any) { return 30; } })(),
  roleF: 'ALL', q: '', sel: null, selRole: null, timerOn: (() => { try { return localStorage.getItem('lm27.drtime') !== '0'; } catch (e: any) { return true; } })(), left: 30, _tick: null, _ai: null,

  st() { return $.App.state.draft || null; },

  // ---------- 코치 ----------
  // 밴픽 역량: 스태프 중 밴픽 능력치가 가장 높은 코치가 밴픽을 맡는다 (헤드 코치는 ×1.15 — js/coaches.js). 세트 상황(특성)은 coachR
  coach(t: any) { const c = $.Coach.team(t), p = c.by.draft; return p ? { name: p.name, r: c.draft, p } : { name: '코치 없음', r: 6, p: null }; },
  grade(r: any) { return r >= 17 ? '최상급' : r >= 13 ? '우수' : r >= 9 ? '보통' : r >= 5 ? '미흡' : '부족'; },
  // ---------- 프로 밴픽 학습 모델 (data/draft-model.json, tools/draft-learn.py) ----------
  // 2023~2026 4대 리그·국제대회 밴픽을 "그 순간의 판단 기준"으로 학습한 페이즈별 가중치. 챔피언 이름은 학습에 쓰지 않아 메타가 바뀌어도 같은 논리로 고른다.
  M: null,

  // ---------- 진행 ----------
  start(o: any) {
    const my = $.Roster.team(), opp = this.team(o.opp);
    const prev = this.st(), series = o.continueSeries && prev && prev.series ? prev.series : { key: o.key || (o.scrim ? 'scrim:' + o.scrim : 'practice:' + Clock.today() + ':' + opp.id), bo: o.bo || 1, games: [], ...(o.fixed ? { fixed: o.fixed } : {}) };
    const us = o.side || 'B', scrim = o.scrim || (o.continueSeries && prev && prev.scrim) || null;
    $.App.state.draft = this.make({ series, teams: us === 'B' ? { B: my.id, R: opp.id } : { B: opp.id, R: my.id }, us, mode: o.mode, official: !!o.key });
    if (scrim) $.App.state.draft.scrim = scrim;
    this.sel = null; this.selRole = null; this.left = this.TIME;
    if (typeof $.Music !== 'undefined') $.Music.decider($.App.state.draft);   // Bo5 5세트: 입장 음악
  },
  // 우리가 공식전에 쓴 팀 전술 (감독 프로필의 즐겨 쓰는 전술)
  useTac(S: any) { if (!S.official || !S.us) return; const t = (S.tactics[S.us] || {}).team; if (t) { const u = ($.App.state.tacUse ||= {}); u[t] = (u[t] || 0) + 1; } },
  ourTurn(S: any) { return !S.done && this.ORDER[S.step][0] === S.us && S.mode === 'direct'; },
  confirm(S: any) {
    const T = S.tactics[S.us];
    if ($.G.ROLES.some((r: any) => !T.roles[r])) { $.UI.toast('다섯 포지션 전술을 모두 골라 주세요'); return false; }
    T.ins = this.insOf(T);
    S.phase = 'ready';
    S.series.games.push({ game: S.game, teams: S.teams, bans: S.bans, picks: S.picks, tactics: S.tactics });
    ($.App.state.plans ||= {})[S.series.key] = { series: S.series, date: Clock.today() };
    return true;
  },

  // 경기날: 이 경기의 밴픽이 진행 중이면 이어서, 아니면 준비 화면으로
  // 주전이 비어 있는 포지션 (공식전은 5포지션이 다 차야 치른다)
  missing(t: any = $.Roster.team()) { return $.G.ROLES.filter((r: any, i: any) => !this.lineup(t)[i]); },
  matchDay() {
    const m = $.Season.today(); if (!m) return;
    let miss = this.missing();
    // 주전이 비었으면 그 포지션 2군 선수 중 가장 나은 선수를 1군으로 올린다 (못 채워서 진행이 막히지 않게). 국제대회 등록 명단 기간에는 명단을 바꿀 수 없으니 그대로
    const my = $.Roster.team(), up: any[] = [];
    if (miss.length && !(typeof $.Register !== 'undefined' && $.Register.forTeam(my))) {
      miss.forEach((r: any) => { const p = (my.cl || []).filter((x: any) => x.role === r).sort((a: any, b: any) => (b.ca || b.ovr || 0) - (a.ca || a.ovr || 0))[0]; if (p && $.Squad.move(p.id, 'first')) up.push(p); });
      if (up.length) {
        Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `${up.map((p: any) => p.name).join(' · ')} 1군 콜업 (공석)`, priority: 'todo', link: 'roster-first-team', body: `오늘 경기에 나갈 ${up.map((p: any) => $.G.ROLE_KO[p.role]).join('·')} 주전이 없어 2군에서 ${up.map((p: any) => p.name).join(' · ')} 선수를 1군으로 올렸습니다. 로스터에서 바꿀 수 있습니다.` });
        miss = this.missing();
      }
    }
    if (miss.length) {
      const txt = miss.map((r: any) => $.G.ROLE_KO[r]).join('·');
      $.UI.toast(`${txt} 주전이 없어 경기에 나갈 수 없습니다. 1군 로스터를 채워 주세요.`, 5000);
      if (Engine.once('miss:' + m.id + ':' + miss.join())) Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `오늘 경기 출전 불가 — ${txt} 공석`, priority: 'urgent', link: 'roster-first-team', body: `오늘 경기에 나갈 ${txt} 선수가 1군에 없습니다.

2군에서 올리거나 FA를 영입해 5포지션을 채워야 경기를 치를 수 있습니다.` });
      $.Router.go('roster-first-team'); return;
    }
    const S = this.st(); if (S && S.series && S.series.key !== m.id) $.App.state.draft = null;
    // 준비 화면 없이 바로 밴픽으로 (1세트는 일정의 앞 팀이 블루)
    if (!this.st()) { const my = $.Roster.team(); this.start({ opp: m.t1 === my.id ? m.t2 : m.t1, side: m.t1 === my.id ? 'B' : 'R', mode: 'direct', bo: m.bo, key: m.id }); }
    $.Router.go('match-draft');
  },

  // ---------- 화면 ----------
  async render(el: any) {
    el.innerHTML = '<div class="placeholder-view"><p>밴픽 준비 중…</p></div>';
    await Promise.all([$.Portal.ready, $.Mastery.load(), $.Champions.load(), $.Results.load(), $.Stats.load()]);
    this.el = el; clearInterval(this._tick); clearTimeout(this._ai);
    const S = this.st();
    // 오늘 경기가 있으면 준비 화면 대신 그 경기 밴픽으로 (경기로 버튼과 같은 흐름)
    if (!S && $.Season.today() && !this.missing().length) return this.matchDay();
    if (!S) return $.Router.go('portal-overview');   // 진행 중인 밴픽이 없으면 (예전 '밴픽 준비' 화면은 없앴다)
    // 세트가 끝나고 라커룸 회의가 남아 있으면 그쪽으로
    if ($.App.state.locker && $.App.state.locker.key === S.series.key) return $.Router.go('match-locker');
    if (S.phase === 'draft') return this.board(el, S);
    return this.tacticsView(el, S);
  },

  setup(el: any, preset: any = {}) {
    const my = $.Roster.team(), nm = $.Schedule.forTeam(my.id).find((m: any) => m.t.slice(0, 10) >= Clock.today() && !$.Season.st()[m.id]), nOpp = nm && $.Schedule.opponent(nm, my.id);
    const opp = this.team(preset.opp) || nOpp || $.App.db.teams.find((t: any) => t.league === my.league && t.id !== my.id);
    const co = this.coach(my), oc = this.coach(opp);
    const teams = $.App.db.teams.filter((t: any) => t.id !== my.id).sort((a: any, b: any) => ((a.league !== my.league) as any) - ((b.league !== my.league) as any) || a.league.localeCompare(b.league) || a.name.localeCompare(b.name));
    el.innerHTML = `
      <div class="cr-page">
        ${$.Career.head(nm && nOpp && nOpp.id === opp.id && nm.t.slice(0, 10) === Clock.today() ? '경기날 — 밴픽 준비' : '밴픽 준비', '실제 대회와 같은 순서로 밴픽을 진행합니다 (밴 3·3 → 픽 1·2·2·1 → 밴 2·2 → 픽 1·2·1). 같은 시리즈에서 이미 나온 챔피언은 다시 쓸 수 없습니다(피어리스). 전술을 확정하면 바로 경기가 시작됩니다.')}
        <div class="dr-setup">
          <div class="card dr-vs">
            <div class="dr-vs-side">${$.G.team(my, 'lg')}<b>${$.UI.esc(my.name)}</b><small>코치 ${$.UI.esc(co.name)} · 밴픽 ${co.r}/20</small></div>
            <div class="dr-vs-mid"><b>VS</b>${nOpp && nOpp.id === opp.id ? `<small>${$.UI.esc($.Schedule.eventOf(nm).label)} · ${$.Fmt.dateTime(nm.t)} · Bo${nm.bo}${nm.t.slice(0, 10) === Clock.today() ? ' · <em class="dr-today">오늘 경기</em>' : ''}</small>` : '<small>연습 밴픽</small>'}<button class="btn-primary dr-go">밴픽 시작</button>${nm && nOpp && nOpp.id === opp.id && nm.t.slice(0, 10) === Clock.today() ? '<button class="btn-ghost dr-skip">코치에게 맡기고 결과만 보기</button>' : ''}</div>
            <div class="dr-vs-side">${$.G.team(opp, 'lg')}<b>${$.UI.esc(opp.name)}</b><small>코치 ${$.UI.esc(oc.name)} · 밴픽 ${oc.r}/20</small></div>
          </div>
          <div class="card dr-form">
            <label><span>상대</span><select class="ch-sort dr-opp">${teams.map((t: any) => `<option value="${t.id}" ${t.id === opp.id ? 'selected' : ''}>${t.league} · ${$.UI.esc(t.name)}${nOpp && t.id === nOpp.id ? ' (다음 경기)' : ''}</option>`).join('')}</select></label>
            <label><span>진영</span><div class="seg dr-side"><button class="on" data-v="B">블루 진영</button><button data-v="R">레드 진영</button></div></label>
            <label><span>방식</span><div class="seg dr-mode"><button class="on" data-v="direct">직접하기</button><button data-v="delegate">위임하기</button></div></label>
            <p class="dr-mode-desc">직접하기: 감독이 고르고, 코치 추천 3개가 옆에 뜹니다. 코치 밴픽 역량이 높을수록 추천이 정확합니다.</p>
            <label><span>시리즈</span><div class="seg dr-bo"><button class="${nm && nOpp && nOpp.id === opp.id && nm.bo === 1 ? 'on' : ''}" data-v="1">단판</button><button class="${!nm || !nOpp || nOpp.id !== opp.id || nm.bo === 3 ? 'on' : ''}" data-v="3">Bo3</button><button class="${nm && nOpp && nOpp.id === opp.id && nm.bo === 5 ? 'on' : ''}" data-v="5">Bo5</button></div></label>
          </div>
          <div class="card dr-coach-card">
            <div class="card-head"><h3>코치 밴픽 역량</h3></div>
            ${[[my, co], [opp, oc]].map(([t, c]: any) => `<div class="dr-co-row">${c.p ? $.G.face(c.p, 'pl-ph') : '<div class="pl-ph pl-ph-empty">?</div>'}<div><b>${$.UI.esc(c.name)}</b><small>${$.UI.esc(t.short)} 밴픽 담당 코치</small></div><div class="dr-co-bar"><i style="width:${c.r / 20 * 100}%"></i></div><b class="num">${c.r}</b><span class="cr-dim">${this.grade(c.r)}</span></div>`).join('')}
            <p class="cr-dim dr-note">밴픽 역량은 코치 추천의 정확도, 상대 분석(밴) 비중, 전술 추천에 영향을 줍니다. 위임하면 이 코치가 우리 차례를 대신 고릅니다.</p>
          </div>
        </div>
      </div>`;
    const pick = (cls: any, cb?: any) => $.$(cls, el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; $.$$(cls + ' button', el).forEach((x: any) => x.classList.toggle('on', x === b)); cb && cb(b.dataset.v); };
    pick('.dr-side'); pick('.dr-bo');
    pick('.dr-mode', (v: any) => { $.$('.dr-mode-desc', el).textContent = v === 'direct' ? '직접하기: 감독이 고르고, 코치 추천 3개가 옆에 뜹니다. 코치 밴픽 역량이 높을수록 추천이 정확합니다.' : `위임하기: 코치 ${co.name}(밴픽 ${co.r}/20)이(가) 우리 차례를 대신 고르고 전술도 추천대로 채워 둡니다. 감독은 지켜보다가 전술만 고칠 수 있습니다.`; });
    $.$('.dr-opp', el).onchange = (e: any) => this.setup(el, { opp: e.target.value });
    const sk = $.$('.dr-skip', el);
    if (nm && nm.t.slice(0, 10) === Clock.today() && this.missing().length) { $.$('.dr-go', el).disabled = true; if (sk) sk.disabled = true; $.UI.toast(`${this.missing().map((r: any) => $.G.ROLE_KO[r]).join('·')} 주전이 없어 공식전을 치를 수 없습니다.`, 4000); }
    if (sk) sk.onclick = () => {
      sk.disabled = true;
      $.Season.delegateAsync(nm).then((s: any) => { const sc = $.Season.seriesScore(s), o = $.Schedule.opponent(nm, my.id);
      $.UI.toast(`${my.short} ${sc[my.id] || 0} : ${sc[o.id] || 0} ${o.short} — 코치가 치른 결과입니다`, 4000);
      $.Router.go('match-history'); });
    };
    $.$('.dr-go', el).onclick = () => {
      const v = (c: any) => $.$(c + ' .on', el).dataset.v, oppId = $.$('.dr-opp', el).value;
      const official = nOpp && nOpp.id === oppId && nm.t.slice(0, 10) === Clock.today();   // 다른 날 경기는 연습 밴픽으로
      this.start({ opp: oppId, side: v('.dr-side'), mode: v('.dr-mode'), bo: +v('.dr-bo'), key: official ? nm.id : null });
      this.render(el);
    };
  },

  slot(S: any, k: any, i: any) {
    const t = this.side(S, k), x = S.picks[k][i], p = x ? $.Player.find(x.pid)?.p : this.lineup(t)[i];
    const cur = !S.done && this.ORDER[S.step][0] === k && this.ORDER[S.step][1] === 'pick' && S.picks[k].length === i;
    const hover = cur && this.sel && k === S.us ? this.sel : null, c = x ? x.c : hover, ch = c && $.Champions.byId[c];
    const role = x ? x.role : cur && k === S.us && this.sel ? (this.selRole || this.openRoles(S, k).find((r: any) => this.fits(this.sel, r))) : null;
    const pp = role ? this.lineup(t)[$.G.ROLES.indexOf(role)] : null;
    return `<div class="dr-slot ${k === 'B' ? 'blue' : 'red'} ${cur ? 'cur' : ''} ${x ? 'locked' : ''} ${hover ? 'hover' : ''}" ${ch ? `style="--sp:url('${new URL(ch.splash, location.href).href}')"` : ''}>
      <div class="dr-slot-in">
        ${ch ? `<b class="dr-ch">${$.UI.esc(ch.name)}</b>` : `<b class="dr-ch dim">${cur ? '선택 중…' : ''}</b>`}
        ${pp || (x && p) ? `<span class="dr-pl">${$.G.pos((x ? x.role : role))}${$.UI.esc((pp || p).name)}${(() => { const m = this.mast(pp || p, c); return c && m.m ? `<i class="dr-m ${m.sig ? 'sig' : ''}">${m.sig ? 'SIG' : m.m}</i>` : ''; })()}</span>` : ''}
      </div></div>`;
  },
  banRow(S: any, k: any) {
    const cur = !S.done && this.ORDER[S.step][0] === k && this.ORDER[S.step][1] === 'ban';
    return `<div class="dr-bans ${k === 'B' ? 'blue' : 'red'}">${Array.from({ length: 5 }, (_: any, i: any) => { const c = S.bans[k][i], hv = cur && i === S.bans[k].length && k === S.us && this.sel; const id = c || (hv ? this.sel : null); return `<div class="dr-ban ${cur && i === S.bans[k].length ? 'cur' : ''} ${i === 2 ? 'gap' : ''}">${id ? $.SoloQ.ic(id) : ''}</div>`; }).join('')}</div>`;
  },

  board(el: any, S: any) {
    const B = this.side(S, 'B'), R = this.side(S, 'R'), step = this.ORDER[S.step], mine = this.ourTurn(S);
    const keep = (el.querySelector('.dr-grid') || {}).scrollTop || 0;
    const taken = this.taken(S), ourT = this.side(S, S.us), ourLine = this.lineup(ourT);
    const actK = step[0], actT = this.side(S, actK);
    el.innerHTML = `
      <div class="dr-board">
        <div class="dr-top">
          <div class="dr-team blue ${actK === 'B' ? 'act' : ''}">${$.G.team(B, 'lg')}<div><b>${$.UI.esc(B.name)}</b><small>블루 진영${S.us === 'B' ? ' · 우리 팀' : ''}</small></div></div>
          <div class="dr-center">
            <small>${S.series.bo > 1 ? `${$.Season.tag(S.series, S.game)}${S.fearless.length ? ` · 피어리스 ${S.fearless.length}개 사용 불가` : ''}` : '단판'}</small>
            <b>${this.PHASE(S.step)}</b>
            <span class="dr-turn ${actK === 'B' ? 'blue' : 'red'}">${$.UI.esc(actT.short)} ${step[1] === 'ban' ? '밴' : '픽'}${S.mode === 'delegate' && actK === S.us ? ' (코치 위임)' : ''}</span>
            <em class="dr-timer ${mine && this.timerOn ? '' : 'off'}">${mine && this.timerOn ? this.left : ''}</em>
          </div>
          <div class="dr-team red ${actK === 'R' ? 'act' : ''}"><div><b>${$.UI.esc(R.name)}</b><small>레드 진영${S.us === 'R' ? ' · 우리 팀' : ''}</small></div>${$.G.team(R, 'lg')}</div>
        </div>
        <div class="dr-banbar">${this.banRow(S, 'B')}<div class="dr-steps">${this.ORDER.map(([k, kind]: any, i: any) => `<i class="${k === 'B' ? 'b' : 'r'} ${kind} ${i < S.step ? 'done' : i === S.step ? 'now' : ''}"></i>`).join('')}</div>${this.banRow(S, 'R')}</div>
        <div class="dr-main">
          <div class="dr-col">${[0, 1, 2, 3, 4].map((i: any) => this.slot(S, 'B', i)).join('')}</div>
          <div class="dr-pool">
            <div class="dr-filter">
              <div class="seg dr-rf">${['ALL', ...$.G.ROLES].map((r: any) => `<button class="${this.roleF === r ? 'on' : ''}" data-r="${r}">${r === 'ALL' ? '전체' : $.G.pos(r)}</button>`).join('')}</div>
              <input class="ch-search dr-q" type="search" placeholder="챔피언 검색" value="${$.UI.esc(this.q)}">
            </div>
            <div class="dr-grid"></div>
            <div class="dr-act">
              <div class="dr-coach">
                <div class="dr-coach-h">${(() => { const c = this.coach(ourT); return `${c.p ? $.G.face(c.p, 'pl-ph') : ''}<div><b>코치 ${$.UI.esc(c.name)}의 추천</b><small>밴픽 역량 ${c.r}/20 · ${this.grade(c.r)}</small></div>`; })()}</div>
                <div class="dr-sugs">${actK === S.us ? this.suggest(S, S.us, 3).map((x: any, i: any) => `<button class="dr-sug" data-c="${x.c}" data-role="${x.role || ''}">${$.SoloQ.ic(x.c)}<div><b>${i + 1}. ${$.UI.esc($.Champions.byId[x.c].name)}${x.role ? ` ${$.G.pos(x.role)}` : ''}</b><small>${$.UI.esc(x.why.slice(0, 2).join(' · '))}</small></div></button>`).join('') : `<p class="cr-dim">상대 ${$.UI.esc(actT.short)} 차례입니다…</p>`}</div>
              </div>
              <div class="dr-lock">
                ${mine && step[1] === 'pick' && this.sel ? `<small class="dr-swaphint">챔피언만 고르세요. 누가 어떤 챔피언을 쓸지는 밴픽이 끝난 뒤 바꿀 수 있습니다 (픽창 스왑)</small>` : ''}
                <button class="btn-primary dr-lockin" ${mine && this.sel ? '' : 'disabled'}>${step[1] === 'ban' ? '밴 확정' : '선택 확정'}</button>
                <div class="dr-tools"><button class="btn-ghost dr-timer-t" title="누를 때마다 30초 → 60초 → 90초 → 끄기">타이머 ${this.timerOn ? this.TIME + '초' : '꺼짐'}</button>${S.mode === 'direct' ? '<button class="btn-ghost dr-deleg">코치에게 맡기기</button>' : S.us ? '<button class="btn-primary dr-take">직접 하기</button>' : ''}${S.official || S.scrim ? '<button class="btn-ghost dr-result">결과만 보기</button>' : '<button class="btn-ghost dr-quit">밴픽 그만두기</button>'}</div>
              </div>
            </div>
          </div>
          <div class="dr-col">${[0, 1, 2, 3, 4].map((i: any) => this.slot(S, 'R', i)).join('')}</div>
        </div>
      </div>`;
    this.drawGrid(S, taken, ourLine);
    this.fit(el); $.$('.dr-grid', el).scrollTop = keep;
    $.$('.dr-rf', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.roleF = b.dataset.r; this.board(el, S); };
    $.$('.dr-q', el).oninput = (e: any) => { this.q = e.target.value; this.drawGrid(S, taken, ourLine); };
    $.$('.dr-grid', el).onclick = (e: any) => { const b = e.target.closest('[data-c]'); if (!b || !mine || b.classList.contains('off')) return; this.sel = b.dataset.c; this.selRole = null; this.reboard(el, S); };
    $.$('.dr-sugs', el).onclick = (e: any) => { const b = e.target.closest('[data-c]'); if (!b || !mine) return; this.sel = b.dataset.c; this.selRole = b.dataset.role || null; this.reboard(el, S); };
    const rb = $.$('.dr-role', el); if (rb) rb.onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.selRole = b.dataset.r; this.reboard(el, S); };
    $.$('.dr-lockin', el).onclick = () => { if (!mine || !this.sel) return; this.act(S, this.sel, this.selRole); this.next(el, S); };
    $.$('.dr-timer-t', el).onclick = () => { const cur = this.timerOn ? this.TIME : 0, nx = this.TIMES[(this.TIMES.indexOf(cur) + 1) % this.TIMES.length]; this.timerOn = nx > 0; if (nx) this.TIME = nx; try { localStorage.setItem('lm27.drtime', String(nx)); } catch (x: any) {} this.left = this.TIME; this.board(el, S); };
    const dg = $.$('.dr-deleg', el); if (dg) dg.onclick = () => { S.mode = 'delegate'; this.next(el, S); };
    const tk = $.$('.dr-take', el); if (tk) tk.onclick = () => { clearTimeout(this._ai); S.mode = 'direct'; S.mode0 = 'direct'; this.left = this.TIME; this.next(el, S); };   // 코치에게 맡겼다가 다시 직접
    const rs = $.$('.dr-result', el); if (rs) rs.onclick = () => {
      if (S.scrim) { if (!confirm('남은 판을 코치가 치르고 결과만 볼까요?')) return; clearInterval(this._tick); clearTimeout(this._ai); const sc = $.Scrim.find(S.scrim); $.Scrim.autoPlayAsync(sc, S.series).then((r: any) => { $.Scrim.finish(S.scrim, r);  $.UI.toast(`스크림 ${sc.result}`, 3500); $.Router.go('training-scrims'); }); return; }
      const m = $.Schedule.all.find((x: any) => x.id === S.series.key); if (!m || !confirm('남은 세트를 코치가 치르고 결과만 볼까요?')) return;
      clearInterval(this._tick); clearTimeout(this._ai);
      const my = $.Roster.team(); $.Season.delegateAsync(m).then((s2: any) => { const sc = $.Season.seriesScore(s2), o = $.Schedule.opponent(m, my.id);
      $.UI.toast(`${my.short} ${sc[my.id] || 0} : ${sc[o.id] || 0} ${o.short} — 코치가 치른 결과입니다`, 4000); $.Router.go('match-history'); });
    };
    const qt = $.$('.dr-quit', el); if (qt) qt.onclick = () => { if (!confirm('진행 중인 밴픽을 그만둘까요?')) return; clearInterval(this._tick); clearTimeout(this._ai); $.App.state.draft = null; this.render(el); };
    this.drive(el, S);
  },
  // 보드 높이를 화면에 맞춘다 (태블릿에서도 확정 버튼이 항상 보이게)
  fit(el: any) { const b = el.querySelector('.dr-board'); if (!b) return; const tc = document.querySelector('.tb-clock'), bar = tc && getComputedStyle(tc).position === 'fixed' ? (tc as any).offsetHeight : 0;   // 휴대폰은 날짜 바가 아래에 붙는다
    b.style.height = Math.max(400, window.innerHeight - b.getBoundingClientRect().top - (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--footer-h')) || 34) - bar - 4) + 'px'; },
  // 챔피언을 고르는 동안에는 타이머·상대 차례 예약을 건드리지 않고 화면만 다시 그린다
  reboard(el: any, S: any) { const t = this._tick, a = this._ai, left = this.left; this._noDrive = true; this.board(el, S); this._noDrive = false; this._tick = t; this._ai = a; this.left = left; const tm = $.$('.dr-timer', el); if (tm && this.timerOn) tm.textContent = left; },
  drawGrid(S: any, taken: any, ourLine: any) {
    const q = this.q.trim().toLowerCase(), mine = this.ourTurn(S), pick = this.ORDER[S.step][1] === 'pick';
    const open = this.openRoles(S, S.us);
    const list = $.Champions.list.filter((c: any) => (this.roleF === 'ALL' || (c.positions || []).includes(this.roleF)) && (!q || c.name.toLowerCase().includes(q) || c.nameEn.toLowerCase().includes(q)))
      .sort((a: any, b: any) => a.name.localeCompare(b.name, 'ko'));
    $.$('.dr-grid', this.el).innerHTML = list.map((c: any) => {
      const off = taken.has(c.id), fl = (S.fearless || []).includes(c.id);
      // 우리 선수 숙련 표시: 픽 차례면 남은 포지션 선수 중 최고
      let best: any = null;
      if (pick && !off) open.filter((r: any) => this.fits(c.id, r)).forEach((r: any) => { const m = this.mast(ourLine[$.G.ROLES.indexOf(r)], c.id); if (!best || m.m > best.m) best = m; });
      return `<button class="dr-c ${off ? 'off' : ''} ${fl ? 'fl' : ''} ${this.sel === c.id ? 'sel' : ''} ${mine ? '' : 'wait'}" data-c="${c.id}" title="${$.UI.esc(c.name)} · ${this.tier(c.id)}티어">
        <img src="${c.icon}" alt="" loading="lazy">${best && best.m >= 9 ? `<i class="dr-m ${best.sig ? 'sig' : ''}">${best.sig ? 'SIG' : best.m}</i>` : ''}${this.tier(c.id) === 'S' && !off ? '<i class="dr-t">S</i>' : ''}<span>${$.UI.esc(c.name)}</span></button>`;
    }).join('');
  },
  // 다음 차례: 상대(또는 위임한 우리 코치)는 잠깐 고민하는 척하고 고른다. 우리 차례면 타이머
  drive(el: any, S: any) {
    if (this._noDrive) return;
    clearInterval(this._tick); clearTimeout(this._ai);
    if (S.done) return;
    if (!this.ourTurn(S)) { this._ai = setTimeout(() => { if (this.st() !== S || !document.body.contains(el)) return; this.aiAct(S); this.next(el, S); }, S.mode === 'delegate' ? 700 : 1100); return; }
    if (!this.timerOn) return;
    this._tick = setInterval(() => {
      if (this.st() !== S || !document.body.contains(el)) { clearInterval(this._tick); return; }
      if (typeof $.Tutorial !== 'undefined' && $.Tutorial.box) return;   // 코치 안내를 읽는 동안은 시간이 안 간다
      this.left--; const tm = $.$('.dr-timer', el); if (tm) tm.textContent = this.left;
      if (this.left <= 0) { clearInterval(this._tick); const top = this.suggest(S, S.us, 1)[0]; this.act(S, this.sel || top.c, this.sel ? this.selRole : top.role); $.UI.toast('시간 초과: 선택된 챔피언(없으면 코치 1순위)으로 확정했습니다'); this.next(el, S); }
    }, 1000);
  },
  next(el: any, S: any) { if (S.done) this.tacticsView(el, S); else this.board(el, S); },

  // ---------- 전술 화면 ----------
  bars(S: any, k: any) {
    const c = Style.comp(S.picks[k].map((x: any) => x.c));
    return `<div class="dr-dims">${Object.entries(Style.DIMS).map(([d, l]: any) => `<div class="dr-dim"><span>${l}</span><div class="dr-dbar"><i style="width:${Math.round(c[d] * 100)}%"></i></div></div>`).join('')}
      <div class="dr-dim"><span>딜 구성</span><div class="dr-mix"><i class="ad" style="width:${Math.round((1 - c.ap) * 100)}%">AD</i><i class="ap" style="width:${Math.round(c.ap * 100)}%">AP</i></div></div>
      <div class="dr-dim"><span>앞라인</span><b>${c.front}명</b></div></div>`;
  },
  tacticsView(el: any, S: any) {
    clearInterval(this._tick); clearTimeout(this._ai);
    const us = S.us, opp = us === 'B' ? 'R' : 'B', T = S.tactics[us], my = this.side(S, us), ot = this.side(S, opp), ready = S.phase === 'ready';
    T.ins = this.insOf(T); const I = T.ins, R = this.insOf(S.rec);
    const played = (S.series.games.find((x: any) => x.game === S.game) || {}).result || null;
    // 우리 조합: 픽창 스왑 — 챔피언 둘을 차례로 누르면 서로 바뀐다 (선수 · 라인은 그대로, 챔피언만). 선수 이름과 그 챔피언 숙련도를 보여 준다
    const line = this.lineup(my), canSwap = (k: any) => k === us && !ready && !played;
    const champRow = (k: any) => `<div class="dr-picks-row${canSwap(k) ? ' dr-swap' : ''}">${S.picks[k].slice().sort((a: any, b: any) => k === us ? $.G.ROLES.indexOf(a.role) - $.G.ROLES.indexOf(b.role) : 0).map((x: any) => {   /* 상대는 픽 순서대로 (포지션은 경기 시작 직전 공개) */ const pl = k === us ? line[$.G.ROLES.indexOf(x.role)] : null, ms = pl ? this.mast(pl, x.c) : null, off = !this.fits(x.c, x.role);
      return canSwap(k) ? `<button class="dr-pk${this._swap === x.role ? ' on' : ''}${off ? ' off-role' : ''}" data-swap="${x.role}" title="눌러서 다른 챔피언과 바꾸기">${$.SoloQ.ic(x.c)}<small>${$.G.pos(x.role)} ${$.UI.esc(pl ? pl.name : '공석')}</small><em class="dr-ms">${ms && ms.m ? `숙련 ${ms.m}${ms.sig ? ' ★' : ''}` : '기록 없음'}</em></button>`
        : `<div class="dr-pk">${$.SoloQ.ic(x.c)}<small>${k === us ? $.G.pos(x.role) : $.UI.esc(($.Champions.byId[x.c] || {}).name || '')}</small></div>`; }).join('')}<span class="dr-bn">${S.bans[k].map((c: any) => $.SoloQ.ic(c, 'ban')).join('')}</span></div>`;
    const star = (on: any) => on ? ' <i class="dr-star">★</i>' : '';
    const adv = this.advice(S, us);
    el.innerHTML = `
      <div class="cr-page dr-tac">
        ${$.Career.head(`전술 <small>${S.series.bo > 1 ? `${$.Season.tag(S.series, S.game)} · ${S.series.fixed ? '스크림' : '매치'} 스코어 ${$.UI.esc(my.short)} ${$.Season.seriesScore(S.series)[my.id] || 0} : ${$.Season.seriesScore(S.series)[ot.id] || 0} ${$.UI.esc(ot.short)}` : '단판'}</small>`, played ? `${S.game}세트는 ${$.UI.esc($.Schedule.team(played.win).short)} 승리로 끝났습니다 (${$.Sim.clock(played.t)} · 킬 ${played.kills.B}:${played.kills.R}).` : '전술은 경기 중 판단 기준입니다. 조합과 맞지 않는 지시는 경기에서 불리한 싸움으로 돌아옵니다. ★는 코치 추천.')}
        <div class="dr-tac-top">
          <div class="card"><div class="card-head"><h3>${$.G.team(my, 'xs')} ${$.UI.esc(my.short)} 조합 <small>${!ready && !played ? '챔피언 둘을 눌러 서로 바꿀 수 있습니다' : '우리 팀'}</small></h3></div>${champRow(us)}${this.bars(S, us)}</div>
          <div class="card dr-advice"><div class="card-head"><h3>코치 의견</h3><small>${$.UI.esc(this.coach(my).name)}</small></div>${adv.map(([t, x]: any) => `<p class="adv ${t}">${$.UI.esc(x)}</p>`).join('')}${ready ? '<em class="dr-saved">전술 확정됨</em>' : ''}</div>
          <div class="card"><div class="card-head"><h3>${$.G.team(ot, 'xs')} ${$.UI.esc(ot.short)} 조합 <small>상대</small></h3></div>${champRow(opp)}${this.bars(S, opp)}</div>
        </div>
        <div class="card"><div class="card-head"><h3>팀 지시</h3><div class="dr-presets">${Object.entries(this.TEAM_TAC).map(([id, x]: any) => `<button class="btn-ghost sm dr-pre ${T.team === id ? 'on' : ''}" data-pre="${id}" title="${$.UI.esc(x.d)}" ${ready ? 'disabled' : ''}>${x.n}${star(S.rec.team === id)}</button>`).join('')}</div></div>
          <div class="dr-ins">${Object.entries(this.INS).map(([key, [label, opts]]: any) => `<div class="dr-ins-row"><span>${label}</span><div class="seg">${opts.map(([v, n, d]: any) => `<button class="${I[key] === v ? 'on' : ''}" data-ins="${key}" data-v="${v}" title="${$.UI.esc(d || '')}" ${ready ? 'disabled' : ''}>${n}${star(R[key] === v)}</button>`).join('')}</div></div>`).join('')}</div>
        </div>
        <div class="card"><div class="card-head"><h3>포지션별 지시</h3></div>
          <div class="dr-rt">${$.G.ROLES.map((r: any) => { const x = S.picks[us].find((y: any) => y.role === r), p = x && $.Player.find(x.pid)?.p; return `
            <div class="dr-rt-row"><div class="dr-rt-who">${x ? $.SoloQ.ic(x.c) : ''}<div>${$.G.pos(r)} <b>${p ? $.UI.esc(p.name) : '공석'}</b><small>${x ? $.UI.esc($.Champions.byId[x.c].name) : ''}</small></div></div>
              <div class="dr-rt-opts">${this.ROLE_TAC[r].map(([id, n]: any) => `<button class="dr-opt sm ${T.roles[r] === id ? 'on' : ''}" data-role="${r}" data-v="${id}" ${ready ? 'disabled' : ''}><b>${n}${star(S.rec.roles[r] === id)}</b></button>`).join('')}</div></div>`; }).join('')}</div>
        </div>
        <div class="dr-tac-foot"><span class="dr-series">${S.series.bo > 1 ? `${$.Season.tag(S.series, S.game)} · ${$.UI.esc(my.short)} ${$.Season.seriesScore(S.series)[my.id] || 0} : ${$.Season.seriesScore(S.series)[ot.id] || 0} ${$.UI.esc(ot.short)}` : '단판'} · ★ 코치 추천</span>
          ${ready ? (() => {
            const over = played && $.Season.seriesOver(S.series), real = S.official || S.scrim;
            if (over) return `<span class="cr-dim">경기가 끝났습니다.</span><button class="btn-primary dr-done">${real ? '계속' : '밴픽 마치기'}</button>`;
            if (played) return `<span class="cr-dim">${S.game}${S.series.fixed ? '판이' : '세트가'} 끝났습니다.</span><button class="btn-primary dr-nextset">${S.game + 1}${S.series.fixed ? '판' : '세트'} 밴픽 →</button>`;
            return `<span class="cr-dim">밴픽·전술이 저장됐습니다.</span><button class="btn-primary dr-watch">${S.game}세트 경기 시작</button>${$.MatchLock.on() ? '' : '<button class="btn-ghost dr-done">밴픽 마치기</button>'}`;
          })()
          : `<button class="btn-ghost dr-rec">코치 추천대로</button><button class="btn-primary dr-ok">전술 확정 · 경기 시작 ▶</button>`}
        </div>
      </div>`;
    el.querySelector('.dr-tac').onclick = (e: any) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.swap) {   // 픽창 스왑
        const r = b.dataset.swap;
        if (!this._swap) this._swap = r;
        else if (this._swap === r) this._swap = null;
        else { const P = S.picks[us], a = P.find((x: any) => x.role === this._swap), c = P.find((x: any) => x.role === r); if (a && c) [a.c, c.c] = [c.c, a.c]; this._swap = null; }
        return this.tacticsView(el, S);
      }
      if (b.dataset.pre) { T.team = b.dataset.pre; T.ins = { ...this.PRESET[T.team], focus: I.focus }; }
      else if (b.dataset.ins) { T.ins = { ...I, [b.dataset.ins]: b.dataset.v }; }
      else if (b.dataset.role) T.roles[b.dataset.role] = b.dataset.v;
      else if (b.classList.contains('dr-rec')) { T.team = S.rec.team; T.roles = { ...S.rec.roles }; T.ins = { ...this.insOf(S.rec) }; }
      else if (b.classList.contains('dr-watch')) return $.Live.start(S);
      else if (b.classList.contains('dr-ok')) { if (!this.confirm(S)) return; return $.Live.start(S); }
      else if (b.classList.contains('dr-done')) {
        const real = S.official || S.scrim; $.App.state.draft = null;
        return real ? $.Router.go(S.official ? 'portal-overview' : 'training-scrims') : this.render(el);
      }
      // 라커룸 기록이 없을 때 (예전 저장): 진 팀이 블루로 다음 세트
      else if (b.classList.contains('dr-nextset')) {
        const lost = played.win !== my.id;
        this.start({ opp: ot.id, side: lost ? 'B' : 'R', mode: S.mode0 || S.mode, bo: S.series.bo, key: S.official ? S.series.key : null, continueSeries: true });
        return this.render(el);
      }
      else return;
      this.tacticsView(el, S);
    };
  },
};

// ---------- js/news.js ----------
export const News: Dict = {
  today() { return Clock.today(); },
  cat: 'all',
  CATS: { all: '전체', transfer: '이적시장', league: '리그', soloq: '솔랭', team: '우리 팀', patch: '패치' },

  async items() {
    await Promise.all([$.Portal.ready, $.Mastery.load(), $.Results.load(), $.Champions.load()]);
    const t = $.Roster.team(), today = this.today(), d = (n: any) => $.Store.addDays(today, -n);
    // 처음 실린 날을 저장해 두는 기사(패치·결산 등): 날이 지나도 날짜가 따라 움직이지 않는다
    const seen = (k: any) => (($.App.state.newsSeen ||= {})[k] ||= today);
    const out: any[] = [];
    // 진행 중인 국제대회 (실제)
    try {
    $.Schedule.events.filter((e: any) => e.past && e.end >= today).forEach((e: any) => out.push({
      cat: 'league', date: today, title: `${e.label}, ${$.Fmt.dayLabel(e.end)} 결승`, body: `${$.Sim.josa(e.label, '이', '가')} 막바지에 접어들었습니다. 결승이 끝나면 다음 날부터 스토브리그가 시작됩니다.`, link: '#portal-calendar',
    }));
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // FA 시장: 개장 2주 전에 예고, 개장일에 개장 기사 (날짜 고정)
    try {
    const stove = $.Schedule.events.find((e: any) => e.kind === 'stove' && e.end >= today && $.Store.addDays(e.start, -14) <= today);
    if (stove && today < stove.start) out.push({ cat: 'transfer', date: $.Store.addDays(stove.start, -14), title: `FA 시장 ${$.Fmt.dayLabel(stove.start)} 개장 예정`, body: `각 구단의 재계약 협상 마감이 다가오고 있습니다. 계약이 끝나는 선수들은 ${$.Fmt.dayLabel(stove.start)}부터 자유롭게 협상할 수 있습니다.`, link: '#recruit-fa' });
    else if (stove) out.push({ cat: 'transfer', date: stove.start, title: `FA 시장 개장 — ${$.Fmt.dayLabel(stove.end)}까지`, body: `스토브리그가 시작됐습니다. 계약이 끝난 선수들은 이제 어느 팀과도 협상할 수 있습니다. FA 시장은 ${$.Fmt.dayLabel(stove.end)}까지 열립니다.`, link: '#recruit-fa' });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 이적설: 계약 만료 10~30일 전(선수마다 고정)에 한 번 나온다. 이미 끝난 계약·무소속은 빼고
    try {
    const rumorDay = (p: any) => $.Store.addDays(p.contractEnd, -(10 + Math.floor($.G.rand(p.id + p.contractEnd, 'rd') * 21)));
    $.App.db.teams.flatMap((x: any) => x.players.map((p: any) => ({ p, t: x }))).filter(({ p, t: x }: any) => x.id !== t.id && !p.free && p.contractEnd && p.contractEnd > today && rumorDay(p) <= today)
      .sort((a: any, b: any) => $.Player.value(b.p, b.t) - $.Player.value(a.p, a.t)).slice(0, 6).forEach(({ p, t: x }: any) => {
        const to = $.App.db.teams.filter((y: any) => y.id !== x.id && !(typeof $.Fantasy !== 'undefined' && $.Fantasy.on() && y.id === $.App.state.teamId) && (y.rep || 2) >= (x.rep || 2) - 1)[Math.floor($.G.rand(p.id, 'rumor') * 6)] || $.App.db.teams[0];
        out.push({ cat: 'transfer', date: rumorDay(p), title: `[이적설] ${p.name}, ${$.Sim.josa(x.short, '과', '와')} 계약 만료 앞두고 ${to.short} 관심설`, body: `${x.name}의 ${$.G.ROLE_KO[p.role]} ${p.name}(${p.age}세)의 계약이 ${p.contractEnd.replace(/-/g, '.')}에 끝납니다. 업계에서는 ${$.Sim.josa(to.name, '이', '가')} 영입을 검토하고 있다는 이야기가 나옵니다.`, pid: p.id, link: '#recruit-fa' });
      });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 이적시장 오피셜 (다른 구단 AI 결과, 최근 30일)
    try {
    ($.App.state.market?.news || []).filter((n: any) => n.date >= d(30) && n.date <= today).forEach((n: any) => {
      const cat = /^\[(패치|패치 예고|메타)\]/.test(n.title) ? 'patch' : /^\[(결과|우승|이슈|이변|연승|연패|프리뷰|결승 프리뷰|개막|파워랭킹|주간 결산|최종 순위|국제|올프로|LCK 어워드|파이널 MVP|LPL|LCK컵|아시안게임|LCS Lock-In[^\]]*|[^\]]*스위스[^\]]*)\]/.test(n.title) ? 'league' : 'transfer';
      out.push({ cat, date: n.date, title: n.title, body: n.body, pid: n.pid, aw: n.aw, link: { patch: '#match-meta', league: '#match-results', transfer: '#recruit-fa' }[cat] });
    });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 일정 발표 예정
    try {
    const rel = $.Schedule.nextRelease(t.league);
    if (rel && $.Store.addDays(rel.pub, -21) <= today) out.push({ cat: 'league', date: $.Store.addDays(rel.pub, -21), title: `${rel.label} 대진 ${$.Fmt.dayLabel(rel.pub)}경 발표 예정`, body: `${$.Sim.josa(rel.label, '은', '는')} ${$.Fmt.dayLabel(rel.start)} 개막합니다. 대진과 경기 일정은 개막 약 ${rel.lead}일 전에 공개될 예정입니다.`, link: '#portal-fixtures' });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 솔랭 1위
    try {
    const sq = ($.SoloQ.cache || $.SoloQ.build()).ladder[0];
    if (sq) out.push({ cat: 'soloq', date: today, title: `${$.SoloQ.SERVER[t.league]} 서버 솔랭 1위는 '${sq.name}'`, body: `${sq.type === 'pro' ? `${sq.team.name}의 ${sq.name}` : `${$.SoloQ.TYPES[sq.type][0]} '${sq.name}'`}${$.Sim.josa(sq.name, '이', '가').slice(sq.name.length)} ${sq.lpNow.toLocaleString()} LP로 1위를 지키고 있습니다. 승률 ${$.SoloQ.wr(sq)}%.${sq.prodigy ? ' 프로팀 스카우트들의 관심도 쏠리고 있습니다.' : ''}`, link: '#training-soloq', pid: sq.player && sq.player.id });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 시그니처 조명
    try {
    const sigs = Object.entries($.Mastery.pools).flatMap(([pid, l]: any) => l.filter((e: any) => e.sig).map((e: any) => ({ pid, e })));
    const pick = sigs[Math.floor($.G.rand(today, 'sig') * sigs.length)];
    if (pick) { const hit = $.Player.find(pick.pid), c = $.Champions.byId[pick.e.c]; if (hit && c) out.push({ cat: 'league', date: today, title: `[분석] ${hit.p.name}의 ${c.name}, 최근 3시즌 ${pick.e.g}판 승률 ${$.Mastery.wr(pick.e)}%`, body: `${hit.t.name} ${hit.p.name}의 시그니처 챔피언 ${c.name}. 상대 팀들은 밴픽에서 이 챔피언을 먼저 의식할 수밖에 없습니다.`, pid: hit.p.id, link: '#match-meta' }); }
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 패치
    try {
    out.push({ cat: 'patch', date: seen('patch:' + $.Champions.meta.patch), title: `패치 ${$.Champions.meta.patch} 적용`, body: `새 시즌을 앞두고 패치 ${$.Sim.josa($.Champions.meta.patch, '이', '가')} 적용됐습니다. 프로 경기 픽 순위는 메타·패치 노트에서 확인할 수 있습니다.`, link: '#match-meta' });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 우리 팀
    try {
    const exp = t.players.filter((p: any) => !p.free && p.contractEnd && p.contractEnd > today && $.Player.days(p) <= 30);
    if (exp.length) out.push({ cat: 'team', date: $.Store.addDays(exp.map((p: any) => p.contractEnd).sort()[0], -30), title: `${t.short}, ${exp.map((p: any) => p.name).join('·')} 재계약 여부 주목`, body: `${t.name}의 ${exp.length}명이 곧 계약 만료를 맞습니다. 팬들의 시선이 재계약 협상에 쏠리고 있습니다.`, link: '#roster-contracts' });
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 감독 부임 기사 (커리어 시작일 · 팀을 옮긴 날)
    try {
    const mg = $.App.state.manager; if (mg) { const since = (($.App.state.jobs || []).at(-1) || {}).until || (mg.createdAt || Clock.START).slice(0, 10); out.push({ cat: 'team', date: since, hire: true, title: `[오피셜] ${t.name}, 신임 감독 ${mg.displayName || mg.name} 선임`, body: `${$.Sim.josa(t.name, '이', '가')} ${mg.displayName || mg.name} 감독과 계약했습니다. ${(({ 'ex-pro': '프로게이머', coach: '코치', analyst: '분석관', caster: '해설·방송인', amateur: '아마추어' }) as Dict)[mg.background.type] || '지도자'} 출신으로, 팬들의 관심이 쏠리고 있습니다.` }); }
    } catch (e: any) { console.warn('[news] 기사 묶음 제외', e); }
    // 최근 30일 기사만 (날짜가 고정된 기사는 시간이 지나면 자연히 내려간다)
    return out.filter((x: any) => x.date <= today && x.date >= d(30)).sort((a: any, b: any) => b.date.localeCompare(a.date));
  },

  shown: 40,
  ncm(x: any) { try { return $.Community.count(x.hire ? $.Community.hire() : $.Community.comments(x)); } catch (e: any) { console.warn('[news] 댓글', e); return 0; } },
  open: null,          // 열어 둔 기사 (날짜|제목)
  key(x: any) { return x.date + '|' + x.title; },
  OUTLETS: ['협곡일보', 'e스포츠 투데이', '리그 위클리', '게임 데일리', '소환사 신문'],
  REPORTERS: ['김하늘', '이도윤', '박서연', '최민재', '정유나', '한지호', '오세린', '강태민'],
  // 카드 · 기사 그림: 선수 사진 또는 팀 로고 (프로필로 넘어가는 링크는 걸지 않는다)
  visual(x: any, cls: any) {
    const F = $.Community.find(x), hit = x.pid && $.Player.find(x.pid);
    const t = (hit && hit.t && hit.t.id !== 'free' ? hit.t : null) || F.teams[0];
    // 사진을 못 불러오면 팀 로고(없으면 분류 글자)로 바꾼다
    const fb = t ? this.teamPic(t, cls) : `<div class="${cls} nw-logo"><b>${({ patch: '패치', soloq: '솔랭', league: 'LoL', transfer: 'FA', team: '팀' } as Dict)[x.cat] || 'LoL'}</b></div>`;
    if (hit && hit.p.photo) return `<img class="${cls}" src="${hit.p.photo}" alt="" referrerpolicy="no-referrer" loading="lazy" data-fb="${$.UI.esc(fb)}" onerror="this.outerHTML=this.dataset.fb">`;
    if (t) return fb;
    return `<div class="${cls} nw-logo"><b>${({ patch: '패치', soloq: '솔랭', league: 'LoL', transfer: 'FA', team: '팀' } as Dict)[x.cat] || 'LoL'}</b></div>`;
  },
  teamPic(t: any, cls: any) { return `<div class="${cls} nw-logo" style="--c:${t.color || '#334'}">${t.logo ? `<img src="${t.logo}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'${$.UI.esc(t.short)}'}))">` : `<b>${$.UI.esc(t.short)}</b>`}</div>`; },
  // 기사 본문: 리드 문단 + 종류별 배경 문단 + 핵심 정보
  article(x: any) {
    const k = $.Community.kind(x), F = $.Community.find(x), paras = [x.body || ''], facts: any[] = [];
    const p = F.p, t1 = F.teams[0], t2 = F.teams[1];
    const rank = (t: any) => { if (!t) return null; const cur = $.Results.current(t.league), rows = $.Results.officialTable(t.league, cur.ids), i = rows.findIndex((r: any) => r.t.id === t.id); return i >= 0 ? { n: i + 1, name: cur.name, r: rows[i] } : null; };
    const rv = t1 && t2 ? $.Rivalry.of(t1.id, t2.id) : null;
    if (k === 'win' && t1 && t2) {
      const a = rank(t1), b = rank(t2);
      if (a && b) paras.push(`현재 ${a.name} 순위는 ${t1.short} ${a.n}위(${a.r.w}승 ${a.r.l}패), ${t2.short} ${b.n}위(${b.r.w}승 ${b.r.l}패)입니다.`);
      const h = $.Results.h2h(t1.id, t2.id); if (h.length) { const w = h.filter((m: any) => $.Results.won(m, t1.id)).length; paras.push(`${String(Clock.START).slice(0, 4)}년 이후 두 팀의 상대 전적은 ${t1.short} 기준 ${w}승 ${h.length - w}패입니다.`); }
    }
    if (rv) paras.push(`두 팀의 맞대결은 '${rv.name}'${rv.alt ? `(${rv.alt})` : ''}${$.Sim.josa(rv.alt || rv.name, '으로', '로').slice((rv.alt || rv.name).length)} 불립니다. ${rv.desc}`);
    if (k === 'title' && t1) { const n = Object.values($.App.state.champs || {}).filter((id: any) => id === t1.id).length; paras.push(`${$.Sim.josa(t1.short, '은', '는')} ${String(Clock.START).slice(0, 4)}년 이후 ${n}번째 우승을 차지했습니다.${$.Rivalry.forTeam(t1.id).length ? ` 라이벌 ${$.Rivalry.forTeam(t1.id).map((r: any) => $.Schedule.team($.Rivalry.other(r, t1.id)).short).join('·')} 팬들의 속은 쓰릴 듯합니다.` : ''}`); }
    if (p && ['sign', 'fa', 'rumor', 'trade', 'rest', 'release', 'soloq', 'analysis'].includes(k)) {
      facts.push(['선수', `${p.name}${p.nativeName || p.realName ? ` (${p.nativeName || p.realName})` : ''}`], ['포지션', $.G.ROLE_KO[p.role] || '-'], ['나이', p.age ? p.age + '세' : '-'], ['국적', $.G.nationName(p.nation)], ['오버롤', p.ovr || '-']);
      if (F.pt && F.pt.id !== 'free') facts.push(['현 소속', F.pt.name]);
      if (p.contractEnd) facts.push(['계약 만료', p.contractEnd.replace(/-/g, '.')]);
      const sig = ($.Mastery.signatures ? $.Mastery.signatures(p.id) : []).map((e: any) => ($.Champions.byId[e.c] || {}).name).filter(Boolean);
      if (sig.length) facts.push(['시그니처', sig.join(', ')]);
      if ((k === 'sign' && $.Community.signKind(x) === 'join') || k === 'trade') paras.push(`${p.name}의 합류로 ${(F.teams.find((y: any) => y.id === (F.pt || {}).id) || t1 || { short: '새 팀' }).short}의 ${$.G.ROLE_KO[p.role] || ''} 자리는 한층 두터워졌습니다. 시즌이 시작되면 주전 경쟁 결과를 지켜볼 만합니다.`);
      if (k === 'rumor') paras.push('구단은 아직 공식 입장을 내지 않았습니다. 이적 시장에서는 이런 이야기가 오피셜로 이어지는 경우도, 소문으로 끝나는 경우도 많습니다.');
    }
    if (k === 'patch') { const list = (x.body || '').split(/ \/ |적용됐습니다\. /).slice(1).filter(Boolean); if (list.length) { paras.length = 1; paras[0] = (x.body || '').split('적용됐습니다.')[0] + '적용됐습니다. 바뀐 챔피언은 아래와 같습니다.'; facts.push(...list.map((l: any) => { const m = l.match(/^(.+?) ([▲▼]) (.+)$/); return m ? [m[1], `${m[2] === '▲' ? '<em class="up">▲ 버프</em>' : '<em class="dn">▼ 너프</em>'} ${$.UI.esc(m[3])}`] : ['', $.UI.esc(l)]; })); } }
    const seed = this.key(x), by = `${$.Community.pick(seed, 'o', this.OUTLETS)} ${$.Community.pick(seed, 'r', this.REPORTERS)} 기자`;
    return { paras: paras.filter(Boolean), facts, by, teams: F.teams.slice(0, 2), p, rv };
  },
  // 기사 하나가 깨져도(지난 선수 · 없어진 챔피언 등) 뉴스 화면 전체가 빈 화면이 되지 않게: 깨진 기사만 빼고 그린다
  async render(el: any) {
    try { await this.render0(el); } catch (e: any) {
      console.error('[news]', e);
      // 열어 둔 기사 하나가 깨진 경우: 그 기사만 닫고 목록으로 (예전에는 open이 남아 뉴스 화면이 계속 오류였다)
      if (this.open) { this.open = null; try { await this.render0(el); $.UI.toast('이 기사를 열지 못했습니다. 다른 기사는 그대로 볼 수 있습니다', 3500); return; } catch (e2: any) { e = e2; console.error('[news] 목록', e2); } }
      el.innerHTML = `<div class="cr-page">${$.Career.head('뉴스', 'e스포츠 소식')}<div class="card"><p>뉴스를 불러오지 못했습니다. 디스코드에 이 문구와 함께 제보해 주세요.</p><small class="muted">${$.UI.esc(String(e && e.message || e))}</small></div></div>`;
    }
  },
  async render0(el: any) {
    const items = (await this.items()).filter((x: any) => { try { this.visual(x, 'nw-ph'); $.Community.find(x); return true; } catch (e: any) { console.warn('[news] 기사 제외', x && x.title, e); return false; } });
    if (this.open) { const x = items.find((i: any) => this.key(i) === this.open); if (x) return this.read(el, x, items); this.open = null; }
    const all = items.filter((x: any) => this.cat === 'all' || x.cat === this.cat), list = all.slice(0, this.shown);
    const [hero, ...rest] = list;
    const card = (x: any, big: any = false) => `<button class="card nw-card ${big ? 'hero' : ''} ${x.aw && typeof $.AwardPost !== 'undefined' ? 'nw-aw-card' : ''}" data-k="${$.UI.esc(this.key(x))}">
        ${x.aw && typeof $.AwardPost !== 'undefined' ? $.AwardPost.poster(x.aw, big ? '' : 'sm') : this.visual(x, 'nw-ph')}
        <div class="nw-txt"><span class="nw-tag ${x.cat}">${this.CATS[x.cat]}</span><small>${$.Fmt.dayLabel(x.date)}</small>
        <b>${$.UI.esc(x.title)}</b><p>${$.UI.esc(x.body)}</p><small class="nw-cm">💬 댓글 ${this.ncm(x)}</small></div></button>`;
    el.innerHTML = `
      <div class="cr-page">
        ${$.Career.head('뉴스', 'e스포츠 소식 · 기사를 누르면 본문과 커뮤니티 반응을 볼 수 있습니다')}
        <div class="ch-bar"><div class="seg nw-cat">${Object.entries(this.CATS).map(([k, l]: any) => `<button class="${this.cat === k ? 'on' : ''}" data-c="${k}">${l}</button>`).join('')}</div></div>
        ${hero ? card(hero, true) : '<p class="ms-none">기사가 없습니다.</p>'}
        <div class="nw-grid">${rest.map((x: any) => card(x)).join('')}</div>
        ${all.length > list.length ? `<div class="nw-more-wrap"><button class="btn-ghost nw-more">더 보기 (${all.length - list.length}개 남음)</button></div>` : ''}
      </div>`;
    $.$('.nw-cat', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.cat = b.dataset.c; this.shown = 40; this.render(el); };
    const more = $.$('.nw-more', el); if (more) more.onclick = () => { this.shown += 40; this.render(el); };
    el.querySelectorAll('.nw-card').forEach((a: any) => a.onclick = () => { this.open = a.dataset.k; el.scrollTop = 0; this.render(el); });
  },
  // 기사 화면: 본문 · 핵심 정보 · 관련 바로가기 · 커뮤니티 반응 · 다른 기사
  read(el: any, x: any, items: any) {
    const A = this.article(x), list = x.hire ? $.Community.hire() : $.Community.comments(x), my = $.App.state.teamId;
    const others = items.filter((y: any) => y !== x).slice(0, 8);
    el.innerHTML = `
      <div class="cr-page nw-read">
        <div class="nw-read-top"><button class="btn-ghost nw-back">← 뉴스 목록</button></div>
        <div class="nw-read-grid">
          <article class="card nw-art">
            <div class="nw-art-meta"><span class="nw-tag ${x.cat}">${this.CATS[x.cat]}</span><small>${$.Fmt.dayLabel(x.date)} · ${$.UI.esc(A.by)}</small>${A.rv ? $.Rivalry.badge(A.rv) : ''}</div>
            <h1>${$.Links.text(x.title)}</h1>
            <div class="nw-art-hero">${x.aw && typeof $.AwardPost !== 'undefined' ? $.AwardPost.poster(x.aw) : A.teams.length >= 2 && !A.p ? A.teams.map((t: any) => this.teamPic(t, 'nw-big')).join('<b class="nw-vs">VS</b>') : this.visual(x, 'nw-big')}</div>
            ${A.paras.map((t: any) => `<p>${$.Links.text(t)}</p>`).join('')}
            ${A.facts.length ? `<dl class="nw-facts">${A.facts.map(([k, v]: any) => `<dt>${$.UI.esc(String(k))}</dt><dd>${typeof v === 'string' && v.includes('<em') ? v : $.Links.text(String(v))}</dd>`).join('')}</dl>` : ''}
            <div class="nw-rel">
              ${A.p ? `<button class="btn-ghost nw-go" data-pp-open="${A.p.id}">${$.UI.esc(A.p.name)} 프로필</button>` : ''}
              ${A.teams.map((t: any) => `<button class="btn-ghost nw-go" data-team="${t.id}">${$.UI.esc(t.short)} ${t.id === my ? '로스터' : '분석'}</button>`).join('')}
              ${x.link && x.link !== '#portal-news' ? `<button class="btn-ghost nw-go" data-link="${x.link}">관련 화면</button>` : ''}
            </div>
          </article>
          <aside class="card nw-side"><h4>다른 기사</h4>${others.map((y: any) => `<button class="nw-side-row" data-k="${$.UI.esc(this.key(y))}"><span class="nw-tag ${y.cat}">${this.CATS[y.cat]}</span><b>${$.UI.esc(y.title)}</b><small>${$.Fmt.dayLabel(y.date)}</small></button>`).join('')}</aside>
        </div>
        <section class="card nw-cm-box"><div class="card-head"><h3>커뮤니티 반응 <small>댓글 ${$.Community.count(list)}</small></h3></div>${$.Community.html(list || [])}</section>
      </div>`;
    $.$('.nw-back', el).onclick = () => { this.open = null; this.render(el); };
    el.querySelectorAll('.nw-side-row').forEach((b: any) => b.onclick = () => { this.open = b.dataset.k; el.scrollTop = 0; this.render(el); });
    el.querySelectorAll('.nw-go').forEach((b: any) => b.onclick = () => {
      if (b.dataset.ppOpen) return $.Player.open(b.dataset.ppOpen);
      if (b.dataset.team) { this.open = null; if (b.dataset.team === my) return $.Router.go('roster-first-team'); $.Match.oppId = b.dataset.team; return $.Router.go('match-opponent'); }
      if (b.dataset.link) { this.open = null; location.hash = b.dataset.link; }
    });
  },

  async messages(el: any) {
    await $.Portal.ready;
    el.innerHTML = '<div class="portal portal-full"><section class="msg-panel panel" id="msg-panel"></section></div>';
    $.Portal.renderMessages();
  },
};

// ---------- js/engine.js ----------
export const Inbox: Dict = {
  list() { return ($.App.state.inbox ||= []); },
  find(id: any) { return this.list().find((m: any) => m.id === id); },

  // msg: { from:{name,role}, subject, body, priority('normal'|'todo'|'urgent'), choices?, link?, required?, stop? }
  push(msg: any) {
    $.App.state.msgSeq = ($.App.state.msgSeq || 0) + 1;
    const m: Dict = {
      id: 'g' + $.App.state.msgSeq, date: Clock.today(), time: msg.time || Engine.clockTime(),
      priority: 'normal', read: false, isNew: true, ...msg,
    };
    // 같은 날 메시지는 시각 순서대로 (목록은 최신이 위)
    const L = this.list(), key = (x: any) => (x.date || '') + ' ' + (x.time || ''), i = L.findIndex((x: any) => key(x) <= key(m));
    i < 0 ? L.push(m) : L.splice(i, 0, m);
    Engine.today.push(m);
    return m;
  },

  // 답이 필요한(선택지가 있고 아직 안 고른) 메시지
  pending() { return this.list().filter((m: any) => m.choices && m.answered == null && !m.expired); },
  blocking() { return this.pending().filter((m: any) => m.required); },

  answer(id: any, i: any) {
    const m = this.find(id);
    if (!m || m.answered != null || m.expired) return;
    const c = m.choices[i];
    let out = c;
    // 결과가 확률로 갈리는 선택지: odds = 숫자 또는 관계 수치 이름(board 등, 0~100 → 확률)
    if (c.outcomes) {
      const p = typeof c.odds === 'number' ? c.odds : World.rel()[c.odds] / 100;
      out = $.G.rand($.App.state.seed + m.id, 'odds') < p ? c.outcomes[0] : c.outcomes[1];
    }
    if (typeof $.Rel !== 'undefined') $.Rel.why = m.subject;            // 관계 기록에 남길 이유
    const fx = World.apply(out.fx || {}, m.ctx || {});
    if (out.act) Engine.ACTS[out.act](m, out.arg);
    if (typeof $.Rel !== 'undefined') $.Rel.why = null;
    m.answered = i;
    m.done = true;
    m.reply = Events.fill(out.reply || '', m.ctx || {});
    m.fxText = fx;
  },
};

// ---------- js/engine.js ----------
export const World: Dict = {
  KEYS: { board: '이사회 신뢰', squad: '선수단 신뢰', fans: '팬 지지', media: '미디어 관계' },

  // 처음에는 감독 배경·평판으로 정한 값에서 출발
  rel() {
    if (!$.App.state.rel) {
      const base = $.Career.baseRelations($.App.state.manager);
      $.App.state.rel = Object.fromEntries(Object.keys(this.KEYS).map((k: any, i: any) => [k, base[i][1]]));
    }
    return $.App.state.rel;
  },
  morale() { return ($.App.state.morale ||= {}); },
  // 감독 평판 변화 기록 (커리어 › 감독 › 평판의 '평판 기록'에 보인다)
  repLog(label: any, v: any) { const L = ($.App.state.repLog ||= []); L.push([Clock.today(), String(label).slice(0, 60), v]); if (L.length > 200) L.splice(0, L.length - 200); },
  ledger() { return ($.App.state.ledger ||= []); },

  // fx: { board, squad, fans, media, rep, money, morale(대상 선수), moraleAll } → 바뀐 내용 문구
  apply(fx: any, ctx: any) {
    const out: any[] = [], r = this.rel(), clamp = (v: any) => Math.max(0, Math.min(100, v));
    Object.entries(fx).forEach(([k, v]: any) => {
      if (!v) return;
      const sign = v > 0 ? '+' : '';
      if (k in this.KEYS) { r[k] = clamp(r[k] + v); out.push(`${this.KEYS[k]} ${sign}${v}`); }
      else if (k === 'rep' && $.App.state.manager) { $.App.state.manager.reputation = clamp($.App.state.manager.reputation + v); World.repLog(ctx.rep || (typeof $.Rel !== 'undefined' && $.Rel.why) || (ctx.ledger || '').replace(/ 상금$/, '') || '기타', v); out.push(`감독 평판 ${sign}${v}`); }
      else if (k === 'money') { this.ledger().push({ date: Clock.today(), label: ctx.ledger || '기타', amount: v }); out.push(`구단 수입 ${sign}${$.Player.money(v / 1e8)} 원`); }
      else if (k === 'morale' && ctx.pid) { const m = this.morale(); m[ctx.pid] = (m[ctx.pid] || 0) + v * $.Coach.moraleMul($.Roster.team(), v);   /* 선수 관리 · 정신적 지주 */ out.push(`${ctx.player} 사기 ${sign}${v}`); }
      else if (k === 'moraleAll') { const m = this.morale(), f = $.Coach.moraleMul($.Roster.team(), v); $.Roster.team().players.forEach((p: any) => m[p.id] = (m[p.id] || 0) + v * f); out.push(`선수단 사기 ${sign}${v}`); }
    });
    return out.join(' · ');
  },
};

// ---------- js/engine.js ----------
export const Engine: Dict = {
  today: [],       // 오늘 새로 온 메시지
  daily: [],       // 매일 실행할 처리 (fn(today) → 멈출 이유 문자열 또는 없음)
  MAX_DAYS: 7,     // 아무 일이 없어도 한 번에 최대 일주일까지만
  busy: false,
  // 처리 연출 시간(ms): 시작 로딩 · 하루당 · 멈출 때 결과를 보여주는 시간
  DELAY: { start: 1300, day: 1900, stop: 2300 },
  delay(k: any) { return this.DELAY[k] * (({ slow: 1.6, normal: 1, fast: .45 } as Dict)[$.App.state.settings.simSpeed] || 1); },

  on(fn: any) { this.daily.push(fn); },
  // 메시지 시각: 그날 앞 메시지보다 10~40분 뒤 (첫 메시지는 9~11시)
  clockTime() {
    const d = Clock.today(), r = $.G.rand($.App.state.seed + d, 'time' + this.today.length), last = Inbox.list().filter((x: any) => x.date === d).map((x: any) => x.time || '').sort().at(-1);
    let min = last ? +last.slice(0, 2) * 60 + +last.slice(3, 5) + 10 + Math.floor(r * 4) * 10 : 9 * 60 + Math.floor(r * 12) * 10;
    min = Math.min(min, 23 * 60 + 50);
    return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  },
  rnd(salt: any) { return $.G.rand(($.App.state.seed || '') + '|' + Clock.today(), salt); },

  // 계속 버튼: 안에서 오류가 나면 아무 반응 없이 멈춰 보이던 것을, 오류 문구를 띄워 제보할 수 있게
  async continue() {
    try { return await this.continue0(); } catch (e: any) {
      console.error('[continue]', e); this.busy = false;
      $.UI.toast('날짜를 넘기지 못했습니다: ' + (e && e.message || e) + ' — 이 문구를 디스코드에 제보해 주세요', 8000);
    }
  },
  async continue0() {
    // 처리 중에 다시 누르면 그날까지만 처리하고 멈춘다
    if (this.busy) { this.stopReq = true; Proc.status('이 날짜까지만 처리하고 멈춥니다'); return; }
    if (!$.App.state.teamId) return;
    // 경기 중에는 날짜를 넘기지 않고 경기 화면으로 돌려보낸다
    if ($.MatchLock.on()) { $.Router.go($.MatchLock.home()); return; }
    const block = Inbox.blocking()[0];
    if (block) {
      $.UI.toast('먼저 답해야 하는 메시지가 있습니다');
      $.Portal.openId = block.id;
      $.Router.go('portal-messages');
      return;
    }
    // LCK컵 그룹 드래프트 날: 날짜를 넘기지 않고 드래프트 화면으로
    if (typeof $.CupDraft !== 'undefined' && $.CupDraft.todayLive()) { $.Router.go('match-cupdraft'); return; }
    // 경기날: 계속을 누르면 날짜를 넘기지 않고 경기(밴픽) 화면으로 간다
    if ($.Season.today()) { Draft.matchDay(); return; }
    if ($.Scrim.today()) { $.Scrim.go(); return; }
    this.busy = true; this.stopReq = false;
    let reason: any = null, days = 0;
    const got: any[] = [];
    try {
      await Promise.all([$.Portal.ready, Events.load(), $.Mastery.load(), $.Champions.load(), $.Results.load()]);
      Inbox.list().forEach((m: any) => m.isNew = false);
      await Proc.open();
      await new Promise((r: any) => setTimeout(r, this.delay('start'))); // 패널이 뜬 뒤 첫 처리까지 잠깐 로딩
      while (!reason && days < this.MAX_DAYS && !this.stopReq) {
        reason = this.step();
        days++;
        got.unshift(...[...this.today].reverse());
        $.$$('.tb-date').forEach((el: any) => el.textContent = $.Fmt.date(Clock.today()));
        await Proc.day(got, days, reason);
        await new Promise((r: any) => setTimeout(r, this.delay(reason ? 'stop' : 'day')));
      }
    } finally {
      this.busy = false;
      Proc.close();
    }
    if ($.SaveSystem.autosave()) console.info('[save] 자동 저장');
    await $.Portal.setTeam($.Roster.team());
    $.Nav.render($.Router.current());
    // 경기날·스크림 날에는 멈추기만 한다. 경기 준비를 마치고 [경기로]를 누르면 시작 (그때부터 경기가 끝날 때까지 잠김)
    if (typeof $.CupDraft !== 'undefined' && $.CupDraft.todayLive()) { $.UI.toast('오늘은 LCK컵 그룹 드래프트 날입니다', 3500); $.Router.go('match-cupdraft'); return; }
    if ($.Season.today()) { $.UI.toast(`${reason || '오늘은 경기날입니다'} · 준비가 끝나면 [경기로]를 누르세요`, 4000); return; }
    if ($.Scrim.today()) { $.UI.toast('오늘은 스크림 날입니다 · 준비가 끝나면 [스크림으로]를 누르세요', 4000); return; }
    $.UI.toast(reason || (this.stopReq ? '진행을 멈췄습니다' : `${days}일이 지났습니다`));
  },

  // 하루 진행. 멈춰야 하면 이유를 돌려준다.
  step() {
    this.today = [];
    Clock.set($.Store.addDays(Clock.today(), 1));
    let reason: any = null;
    for (const fn of this.daily) {
      try { const r = fn(Clock.today()); reason = reason || r; } catch (e: any) { console.error('[engine]', e); }
    }
    // 그날 처리 중에 대진이 채워진 우리 경기(플레이오프·국제대회)도 경기날로 멈춘다.
    // (경기일 확인이 대진 채우기보다 먼저 돌아서, 멈추지 않고 다음 날 코치가 대신 치르던 문제)
    if (!reason && typeof $.Season !== 'undefined') { const m = $.Season.today(); if (m) reason = `오늘 ${$.Schedule.opponent(m, $.App.state.teamId).short}전 경기날입니다`; }
    const important = this.today.find((m: any) => m.stop || m.priority !== 'normal' || m.choices);
    return reason || (important ? `새 메시지: ${important.subject}` : null);
  },

  flags() { return ($.App.state.flags ||= {}); },
  once(key: any) { const f = this.flags(); if (f[key]) return false; f[key] = Clock.today(); return true; },

  // 선택지에 붙는 코드 동작
  ACTS: {
    link(m: any, route: any) { $.Router.go(route); },
    scrimAccept(m: any, a: any) { ($.App.state.scrims ||= []).push({ id: 's' + Date.now().toString(36) + a.team, team: a.team, date: Clock.today(), sets: 3, status: 'accepted', on: a.on, incoming: true }); },   /* id를 바로 붙인다: 예전에는 다음 날 처리 때 붙어서, 당일 수락한 스크림은 [스크림으로]를 눌러도 밴픽에 못 들어가고 날짜도 못 넘겼다 (베타 제보) */
    promise(m: any, a: any) { ($.App.state.promises ||= []).push({ pid: m.ctx.pid, kind: a, date: Clock.today(), due: $.Store.addDays(Clock.today(), 60) }); },
    budgetAsk(m: any, ok: any) { if (ok) World.ledger().push({ date: Clock.today(), label: '이사회 추가 예산', amount: 500000000 }); },
    academy(m: any) { $.Squad.addGen(JSON.parse(JSON.stringify(m.ctx.acc)), 'academy'); $.Squad.apply(); },
    interview(m: any) { const a = $.Career.apps()[m.ctx.tid]; if (a) { a.status = '면접 예정'; a.on = $.Store.addDays(Clock.today(), 2); } },
    declineJob(m: any) { const a = $.Career.apps()[m.ctx.tid]; if (a) a.status = '거절함'; },
    takeJob(m: any) { Engine.switchTeam($.Schedule.team(m.ctx.tid)); },
  },

  switchTeam(t: any) {
    const old = $.Roster.team();
    ($.App.state.jobs ||= []).push({ team: old.id, until: Clock.today() });
    $.App.state.teamId = t.id;
    $.App.state.applications = {};
    $.App.state.rel = null; World.rel();
    $.App.state.morale = {};
    $.App.state.squad = {}; $.App.state.clTable = null;   // 성장 기록(App.state.dev)은 리그 전체 선수 것이라 지우지 않는다 // 하부 선수단은 옛 구단에 남는다 (생성 유스는 소속(org)이 있어 그대로 둔다 — 비우면 리그 전체 아카데미가 사라졌다)
    $.Squad.apply();
    $.Contract.grace(t);   // 부임하자마자 계약이 끝나는 선수는 열흘 유예
    Inbox.push({ from: { name: `${t.short} 사무국장`, role: 'board' }, subject: `${t.name} 감독 부임을 환영합니다`, priority: 'urgent', stop: true,
      body: `${t.name} 구단을 대표해 환영 인사를 드립니다.\n\n이사회의 기대는 '${t.boardGoal || '좋은 성적'}'입니다. 선수단과 코칭스태프 소개는 로스터 화면에서 확인해 주십시오.` });
  },
};

// ---------- js/engine.js ----------
export const Proc: Dict = {
  el: null,
  newsIdx: 0,

  async open() {
    this.close();
    this.news = await News.items();
    this.newsIdx = 0;
    const el = document.createElement('div');
    el.className = 'proc-back';
    el.innerHTML = `
      <div class="proc">
        <div class="proc-title">처리 중<span class="proc-status"></span></div>
        <div class="proc-grid">
          <div class="proc-left">
            <div class="proc-day"></div>
            <div class="proc-msgs"><h4>수신한 메시지</h4><div class="proc-msg-list"><p class="proc-none">아직 새 메시지가 없습니다</p></div></div>
          </div>
          <div class="proc-right">
            <div class="proc-news"></div>
            <div class="proc-cal"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));
    this.el = el;
    $.$$('.btn-continue').forEach((b: any) => { b.classList.add('busy'); b.dataset.label = b.firstChild.textContent; b.firstChild.textContent = '처리 중 '; b.style.setProperty('--p', '0%'); });
    this.drawDay(null);
    this.drawCal();
  },

  close() {
    $.$$('.btn-continue').forEach((b: any) => { b.classList.remove('busy'); if (b.dataset.label) b.firstChild.textContent = b.dataset.label; });
    if (!this.el) return;
    const el = this.el; this.el = null;
    el.classList.remove('on');
    setTimeout(() => el.remove(), 250);
  },

  status(t: any) { const s = this.el && $.$('.proc-status', this.el); if (s) s.textContent = ' · ' + t; },

  async day(got: any, n: any, reason: any) {
    if (!this.el) return;
    $.$$('.btn-continue').forEach((b: any) => b.style.setProperty('--p', Math.min(100, n / Engine.MAX_DAYS * 100) + '%'));
    // 뉴스는 날짜가 바뀌면 새로 만들고 하루에 한 건씩 넘긴다
    this.news = await News.items();
    this.newsIdx++;
    this.drawDay(reason);
    this.drawMsgs(got);
    this.drawNews();
    this.drawCal();
  },

  drawDay(reason: any) {
    const t = $.Roster.team(), d = Clock.today();
    const nm = $.Schedule.next(t.id, d);
    let next: any;
    if (nm) {
      const o = $.Schedule.opponent(nm, t.id), ev = $.Schedule.eventOf(nm);
      next = `<small>다음 경기</small><span>${$.G.team(o, 'xs')} ${$.UI.esc(o.short)} (${nm.t1 === t.id ? '홈' : '원정'}) · ${$.Fmt.daysBetween(d, nm.t) || '오늘'}${$.Fmt.daysBetween(d, nm.t) ? '일 내' : ''}</span><span class="proc-sub">${$.UI.esc(ev.short || ev.label)}</span>`;
    } else {
      const e = $.Schedule.firstEvent(t.league);
      next = e ? `<small>다음 대회</small><span>${$.UI.esc(e.label)}</span><span class="proc-sub">개막까지 ${$.Fmt.daysBetween(d, e.start)}일 · 일정 발표 전</span>` : '<small>다음 경기</small><span>일정 없음</span>';
    }
    $.$('.proc-day', this.el).innerHTML = `
      <div class="proc-date"><b>${$.Fmt.dayLabel(d)}</b>${reason ? '<i class="proc-stop">멈춤</i>' : '<i class="proc-spin"></i>'}</div>
      <div class="proc-next">${next}</div>
      ${reason ? `<div class="proc-reason">${$.UI.esc(reason)}</div>` : ''}`;
    $.$('.proc-day', this.el).style.setProperty('--c', t.color || '#c8a24a');
  },

  drawMsgs(got: any) {
    if (!got.length) return;
    const groups: Dict = {};
    got.forEach((m: any) => (groups[m.date] = groups[m.date] || []).push(m));
    $.$('.proc-msg-list', this.el).innerHTML = Object.entries(groups).map(([date, ms]: any) => `
      <div class="proc-msg-day">${$.Fmt.dayLabel(date)}</div>
      ${ms.map((m: any) => `<div class="proc-msg pr-${m.priority}"><span>${$.UI.esc(m.from.name)}</span><b>${$.UI.esc(m.subject)}</b><time>${m.time}</time></div>`).join('')}`).join('');
  },

  drawNews() {
    const list = this.news || [];
    if (!list.length) return;
    const x = list[this.newsIdx % list.length];
    const hit = x.pid && $.Player.find(x.pid);
    const team = hit ? hit.t : $.Roster.team();
    $.$('.proc-news', this.el).innerHTML = `
      <div class="proc-news-img" style="--c:${team.color || '#334'}">${hit && hit.p.photo ? $.G.face(hit.p, 'proc-face') : $.G.team(team, 'xl')}</div>
      <div class="proc-news-txt"><span class="nw-tag ${x.cat}">${News.CATS[x.cat]}</span>
        <b>${$.UI.esc(x.title)}</b><p>${$.UI.esc(x.body)}</p>
        <small>${$.Fmt.dayLabel(x.date)} · ${$.UI.esc(team.name)}</small></div>`;
    const n = $.$('.proc-news', this.el);
    n.classList.remove('flip'); void n.offsetWidth; n.classList.add('flip');
  },

  drawCal() {
    const t = $.Roster.team(), d = Clock.today();
    const days = $.Portal.week(d, t, 2);
    $.$('.proc-cal', this.el).innerHTML = `
      <h4>${Clock.year(d)} 달력</h4>
      <div class="proc-cal-grid">${$.Fmt.DOW.slice(1).concat('일').map((w: any) => `<span class="proc-dow">${w}</span>`).join('')}
        ${days.map((x: any) => `<div class="proc-cell ${x.date === d ? 'today' : x.date < d ? 'past' : ''}">
          <span>${+x.date.slice(8) === 1 || x === days[0] ? `${+x.date.slice(5, 7)}월 ` : ''}${+x.date.slice(8)}</span>
          <div>${x.events.map((e: any) => `<i class="ev ev-${e.type}" title="${$.UI.esc(e.label)}">${$.Icons.event[e.type] || ''}</i>`).join('')}</div>
          ${x.events.filter((e: any) => e.type !== 'training').map((e: any) => `<small>${$.UI.esc(e.label)}</small>`).join('')}
        </div>`).join('')}</div>`;
  },
};

// ---------- js/engine.js ----------
export const Events: Dict = {
  defs: null,
  MEDIA: ['협곡일보', 'e스포츠 투데이', '게임인사이트', '롤포커스', '스포츠 아레나'],   // 가상 매체 (실제 언론사 이름으로 기사를 지어내지 않는다)

  async load() {
    if (this.defs) return this.defs;
    try { this.defs = (await fetch('data/events.json').then((r: any) => r.json())).events; }
    catch (e: any) { console.warn('[events] 로드 실패', e); this.defs = []; }
    return this.defs;
  },

  stove(d: any) { return $.Schedule.events.some((e: any) => e.kind === 'stove' && e.start <= d && d <= e.end); },
  matchOn(d: any) { const t = $.Roster.team(); return $.Schedule.matches.some((m: any) => (m.t1 === t.id || m.t2 === t.id) && m.t.slice(0, 10) === d); },

  COND: {
    stove: (d: any) => Events.stove(d),
    season: (d: any) => !Events.stove(d),
    noMatch: (d: any) => !Events.matchOn(d) && !Events.matchOn($.Store.addDays(d, 1)),
    hasExpiring: () => $.Roster.team().players.some((p: any) => { const x = $.Player.days(p); return x != null && x >= 0 && x <= 30; }),
    hasSub: () => $.Roster.team().players.some((p: any) => p.sub),
    boardLow: () => World.rel().board < 45,
  },

  PICK: {
    player: (r: any, t: any) => t.players.filter((p: any) => !p.sub),
    expiring: (r: any, t: any) => t.players.filter((p: any) => { const x = $.Player.days(p); return x != null && x >= 0 && x <= 30; }),
    sub: (r: any, t: any) => t.players.filter((p: any) => p.sub),
    star: (r: any, t: any) => [...t.players.filter((p: any) => !p.sub)].sort((a: any, b: any) => $.Player.value(b, t) - $.Player.value(a, t)).slice(0, 2),
  },

  ctx(def: any, today: any) {
    const t = $.Roster.team(), r = (s: any) => Engine.rnd(def.id + s);
    const pick = (arr: any) => arr[Math.floor(r(arr.length + '') * arr.length)];
    const ctx: Dict = {
      myTeam: t.name, myShort: t.short, season: $.Schedule.season(), media: pick(this.MEDIA),
      coach: ((t.staff || [])[1] || (t.staff || [])[0] || {}).name || '코치', ledger: def.ledger,
    };
    if (def.pick) {
      const p = pick(this.PICK[def.pick](r, t));
      if (!p) return null;
      Object.assign(ctx, { pid: p.id, player: p.name, role: $.G.ROLE_KO[p.role] });
    }
    if (def.team) {
      const o = pick($.App.db.teams.filter((x: any) => x.league === t.league && x.id !== t.id));
      Object.assign(ctx, { tid: o.id, team: o.name, teamShort: o.short, on: $.Store.addDays(today, 1 + Math.floor(r('on') * 3)) });
      ctx.onLabel = $.Fmt.dayLabel(ctx.on);
    }
    return ctx;
  },

  // {player}이(가) · {team}과(와) 처럼 빈칸 뒤 조사는 채운 말에 맞춘다
  fill(s: any, ctx: any) {
    const P: Dict = { '이(가)': ['이', '가'], '을(를)': ['을', '를'], '은(는)': ['은', '는'], '과(와)': ['과', '와'], '(으)로': ['으로', '로'] };
    return String(s).replace(/\{(\w+)\}(이\(가\)|을\(를\)|은\(는\)|과\(와\)|\(으\)로)?/g, (m: any, k: any, j: any) => !(k in ctx) ? m : j ? $.Sim.josa(ctx[k], ...P[j]) : ctx[k]);
  },

  // 하루에 무작위 이벤트는 최대 하나
  run(today: any) {
    if ($.App.state.unemployed) return;                             // 무직이면 구단 이벤트는 오지 않는다
    if (!this.defs) { this.load(); return; }                     // 이벤트 목록을 아직 못 읽었으면 오늘은 건너뛴다
    const last = ($.App.state.evLast ||= {});
    const FZ = typeof $.Fantasy !== 'undefined' && $.Fantasy.on(), FZ_OFF = ['player-contract-talk', 'board-checkin', 'rumor-poach'];   // 판타지: 계약 · 이사회 · 영입설 이벤트 없음
    const ok = this.defs.filter((d: any) => !(FZ && FZ_OFF.includes(d.id)) && (d.cond || []).every((c: any) => this.COND[c](today))
      && (!d.once || !last[d.id]) && (!last[d.id] || $.Fmt.daysBetween(last[d.id], today) >= (d.cooldown || 14)));
    for (const def of ok) {
      if (Engine.rnd(def.id) >= def.chance) continue;
      const ctx = this.ctx(def, today);
      if (!ctx) continue;
      last[def.id] = today;
      const f = (s: any) => this.fill(s, ctx);
      Inbox.push({
        from: { name: f(def.from.name), role: def.from.role }, subject: f(def.subject), body: f(def.body),
        priority: def.priority || 'normal', link: def.link, required: def.required, ctx, ev: def.id,
        choices: def.choices && def.choices.map((c: any) => ({ ...c, label: f(c.label), arg: c.arg === '$team' ? { team: ctx.tid, on: ctx.on } : c.arg })),
      });
      return;
    }
  },
};

// ---------- js/engine.js ----------
export const KEEP_ACTS = ['optExercise', 'optDecline', 'negSign', 'interview', 'declineJob', 'takeJob', 'mgrExtend', 'mgrSign', 'mgrRenew', 'mgrLeave'];

// ---------- js/results.js ----------
export const CompResults: Dict = {
  league: null, eventId: null, status: 'done', teamId: 'all',

  rec(m: any) { return ($.App.state.season || {})[m.id]; },
  events(league: any) {
    const Y = $.Schedule.season();
    return $.Schedule.events.filter((e: any) => e.league === league && e.kind !== 'stove' && e.kind !== 'event' && (e.year === Y || e.past) && $.Schedule.all.some((m: any) => m.event === e.id))
      .sort((a: any, b: any) => a.start.localeCompare(b.start));
  },
  // 기본 대회: 결과가 있는 가장 최근 대회 (없으면 가장 가까운 대회)
  pickEvent(league: any) {
    const evs = this.events(league); if (!evs.length) return null;
    const played = evs.filter((e: any) => $.Schedule.all.some((m: any) => m.event === e.id && this.rec(m)));
    return (played[played.length - 1] || evs.find((e: any) => e.end >= Clock.today()) || evs[0]).id;
  },
  // 이변: 전력(주전 OVR 등) 차이가 3 이상 나는 약팀이 이겼을 때
  upset(m: any) {
    const r = this.rec(m); if (!r) return false;
    const w = r.w === 1 ? r.t1 : r.t2, l = r.w === 1 ? r.t2 : r.t1;
    try { return $.Season.pw(l) - $.Season.pw(w) >= 3; } catch (e: any) { return false; }
  },
  team(id: any, cls: any, win: any) {
    const t = $.Schedule.team(id);
    if (!t) return `<span class="fx-team tbd ${cls}"><i class="fx-tbd">?</i><b>미정</b></span>`;
    return `<span class="fx-team ${cls} ${win === true ? 'cr-win' : win === false ? 'cr-lose' : ''}">${$.G.team(t, 'xs')}<b>${$.UI.esc(t.short)}</b></span>`;
  },

  async render(el: any) {
    el.innerHTML = '<div class="placeholder-view"><p>대회 결과를 불러오는 중…</p></div>';
    await $.Portal.ready; await $.Schedule.load(); await $.Champions.load();
    const my = $.Roster.team();
    this.league ||= my.league;
    const evs = this.events(this.league);
    if (!evs.some((e: any) => e.id === this.eventId)) this.eventId = this.pickEvent(this.league);
    const teams = $.App.db.teams.filter((t: any) => this.league === 'INTL' ? $.Schedule.all.some((m: any) => m.event === this.eventId && (m.t1 === t.id || m.t2 === t.id)) : t.league === this.league).sort((a: any, b: any) => a.short.localeCompare(b.short));
    if (this.teamId !== 'all' && !teams.some((t: any) => t.id === this.teamId)) this.teamId = 'all';
    el.innerHTML = `
      <div class="fx-page">
        <div class="fx-main">
          <div class="card rs-head">
            <div class="rs-title"><h2>대회 결과 <small>${$.Schedule.season()} 시즌</small></h2>
              <span>다른 팀 경기까지 모든 결과를 봅니다 · 경기를 누르면 세트별 리포트</span></div>
            <div class="rs-stats cr-sum"></div>
          </div>
          <div class="ch-bar">
            <div class="seg cr-lg">${['LCK', 'LPL', 'LEC', 'LCS', 'INTL'].map((l: any) => `<button class="${this.league === l ? 'on' : ''}" data-l="${l}">${l === 'INTL' ? '국제대회' : l}</button>`).join('')}</div>
            <select class="ch-sort cr-ev">${evs.map((e: any) => `<option value="${e.id}" ${this.eventId === e.id ? 'selected' : ''}>${$.UI.esc(e.label)}</option>`).join('') || '<option>대회 없음</option>'}</select>
            <select class="ch-sort cr-tm"><option value="all">모든 팀</option>${teams.map((t: any) => `<option value="${t.id}" ${this.teamId === t.id ? 'selected' : ''}>${$.UI.esc(t.name)}</option>`).join('')}</select>
            <div class="seg cr-st">${[['done', '결과'], ['next', '예정'], ['all', '전체']].map(([k, n]: any) => `<button class="${this.status === k ? 'on' : ''}" data-s="${k}">${n}</button>`).join('')}</div>
          </div>
          <div class="fx-list cr-list"></div>
        </div>
        <aside class="card fx-side cr-side"></aside>
      </div>`;
    $.$('.cr-lg', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.league = b.dataset.l; this.eventId = null; this.teamId = 'all'; this.render(el); };
    $.$('.cr-ev', el).onchange = (e: any) => { this.eventId = e.target.value; this.render(el); };
    $.$('.cr-tm', el).onchange = (e: any) => { this.teamId = e.target.value; this.draw(el); };
    $.$('.cr-st', el).onclick = (e: any) => { const b = e.target.closest('button'); if (!b) return; this.status = b.dataset.s; $.$$('.cr-st button', el).forEach((x: any) => x.classList.toggle('on', x === b)); this.draw(el); };
    $.$('.cr-list', el).onclick = (e: any) => { const r = e.target.closest('[data-mid]'); if (r) { e.stopPropagation(); this.report(r.dataset.mid); } };
    $.$('.cr-side', el).onclick = (e: any) => { const r = e.target.closest('[data-mid]'), p = e.target.closest('[data-pid]'); if (r) this.report(r.dataset.mid); else if (p) $.Player.open(p.dataset.pid); };
    this.draw(el);
  },

  draw(el: any) {
    const my = $.App.state.teamId, all = $.Schedule.all.filter((m: any) => m.event === this.eventId && !m.dead && !m.void);
    let list = all.filter((m: any) => this.teamId === 'all' || m.t1 === this.teamId || m.t2 === this.teamId);
    if (this.status === 'done') list = list.filter((m: any) => this.rec(m));
    if (this.status === 'next') list = list.filter((m: any) => !this.rec(m));
    list.sort((a: any, b: any) => this.status === 'done' ? b.t.localeCompare(a.t) || b.order - a.order : a.t.localeCompare(b.t));   // 결과는 최근 경기부터
    const done = all.filter((m: any) => this.rec(m)), ev = $.Schedule.byEvent[this.eventId];
    $.$('.cr-sum', el).innerHTML = `<div><span class="k">치른 경기</span><b>${done.length} / ${all.length}</b></div><div><span class="k">이변</span><b>${done.filter((m: any) => this.upset(m)).length}</b></div><div><span class="k">기간</span><b>${ev ? ev.start.slice(5).replace('-', '.') + '–' + ev.end.slice(5).replace('-', '.') : '-'}</b></div>`;
    let lastMonth = '', lastDay = '';
    $.$('.cr-list', el).innerHTML = list.length ? list.map((m: any) => {
      const r = this.rec(m), ym = m.t.slice(0, 7), day = m.t.slice(0, 10);
      const head = ym !== lastMonth ? `<h3 class="fx-month">${+ym.slice(0, 4)}년 ${+ym.slice(5, 7)}월</h3>` : '';
      const dayCell = day !== lastDay ? `<div class="fx-day"><b>${+day.slice(8)}</b><span>${$.Fmt.dow(day)}</span></div>` : '<div class="fx-day"></div>';
      lastMonth = ym; lastDay = day;
      const t1 = r ? r.t1 : m.t1, t2 = r ? r.t2 : m.t2, w1 = r ? r.w === 1 : null;
      return `${head}
        <div class="fx-row cr-row ${t1 === my || t2 === my ? 'mine' : ''} ${r ? 'played' : ''}" ${r ? `data-mid="${m.id}"` : ''}>
          ${dayCell}
          <span class="fx-time num">${m.t.slice(11, 16)}</span>
          <span class="fx-tab cr-tab">${$.UI.esc($.G.tab(m.tab))}</span>
          <div class="fx-vs">${this.team(t1, 'l', r ? w1 : null)}${r ? `<b class="fx-score">${r.s1} : ${r.s2}</b>` : '<i>vs</i>'}${this.team(t2, 'r', r ? !w1 : null)}</div>
          <span class="fx-bo">Bo${m.bo}</span>
          <span class="cr-tag">${r ? (this.upset(m) ? '<em class="cr-upset">이변</em>' : '') + '<i class="cr-go">리포트 ›</i>' : ''}</span>
        </div>`;
    }).join('') : `<div class="card fx-empty"><b>${this.status === 'done' ? '아직 치른 경기가 없습니다' : '남은 경기가 없습니다'}</b>${ev && !$.Schedule.released(ev) ? `<span>${$.UI.esc(ev.short)} 대진은 ${$.Fmt.dayLabel(ev.pub)}경 발표됩니다.</span>` : ''}</div>`;
    $.$('.cr-side', el).innerHTML = this.side(all, done);
  },

  // 오른쪽: 이 대회 순위(정규 단계) · 이변 · 최다 POG
  side(all: any, done: any) {
    const ev = $.Schedule.byEvent[this.eventId]; if (!ev) return '';
    let html = `<h3 class="fx-side-h ev-link" data-ev="${ev.id}" title="대회 페이지 (순위 · 대진표)">${$.UI.esc(ev.label)} ›</h3>`;
    if (ev.kind === 'regular' && ev.league !== 'INTL') {
      const rows = $.Results.table(ev.league, [ev.id]).slice(0, 10), my = $.App.state.teamId;
      html += rows.length ? `<h4>순위</h4><table class="rs-table cr-mini"><tbody>${rows.map((r: any, i: any) => `<tr class="${r.t.id === my ? 'mine' : ''}"><td class="num">${i + 1}</td><td><span class="fx-team">${$.G.team(r.t, 'xs')}<b>${$.UI.esc(r.t.short)}</b></span></td><td class="num">${r.w}-${r.l}</td><td class="num ${r.sw - r.sl > 0 ? 'good' : r.sw - r.sl < 0 ? 'bad' : ''}">${r.sw - r.sl > 0 ? '+' : ''}${r.sw - r.sl}</td></tr>`).join('')}</tbody></table>` : '';
    }
    const champ = done.length === all.length && all.length ? (() => { const f = [...all].sort((a: any, b: any) => b.t.localeCompare(a.t))[0], r = this.rec(f); return r && /final|결승/i.test(f.tab || '') ? $.Schedule.team(r.w === 1 ? r.t1 : r.t2) : null; })() : null;
    if (champ) html += `<div class="cr-champ">🏆 우승 <span class="fx-team">${$.G.team(champ, 'xs')}<b>${$.UI.esc(champ.name)}</b></span></div>`;
    const ups = done.filter((m: any) => this.upset(m)).sort((a: any, b: any) => b.t.localeCompare(a.t)).slice(0, 5);
    html += `<h4>이변 <small>${ups.length ? '' : '없음'}</small></h4>${ups.map((m: any) => { const r = this.rec(m); return `<div class="fx-row compact cr-row played" data-mid="${m.id}"><span class="fx-time num">${m.t.slice(5, 10).replace('-', '.')}</span><div class="fx-vs">${this.team(r.t1, 'l', r.w === 1)}<b class="fx-score">${r.s1} : ${r.s2}</b>${this.team(r.t2, 'r', r.w === 2)}</div></div>`; }).join('')}`;
    const pog: Dict = {};
    done.forEach((m: any) => (this.rec(m).games || []).forEach((g: any) => { if (g.mvp) pog[g.mvp] = (pog[g.mvp] || 0) + 1; }));
    const top = Object.entries(pog).sort((a: any, b: any) => b[1] - a[1]).slice(0, 5);
    if (top.length) html += `<h4>POG 순위</h4>${top.map(([pid, n]: any) => { const x = $.Player.find(pid); return `<div class="cr-pog" data-pid="${pid}">${x ? $.G.team(x.t, 'xs') : ''}<b>${$.UI.esc(x ? x.p.name : pid)}</b><span class="num">${n}회</span></div>`; }).join('')}`;
    return html;
  },

  // 빠른 시뮬(다른 팀끼리)은 밴픽 기록이 없다: 처음 리포트를 열 때 그 경기 두 팀 코치가 했을 법한 밴픽을 한 번 만들어 둔다
  fillPicks(m: any, r: any) {
    if (typeof Draft === 'undefined') return;
    const prev: any[] = [];
    r.games.forEach((g: any, i: any) => {
      if ((!g.picks || !g.picks.B.length) && g.s && g.s.length === 10 && g.s.every((x: any) => x[1])) { g.picks = { B: g.s.slice(0, 5).map((x: any) => x[1]), R: g.s.slice(5).map((x: any) => x[1]) }; }
      if (!g.picks || !g.picks.B.length) {
        try {
          const series: Dict = { key: 'view:' + m.id, bo: m.bo || 1, games: prev.map((x: any) => ({ game: x.game, picks: x.picks, result: {} })) };
          const S = Draft.make({ series, teams: g.teams || { B: r.t1, R: r.t2 }, us: null, official: false });
          Draft.auto(S);
          g.picks = { B: S.picks.B.map((p: any) => p.c), R: S.picks.R.map((p: any) => p.c) }; g.pp = { B: S.picks.B.map((p: any) => p.pid), R: S.picks.R.map((p: any) => p.pid) }; g.gen = 1;
        } catch (e: any) { g.picks = { B: [], R: [] }; }
      }
      prev.push({ game: i + 1, picks: { B: g.picks.B.map((c: any) => ({ c })), R: g.picks.R.map((c: any) => ({ c })) } });
    });
  },

  report(mid: any) {
    const m = $.Schedule.all.find((x: any) => x.id === mid), r = m && this.rec(m); if (!r) return;
    this.fillPicks(m, r);
    const t1 = $.Schedule.team(r.t1), t2 = $.Schedule.team(r.t2), ev = $.Schedule.eventOf(m), nm = (id: any) => { const x = $.Player.find(id); return x ? x.p.name : '?'; };
    const sets = (r.games || []).map((g: any, i: any) => {
      const teams = g.teams || { B: r.t1, R: r.t2 }, k = g.k || { B: 0, R: 0 }, side = (s: any) => $.Schedule.team(teams[s]);
      const won = (s: any) => teams[s] === g.win;
      const stats = g.s && g.s.length ? g.s : null;
      const lane = (s: any) => (g.picks && g.picks[s] || []).map((c: any, j: any) => {
        const st = stats && stats.find((x: any) => x[1] === c), pid = !st && g.pp && g.pp[s][j];
        return `<div class="cr-pk">${$.SoloQ.ic(c)}<span>${st ? `<b>${$.UI.esc($.Player.find(st[0]) ? nm(st[0]) : st[6] || '?')}</b><small class="num">${st[2]}/${st[3]}/${st[4]} · CS ${st[5]}${st[7] ? ` · DPM ${Math.round(st[7] / Math.max(1, (g.t || 1800) / 60))}` : ''} · ${$.UI.esc(($.Champions.byId[c] || {}).name || '')}</small>` : `${pid ? `<b>${$.UI.esc(nm(pid))}</b>` : ''}<small>${$.UI.esc(($.Champions.byId[c] || {}).name || '')}</small>`}</span></div>`;
      }).join('');
      return `<div class="cr-set">
        <div class="cr-set-h"><b>${i + 1}세트</b><span class="num">${$.Sim.clock(g.t || 0)}</span><span>POG <b>${$.UI.esc(g.mvp ? nm(g.mvp) : '-')}</b></span></div>
        <div class="cr-set-b">
          <div class="cr-side-col ${won('B') ? 'w' : 'l'}"><div class="cr-sh"><i class="cr-blue">블루</i>${side('B') ? $.G.team(side('B'), 'xs') : ''}<b>${$.UI.esc((side('B') || {}).short || '')}</b><em>${won('B') ? '승' : '패'}</em><span class="num">${k.B}킬</span></div>${lane('B')}</div>
          <div class="cr-side-col ${won('R') ? 'w' : 'l'}"><div class="cr-sh"><i class="cr-red">레드</i>${side('R') ? $.G.team(side('R'), 'xs') : ''}<b>${$.UI.esc((side('R') || {}).short || '')}</b><em>${won('R') ? '승' : '패'}</em><span class="num">${k.R}킬</span></div>${lane('R')}</div>
        </div>
        ${g.gen ? '<small class="cr-note">빠른 시뮬 경기: 세트 결과 · POG만 기록되고, 밴픽은 두 팀 코치 성향으로 정리했습니다 (선수별 KDA 없음)</small>' : ''}
      </div>`;
    }).join('');
    $.UI.modal({
      title: `<div class="cr-mh"><b>${$.UI.esc(t1.name)}</b><span class="num">${r.s1} : ${r.s2}</span><b>${$.UI.esc(t2.name)}</b></div><small class="cr-msub">${ev ? `<span class="ev-link" data-ev="${ev.id}">${$.UI.esc(ev.label)}</span>` : ''} · ${$.UI.esc($.G.tab(m.tab))} · ${m.t.slice(0, 10).replace(/-/g, '.')} · Bo${m.bo}${this.upset(m) ? ' · <em class="cr-upset">이변</em>' : ''}</small>`,
      body: `<div class="cr-report">${sets || '<p class="ms-none">세트 기록이 없습니다.</p>'}</div>`,
    });
  },
};

// ---------- js/locker.js ----------
export const Locker: Dict = {
  st() { return $.App.state.locker || null; },
  // Live.finish 에서: 방금 세트를 요약해 두고 라커룸으로
  open(S: any, g: any) { this.prepare(S, g); $.Router.go('match-locker'); },
  // 세트가 끝나자마자 회의 내용을 만들어 저장한다 (이미 만든 세트면 그대로 둔다)
  prepare(S: any, g: any) {
    const cur = this.st(); if (cur && cur.key === S.series.key && cur.game === S.game) return;
    const us = S.teams.B === $.App.state.teamId ? 'B' : 'R', them = us === 'B' ? 'R' : 'B', won = g.over.win === us;
    const rate = (p: any) => Math.round(Math.max(3, Math.min(10, $.Season.rating(p.k, p.d, p.a, p.side === g.over.win, g.over.mvp === p))) * 10) / 10;
    const pl = g.pl.map((p: any) => ({ id: p.p.id, name: p.name, role: p.role, side: p.side, c: p.c, k: p.k, d: p.d, a: p.a, gold: Math.round(p.gold), r: rate(p) }));
    const lane = (r: any) => { const a = pl.find((x: any) => x.side === us && x.role === r), b = pl.find((x: any) => x.side === them && x.role === r); return a && b ? a.gold - b.gold : 0; };
    const early = (s: any) => g.kills.filter((x: any) => x.t < 900 && x.k.side === s).length;
    const ojg = g.pl.find((p: any) => p.side === them && p.role === 'JGL');
    // 상대 정글이 초반(15분 전)에 킬을 낸 라인
    const gankLanes: Dict = {}; g.kills.filter((x: any) => x.t < 900 && x.k === ojg).forEach((x: any) => { const l = ['top', 'mid', 'bot'].sort((a: any, b: any) => $.Sim.distLane(x.at, a) - $.Sim.distLane(x.at, b))[0]; gankLanes[(l as any)] = (gankLanes[(l as any)] || 0) + 1; });
    // 누가 15분 전에 잘렸나 · 누구에게 가장 많이 당했나 · 퍼스트 블러드 · 큰 오브젝트
    const early15: Dict = {}, byKiller: Dict = {}; g.kills.forEach((x: any) => { if (x.v.side === us) { if (x.t < 900) early15[x.v.p.id] = (early15[x.v.p.id] || 0) + 1; byKiller[x.k.p.id] = (byKiller[x.k.p.id] || 0) + 1; } });
    const nem = Object.entries(byKiller).sort((a: any, b: any) => b[1] - a[1])[0];
    const fb = g.kills[0] ? { side: g.kills[0].k.side === us ? 'us' : 'them', t: g.kills[0].t, v: g.kills[0].v.p.id } : null;
    const soul = g.side[us].drag.length >= 4 ? 'us' : g.side[them].drag.length >= 4 ? 'them' : null;
    $.App.state.locker = {
      early15, nemesis: nem ? { id: nem[0], n: nem[1] } : null, fb, soul, elder: { us: g.side[us].elder || 0, them: g.side[them].elder || 0 },
      key: S.series.key, game: S.game, us, them, won, t: g.t, kills: { us: g.side[us].kills, them: g.side[them].kills },
      drag: { us: g.side[us].drag.length, them: g.side[them].drag.length }, baron: { us: g.side[us].baron, them: g.side[them].baron }, towers: { us: g.side[them].down, them: g.side[us].down },
      lanes: Object.fromEntries($.G.ROLES.map((r: any) => [r, lane(r)])), early: { us: early(us), them: early(them) }, gankLanes, pl,
      oppTeam: Draft.side(S, them).id, mode: S.mode, bo: S.series.bo, scrim: S.scrim || null, official: !!S.official,
      step: 0, log: [], picks: {},
    };
  },
  coach() { const t = $.Roster.team(); return ((t.staff || [])[1] || (t.staff || [])[0] || { name: '코치' }); },
  // 선수 성격: 침착함(멘탈) · 야망(숨은) · 특성
  mind(pid: any) {
    const hit = $.Player.find(pid), p = hit ? hit.p : {}, a = p.attributes || {}, tr = (typeof $.Traits !== 'undefined' ? $.Traits.of(pid) : []).map((t: any) => t.id);
    return { calm: (a.mental || {}).composure || 12, amb: (a.hidden || {}).ambition || 11, vet: tr.includes('veteran') || (p.age || 20) >= 26, iron: tr.includes('iron-mind'), wild: tr.includes('dice') || tr.includes('killer'), young: (p.age || 20) <= 20, p };
  },
  laneOf: { TOP: 'top', JGL: 'jgl', MID: 'mid', BOT: 'bot', SUP: 'bot' },
  laneKo: { top: '탑', mid: '미드', bot: '바텀', jgl: '정글', fight: '한타' },

  // 회의 대본: [말하는 사람, 문장] 과 선택 주제
  // 코치는 경기 기록에서 결정적인 원인 하나와 고칠 점을, 선수는 자기 포지션 시점에서 말한다. 다음 세트 계획은 근거가 붙은 안 중에서 고른다.
  LANE_ROLE: { TOP: 'top', MID: 'mid', BOT: 'bot' },
  script(L: any) {
    const mine = L.pl.filter((x: any) => x.side === L.us), theirs = L.pl.filter((x: any) => x.side === L.them);
    const worst = mine.slice().sort((a: any, b: any) => a.r - b.r)[0], best = mine.slice().sort((a: any, b: any) => b.r - a.r)[0], star = theirs.slice().sort((a: any, b: any) => b.r - a.r)[0];
    const opp = $.Schedule.team(L.oppTeam), cn = (id: any) => ($.Champions.byId[id] || {}).name || id, nameOf = (id: any) => (L.pl.find((x: any) => x.id === id) || {}).name || '';
    const vs = (r: any) => theirs.find((x: any) => x.role === r), lanes = ['TOP', 'MID', 'BOT'].map((r: any) => [r, L.lanes[r] || 0]).sort((a: any, b: any) => a[1] - b[1]);
    const lost = lanes[0], ahead = lanes[2], k = (v: any) => (Math.abs(v) / 1000).toFixed(1) + 'K';
    const fed = Object.entries(L.early15 || {}).sort((a: any, b: any) => b[1] - a[1])[0];
    const gl = Object.entries(L.gankLanes || {}).sort((a: any, b: any) => b[1] - a[1])[0];
    const say: any[] = [];
    // 1. 코치: 결정적 원인 + 고칠 점
    const reasons: any[] = [];
    if (L.won) {
      if (L.soul === 'us') reasons.push([4, `드래곤 영혼까지 가져간 게 결정적이었습니다.`]);
      if (L.baron.us > L.baron.them) reasons.push([3, `바론을 ${L.baron.us}번 챙기면서 굳혔고요.`]);
      if (ahead![1] > 1500) reasons.push([3 + ahead![1] / 2000, `${$.G.ROLE_KO[ahead![0]]} 라인에서 ${k(ahead![1])} 앞선 게 끝까지 이어졌습니다.`]);
      if (L.early.us >= L.early.them + 3) reasons.push([3, `15분 전 교전에서 ${L.early.us}:${$.Sim.josa(L.early.them, '으로', '로')} 주도권을 잡았습니다.`]);
      reasons.push([1, `한타 집중력이 좋았습니다.`]);
    } else {
      if (fed && (fed[1] as any) >= 3) reasons.push([2 + (fed[1] as any), `${nameOf(fed[0])} 선수가 15분 전에만 ${fed[1]}번 잘렸어요. 거기서 흐름이 넘어갔습니다.`]);
      if (lost![1] < -1500) reasons.push([2 + -lost![1] / 2000, `${$.G.ROLE_KO[lost![0]]} 맞대결에서 골드가 ${k(lost![1])} 벌어졌습니다${vs(lost![0]) ? ` — ${cn(vs(lost![0]).c)} 상대가 버거웠어요` : ''}.`]);
      if (L.soul === 'them') reasons.push([4, `드래곤 영혼을 내준 뒤로 한타가 안 됐습니다.`]);
      else if (L.drag.them >= L.drag.us + 2) reasons.push([3, `드래곤을 ${L.drag.them}:${$.Sim.josa(L.drag.us, '으로', '로')} 내줬어요. 오브젝트 앞 시야가 없었습니다.`]);
      if (L.baron.them > L.baron.us) reasons.push([2.5, `바론을 내주면서 사실상 끝났습니다.`]);
      reasons.push([1, `한타에서 앞라인이 먼저 무너졌습니다.`]);
    }
    reasons.sort((a: any, b: any) => b[0] - a[0]);
    say.push(['coach', `${L.game}${L.scrim ? '판' : '세트'} ${L.won ? '가져왔습니다' : '내줬습니다'}. 킬은 ${L.kills.us} 대 ${$.Sim.josa(String(L.kills.them), '이었고요', '였고요')}. ${reasons[0][1]}`]);
    if (reasons[1] && reasons[1][0] > 1) say.push(['coach', reasons[1][1]]);
    if (L.nemesis && L.nemesis.n >= 4) say.push(['coach', `상대 ${nameOf(L.nemesis.id)}에게만 ${L.nemesis.n}번 잡혔습니다. 저 ${$.Sim.josa(cn((L.pl.find((x: any) => x.id === L.nemesis.id) || {}).c), '을', '를')} 막을 방법이 필요해요.`]);
    else if (gl && (gl[1] as any) >= 2) say.push(['coach', `상대 정글이 초반에 ${this.laneKo[gl[0]]} 쪽만 ${gl[1]}번 왔습니다. 동선을 읽고 대비해야 합니다.`]);
    // 2. 선수: 자기 포지션 시점
    const line = (p: any, good: any) => {
      const m = this.mind(p.id), lr = this.LANE_ROLE[p.role], d = L.lanes[p.role] || 0, o = vs(p.role), died = (L.early15 || {})[p.id] || 0;
      if (good) {
        if (p.role === 'JGL') return `초반 동선이 잘 맞았어요. 다음 판도 ${gl ? '같은 쪽' : '라인 상황 보고'} 먼저 풀게요.`;
        if (p.role === 'SUP') return '시야는 제가 계속 잡을게요. 들어갈 때 콜만 주세요.';
        return d > 1000 ? `${$.Sim.josa(cn(p.c), '으로', '로')} 라인전 이겼어요. ${m.amb >= 14 ? '다음 판도 저한테 몰아주세요.' : '이쪽은 걱정 안 하셔도 돼요.'}` : '한타 각이 잘 보였어요. 하던 대로 가면 될 것 같아요.';
      }
      if (p.role === 'JGL') return died >= 2 ? '제가 동선 들켜서 계속 먼저 잡혔어요. 시야부터 잡고 움직일게요.' : '오브젝트 앞에서 제가 판단이 늦었어요. 다음엔 먼저 자리 잡을게요.';
      if (p.role === 'SUP') return died >= 2 ? '와드 박다가 너무 많이 잘렸어요. 혼자 깊게 안 들어갈게요.' : '로밍 타이밍이 계속 엇갈렸어요. 바텀에 더 붙어 있을게요.';
      if (m.calm <= 9 && died >= 3) return '죄송해요… 제가 너무 많이 말렸어요.';
      if (d < -1000 && o) return `${cn(o.c)} 상대로 라인전이 생각보다 힘들어요.${gl && gl[0] === lr ? ' 상대 정글까지 오니까 버티기가 어려웠어요.' : ''}`;
      return m.wild ? '그 싸움은 될 줄 알았는데… 다음엔 제가 풀어 볼게요.' : '한타에서 제 자리를 못 잡았어요. 다음엔 집중할게요.';
    };
    if (best.r >= 7) say.push([best.id, line(best, true)]);
    if (worst.id !== best.id && worst.r < 6) say.push([worst.id, line(worst, false)]);
    if (star && star.r >= 7.5) { const me = mine.find((x: any) => x.role === star.role); if (me && me.id !== worst.id) say.push([me.id, `${opp.short} ${star.name}의 ${$.Sim.josa(cn(star.c), '이', '가')} 오늘 제일 위험했어요. 다음 판엔 꼭 대비해야 해요.`]); }
    // 3. 주제
    const topics: any[] = [];
    if (worst.r < 5.6 && worst.id !== best.id) topics.push({ id: 'talk', pid: worst.id, ask: `${worst.name}에게 한마디 하시겠습니까?`, opts: [['enc', '격려한다', `${worst.name}, 괜찮아. 한 판 졌다고 네 실력이 어디 가는 거 아니야. 네 플레이 해.`], ['firm', '강하게 말한다', `${worst.name}, 이렇게 하면 다음 판 장담 못 한다. 정신 차려.`], ['calm', '무리하지 말라고 한다', `${worst.name}, 지금은 뭐 하려고 하지 마. 기본만 하자. 보여줄 건 더 큰 무대에서 보여줘.`], ['none', '넘어간다', '(아무 말 없이 다음으로 넘어간다)']] });
    else if (best.r >= 8.2) topics.push({ id: 'praise', pid: best.id, ask: `${$.Sim.josa(best.name, '이', '가')} 경기를 지배했습니다.`, opts: [['praise', '칭찬한다', `${best.name}, 좋았어. 다음 판도 그 감 그대로.`], ['steady', '들뜨지 말라고 한다', `${best.name}, 잘했는데 아직 안 끝났다. 들뜨지 말자.`], ['none', '넘어간다', '(고개만 끄덕인다)']] });
    // 다음 세트 계획: 근거가 붙은 안 (밴 방향 + 공략 라인을 한 번에)
    const plans: any[] = [];
    if (star && star.r >= 7) plans.push(['star', `${star.name} 묶기`, `상대 에이스 ${star.name}(${$.G.ROLE_KO[star.role]}) 쪽 챔피언을 밴으로 묶습니다.`, star.role, null, `밴은 ${star.name} 쪽으로 간다. 그 선수 손에 맞는 챔피언은 다 빼.`]);
    if (ahead![1] > 800) plans.push(['ahead', `${$.G.ROLE_KO[ahead![0]]} 몰아주기`, `이긴 ${$.G.ROLE_KO[ahead![0]]} 라인(+${k(ahead![1])})에 정글 동선을 몰아 더 굴립니다.`, ahead![0], this.LANE_ROLE[ahead![0]], `${$.Sim.josa($.G.ROLE_KO[ahead![0]], '이', '가')} 이기고 있으니 거기를 더 키운다. 정글은 그쪽으로.`]);
    if (lost![1] < -800) plans.push(['help', `${$.G.ROLE_KO[lost![0]]} 지원`, `밀린 ${$.G.ROLE_KO[lost![0]]}(${k(lost![1])} 열세)를 정글이 받쳐 주고, 상대 그 라인 챔피언을 밴합니다.`, lost![0], this.LANE_ROLE[lost![0]], `${$.Sim.josa($.G.ROLE_KO[lost![0]], '을', '를')} 살린다. 밴은 그쪽 상대 챔피언, 정글은 초반에 거기부터.`]);
    if (L.drag.them >= L.drag.us + 2 || L.soul === 'them') plans.push(['drag', '드래곤 싸움 준비', '바텀 주도권을 잡고 드래곤 앞 시야를 먼저 잡습니다.', 'BOT', 'bot', '이번엔 드래곤을 안 준다. 바텀부터 이기고 시야 먼저.']);
    const rec = plans.find((p: any) => p[0] === (L.won ? 'ahead' : 'help')) || plans[0];
    if (plans.length) topics.push({ id: 'plan', ask: `다음 세트 어떻게 갈까요?${rec ? ` 저는 '${rec[1]}' 쪽이 좋아 보입니다.` : ''}`, rec: rec && rec[0], plans,
      opts: [...plans.map((p: any) => [p[0], p[1], p[5]]), ['none', '코치에게 맡긴다', '밴과 동선은 코치 판단대로 가자.']] });
    if (!L.won && !L.scrim) topics.push({ id: 'side', ask: '진영은 우리가 고릅니다.', opts: [['B', '블루', '블루로 가자. 첫 픽 가져간다.'], ['R', '레드', '레드로 가자. 마지막 픽으로 받아친다.']] });
    return { say, topics };
  },

  // 선수의 대답과 효과 (숫자는 보이지 않는다)
  react(pid: any, tone: any) {
    const m = this.mind(pid), name = m.p.name || '선수';
    // 효과: 다음 세트 OVR 보정 · 사기
    let v = 0, line = '';
    if (tone === 'enc') { v = m.calm <= 11 || m.young ? 2 : 1; line = m.calm <= 11 ? '...네. 감사합니다. 다음 판은 제대로 할게요.' : '네, 알겠습니다.'; }
    else if (tone === 'firm') { const good = m.iron || m.amb >= 14 || m.vet; v = good ? 2 : m.calm <= 9 ? -2 : 0; line = good ? '알겠습니다. 다음 판 보여드릴게요.' : m.calm <= 9 ? '...네.' : '네. 집중하겠습니다.'; }
    else if (tone === 'calm') { v = m.wild ? 2 : m.calm <= 10 ? 1 : 0; line = m.wild ? '...알겠어요. 무리 안 할게요.' : '네, 기본부터 할게요.'; }
    else if (tone === 'praise') { v = m.amb >= 15 && !m.vet ? 0 : 1; line = m.amb >= 15 ? '당연하죠. 이번 판도 캐리할게요.' : '감사합니다! 계속 이렇게 갈게요.'; }
    else if (tone === 'steady') { v = m.vet || m.calm >= 13 ? 1 : 0; line = m.vet ? '네, 아직 한 판 남았죠.' : '네... 알겠습니다.'; }
    return { v, line, name };
  },

  // ---------- 화면 ----------
  async render(el: any) {
    el.innerHTML = '<div class="placeholder-view"><p>라커룸 준비 중…</p></div>';
    await Promise.all([$.Portal.ready, $.Champions.load(), $.Mastery.load()]);   // 새로고침 직후 라커룸으로 바로 올 수 있다
    const L = this.st();
    if (!L) { if ($.MatchLock.on()) return $.Router.go('match-draft'); el.innerHTML = `<div class="cr-page">${$.Career.head('라커룸', '경기 전 라커룸 토크가 없습니다.')}</div>`; return; }
    this.el = el; L.sc ||= this.script(L);
    const my = $.Roster.team(), opp = $.Schedule.team(L.oppTeam);
    el.innerHTML = `<div class="lk-wrap">
      <div class="lk-head">${$.G.team(my, 'sm')}<div><b>라커룸</b><small>${$.UI.esc(my.short)} vs ${$.UI.esc(opp.short)} · ${L.game}세트 ${L.won ? '승리' : '패배'} 후</small></div><button class="btn-ghost lk-skip">코치에게 맡기고 다음 세트</button></div>
      <div class="lk-chat"></div>
      <div class="lk-opts"></div>
    </div>`;
    $.$('.lk-skip', el).onclick = () => this.finish(true);
    this.chat = $.$('.lk-chat', el); this.opts = $.$('.lk-opts', el);
    // 이미 지난 대화는 그대로 다시 그린다
    L.log.forEach((x: any) => this.bubble(x, false));
    this.run();
  },
  face(who: any) {
    if (who === 'me') { const m = $.App.state.manager || {}; return `<div class="lk-av me">${(m.avatar || m.photo) && typeof $.Faces !== 'undefined' ? $.Faces.manager(m) : '감'}</div>`; }
    if (who === 'coach') { const c = this.coach(); return c.photo ? $.G.face(c, 'lk-av') : '<div class="lk-av">코</div>'; }
    const hit = $.Player.find(who); return hit ? $.G.face(hit.p, 'lk-av') : '<div class="lk-av">?</div>';
  },
  nameOf(who: any) { if (who === 'me') return '감독'; if (who === 'coach') return `${this.coach().name} 코치`; const hit = $.Player.find(who); return hit ? hit.p.name : ''; },
  bubble(x: any, anim: any = true) {
    const d = document.createElement('div'); d.className = `lk-msg ${x.who === 'me' ? 'me' : ''} ${anim ? 'new' : ''}`;
    d.innerHTML = `${this.face(x.who)}<div><small>${$.UI.esc(this.nameOf(x.who))}</small><p>${$.UI.esc(x.text)}</p></div>`;
    this.chat.appendChild(d); this.chat.scrollTop = this.chat.scrollHeight;
  },
  push(who: any, text: any) { const L = this.st(); if (!L) return; const x: Dict = { who, text }; L.log.push(x); this.bubble(x); },
  // 대본을 한 줄씩 (타이핑하듯 약간의 간격)
  async run() {
    const L = this.st(), el = this.el;
    const wait = (ms: any) => new Promise((r: any) => setTimeout(r, ms));
    const gone = () => this.st() !== L || !document.body.contains(el);   // 회의를 건너뛰었거나 화면을 떠났다
    while (L.step < L.sc.say.length) {
      if (gone()) return;
      await wait(L.log.length ? 650 : 250);
      if (gone()) return;
      const [who, text] = L.sc.say[L.step]; L.step++; this.push(who, text);
    }
    const ti = L.step - L.sc.say.length, tp = L.sc.topics[ti];
    if (!tp) return this.end();
    await wait(500); if (gone()) return;
    if (!L.asked || L.asked !== tp.id) { this.push('coach', tp.ask); L.asked = tp.id; }
    this.opts.innerHTML = tp.opts.map((o: any) => `<button class="${o[0] === tp.rec ? 'btn-primary' : 'btn-ghost'}" data-v="${o[0]}">${$.UI.esc(o[1])}</button>`).join('');
    this.opts.onclick = async (e: any) => {
      const b = e.target.closest('button'); if (!b) return;
      this.opts.innerHTML = ''; this.opts.onclick = null;
      this.choose(tp, b.dataset.v);
      L.step++; await wait(400); this.run();
    };
  },
  choose(tp: any, v: any) {
    const L = this.st(), o = tp.opts.find((x: any) => x[0] === v);
    this.push('me', o[2]); L.picks[tp.id] = v;
    if ((tp.id === 'talk' || tp.id === 'praise') && v !== 'none') {
      const r = this.react(tp.pid, v); (L.boost ||= {})[tp.pid] = r.v;
      const mor = World.morale(); mor[tp.pid] = (mor[tp.pid] || 0) + Math.sign(r.v);
      if (typeof $.Rel !== 'undefined') $.Rel.add(tp.pid, Math.sign(r.v) * 2, `라커룸: ${o[1]}`);
      setTimeout(() => this.push(tp.pid, r.line), 450);
    }
    if (tp.id === 'plan' && v !== 'none') {
      const p = tp.plans.find((x: any) => x[0] === v); L.picks.ban = p[3]; L.picks.focus = p[4] || 'none';
      setTimeout(() => this.push('coach', `알겠습니다. 밴은 상대 ${$.G.ROLE_KO[p[3]]} 쪽 위주로${p[4] ? `, 정글 동선은 ${this.laneKo[p[4]]} 쪽부터` : ''} 준비하겠습니다.`), 450);
      const jg = L.pl.find((x: any) => x.side === L.us && x.role === 'JGL'); if (jg && p[4]) setTimeout(() => this.push(jg.id, `네, ${this.laneKo[p[4]]} 쪽 먼저 볼게요.`), 900);
    }
  },
  end() {
    const L = this.st();
    this.push('coach', `좋습니다. ${L.game + 1}${L.scrim ? '판' : '세트'} 밴픽 들어가겠습니다.`);
    this.opts.innerHTML = `<button class="btn-primary lk-go">${L.game + 1}${L.scrim ? '판' : '세트'} 밴픽으로 →</button>`;
    $.$('.lk-go', this.opts).onclick = () => this.finish(false);
  },
  // 다음 세트로: 선택을 시리즈에 남기고 밴픽 시작
  finish(skip: any) {
    const L = this.st(); if (!L) return;
    const S = $.App.state.draft; if (!S || S.series.key !== L.key) { $.App.state.locker = null; $.Router.go('portal-overview'); return; }
    if (skip) { const sc = L.sc || this.script(L), tp = sc.topics.find((x: any) => x.id === 'plan'); if (tp && L.picks.ban == null) { const p = tp.plans.find((x: any) => x[0] === tp.rec); if (p) { L.picks.ban = p[3]; L.picks.focus = p[4] || 'none'; } } }
    const series = S.series;
    series.plan = { banRole: L.picks.ban && L.picks.ban !== 'none' ? L.picks.ban : null, focus: L.picks.focus && L.picks.focus !== 'none' ? L.picks.focus : null };
    series.boost = L.boost || {};
    // 상대: 우리 쪽에서 가장 잘한 선수의 포지션을 묶으러 온다
    const best = L.pl.filter((x: any) => x.side === L.us).sort((a: any, b: any) => b.r - a.r)[0];
    series.oppPlan = { banRole: best ? best.role : null, focus: null };
    const side = L.picks.side || (L.scrim ? (L.game % 2 ? 'R' : 'B') : L.won ? 'R' : 'B');
    $.App.state.locker = null;
    Draft.start({ opp: L.oppTeam, side, mode: L.mode, bo: L.bo, key: L.official ? L.key : null, continueSeries: true });
    $.Router.go('match-draft');
  },
};

// js/clock.js 자리
export function install1() {

}
// js/draft.js 자리
export function install2() {
installDraft(Draft, Style);   // 밴픽 규칙 · AI · 성향은 6단계 모듈(next/src/draft)에서. 여기 남은 것은 화면 · 진행 부분
$.Views['match-draft'] = (el: any) => Draft.render(el);
}
// js/news.js 자리
export function install3() {
$.Views['portal-news'] = (el: any) => News.render(el);
$.Views['portal-messages'] = (el: any) => News.messages(el);


// 다른 화면으로 가면 열어 둔 기사는 닫는다 (뉴스 탭을 다시 누르면 목록부터)
$.Router.onRoute((r: any) => { if (r !== 'portal-news') News.open = null; });
}
// js/engine.js 자리
export function install4() {
Engine.on((today: any) => {
  // 생일: 나이 갱신 (1군·2군·아카데미·스태프·FA 모두)
  const md = today.slice(5);
  $.Player.all().forEach(({ p }: any) => { if (p.birthdate && p.birthdate.slice(5) === md) p.age = $.Data.ageOn(p.birthdate, today); });
});

Engine.on((today: any) => {
  // 대회 일정 발표 · 개막 · 스토브리그 개장
  const t = $.Roster.team();
  let reason: any = null;
  $.Schedule.eventsFor(t.league).filter((e: any) => !e.past).forEach((e: any) => {
    if (e.kind !== 'stove' && e.pub <= today && e.start > today && Engine.once('pub:' + e.id)) {
      const mine = $.Schedule.matches.filter((m: any) => m.event === e.id && (m.t1 === t.id || m.t2 === t.id));
      const first = mine.sort((a: any, b: any) => a.t.localeCompare(b.t))[0];
      Inbox.push({ from: { name: `${e.league === 'ALL' ? '대회' : e.league} 운영사무국`, role: 'media' }, subject: `${e.label} 대진·일정 발표`, priority: 'normal', stop: true, link: 'portal-fixtures',
        body: `${e.label} 대진과 경기 일정이 공개됐습니다.\n\n${first ? `${t.short}의 첫 경기는 ${$.Fmt.dateTime(first.t)} ${$.Schedule.team($.Schedule.opponent(first, t.id).id).name}전입니다.` : '대진은 경기 일정 화면에서 확인할 수 있습니다.'}` });
    }
    if (e.start === today && Engine.once('start:' + e.id)) {
      Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: e.kind === 'stove' ? `${e.label} 개장` : `${e.label} 개막`, priority: 'normal', stop: true, link: e.kind === 'stove' ? 'recruit-fa' : 'portal-fixtures',
        body: e.kind === 'stove' ? '계약이 끝난 선수들과 자유롭게 협상할 수 있습니다. FA 시장을 확인해 주십시오.' : `오늘 ${$.Sim.josa(e.label, '이', '가')} 시작됩니다.` });
    }
  });
  // 경기일
  const m = $.Schedule.matches.find((x: any) => (x.t1 === t.id || x.t2 === t.id) && x.t.slice(0, 10) === today);
  if (m && !$.App.state.unemployed && !($.App.state.season || {})[m.id]) reason = `오늘 ${$.Schedule.opponent(m, t.id).short}전 경기날입니다`;
  // 스크림 날도 멈춘다 (안 멈추면 그날이 지나가 코치가 대신 치르고 결과만 왔다)
  const sc = !reason && !$.App.state.unemployed && typeof $.Scrim !== 'undefined' && $.Scrim.today();
  if (sc) reason = `오늘 ${$.Sim.josa(($.Schedule.team(sc.team) || {}).short || '', '과', '와')} 스크림이 있습니다`;
  return reason;
});

// 우리 팀 계약 만료 처리는 js/contract.js

// 스크림 답장 · 결과는 js/scrim.js

Engine.on((today: any) => {
  // 솔랭 테스트 제의: 수락/거절 → 일주일 테스트 → 결과
  const offers = $.App.state.testOffers || {};
  Object.entries(offers).forEach(([id, o]: any) => {
    if (!o.name) return; // 이름 없이 저장된 옛 제의는 건너뜀
    const r = (salt: any) => $.G.rand($.App.state.seed + id + o.date, salt);
    const from: Dict = { name: o.name, role: 'player' };
    if (!o.status && $.Fmt.daysBetween(o.date, today) >= 1 + Math.floor(r('w') * 2)) {
      const p = o.type === 'streamer' ? .35 : o.type === 'otp' ? .6 : .88;
      if (r('yes') < p) {
        o.status = 'testing'; o.until = $.Store.addDays(today, 7);
        Inbox.push({ from, subject: `[테스트 수락] ${o.name}`, link: 'training-soloq', body: `연락 주셔서 감사합니다! 테스트에 참가하겠습니다.\n\n${$.Fmt.dayLabel(o.until)}까지 일주일간 챌린저스 선수들과 함께 테스트를 받습니다.` });
      } else {
        o.status = 'declined';
        Inbox.push({ from, subject: `[테스트 거절] ${o.name}`, link: 'training-soloq', body: o.type === 'streamer' ? '좋게 봐주셔서 감사하지만, 지금은 방송에 집중하고 싶습니다.' : '감사한 제안이지만 지금은 학업과 개인 사정으로 어렵습니다.' });
      }
    }
    if (o.status === 'testing' && o.until <= today) {
      // 등급: 현재 기량과 잠재력으로. 코치도 가끔 낮게 본다.
      if (o.ca == null) { o.ca = 5 + (100 - (o.rank || 100)) / 20; o.pa = o.ca + r('pa') * 4; o.attrs = $.Attributes.generate(o.role, o.ca, o.pa, $.SoloQ.rng('attrs:' + id)); }
      const g = o.ca >= 9.5 || o.pa >= 14 ? 0 : o.pa >= 11 ? 1 : 2;
      const roll = r('grade') < .15 ? Math.min(2, g + 1) : g;
      o.status = 'done'; o.grade = ['합격 권고', '보류', '불합격'][roll];
      Inbox.push({
        from: { name: `${(($.Roster.team().staff || [])[1] || {}).name || '2군'} 코치`, role: 'coach' }, subject: `${o.name} 테스트 결과: ${o.grade}`, priority: roll < 2 ? 'todo' : 'normal',
        body: `${$.G.ROLE_KO[o.role]} ${o.name}(${o.age}세)의 일주일 테스트가 끝났습니다.\n\n현재 기량 ${$.Attributes.starText(o.ca)}\n잠재력 ${$.Attributes.starText(o.pa)}\n\n${['피지컬과 라인전은 바로 2군 주전감입니다. 계약을 추천합니다.', '재능은 보이지만 팀 게임 이해도가 아직 부족합니다. 판단은 감독님께 맡기겠습니다.', '솔랭 성적만큼의 팀 게임은 보여주지 못했습니다. 계약은 추천하지 않습니다.'][roll]}`,
        ctx: { acc: { id, name: o.name, role: o.role, age: o.age, grade: o.grade, ca: o.ca, pa: o.pa, attrs: o.attrs } },
        choices: roll < 2 ? [{ label: '아카데미 연습생 계약 제안', act: 'academy', reply: '선수가 기뻐하며 연습생 계약서에 서명했습니다. 아카데미 명단에 추가됩니다.', fx: { squad: 1 } }, { label: '이번에는 보내기', reply: '선수에게 감사 인사와 함께 결과를 전했습니다.' }] : undefined,
      });
    }
  });
});

Engine.on((today: any) => {
  // 이력서: 서류 결과 → 면접 → 최종 제안. 지원 사실이 현 구단에 알려질 수도 있다.
  const apps = $.App.state.applications || {};
  const P: Dict = { hi: .8, mid: .5, lo: .2, no: .03 };
  Object.entries(apps).forEach(([tid, a]: any) => {
    const t = $.Schedule.team(tid); if (!t) return;
    const r = (salt: any) => $.G.rand($.App.state.seed + tid + a.date, salt);
    const p = P[$.Manager.chance($.App.state.manager, t)[1]];
    const from: Dict = { name: `${t.short} 사무국`, role: 'board' };
    if (a.status === '서류 검토 중' && $.Fmt.daysBetween(a.date, today) >= 3 + Math.floor(r('w') * 4)) {
      if (r('doc') < p) {
        a.status = '면접 제안';
        Inbox.push({ from, subject: `${t.name} 감독직 면접 제안`, priority: 'todo', ctx: { tid },
          body: `보내주신 이력서를 인상 깊게 검토했습니다.\n\n이틀 뒤 구단 사무실에서 면접을 진행하고 싶습니다. 참석 여부를 알려 주십시오.`,
          choices: [{ label: '면접에 응한다', act: 'interview', reply: '면접 일정을 확정했습니다.' }, { label: '정중히 사양한다', act: 'declineJob', reply: '면접을 사양한다고 회신했습니다.' }] });
      } else {
        a.status = '불합격';
        Inbox.push({ from, subject: `${t.name} 감독직 지원 결과`, body: '지원해 주셔서 감사합니다. 신중히 검토했으나 이번에는 다른 후보와 함께하기로 했습니다.' });
      }
      if (!$.App.state.unemployed && r('leak') < .3) Inbox.push({ from: { name: '사무국장', role: 'board' }, subject: '다른 구단 지원 소문에 대해', priority: 'urgent', ctx: {},
        body: `감독님이 ${t.short}에 이력서를 냈다는 이야기가 이사회에 들어왔습니다. 사실이라면 유감입니다.`,
        choices: [{ label: '사실이다. 솔직하게 인정한다', fx: { board: -4 }, reply: '이사회는 실망했지만 솔직함은 인정했습니다.' }, { label: '헛소문이다', outcomes: [{ fx: { board: -1 }, reply: '이사회가 일단 해명을 받아들였습니다.' }, { fx: { board: -8, media: -2 }, reply: '거짓 해명이 기사로 드러나 이사회의 신뢰가 크게 떨어졌습니다.' }], odds: .6 }] });
    }
    if (a.status === '면접 예정' && a.on <= today) {
      if (r('int') < Math.min(.85, p + .15)) {
        a.status = '최종 제안';
        Inbox.push({ from, subject: `${t.name}, 감독직 공식 제안`, priority: 'urgent', ctx: { tid }, stop: true,
          body: `면접에서 보여주신 비전에 이사회가 깊은 인상을 받았습니다.\n\n${t.name}의 새 감독으로 모시고 싶습니다. 수락하시면 즉시 부임하게 됩니다. 이사회 기대는 '${t.boardGoal || '좋은 성적'}'입니다.`,
          choices: [{ label: `수락하고 ${$.Sim.josa(t.short, '으로', '로')} 간다`, act: 'takeJob', reply: `${t.name} 감독직을 수락했습니다.` }, { label: '거절한다', act: 'declineJob', reply: '제안을 거절했습니다. 현 구단에 남습니다.' }] });
      } else {
        a.status = '불합격';
        Inbox.push({ from, subject: `${t.name} 면접 결과`, body: '면접에 응해 주셔서 감사합니다. 고심 끝에 다른 후보를 선임하기로 했습니다.' });
      }
    }
  });
});

Engine.on((today: any) => Events.run(today));
// 답하지 않은 제안은 기한이 지나면 넘어간다 (날짜가 있는 요청은 그날이 지나면, 이벤트·이적 제안은 7일 뒤).
// 꼭 답해야 하는 메시지(required)와 계약 옵션·구직처럼 자기 기한이 따로 있는 메시지는 건드리지 않는다.
Engine.on((today: any) => {
  Inbox.list().forEach((m: any) => {
    if (!m.choices || m.answered != null || m.expired || m.required) return;
    // 자기 기한이 따로 있는 메시지(계약 옵션 · 사인 대기 · 구직 · 감독 재계약)는 제외. 나머지 선택 메시지(이벤트 · 인터뷰 · 면담 · 트레이드 · 이적 제안)는 모두 만료 대상
    if (m.choices.some((c: any) => KEEP_ACTS.includes(c.act))) return;
    const bid = m.ctx && m.ctx.bid, ctx = m.ctx || {};
    // 기한: 날짜가 있는 요청은 그날, 경기 전 티저는 그 경기일, 그 밖에는 7일
    const mt = ctx.mid && ($.Schedule.all || []).find((x: any) => x.id === ctx.mid);
    const live = m.from && /기자회견|라커룸/.test(m.from.name || '');   // 예전 세이브의 경기 후 기자회견 · 선수단 한마디: 그날까지
    if (today <= (ctx.on || (mt ? mt.t.slice(0, 10) : live ? m.date : $.Store.addDays(m.date, 7)))) return;
    m.expired = true; m.done = true;
    if (bid && typeof $.Transfer !== 'undefined') { const b = $.Transfer.bids().find((x: any) => x.id === bid); if (b && b.status === 'pending') b.status = 'rejected'; }
  });
});
}
// js/results.js 자리
export function install5() {
$.Views['match-results'] = (el: any) => CompResults.render(el);
}
// js/locker.js 자리
export function install6() {
$.Views['match-locker'] = (el: any) => Locker.render(el);
}
