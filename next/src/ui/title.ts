// 처음 화면 (3.0.0 10단계): 인트로 · 타이틀 · 프로필 · 팀 고르기 · 튜토리얼
//   1차 옮김 (tools/port/screens.py가 만듦): 옛 파일 본문을 그대로 installN() 안에 (전역은 $.이름). 옛 파일 자리에서 불러 계산 시점 · 순서가 같다
import type { Player, Team } from '../types/game';
import { legacyAllowed, legacyYear, scenario, switchData } from '../legacy/mode';
import { mountPlayTime, openLegacyYears } from './react';
import type { Dict } from '../engine/types';
import { snow, xmasOn } from './xmas';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['Club', 'Contract', '$', '$$', 'App', 'Avatar', 'BANNED_NAMES', 'BoardMeet', 'Clock', 'Cond', 'Draft', 'Fame', 'Fantasy', 'Fmt', 'G', 'Game', 'LMHash', 'LMOnline', 'Live', 'Locker', 'Manager', 'MatchLock', 'Play', 'Ranking', 'Roster', 'Router', 'SaveSystem', 'Screens', 'SetUI', 'Sim', 'Store', 'Traits', 'Tutorial', 'UI', 'Updates', 'Vote', 'nameBanned'] as const;
export function link(env: Env) { $ = env; }

// ---------- js/screens/intro.js ----------
export function install1() {
// 인트로: 스튜디오 영상(TRIP1EC0DE, 약 7초) → 한 줄 고지(잠깐 떴다 사라짐) → 메인 타이틀
//   소리: 브라우저가 소리 있는 자동 재생을 막으면 소리 없이 재생한다 (첫 방문 등). 누르거나 키를 누르면 영상 → 고지 → 타이틀로 바로 넘어간다 (오른쪽 아래 건너뛰기 단추). 설정 › 인트로 건너뛰기를 켜면 처음부터 타이틀
//   고지 전문은 예전처럼 길게 띄우지 않고 요약만 잠깐 (Riot 정책 문구 영어 원문은 화면 아래 바닥글에 늘 있다)
$.Screens.intro = {
  NOTE_MS: 2600,     // 고지가 떠 있는 시간
  VIDEO_MAX: 9000,   // 영상을 못 불러오거나 멈춰도 이 시간 뒤에는 넘어간다

  init() {
    this.el = $.$('#screen-intro');
    this.vid = $.$('.intro-vid', this.el);
    this.el.addEventListener('click', () => this.next());
    this.onKey = (e: any) => { if (!e.repeat) this.next(); };
    this.vid.addEventListener('ended', () => { if (this.phase === 'video') this.note(); });
    this.vid.addEventListener('error', () => { if (this.phase === 'video') this.note(); });
  },

  enter() {
    this.done = false;
    this.el.classList.remove('note', 'out');
    document.addEventListener('keydown', this.onKey);
    this.phase = 'video';
    const v = this.vid;
    try { v.currentTime = 0; } catch (e: any) {}
    v.muted = false; v.volume = .8;
    const p = v.play();
    if (p && p.catch) p.catch(() => { v.muted = true; v.play().catch(() => this.note()); });
    this.timer = setTimeout(() => { if (this.phase === 'video') this.note(); }, this.VIDEO_MAX);
  },

  leave() {
    clearTimeout(this.timer);
    document.removeEventListener('keydown', this.onKey);
    try { this.vid.pause(); } catch (e: any) {}
  },

  next() { if (this.phase === 'video') this.note(); else if (this.phase === 'note') this.finish(); },

  note() {
    if (this.phase !== 'video') return;
    this.phase = 'note';
    clearTimeout(this.timer);
    try { this.vid.pause(); } catch (e: any) {}
    this.el.classList.add('note');
    this.timer = setTimeout(() => this.finish(), this.NOTE_MS);
  },

  finish() {
    if (this.done) return;
    this.done = true; this.phase = 'end';
    clearTimeout(this.timer);
    this.el.classList.add('out');
    setTimeout(() => $.App.show('title'), 350);
  },
};
}

/** 안드로이드 앱(Capacitor) 안에서 열렸나 */
const inApp = () => { const w = window as unknown as { LM_APP?: number; Capacitor?: { isNativePlatform?: () => boolean } }; return !!(w.LM_APP || w.Capacitor?.isNativePlatform?.()); };

// ---------- js/screens/title.js ----------
export function install2() {
// 메인 타이틀: 트로피 + 역대 우승팀 스트립 + 메뉴
$.Screens.title = {
  played: false,

  init() {
    this.el = $.$('#screen-title');
    this.renderWinners();
    // 베타: 판타지 모드 미리보기 (새 게임 아래)
    if ((window as any).LM_BETA && typeof $.Fantasy !== 'undefined' && !$.$('.main-menu [data-action="fantasy"]', this.el)) $.$('.main-menu [data-action="new"]', this.el).insertAdjacentHTML('afterend', '<button data-action="fantasy"><b>판타지 모드 <small>미리보기</small></b><span>팀을 골라 선수 전원을 내보내고, 카드로 다시 꾸립니다</span></button>');
    // lm27.party: 게임은 /play/ 아래 — 소개 페이지로 돌아가는 길 (예전에는 한 번 들어오면 나갈 버튼이 없었다)
    if (/^\/play\//.test(location.pathname) && !$.$('.main-menu [data-action="home"]', this.el)) $.$('.main-menu', this.el).insertAdjacentHTML('beforeend', '<button data-action="home"><b>홈페이지</b><span>LM 27 소개 페이지로 나갑니다</span></button>');
    // 안드로이드 앱 다운로드: 웹 브라우저에서만 (앱은 app-src/lm27app-guard.js가 LM_APP을 켠다)
    if (!inApp() && !$.$('.main-menu [data-action="app"]', this.el)) $.$('.main-menu', this.el).insertAdjacentHTML('beforeend', '<button data-action="app"><b>앱 다운로드</b><span>안드로이드 앱으로 설치</span></button>');
    $.$$('.main-menu button', this.el).forEach((b: HTMLElement) => {
      b.addEventListener('click', () => this.actions[b.dataset.action!].call(this));
    });
  },

  enter() {
    // 첫 진입만 천천히 밝아지는 연출, 이후에는 바로 표시
    this.el.classList.add('play');
    if (this.played) this.el.classList.add('instant');
    this.played = true;
    this.startCeremony();
    if (typeof $.Updates !== 'undefined') $.Updates.title();
  },

  leave() {
    clearInterval(this.cerTimer);
  },

  // 트로피 뒤 우승 세레머니 사진. year가 없으면 팀명만 표시한다.
  CEREMONY: [
    ['2016-skt', 2016, 'SK Telecom T1'],
    ['2017-ssg', 2017, 'Samsung Galaxy'],
    ['2018-ig', 2018, 'Invictus Gaming'],
    ['2019-fpx', 2019, 'FunPlus Phoenix'],
    ['2020-dwg', 2020, 'DAMWON Gaming'],
    ['2021-edg', 2021, 'EDward Gaming'],
    ['2022-drx', 2022, 'DRX'],
    ['2024-t1', 2024, 'T1'],
    ['2025-t1', 2025, 'T1'],
    ['2026-blg', 2026, 'Bilibili Gaming', 'Knight'],
  ],

  startCeremony() {
    const box = $.$('#ceremony');
    const cap = $.$('#ceremony-cap');
    if (!box.children.length) {
      box.innerHTML = this.CEREMONY.map(([f]: any) => `<div class="cer-slide" style="background-image:url('assets/ceremony/${f}.webp')"></div>`).join('');
    }
    const slides = [...box.children];
    const show = (i: any) => {
      // 휴대폰(특히 아이폰 사파리) 그래픽 메모리: 지금 사진과 막 사라지는 사진 두 장만 그린다 (나머지는 display:none)
      const prev = slides.findIndex((x: any) => x.classList.contains('on'));
      slides.forEach((s: any, j) => { s.classList.toggle('on', j === i); s.classList.toggle('off', j === prev && j !== i); });
      clearTimeout(this._cerOff); this._cerOff = setTimeout(() => slides.forEach((s: any) => s.classList.remove('off')), 2500);
      const [, year, team, mvp] = this.CEREMONY[i];
      cap.classList.add('hide');
      setTimeout(() => {
        cap.innerHTML = `${year ? `<b>${year}</b>` : ''}${$.UI.esc(team)} · WORLD CHAMPION${mvp ? ` <small>· FINALS MVP ${$.UI.esc(mvp)}</small>` : ''}`;
        cap.classList.remove('hide');
      }, 900);
    };
    clearInterval(this.cerTimer);
    this.cerIndex = this.cerIndex ?? slides.length - 1;   // 처음에는 가장 최근 우승팀부터
    show(this.cerIndex);
    this.cerTimer = setInterval(() => {
      this.cerIndex = (this.cerIndex + 1) % slides.length;
      show(this.cerIndex);
    }, 7000);
  },

  renderWinners() {
    const worlds = $.App.db.history.worlds;
    const logo = (w: any) => w.logo ? `<img class="win-logo" src="${w.logo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
    const cards = worlds.map((w: any) => w.photo ? `
      <div class="win-card photo" style="--c:${w.color}">
        <img class="win-photo" src="${w.photo}" alt="${$.UI.esc(w.team)} ${w.year}" referrerpolicy="no-referrer" onerror="this.closest('.win-card').classList.remove('photo');this.remove()">
        ${logo(w)}
        <div class="win-head"><div class="win-year">${w.year}</div><div class="win-team">${$.UI.esc(w.team)}</div></div>
        <div class="win-meta">WORLD CHAMPION · ${w.region}${w.mvp ? ` · FINALS MVP ${$.UI.esc(w.mvp)}` : ''}</div>
      </div>` : `
      <div class="win-card" style="--c:${w.color}">
        ${logo(w)}
        <div class="win-year">${w.year}</div>
        <div>
          <div class="win-team">${$.UI.esc(w.team)}</div>
          <div class="win-meta">WORLD CHAMPION · ${w.region}</div>
        </div>
      </div>`).join('');
    $.$('.winners-strip', this.el).classList.toggle('has-photos', worlds.some((w: any) => w.photo));
    // 끊김 없는 루프를 위해 두 번 반복
    $.$('#winners-track').innerHTML = cards + cards;
  },

  actions: {
    ranking() { if (typeof $.Ranking !== 'undefined') $.Ranking.open(); },
    discord() { window.open($.G.DISCORD, '_blank', 'noopener'); },
    instagram() { window.open('https://www.instagram.com/trip1ec0de/', '_blank', 'noopener'); },
    home() { location.href = '/'; },
    app() { window.open(/^\/play\//.test(location.pathname) ? '/app/' : 'https://lm27.party/app/', '_blank', 'noopener'); },
    updates() { $.Updates.open(); },
    new() {
      $.App.show('profile');
    },
    fantasy() { $.Fantasy.start(); },

    // 불러오기: 커리어마다 한 줄(가장 최근 저장) → 누르면 그 커리어의 저장 시점(저장 · 자동 저장 · 따로 남긴 시점)
    //   레거시 모드 저장은 커리어 목록에 섞지 않는다: lg가 true면 레거시 저장만 (레거시 카드의 불러오기)
    load(lg?: any) {
      lg = lg === true; const list = () => $.SaveSystem.careers().filter((c: any) => $.SaveSystem.isLegacy(c.last.d) === lg);
      const ymd = (d: any) => (d || '').replace(/-/g, '.'), logo = (t: any) => t && t.logo ? `<img src="${t.logo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : `<b>${$.UI.esc((t && t.short) || '?')}</b>`;
      const F = !lg && ((window as any).LM_BETA || $.SaveSystem.fantasy()) ? $.SaveSystem.fantasy() : null;
      const back = $.UI.modal({ title: lg ? '레거시 모드 불러오기' : '불러오기', body: '<div class="ld-list"></div>' }), box = $.$('.ld-list', back);
      const close = () => $.$('.modal-foot button', back).click();
      const draw = (open: any) => {
        const C = list();
        box.innerHTML = `${C.length ? '' : '<p class="ld-empty">저장된 커리어가 없습니다.</p>'}${C.map((c: any) => { const d = c.last.d;
          return `<div class="ld-car${open === c.cid ? ' on' : ''}">
            <button class="ld-row" data-cid="${c.cid}"><span class="ld-logo">${logo(d.team)}</span><span class="ld-t"><b>${$.UI.esc(d.label || '')}</b><small>게임 날짜 ${ymd(d.date)} · ${$.SaveSystem.when(d.savedAt)} · 저장 ${c.saves.length}개</small></span><i>${open === c.cid ? '▴' : '▾'}</i></button>
            ${open === c.cid ? `<div class="ld-saves">${c.saves.map((x: any) => `<button class="ld-save" data-k="${x.k}"><b>${$.SaveSystem.TAG[x.tag] || x.tag}</b><span>${ymd(x.d.date)}</span><small>${$.SaveSystem.when(x.d.savedAt)}</small></button>`).join('')}
              <div class="ld-acts"><button class="ld-go" data-k="${c.last.k}" title="가장 최근 저장을 바로 불러옵니다">▶ 최근 저장으로 바로 시작</button><button class="ld-del" data-del="${c.cid}">이 커리어 삭제</button></div></div>` : ''}</div>`; }).join('')}
          ${F ? `<h4 class="save-grp">판타지</h4><button class="ld-row ld-fz" data-k="${$.SaveSystem.FZ}"><span class="ld-logo">${logo(F.team)}</span><span class="ld-t"><b>${$.UI.esc(F.label || '')}</b><small>게임 날짜 ${ymd(F.date)} · ${$.SaveSystem.when(F.savedAt)}</small></span></button>` : ''}`;
      };
      box.onclick = (e: any) => {
        const r = e.target.closest('[data-cid]'), s = e.target.closest('[data-k]'), del = e.target.closest('[data-del]');
        if (s) { close(); return $.SaveSystem.load(s.dataset.k); }
        if (del) { const c = $.SaveSystem.careers().find((x: any) => x.cid === del.dataset.del); if (!c) return;
          return $.UI.modal({ title: '커리어 삭제', body: `<b>${$.UI.esc(c.last.d.label || '')}</b>의 저장 ${c.saves.length}개를 모두 삭제합니다. 되돌릴 수 없습니다.`, actions: [{ label: '취소' }, { label: '삭제', primary: true, onClick: () => { $.SaveSystem.removeCareer(c.cid); draw(null); this.modes && this.modes(); } }] }); }
        if (r) return draw(box.querySelector(`.ld-car.on [data-cid="${r.dataset.cid}"]`) ? null : r.dataset.cid);
      };
      draw(list().length === 1 ? list()[0].cid : null);
    },

    // 설정 (1.0.0 개편): 바꾸는 즉시 저장 · 탭 두 개 (설정 · 플레이 기록)
    settings(tab: any) {
      if (typeof tab !== 'string') tab = 'set';
      const s = $.App.state.settings;
      const m = $.UI.modal({ title: '설정', body: '<div class="su-tabs"><button data-t="set">⚙️ 설정</button><button data-t="play">📊 플레이 기록</button></div><div class="su-body"></div>', actions: [{ label: '닫기', primary: true }] });
      const root = m.querySelector('.modal'); root.classList.add('su-modal');
      const draw = (t: any) => {
        root.querySelectorAll('.su-tabs button').forEach((b: any) => b.classList.toggle('on', b.dataset.t === t));
        const box = root.querySelector('.su-body');
        if (t === 'play') { box.innerHTML = ''; mountPlayTime(box, $.Play); }
        else { box.innerHTML = $.SetUI.body(s); $.SetUI.bind(box, s, { redraw: () => draw('set') }); }
      };
      root.querySelectorAll('.su-tabs button').forEach((b: any) => b.onclick = () => draw(b.dataset.t));
      draw(tab);
    },

    quit() {
      $.UI.modal({
        title: '게임 종료',
        body: '게임을 종료하시겠습니까?',
        actions: [
          { label: '취소' },
          {
            label: '종료', primary: true,
            onClick: () => {
              $.Game.quit();
              // 브라우저가 창 닫기를 막으면 안내만 띄운다
              setTimeout(() => $.UI.modal({ title: '게임 종료', body: '브라우저 탭을 닫아 종료해 주세요.' }), 150);
            },
          },
        ],
      });
    },
  },
} as Dict;
}

// ---------- js/screens/titleui.js ----------
export function install3() {
// 타이틀 화면 개편: 우승 세레머니 사진을 주인공으로(가운데 트로피 그림은 뺀다), 마지막 저장 '이어하기' 카드, 메뉴를 주 메뉴 · 보조 메뉴로 나눈다
(() => {
  const T = $.Screens.title;
  const latest = () => { const L = $.SaveSystem.latest(); return L ? [L.k, L.d] : null; };
  const ago = (iso: any) => { const m = Math.round((Date.now() - (new Date(iso) as any)) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`; };
  const init = T.init.bind(T);
  T.init = function () {
    init();
    const el = this.el, menu = $.$('.main-menu', el); if (!menu) return;
    el.classList.add('t2');
    // 보조 메뉴(설정 · 업데이트 노트 · 디스코드)는 아래 한 줄로
    const sub = document.createElement('div'); sub.className = 't2-sub';
    ['settings', 'updates', 'ranking', 'discord', 'instagram', 'app', 'home'].forEach((k) => { const b = menu.querySelector(`[data-action="${k}"]`); if (b) { b.classList.add('t2-mini'); sub.appendChild(b); } });
    menu.after(sub);
    // AP26 올프로 투표 배너 (진행 중일 때만)
    const vb = document.createElement('div'); vb.className = 't2-vbox'; sub.before(vb);
    if (typeof $.Vote !== 'undefined') { vb.innerHTML = $.Vote.banner(); vb.onclick = (e: any) => { if (e.target.closest('[data-vote]')) $.Vote.show(); }; }
    const cont = document.createElement('div'); cont.className = 't2-cont'; menu.before(cont);
    // 모드 선택: 커리어 · 판타지 카드 (각각 새로 시작 · 불러오기). 예전 목록 버튼(새 게임 · 불러오기 · 판타지)은 숨긴다
    ['new', 'load', 'fantasy'].forEach((k) => { const b = menu.querySelector(`[data-action="${k}"]`); if (b) b.hidden = true; });
    const modes = document.createElement('div'); modes.className = 't2-modes'; menu.before(modes);
    modes.onclick = (e: any) => { const b = e.target.closest('[data-m]'); if (!b || b.disabled) return; T.mode(b.dataset.m); };
    const info = document.createElement('div'); info.className = 't2-info';
    info.innerHTML = `<span>${legacyYear() ? `레거시 모드 · 실제 ${legacyYear()} 시즌 데이터` : '실제 2026 시즌 데이터'}</span><i></i><span>LCK · LPL · LEC · LCS ${$.App.db.teams.length}개 팀</span><i></i><span>${$.App.db.teams.reduce((s: number, t) => s + t.players.length, 0)}명 선수</span><span class="t2-live" data-online-box hidden><i></i><span><em></em><b data-online></b>명 접속 중</span></span>`;
    sub.after(info);
    if ((window as any).LMOnline) $.LMOnline.paint();
    // 2.0.0 메인 화면: 위 줄(작은 로고 · 보조 메뉴) / 가운데(큰 로고 · 투표 · 이어하기 · 모드 카드) / 아래 줄(정보 · 버전). 요소는 옮기기만 해서 버튼 동작은 그대로
    el.classList.add('tt');
    const lay = $.$('.title-layout', el), left = $.$('.title-left', el);
    const top = document.createElement('div'); top.className = 'tt-top';
    top.innerHTML = '<div class="tt-mark"><b>LM<span>27</span></b><small>League of Legends Manager</small></div>';
    top.appendChild(sub); lay.prepend(top);
    const foot = document.createElement('div'); foot.className = 'tt-foot';
    foot.append(info); const ver = $.$('.version', left); if (ver) foot.append(ver);
    lay.append(foot);
    const cap = $.$('.ceremony-cap', el); if (cap) foot.append(cap);
  };
  const enter = T.enter.bind(T);
  T.enter = function () {
    const first = !this.played;
    this.el.classList.remove('go');
    enter();
    document.body.classList.add('on-title');
    // 등장 연출: 첫 우승 사진을 받은 뒤 로고 → 이어하기 → 모드 → 메뉴 순서로 한 번에 (예전에는 칸마다 따로 늦게 떠서 어수선했다). 두 번째 진입부터는 바로
    const go = () => { if (this.el.classList.contains('go')) return; this.el.classList.add('go'); this.readyAt = Date.now(); };
    this.readyAt = 0;
    if (!first) go();
    else { const sl = this.CEREMONY[this.cerIndex ?? this.CEREMONY.length - 1], im = new Image(); im.onload = im.onerror = go; im.src = `assets/ceremony/${sl[0]}.webp`; setTimeout(go, 1500); }
    const box = $.$('.t2-cont', this.el); if (!box) return;
    this.modes();
    const L = latest(), R = $.SaveSystem.again;
    if (R) {   // 접속이 끊기기 직전 커리어 진행 (저장 안 한 부분까지)
      const t = R.team || (R.state && R.state.team) || {};
      box.hidden = false;
      box.innerHTML = `<button class="t2-resume"><div class="t2-logo">${t.logo ? `<img src="${t.logo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : `<b>${$.UI.esc(t.short || '?')}</b>`}</div>
      <div class="t2-rt"><small>이어하기 · 커리어 · 접속 끊기기 직전</small><b>${$.UI.esc(R.label || '')}</b><span>${(R.date || '').replace(/-/g, '.')}${t.league ? ` · ${t.league}` : ''}</span></div><i>▶</i></button>`;
      const go = () => { $.SaveSystem.again = null; $.SaveSystem.restart({ state: R.state }); };
      box.querySelector('.t2-resume').onclick = go;
      return;
    }
    if (!L) { box.innerHTML = ''; box.hidden = true; return; }
    const [slot, d] = L, t = d.team || {}, P = $.SaveSystem.parse(slot) || {};
    box.hidden = false;
    box.innerHTML = `<button class="t2-resume"><div class="t2-logo">${t.logo ? `<img src="${t.logo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : `<b>${$.UI.esc(t.short || '?')}</b>`}</div>
      <div class="t2-rt"><small>이어하기 · ${P.fz ? '판타지' : `커리어 · ${$.SaveSystem.TAG[P.tag] || '저장'}`} · ${ago(d.savedAt)}</small><b>${$.UI.esc(d.label || '')}</b><span>${(d.date || '').replace(/-/g, '.')}${t.league ? ` · ${t.league}` : ''}</span></div><i>▶</i></button>`;
    box.querySelector('.t2-resume').onclick = () => $.SaveSystem.load(slot);
  };
  // 모드 카드 (들어올 때마다 다시: 저장 수 · 판타지 진행 여부가 바뀐다)
  // 크리스마스 기간: 눈 · 전구 · 인사말 (css/xmas.css)
  T.xmas = function () {
    if (!xmasOn() || $.$('.xm-lights', this.el)) return;
    snow($.$('.title-bg', this.el), 70);
    $.$('.title-bg', this.el).insertAdjacentHTML('beforeend', '<div class="xm-lights"></div>');
    $.$('.logo-sub', this.el).insertAdjacentHTML('afterend', '<div class="xm-wish">Merry Christmas</div>');
  };
  T.modes = function () {
    this.xmas();
    const box = $.$('.t2-modes', this.el); if (!box) return;
    const C = $.SaveSystem.careers(), lg = C.filter((c: any) => $.SaveSystem.isLegacy(c.last.d)).length, n = C.length - lg, F = (window as any).LM_BETA && typeof $.Fantasy !== 'undefined' ? $.SaveSystem.fantasy() : null; let setup = false; try { setup = !!localStorage.getItem('lm27.fzSetup'); } catch (e: any) {}
    box.innerHTML = `<div class="t2-mode">
        <div class="t2-mh"><b>커리어</b><span>실제 2026 시즌 일정 위에서 한 팀의 감독으로</span></div>
        <div class="t2-mb"><button data-m="new" class="${n ? '' : 'pri'}">새 커리어</button><button data-m="load"${n ? '' : ' disabled'}>불러오기${n ? ` <small>${n}</small>` : ''}</button></div>
      </div>${(window as any).LM_BETA && typeof $.Fantasy !== 'undefined' ? `<div class="t2-mode fz">
        <div class="t2-mh"><b>판타지</b><span>팀을 고르면 선수는 전원 FA — 팩으로 로스터를 채웁니다 · 저장 1칸</span></div>
        <div class="t2-mb">${F ? `<button data-m="fz-go">이어하기</button><button data-m="fz-new">새로 시작</button>` : `<button data-m="fz-start">${setup ? '창단 이어서' : '시작하기'}</button>`}</div>
      </div>` : ''}${legacyAllowed() ? `<div class="t2-mode legacy">
        <div class="t2-mh"><b>레거시 모드</b><span>지난 시즌으로 돌아가 실제 선수 · 실제 일정으로 시작하는 커리어</span></div>
        <div class="t2-mb"><button data-m="lg-new">시즌 선택</button><button data-m="lg-load"${lg ? '' : ' disabled'}>불러오기${lg ? ` <small>${lg}</small>` : ''}</button></div>
      </div>` : ''}`;
  };
  T.mode = function (m: any) {
    const A = this.actions;
    // 레거시: 시즌을 고르면 그해 자료로 새 커리어. 지금 읽은 자료와 누른 모드가 다르면 바꿔 읽고 그 화면으로 바로 들어간다 (불러오기는 SaveSystem이 알아서 바꾼다)
    if (m === 'lg-new') return openLegacyYears((y: number) => legacyYear() === y ? A.new.call(this) : switchData(y, 'new'));
    if (m === 'lg-load') return A.load.call(this, true);
    if (legacyYear() && m !== 'load') return switchData(0, m);
    if (m === 'new') return A.new.call(this);
    if (m === 'load') return A.load.call(this);
    if (m === 'fz-go') return $.SaveSystem.load($.SaveSystem.FZ);
    if (m === 'fz-start') return $.Fantasy.start();
    if (m === 'fz-new') { const d = $.SaveSystem.fantasy() || {};
      return $.UI.modal({ title: '새 판타지 시작', body: `판타지는 저장 칸이 <b>하나</b>입니다. 새로 시작하면 지금 판타지<br><b>${$.UI.esc(d.label || '')}</b> (${(d.date || '').replace(/-/g, '.')})<br>는 <b>바로 삭제</b>되고 되돌릴 수 없습니다.`,
        actions: [{ label: '취소' }, { label: '삭제하고 새로 시작', primary: true, onClick: () => { $.SaveSystem.dropFantasy(); $.Fantasy.start(); this.modes(); } }] }); }
  };
  const leave = T.leave.bind(T);
  T.leave = function () { leave(); document.body.classList.remove('on-title'); };
})();
}

// ---------- js/screens/profile.js ----------
export function install4() {
// 사용 금지 이름 — 커리어 · 판타지 모두 (공백 · 대소문자 무시, 포함만 해도 막음)
//   원문 대신 [글자 수, SHA-256] (js/sha.js) — 이름 안의 같은 길이 조각마다 해시해서 비교 (예전 '포함만 해도 막음'과 같은 판단)
(window as any).BANNED_NAMES = [[14, '6912a533aad0a0dffea3ef38ac362773742424e5222d37d4e904acf9f22e6756'], [4, '8475305659335041bb8c535b29d2baabc3b68434d19c6c26d90684401af3b054']];
(window as any).nameBanned = (v: string) => { const n = String(v || '').replace(/\s+/g, '').toLowerCase(); return !!n && $.BANNED_NAMES.some(([len, h]: any) => { for (let i = 0; i + len <= n.length; i++) if ($.LMHash(n.slice(i, i + len)) === h) return true; return false; }); };
// 감독 생성: 기본 정보 · 경력 · 외형
$.Screens.profile = {
  SECS: ['basic', 'career', 'look'],
  sec: 'basic',

  init() {
    this.el = $.$('#screen-profile');
    this.reset();

    $.$('#pf-nation').innerHTML = $.Manager.NATIONS.map(([n]: any) => `<option value="${n}">${$.G.nationName(n)}</option>`).join('');
    $.$('#pf-years').innerHTML = Array.from({ length: 12 }, (_: any, i) => `<option value="${i + 1}">${i + 1}년</option>`).join('');
    $.$('#pf-peak').innerHTML = Object.entries($.Manager.PRO_PEAK).map(([k, [l]]: any) => `<option value="${k}">${l}</option>`).join('');
    $.$('#pf-coach').innerHTML = Array.from({ length: 16 }, (_: any, i) => `<option value="${i}">${i ? i + '년' : '없음'}</option>`).join('');
    $.$('#pf-former').innerHTML = ['LCK', 'LPL', 'LEC', 'LCS'].map((l) => `<optgroup label="${l}">${$.App.db.teams.filter((t) => t.league === l).map((t) => `<option value="${t.id}">${$.UI.esc(t.name)}</option>`).join('')}</optgroup>`).join('') + '<option value="">기타·해체된 팀</option>';

    $.$('#pf-tabs').onclick = (e: any) => { const b = e.target.closest('button'); if (b) this.go(b.dataset.sec); };
    $.$('#pf-prev').onclick = () => this.go(this.SECS[Math.max(0, this.SECS.indexOf(this.sec) - 1)]);
    $.$('#pf-next').onclick = () => {
      const i = this.SECS.indexOf(this.sec);
      if (i < this.SECS.length - 1) this.go(this.SECS[i + 1]); else this.submit();
    };
    $.$('#avatar-random').onclick = () => { this.m.avatar = $.Avatar.random(); this.renderLook(); this.update(); };

    const bind = (sel: string, fn: any) => $.$(sel).addEventListener('input', () => { fn($.$(sel).value); this.update(); });
    bind('#pf-name', (v: any) => this.m.name = v.trim());
    bind('#pf-nick', (v: any) => this.m.nick = v.trim());
    // 관리자 빠른 시작 (베타): 닉네임에 '관리자계정'을 넣으면 감독 생성 단계를 건너뛰고 기본값으로 바로 리그 · 팀 선택으로
    const adm = () => {
      if (this._adm || $.$('#pf-nick').value.replace(/\s/g, '') !== '관리자계정') return; this._adm = true;
      setTimeout(() => { this._adm = false; }, 1500);
      this.m.nick = '관리자'; if (!this.m.name) this.m.name = '관리자';
      this.m.display = 'nick'; this.submit();
      // 팀 T1 자동 · 이사회 첫 미팅(연봉 협상) 기본 조건으로 서명 · 튜토리얼 끄기 → 바로 메인 화면
      const t = $.App.db.teams.find((x) => x.id === 't1'); if (!t || !$.App.state.manager) return;
      $.Game.start($.App.state.manager, t);
      $.App.state.tut = { mode: 'off', seen: {} };
      try { if (typeof $.BoardMeet !== 'undefined' && $.BoardMeet.st() && !$.BoardMeet.st().done) $.BoardMeet.sign(); } catch (e: any) { console.warn('[admin] 첫 미팅', e); }
      $.App.show('game');
      try { if (typeof $.Tutorial !== 'undefined' && $.Tutorial.close) $.Tutorial.close(); } catch (e: any) {}
    };
    // 한글 IME: 조합 중엔 input 값이 늦게 반영되므로 조합 종료·변경·키 입력·포커스 해제에서도 검사
    ['input', 'compositionend', 'change', 'keyup', 'blur'].forEach((ev) => $.$('#pf-nick').addEventListener(ev, () => setTimeout(adm, 0)));
    bind('#pf-birth', (v: any) => this.m.birthdate = v);
    bind('#pf-birthplace', (v: any) => this.m.birthplace = v.trim());
    bind('#pf-display', (v: any) => this.m.display = v);
    bind('#pf-nation', (v: any) => {
      this.m.nation = v;
      const native = ($.Manager.NATIONS.find((x: any) => x[0] === v) || [])[1];
      if (native && !this.m.languages.includes(native)) this.m.languages.unshift(native);
      this.renderLangs();
    });
    bind('#pf-role', (v: any) => this.m.background.role = v);
    bind('#pf-years', (v: any) => this.m.background.years = +v);
    bind('#pf-peak', (v: any) => this.m.background.peak = v);
    bind('#pf-former', (v: any) => this.m.background.formerTeam = v || null);
    bind('#pf-coach', (v: any) => this.m.coachYears = +v);

    this.renderBg();
    this.renderLook();
    this.renderLangs();
  },

  reset() {
    this.m = {
      name: '', nick: '', display: 'name', birthdate: '1992-06-15', nation: 'South Korea', birthplace: '',
      languages: ['ko', 'en'],
      background: { type: 'coach', role: 'MID', years: 4, peak: 'first', formerTeam: null },
      coachYears: 5,
      avatar: $.Avatar.defaults(),
    };
  },

  enter() {
    this.go(this.sec);
    this.update();
  },

  go(sec: any) {
    this.sec = sec;
    $.$$('#pf-tabs button').forEach((b: any) => b.classList.toggle('on', b.dataset.sec === sec));
    $.$$('.pf-sec', this.el).forEach((s: any) => s.classList.toggle('on', s.dataset.sec === sec));
    const last = sec === this.SECS[this.SECS.length - 1];
    $.$('#pf-next').textContent = last ? '다음: 리그·팀 선택 →' : '다음 →';
    $.$('#pf-prev').style.visibility = sec === this.SECS[0] ? 'hidden' : '';
  },

  renderLangs() {
    $.$('#pf-langs').innerHTML = Object.entries($.Manager.LANGS).map(([k, l]: any) =>
      `<button class="opt-btn ${this.m.languages.includes(k) ? 'on' : ''}" data-l="${k}">${l}</button>`).join('');
    $.$$('#pf-langs button').forEach((b: HTMLElement) => b.onclick = () => {
      const k = b.dataset.l, L = this.m.languages;
      if (L.includes(k)) { if (L.length > 1) L.splice(L.indexOf(k), 1); } else L.push(k);
      this.renderLangs(); this.update();
    });
  },

  renderBg() {
    $.$('#pf-bg').innerHTML = Object.entries($.Manager.BACKGROUNDS).map(([k, b]: any) => `
      <button class="bg-card ${this.m.background.type === k ? 'on' : ''}" data-bg="${k}">
        <b>${b.label}</b><span>${b.desc}</span><small></small>
      </button>`).join('');
    $.$$('#pf-bg .bg-card').forEach((c: HTMLElement) => c.onclick = () => {
      const was = this.m.background.type;
      this.m.background.type = c.dataset.bg;
      if (c.dataset.bg === 'amateur') { if (was !== 'amateur') this._coachWas = this.m.coachYears; this.m.coachYears = 0; }
      else if (was === 'amateur' && !this.m.coachYears) this.m.coachYears = this._coachWas || 0;   // 일반인을 눌러 봤다가 돌아오면 지도자 경력도 되돌린다
      $.$('#pf-coach').value = this.m.coachYears;
      this.renderBg(); this.update();
    });
    $.$('#pf-pro').style.display = this.m.background.type === 'ex-pro' ? '' : 'none';
  },

  renderLook() {
    const html = $.Avatar.groups.map(([key, label, type]: any) => {
      const opts = $.Avatar.options[key];
      const btns = opts.map((o: any, i: number) => type === 'color'
        ? `<button class="swatch ${this.m.avatar[key] === i ? 'on' : ''}" style="background:${o}" data-k="${key}" data-v="${i}" aria-label="${label} ${i + 1}"></button>`
        : `<button class="opt-btn ${this.m.avatar[key] === o.id ? 'on' : ''}" data-k="${key}" data-v="${o.id}">${o.label}</button>`).join('');
      return `<div class="opt-group"><div class="opt-label">${label}</div><div class="opt-row">${btns}</div></div>`;
    }).join('');
    const box = $.$('#avatar-options');
    box.innerHTML = html;
    $.$$('button', box).forEach((b: HTMLElement) => b.onclick = () => {
      const k = b.dataset.k;
      this.m.avatar[k!] = typeof $.Avatar.options[k!][0] === 'string' ? +b.dataset.v! : b.dataset.v;
      this.renderLook();
      this.update();
    });
  },

  displayName(m: any) {
    if (m.display === 'nick' && m.nick) return m.nick;
    if (m.display === 'both' && m.nick) return `${m.name} '${m.nick}'`;
    return m.name;
  },

  update() {
    const m = this.m;
    $.$('#pf-pro').style.display = m.background.type === 'ex-pro' ? '' : 'none';
    $.$('#avatar-preview').innerHTML = $.Avatar.render(m.avatar);
    $.$('#nc-name').textContent = this.displayName(m) || '이름 없음';
    const age = $.Store.ageOn(m.birthdate, $.Clock.today());
    $.$('#nc-meta').innerHTML = `${$.G.flag(m.nation)} ${$.G.nationName(m.nation)} · ${age}세 · ${$.Manager.BACKGROUNDS[m.background.type].label}`;
    const rep = $.Manager.startRep(m);
    $.$$('#pf-bg .bg-card').forEach((c: HTMLElement) => { const k = c.dataset.bg!; c.querySelector('small')!.textContent = `시작 평판 ${$.Manager.repLabel($.Manager.startRep({ ...m, coachYears: k === 'amateur' ? 0 : m.coachYears || (m.background.type === 'amateur' && this._coachWas) || 0, background: { ...m.background, type: k } }))}`; });   // 고르면 실제로 받는 평판 (경력 · 최고 성적 포함)
    $.$('#pf-summary').innerHTML = `
      <div class="pfs-row"><span>시작 평판</span><b>${$.Manager.repLabel(rep)}</b>${$.UI.stars($.Manager.repStars(rep))}</div>
      <div class="pfs-row"><span>지도자 경력</span><b>${m.coachYears ? m.coachYears + '년' : '없음'}</b></div>
      <div class="pfs-row"><span>사용 언어</span><b>${$.Manager.langs(m).join(', ')}</b></div>`;
    $.$('#pf-hint').textContent = '';
  },

  submit() {
    const m = this.m;
    if ($.nameBanned(m.name) || $.nameBanned(m.nick)) { this.go('basic'); $.$('#pf-hint').textContent = '사용할 수 없는 이름입니다.'; return; }
    if (!m.name) { this.go('basic'); $.$('#pf-hint').textContent = '감독 이름을 입력해 주세요.'; $.$('#pf-name').focus(); return; }
    const age = $.Store.ageOn(m.birthdate, $.Clock.today());
    if (!(age >= 25 && age <= 70)) { this.go('basic'); $.$('#pf-hint').textContent = '나이는 25~70세 사이로 정해 주세요.'; return; }
    $.App.state.manager = JSON.parse(JSON.stringify({
      ...m, age, displayName: this.displayName(m), reputation: $.Manager.startRep(m), createdAt: $.Clock.today(),
    }));
    $.App.show('team');
  },
};
}

// ---------- js/screens/team.js ----------
export function install5() {
// 리그 / 팀 선택: LCK → LPL → LEC → LCS 탭, 팀 카드 목록 + 상세 패널
$.Screens.team = {
  init() {
    this.el = $.$('#screen-team');
    const tabs = $.$('#league-tabs');
    tabs.innerHTML = $.App.db.leagues.map((l) =>
      `<button class="league-tab" data-league="${l.id}">${l.name}<small>${l.region}</small></button>`).join('');
    $.$$('.league-tab', tabs).forEach((b: HTMLElement) => b.onclick = () => this.selectLeague(b.dataset.league));
  },

  enter() {
    const m = $.App.state.manager;
    $.$('#mgr-chip').innerHTML = m
      ? `<div class="mini-av">${$.Avatar.render(m.avatar)}</div><div><b>${$.UI.esc(m.name)}</b><small>감독</small></div>`
      : '';
    this.selectLeague($.App.state.leagueId);
  },

  selectLeague(id: any) {
    $.App.state.leagueId = id;
    const league = $.App.db.leagues.find((l) => l.id === id);
    const teams = $.App.db.teams.filter((t) => t.league === id);
    if (!teams.some((t) => t.id === $.App.state.teamId)) $.App.state.teamId = null as any;

    $.$$('.league-tab').forEach((b: any) => b.classList.toggle('on', b.dataset.league === id));
    $.$('#league-info').innerHTML = `
      <span><span class="li-k">참가 팀</span>${teams.length}</span>
      <span><span class="li-k">연봉 규정</span>${$.Club.capRules(league).join(' · ')}</span>
      <span><span class="li-k">FA 개장</span>${league!.faOpen}</span>
      ${$.App.db.source === 'mock' ? '<span class="mock-tag">목업 데이터 · 수집 스크립트 실행 전</span>' : ''}`;

    $.$('#team-list').innerHTML = teams.map((t) => this.card(t)).join('');
    $.$$('.team-card').forEach((c: any) => c.onclick = () => this.selectTeam(c.dataset.team));
    this.renderDetail();
  },

  selectTeam(id: any) {
    $.App.state.teamId = id;
    $.$$('.team-card').forEach((c: any) => c.classList.toggle('on', c.dataset.team === id));
    this.renderDetail();
    if (window.innerWidth <= 900) { const d = $.$('#team-detail'), L = d.parentElement!; L.scrollTo({ top: L.scrollTop + d.getBoundingClientRect().top - L.getBoundingClientRect().top - 10, behavior: 'smooth' }); }   // 휴대폰: 목록 아래에 있는 팀 정보로 내려간다
  },

  country(t: any) { return $.G.country(t); },
  avgOvr(t: any) {
    const s = t.players.filter((p: any) => !p.sub);
    return (s.reduce((a: any, p: any) => a + p.ovr, 0) / s.length).toFixed(1);
  },

  card(t: any) {
    return `
      <button class="team-card ${$.App.state.teamId === t.id ? 'on' : ''}" data-team="${t.id}" style="--c:${t.color}">
        <div class="tc-top">
          ${$.UI.img(t.logo, 'tc-logo', `<div class="tc-mono">${$.UI.esc(t.short)}</div>`)}
          <div><div class="tc-name">${(scenario() || {} as any).team === t.id ? '<em class="lg-rec">추천</em> ' : ''}${$.UI.esc(t.name)}</div><div class="tc-city">${$.UI.esc(this.country(t))}</div></div>
        </div>
        <div class="tc-stats">
          <span class="k">명성</span><span>${$.UI.stars(t.rep)} <small>${$.Fame.team(t)} · ${$.Fame.teamTitle($.Fame.team(t))}</small></span>
          <span class="k">자본</span><div class="bar"><span style="width:${t.fin * 20}%"></span></div>
          <span class="k">로스터</span><span>주전 평균 OVR <b>${this.avgOvr(t)}</b></span>
        </div>
      </button>`;
  },

  renderDetail() {
    const box = $.$('#team-detail');
    const t = $.App.db.teams.find((x) => x.id === $.App.state.teamId);
    if (!t) {
      box.innerHTML = '<div class="td-empty">맡을 팀을 선택하세요.<br>명성·자본·로스터 정보가 여기에 표시됩니다.</div>';
      box.style.removeProperty('--c');
      return;
    }
    const starters = t.players.filter((p) => !p.sub);
    const ages = starters.filter((p) => p.age);
    const avgAge = ages.length ? (ages.reduce((a: any, p) => a + p.age, 0) / ages.length).toFixed(1) : '-';
    const initial = (p: any) => `<div class="pl-ph pl-ph-empty">${$.UI.esc(p.name.slice(0, 1))}</div>`;
    const rows = t.players.map((p) => `
      <tr class="${p.sub ? 'sub' : ''}">
        <td class="pos">${p.role || '-'}</td>
        <td><div class="pl-cell">${$.UI.img(p.photo, 'pl-ph', initial(p))}
          <div>${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b>${p.sub ? ' <small>(후보)</small>' : ''}${p.realName ? `<small class="pl-real">${$.UI.esc(p.nativeName || p.realName)}</small>` : ''}</div></div></td>
        <td>${p.age || '-'}</td>
        <td>${$.G.flag(p.nation)} ${$.UI.esc($.G.nationName(p.nation))}</td>
        <td class="ovr">${p.ovr}</td>
      </tr>`).join('');

    box.style.setProperty('--c', t.color);
    box.innerHTML = `
      ${t.photo ? `<div class="td-photo">${$.UI.img(t.photo, '', '')}</div>` : ''}
      <div class="td-head">
        ${$.UI.img(t.logo, 'td-logo', '')}
        <div class="td-name">${$.UI.esc(t.name)}</div>
        <div class="td-sub">${t.league} · ${$.UI.esc(this.country(t))}</div>
      </div>
      <div class="td-sec td-grid">
        <div class="td-stat"><div class="k">명성</div><div class="v">${$.UI.stars(t.rep)}</div></div>
        <div class="td-stat"><div class="k">구단 자본</div><div class="v">${t.budget}</div></div>
        <div class="td-stat"><div class="k">주전 평균 OVR</div><div class="v">${this.avgOvr(t)}</div></div>
        <div class="td-stat"><div class="k">주전 평균 나이</div><div class="v">${avgAge}</div></div>
      </div>
      <div class="td-sec">
        <div class="panel-title">이사회 기대</div>
        <div class="td-goal">${t.boardGoal}</div>
      </div>
      ${t.tags.length ? `<div class="td-sec">
        <div class="panel-title">팀 스타일</div>
        <div class="tags">${t.tags.map((x) => `<span>${x}</span>`).join('')}</div>
      </div>` : ''}
      <div class="td-sec">
        <div class="panel-title">로스터</div>
        <table class="roster">
          <thead><tr><th>포지션</th><th>선수</th><th>나이</th><th>국적</th><th style="text-align:right">OVR</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${(t.staff || []).length ? `<div class="td-sec">
        <div class="panel-title">코칭스태프</div>
        <div class="staff">${t.staff.map((s) => `<div class="pl-cell">${$.UI.img(s.photo, 'pl-ph', initial(s))}
          <div><b>${$.UI.esc(s.name)}</b>${s.realName ? `<small class="pl-real">${$.UI.esc(s.nativeName || s.realName)}</small>` : ''}</div></div>`).join('')}</div>
      </div>` : ''}
      <div class="td-foot"><button class="btn-primary" id="td-start">이 팀으로 커리어 시작 →</button></div>`;
    $.$('#td-start').onclick = () => this.confirmStart(t);
  },

  confirmStart(t: any) {
    $.UI.modal({
      title: '커리어 시작',
      body: `<b>${$.UI.esc($.App.state.manager.name)}</b> 감독으로 <b>${$.UI.esc(t.name)}</b>(${t.league})의 지휘봉을 잡습니다.<br>이사회 기대: ${t.boardGoal}`,
      actions: [
        { label: '취소' },
        {
          label: '시작', primary: true,
          onClick: () => {
            $.Game.start($.App.state.manager, t);
            $.App.show('game');
          },
        },
      ],
    });
  },
};
}

// ---------- js/tutorial.js ----------
export function install6() {
/* LM 27 — 튜토리얼 (FM 방식: 우리 팀 코치들이 화면마다 처음 들어갈 때 안내한다)
   말하는 사람: 수석 코치(밴픽 담당) · 운영 코치(라커룸 담당) · 분석 코치(나머지) · 주장(선수 대표) · 사무국장(가상 인물)
   보는 방식: App.state.tut.mode — all(차례대로 다음 화면까지 데려간다) / first(화면마다 처음 들어갈 때만) / off(안 뜬다, ? 단추로만)
   진행: App.state.tut.seen[route] = 1 (저장 파일에 남는다). 위쪽 ? 단추 = 지금 화면 안내 다시 보기, 설정 = 처음부터 다시 */
const Tutorial: Dict = {
  GM: { name: '한서진', role: '사무국장', id: null },   // 가상 인물
  FZG: { name: '윤하람', role: '판타지 매니저', id: null },   // 판타지 모드 안내인 (가상 인물)
  FZ_CHAIN: [['portal-overview', '대시보드'], ['fantasy-club', '내 카드'], ['fantasy-shop', '팩 상점'], ['fantasy-collection', '컬렉션'], ['fantasy-online', '온라인 대련']],
  fz() { return typeof $.Fantasy !== 'undefined' && $.Fantasy.on && $.Fantasy.on(); },
  chain() { return this.fz() ? this.FZ_CHAIN : this.CHAIN; },
  // 차례대로 보기(all)에서 다음으로 데려가는 순서
  CHAIN: [['portal-overview', '포털'], ['roster-first-team', '로스터'], ['training-schedule', '훈련 일정'], ['training-scrims', '스크림'], ['match-next', '다음 경기'], ['recruit-search', '영입'], ['club-finance', '구단 재정'], ['club-board', '이사회'], ['settings-save', '저장']],

  st() { return ($.App.state.tut ||= { mode: null, seen: {} }); },
  team() { return $.Roster.team(); },

  // ---------- 말하는 사람 ----------
  people() {
    const t = this.team(), staff = (t.staff || []).slice(), used = new Set();
    const take = (p?: Player) => { if (p && !used.has(p)) { used.add(p); return p; } return null; };
    const head = take($.Draft.coach(t).p) || take(staff[0]);
    const ops = take(typeof $.Locker !== 'undefined' ? $.Locker.coach() : null) || take(staff.find((s: Player) => !used.has(s)));
    const ana = take(staff.find((s: Player) => !used.has(s)));
    const fake = (n: any) => ({ name: n, id: null });
    return { fz: this.FZG, head: head || fake('수석 코치'), ops: ops || head || fake('코치'), ana: ana || ops || head || fake('분석 코치'), cap: this.captain(t) || fake('주장'), gm: this.GM };
  },
  ROLE: { fz: '판타지 매니저', head: '수석 코치 · 밴픽 담당', ops: '코치 · 선수단 관리', ana: '코치 · 분석 · 영입', cap: '주장', gm: '사무국장' },
  // 주장: 주전 중 리더십 특성이 있는 선수, 없으면 팀에 오래 있었고 나이 · 실력이 높은 선수
  // 팀별로 직접 정한 주장 (선수 id). 여기 없는 팀은 아래 자동 계산
  CAPTAIN: { t1: 'faker' },
  captain(t: Team) {
    const L = $.Draft.lineup(t).filter(Boolean); if (!L.length) return null;
    const fix = this.CAPTAIN[t.id] && t.players.find((p: Player) => p.id === this.CAPTAIN[t.id]); if (fix) return fix;   // 직접 정한 주장 (그 팀에 있는 동안)
    const st = this.st(), kept = st.cap && L.find((p: Player) => p.id === st.cap); if (kept) return kept;   // 한 번 정한 주장은 주전으로 있는 동안 그대로
    const yrs = (p: Player) => { const j = typeof $.Fame !== 'undefined' && $.Fame.joined(p); return j ? $.Fmt.daysBetween(j, $.Clock.today()) / 365 : 0; };
    const sc = (p: Player) => (typeof $.Traits !== 'undefined' && $.Traits.has(p.id, 'leader') ? 100 : 0) + yrs(p) * 3 + (p.age || 20) * 1.2 + (p.ovr || 60) * .3;
    const c = L.slice().sort((a: Player, b: Player) => sc(b) - sc(a))[0]; if (typeof $.Traits === 'undefined' || $.Traits.cfg) st.cap = c.id; return c;
  },
  ko: (r: any) => $.G.ROLE_KO[r] || r,
  j: (w: string, a: string, b: string) => $.Sim.josa(w, a, b),

  // ---------- 어디를 보강하면 좋은가: 우리 주전 OVR vs 같은 리그 주전 평균, 후보 유무 ----------
  needs() {
    const t = this.team(), L = $.App.db.teams.filter((x) => x.league === t.league && x.id !== t.id), mine = $.Draft.lineup(t);
    const rows = $.G.ROLES.map((r, i) => {
      const vs = L.map((x) => ($.Draft.lineup(x)[i] || {}).ovr || 0).filter((v: any) => v), avg = vs.length ? vs.reduce((a: any, v: any) => a + v, 0) / vs.length : 70;
      const p = mine[i], ovr = p ? p.ovr || 0 : 0;
      return { r, p, ovr, avg: Math.round(avg * 10) / 10, d: Math.round((ovr - avg) * 10) / 10, depth: t.players.filter((q: any) => q.role === r).length };
    });
    const weak = rows.slice().sort((a, b) => a.d - b.d), thin = rows.filter((x) => x.depth < 2);
    return { rows, weak, thin, best: rows.slice().sort((a, b) => b.d - a.d)[0] };
  },
  needText(short: any) {
    const n = this.needs(), w = n.weak[0], w2 = n.weak[1], ko = this.ko;
    if (!w.p) return `${ko(w.r)} 주전이 비어 있습니다. 개막 전에 반드시 한 명 데려와야 해요.`;
    let s: any;
    if (w.d <= -1.5) {
      s = `보강이 가장 급한 곳은 <b>${ko(w.r)}</b>입니다. 주전 ${$.UI.esc(w.p.name)}의 OVR이 ${w.ovr}, 리그 ${ko(w.r)} 주전 평균은 ${this.j(String(w.avg), '이에요', '예요')}.`;
      if (!short && w2.d <= -1.5) s += ` 그다음은 ${ko(w2.r)}(평균보다 ${Math.abs(w2.d)} 낮음)입니다.`;
    } else s = `주전은 모두 리그 평균 언저리 이상입니다. 그나마 ${this.j(ko(w.r), '이', '가')} 가장 약한 편이에요(평균 대비 ${w.d >= 0 ? '+' : ''}${w.d}).`;
    if (n.thin.length) s += ` 그리고 ${this.j(n.thin.map((x: any) => ko(x.r)).join(' · '), '은', '는')} 1군 후보가 없어서, 주전이 빠지면 대신 뛸 선수가 없습니다.`;
    else if (!short) s += ' 포지션마다 후보도 있어요.';
    return s;
  },
  // 오늘 계약이 끝나는 선수가 있으면 가장 먼저 알린다 (첫날 주전이 모두 만료인 팀도 있다)
  endText(t: Team) {
    const d = $.Clock.today(), L = t.players.filter((p) => { const c = $.Contract.of(p, t); return c && c.end && c.end <= d; }); if (!L.length) return [];
    return [{ who: 'gm', at: '.rs-table-wrap', text: `급한 일부터 말씀드리겠습니다. ${this.j(L.slice(0, 5).map((p) => $.UI.esc(p.name)).join(' · '), '은', '는')} 오늘로 계약이 끝납니다. <b>선수단 › 계약</b>에서 재계약하거나, <b>영입 › FA 시장</b>에서 대신할 선수를 찾으셔야 해요.` }];
  },
  capRoster() {
    const t = this.team(), L = $.Draft.lineup(t).filter(Boolean), cap = this.captain(t);
    const low = typeof $.Cond !== 'undefined' ? L.filter((p: any) => p !== cap && $.Cond.word && /나쁨|최악/.test($.Cond.word(p))) : [];
    if (low.length) return `선수들 분위기는 나쁘지 않습니다. 다만 ${this.j(low[0].name, '이', '가')} 요즘 폼이 좀 떨어져 있어요. 한 번 챙겨 주시면 좋겠습니다.`;
    return '선수들 분위기는 좋습니다. 누가 흔들리면 제가 먼저 말씀드릴게요.';
  },

  // ---------- 화면별 안내 ----------
  // who: 말하는 사람 · at: 비출 곳(쉼표로 여러 후보, 처음 찾은 것) · text: 문장(함수면 그때 계산)
  scenes() { const all = this.scenes0(); if (!this.fz()) return all; const k = ['match-draft', 'match-tactics', 'match-live', 'match-locker']; return { ...Object.fromEntries(k.filter((x) => all[x]).map((x) => [x, all[x]])), ...this.fzScenes() }; },
  // 판타지 모드 전용 안내 (커리어 안내 — 부임 · 훈련 · 이사회 · 영입 — 는 띄우지 않는다)
  fzScenes() {
    const P = this.people(), F = $.Fantasy.F ? $.Fantasy.F() : {}, t = ($.App.db.teams || []).find((x) => x.id === F.team) || this.team() || {}, me = $.UI.esc(P.fz.name);
    return {
      intro: [
        { who: 'fz', text: `판타지 모드에 오신 걸 환영합니다. 저는 판타지 매니저 ${me}입니다. 여기서는 선수와 계약하지 않습니다. <b>카드</b>를 모아 ${$.UI.esc($.Sim.josa(t.name || '우리 팀', '을', '를'))} 꾸려요.` },
        { who: 'fz', text: '일정은 실제 시즌 그대로 흘러갑니다. 경기에서 이기면 코인 🪙과 재료 카드를, 대회 순위에 따라 보상 팩과 강화 보호권 🛡을 받습니다.' },
        { who: 'fz', text: '할 일은 세 가지예요. <b>팩 상점</b>에서 카드를 뽑고, <b>내 카드</b>에서 주전과 코치를 정하고, <b>강화</b>로 카드 OVR을 올립니다.' },
        { who: 'fz', choose: true, text: '안내는 어떻게 해 드릴까요? 언제든 위쪽 <b>?</b> 단추로 그 화면 안내를 다시 볼 수 있습니다.' },
      ],
      returning: [
        { who: 'fz', choose: true, text: '판타지 화면마다 안내를 준비했습니다. 보시겠어요? 위쪽 <b>?</b> 단추로 언제든 다시 볼 수 있습니다.' },
      ],
      'portal-overview': [
        { who: 'fz', at: '#tb-menu', text: '위쪽 메뉴입니다. 판타지에서는 선수단 · 영입 대신 <b>카드</b> 메뉴(내 카드 · 컬렉션 · 팩 상점 · 온라인 대련)를 씁니다.' },
        { who: 'fz', at: '.msg-panel', text: '경기 결과, 대회 순위 보상, 받은 팩 소식은 메시지로 옵니다.' },
        { who: 'fz', at: '.btn-continue', text: '준비가 되면 <b>계속</b>을 누르세요. 경기 날에는 밴픽과 경기를 직접 하거나 코치에게 맡길 수 있습니다.' },
      ],
      'fantasy-club': [
        { who: 'fz', at: '.fc-head', text: '내 카드 화면입니다. 위에 팀 전적, 가진 코인 🪙, 강화 보호권 🛡이 보여요.' },
        { who: 'fz', at: '.fc-line', text: '주전 라인업입니다. 포지션마다 선수 카드 한 장, 코치 카드는 세 장까지. 경기에는 여기 놓인 카드가 나갑니다.' },
        { who: 'fz', at: '.fc-grid', text: '가진 카드입니다. 카드를 누르면 프로필 · 주전 지정 · 판매 · <b>강화</b>를 할 수 있어요.' },
        { who: 'fz', text: '카드는 뽑은 시즌 능력치 그대로이고 자라지 않습니다. 강화는 재료 카드로 게이지를 채워 도전합니다. 재료는 성공해도 실패해도 사라지고, 실패하면 한 단계 내려가요. 🛡 보호권을 쓰면 실패해도 단계를 지킵니다.' },
      ],
      'fantasy-shop': [
        { who: 'fz', at: '.pk-head', text: '팩 상점입니다. 경기에서 번 코인으로 팩을 삽니다. 뽑은 카드는 바로 내 카드에 들어가요.' },
        { who: 'fz', at: '.pk-sec', text: '팩마다 나오는 카드 조건이 다릅니다. <b>확률</b>을 누르면 어떤 선수가 나오는지 볼 수 있어요. 픽업 팩은 그 주 픽업 선수가 잘 나오고, 천장을 채우면 확정입니다.' },
        { who: 'fz', text: '대회 우승 · 순위 보상으로 받은 팩은 이 화면 <b>받은 보상 팩</b>에 쌓입니다. 눌러서 여세요.' },
      ],
      'fantasy-collection': [
        { who: 'fz', at: '.fz-colg, .fc-page, .cr-page', text: '컬렉션(도감)입니다. 한 번이라도 뽑은 카드는 팔거나 강화 재료로 써도 여기 남습니다. 시즌별로 채워 보세요.' },
      ],
      'fantasy-online': [
        { who: 'fz', at: '.ol-entry', text: '온라인 대련입니다. 친구와 방 코드로 만나 서로의 판타지 팀끼리 겨룹니다 (lm27.party에서만).' },
        { who: 'fz', text: '방장이 룰(세트 수 · 피어리스 · 강화 적용 · 픽 시간)을 정하고, 둘 다 준비하면 메타 확인 → 밴픽 → 경기 순서로 진행됩니다. 코인 보상 없이 전적만 남아요.' },
      ],
    };
  },
  scenes0() {
    const P = this.people(), t = this.team(), N = (s: Player) => $.UI.esc(s.name), cap = N(P.cap);
    return {
      intro: [
        { who: 'head', text: `감독님, ${$.UI.esc(t.name)} 부임을 축하드립니다. 저는 ${N(P.head)}, 밴픽을 맡고 있습니다. 시즌 준비, 같이 하시죠.` },
        { who: 'head', text: `스태프를 소개할게요. ${this.j(N(P.ops), '이', '가')} 선수단 컨디션과 훈련, ${this.j(N(P.ana), '이', '가')} 영입과 상대 분석을 봅니다. 구단 살림은 ${P.gm.name} 사무국장님 담당이고요.` },
        { who: 'cap', text: `주장 ${cap}입니다. 선수들 대표로 인사드려요. 하고 싶은 말이 있으면 라커룸에서 솔직하게 말씀드리겠습니다.` },
        { who: 'head', choose: true, text: '안내는 어떻게 해 드릴까요? 언제든 위쪽 <b>?</b> 단추로 그 화면 안내를 다시 볼 수 있습니다.' },
      ],
      returning: [
        { who: 'head', choose: true, text: '감독님, 코치진이 화면마다 안내를 준비했습니다. 보시겠어요? 위쪽 <b>?</b> 단추로 언제든 다시 볼 수 있습니다.' },
      ],
      'portal-overview': [
        { who: 'head', at: '#tb-menu', text: '이 메뉴가 감독실입니다. 홈 · 선수단 · 영입 · 경기 · 훈련 · 구단 · 커리어, 아래 줄은 그 메뉴의 세부 화면이에요.' },
        { who: 'head', at: '.msg-panel', text: '중요한 일은 전부 메시지로 옵니다. 계약 · 이적 제안 · 이사회 연락 · 선수 면담 요청은 여기서 답하시면 됩니다.' },
        { who: 'head', at: '.portal-cards', text: '여기에는 다음 경기, 리그 순위, 이번 주 일정이 있습니다.' },
        { who: 'head', at: '.btn-continue', text: '준비가 끝나면 <b>계속</b>을 누르세요. 하루씩 시간이 흐르고, 경기 날에는 <b>경기로</b>, 스크림 날에는 <b>스크림으로</b> 단추로 바뀝니다.' },
      ],
      'portal-messages': [
        { who: 'head', at: '.msg-head', text: '메시지는 종류별로 걸러 볼 수 있습니다. 답이 필요한 메시지는 열어서 바로 결정하시면 돼요.' },
      ],
      'roster-first-team': [
        { who: 'ops', at: '.rs-table-wrap', text: `선수단 관리를 맡은 ${N(P.ops)}입니다. 여기가 1군 명단이에요. OVR은 지금 실력이고, 이름을 누르면 능력치 · 계약 · 특성이 열립니다.` },
        { who: 'ops', at: '.rs-bar', text: '이 단추로 명단에 보이는 내용을 바꿉니다. 챌린저스 · 아카데미 선수는 화면 위쪽 탭에서 볼 수 있어요.' },
        ...this.endText(t),
        { who: 'ops', at: '.rs-table-wrap', text: () => this.needText() },
        { who: 'cap', text: () => `${this.capRoster()}` },
        { who: 'ops', at: '.rs-staff', text: '코칭스태프 명단입니다. 저희 셋이 각자 맡은 화면에서 계속 도와드릴게요.' },
      ],
      'roster-condition': [
        { who: 'ops', at: '.cd-grid', text: '컨디션입니다. 지면 떨어지고 연패하면 더 떨어지고, 이기면 올라요. 바닥까지 가면 선수가 먼저 면담을 요청합니다.' },
        { who: 'cap', text: '컨디션이 낮을 땐 경기 전에 감독님이 한마디만 해 주셔도 달라집니다. 라커룸에서 말투도 중요하고요.' },
      ],
      'roster-mastery': [
        { who: 'ana', at: '.ms-list', text: '선수마다 챔피언 숙련도가 있습니다. 밴픽 때 숙련도 높은 챔피언을 주면 그만큼 잘해요.' },
        { who: 'ana', at: '.ms-detail', text: '여기는 고른 선수의 챔피언 목록입니다. 패치로 강해진 챔피언은 연습이 필요하다고 따로 알려 드릴게요.' },
      ],
      'training-schedule': [
        { who: 'ops', at: '.tr2-main', text: '한 주 훈련표입니다. 칸을 눌러 바꾸세요. 스크림과 리뷰는 팀합을, 휴식은 컨디션을 올립니다.' },
        { who: 'ops', at: '.tr-preset', text: '바쁘실 땐 미리 만든 계획을 고르시면 됩니다.' },
        { who: 'ops', at: '.tr2-side', text: '이 계획대로 한 주를 보내면 어떻게 되는지는 여기 나옵니다. 피로가 60을 넘으면 컨디션이 깎여요.' },
        { who: 'cap', text: '대회 앞두고는 하루쯤 쉬게 해 주시면 선수들이 고마워할 겁니다.' },
      ],
      'training-scrims': [
        { who: 'ops', at: '.cr-grid', text: '스크림 상대를 잡는 곳입니다. 결과는 순위에 안 들어가니 실전 연습으로 쓰세요.' },
        { who: 'head', text: '첫 공식전 전에 한 판 잡아 보시죠. 스크림 날에는 밴픽 → 경기 → 라커룸이 실제 경기와 똑같이 진행됩니다. 처음 들어가실 때 제가 하나씩 설명드릴게요.' },
      ],
      'match-next': !document.querySelector('.op-roster') ? [
        { who: 'head', text: '아직 다음 상대가 정해지지 않았습니다. 여기에는 개막까지 남은 날과 그 전에 할 일이 나와요.' },
        { who: 'ana', text: `분석 담당 ${N(P.ana)}입니다. 대진이 발표되면 이 화면에 상대 전적, 주력 챔피언, 예상 선발이 나옵니다. 경기 전에는 분석 리포트도 메시지로 보내 드릴게요.` },
      ] : [
        { who: 'head', at: '.nx-head', text: '다음 상대입니다. 날짜, 대회, 양 팀 전력이 나와요.' },
        { who: 'ana', at: '.cr-grid', text: `분석 담당 ${N(P.ana)}입니다. 상대 전적과 상대 주력 챔피언이에요. 밴할 챔피언은 여기서 먼저 보시면 됩니다.` },
        { who: 'ana', at: '.op-roster', text: '상대 예상 선발입니다. 상대 분석 리포트 메시지도 경기 전에 보내 드립니다.' },
      ],
      'match-draft': [
        { who: 'head', at: '.d2-coach, .dr-coach', text: '밴픽입니다. 이 노트에 상대 포지션 추측과 추천을 적어 드립니다. 추천 챔피언을 누르면 바로 고를 수 있어요.' },
        { who: 'head', at: '.d2-pool, .dr-pool', text: '챔피언 칸입니다. 포지션은 고르지 않고 챔피언만 고르시면 됩니다. 누가 어느 자리를 맡을지는 밴픽이 끝난 뒤 전술 화면에서 바꿀 수 있어요. 등급은 지금 메타, SIG는 우리 시그니처, 빨간 점은 상대가 잘하는 챔피언입니다.' },
        { who: 'head', at: '.d2-ft, .dr-tools', text: '차례마다 시간 제한이 있습니다. 급하시면 타이머를 끄시거나 저에게 맡기세요. 이 안내를 읽는 동안은 시간이 멈춥니다.' },
        { who: 'cap', text: '저희가 자신 있는 챔피언을 주시면 꼭 보답하겠습니다.' },
      ],
      'match-tactics': [
        { who: 'head', at: '.dr-tac-top', text: '밴픽이 끝났습니다. 이제 경기 전 전술이에요. 여기는 우리 조합입니다. 두 장을 차례로 누르면 자리를 서로 바꿀 수 있어요.' },
        { who: 'head', at: '.t3-wins', text: '먼저 <b>승리 공식</b>을 하나 고르세요. 이 경기를 어떻게 이길지 정하는 자리예요. ★는 제 추천이고, 조합과 잘 맞을수록 막대가 깁니다.' },
        { who: 'head', at: '.t3-row2', text: '<b>핵심 선수</b>와 <b>공격성</b>을 정합니다. 정글러가 핵심 선수 쪽으로 움직여요. 교전 성향이나 선수별 동선까지 손보고 싶으시면 아래 <b>세부 설정</b>을 여세요.' },
        { who: 'head', at: '.dr-advice', text: '제 조언은 여기 있습니다. 상대 조합을 보고 드리는 말이니 참고하세요.' },
        { who: 'cap', at: '.dr-tac-foot', text: '준비되시면 경기 시작을 눌러 주세요. 저희가 해내겠습니다.' },
      ],
      'match-live': [
        { who: 'head', at: '.lv-map', text: '경기 화면입니다. 결과는 미리 정해지지 않고, 밴픽 · 전술 · 선수 실력으로 매 순간 계산됩니다.' },
        { who: 'head', at: '.lv-opt > summary', text: '보는 방식은 <b>보기</b>에서 바꿉니다. 하이라이트는 조용할 땐 빨리 넘기고 싸움은 천천히 보여 줍니다. 전체 보기는 같은 속도로 봐요.' },
        { who: 'head', at: '.lv-speed', text: '배속은 여기서 바꿉니다. 결과만 보고 싶으시면 <b>결과로</b>를 누르세요.' },
        { who: 'head', at: '.lv-opt > summary', text: '같은 <b>보기</b>에서 시야 보기를 켜면 와드와 시야가 닿는 곳이 보입니다. 한 팀을 고르면 그 팀이 못 보는 곳은 어둡게 나와요.' },
      ],
      'match-locker': [
        { who: 'ops', at: '.l4-sts, .l4-h', text: '세트가 끝나면 라커룸입니다. 방금 세트에서 어디가 잘됐고 어디가 밀렸는지 먼저 보세요.' },
        { who: 'ops', at: '.t4-coach', text: '제가 지금 선수들에게 어떤 말이 좋을지 조언해 드립니다. 선수 카드에는 저마다의 심리 상태가 보여요.' },
        { who: 'cap', at: '.t4-msgs', text: '누구에게, 어떤 말투로, 무슨 말을 할지 골라 주세요. 감독님 한마디에 다음 세트 집중력이 달라집니다.' },
      ],
      'recruit-search': [
        { who: 'ana', at: '.ch-bar', text: '스카우트 검색입니다. 이름이나 포지션으로 찾고, 정렬로 실력 · 나이 · 몸값을 비교해 보세요.' },
        { who: 'ana', at: '.rs-table-wrap', text: () => `${this.needText(true)} 이 포지션부터 보시죠.` },
        { who: 'ana', at: '.rs-table-wrap', text: '마음에 드는 선수는 관심 목록에 넣어 두세요. 이름을 누르면 프로필을 자세히 볼 수 있고, FA 시장에서는 이적료 없이 데려올 수 있습니다.' },
      ],
      'recruit-fa': [
        { who: 'ana', at: '.rs-table-wrap', text: () => `FA 시장입니다. 이적료 없이 연봉만으로 데려올 수 있어요. ${this.needText(true)}` },
      ],
      'club-finance': [
        { who: 'gm', at: '.fn2-hero', text: `사무국장 ${P.gm.name}입니다. 구단 살림은 제가 봅니다. 여기가 지금 잔고와 한 달 예상 수지예요.` },
        { who: 'gm', at: '.fn2-split', text: '수입은 스폰서 · 상금 · 굿즈, 지출은 대부분 연봉입니다. 연봉이 예산을 넘으면 이사회 신뢰가 달마다 깎입니다.' },
      ],
      'club-board': [
        { who: 'gm', at: '.cr-rep-main, .cr-grid', text: '이사회는 시즌 목표로 감독님을 평가합니다.' },
        { who: 'gm', at: '.rs-table', text: '목표를 크게 못 채우면 경질될 수 있습니다. 시즌 중간에 이사회 평가 메시지가 갈 거예요.' },
      ],
      'settings-save': [
        { who: 'head', at: '.sv-slots', text: '저장은 여기서 합니다. 자동 저장을 켜 두시면 하루마다 저장돼요.' },
        { who: 'head', end: true, text: '안내는 여기까지입니다. 화면 위쪽 <b>?</b> 단추를 누르면 그 화면 안내를 다시 볼 수 있어요. 첫 경기, 잘해 봅시다.' },
      ],
    };
  },

  // ---------- 진행 ----------
  init() {
    $.Router.onRoute((route: string) => {
      // 다른 화면으로 넘어가면 떠 있던 안내는 닫는다 (본 걸로 치지 않는다 — 그 화면에 다시 가면 다시 나온다)
      if (this.box && this.keyOf(route) !== this.key && this.key !== 'match-tactics') { this.close(); if (this.key === 'match-live' && typeof $.Live !== 'undefined' && this.wasPlaying) $.Live.playing = true; }
      clearTimeout(this._t); this._t = setTimeout(() => this.auto(route), 450);
    });
    setInterval(() => { if ($.Router.current() === 'match-draft' && !this.box && document.querySelector('.dr-tac')) this.auto('match-draft'); }, 1000);   // 밴픽 → 전술은 주소가 그대로라 따로 본다
    const bar = document.querySelector('.tb-hist');
    if (bar && !document.querySelector('.tut-help')) {
      const b = document.createElement('button'); b.className = 'icon-btn tut-help'; b.title = '이 화면 안내'; b.textContent = '?';
      b.onclick = () => this.replay(); bar.appendChild(b);
      // 업데이트 노트 (커리어 메뉴의 업데이트 노트 탭 대신 — 2026-12-15)
      const u = document.createElement('button'); u.className = 'icon-btn tb-upd'; u.title = '업데이트 노트';
      u.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
      u.onclick = () => { if (typeof $.Updates !== 'undefined') $.Updates.open(); }; bar.appendChild(u);
      try { if (typeof $.Updates !== 'undefined' && $.Updates.isNew()) u.classList.add('has-new'); } catch (e: any) {}   // 안 본 새 업데이트 노트 → 빨간 불
      const d = document.createElement('a'); d.className = 'icon-btn tb-discord'; d.href = $.G.DISCORD; d.target = '_blank'; d.rel = 'noopener'; d.title = '디스코드 (버그 제보 · 피드백)';
      d.innerHTML = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M19.3 5.3A16.6 16.6 0 0 0 15.2 4l-.5 1a15.4 15.4 0 0 0-5.4 0l-.5-1a16.6 16.6 0 0 0-4.1 1.3C2.1 9.2 1.4 13 1.7 16.7a16.7 16.7 0 0 0 5 2.6l1.1-1.7a10.7 10.7 0 0 1-1.7-.8l.4-.3a11.9 11.9 0 0 0 11 0l.4.3-1.7.8 1.1 1.7a16.6 16.6 0 0 0 5-2.6c.4-4.3-.7-8-3-11.4ZM8.7 14.4c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>';
      bar.appendChild(d);
    }
  },
  // 같은 주소 안에서 화면이 바뀌는 곳: 밴픽이 끝나면 전술 화면
  keyOf(route: any) { return route === 'match-draft' && document.querySelector('.dr-tac') ? 'match-tactics' : route; },
  played() { return Object.keys($.App.state.season || {}).length > 0 || ($.App.state.scrims || []).some((s) => s.result); },
  auto(route: string, n: number = 0) {
    if (!$.App.state.teamId || $.App.state.unemployed || this.box || $.Router.current() !== route) return;   // 그사이 다른 화면으로 넘어갔으면 (경기 화면이 포털로 돌려보내진 경우 등) 띄우지 않는다
    if (document.querySelector('#modal-root') && document.querySelector('#modal-root')!.children.length) { if (n < 40) this._t = setTimeout(() => this.auto(route, n + 1), 500); return; }   // 다른 창이 떠 있으면 닫힐 때까지 기다린다
    if (document.querySelector('.d2-ov')) { if (n < 40) this._t = setTimeout(() => this.auto(route, n + 1), 300); return; }   // 밴픽 시작 · 완료 전환 화면이 걷힌 뒤에
    if (typeof $.Traits !== 'undefined' && !$.Traits.cfg) { $.Traits.load().then(() => this.auto(route, n)); return; }   // 주장(리더십 특성)을 정하려면 특성이 먼저 읽혀야 한다
    const st = this.st(), sc = this.scenes();
    if (!st.mode) { if (route !== 'portal-overview' && !(this.fz() && /^fantasy-/.test(route)) && !this.played()) return; return this.run(this.played() ? 'returning' : 'intro', route); }
    const key = this.keyOf(route);
    if (st.mode === 'off' || st.seen[key] || !sc[key]) return;
    this.run(key);
  },
  replay() {
    const r = this.keyOf($.Router.current()), sc = this.scenes();
    if (!sc[r]) { $.UI.toast('이 화면은 따로 안내가 없습니다'); return; }
    this.close(); this.run(r, null, true);
  },
  reset() { $.App.state.tut = { mode: 'first', seen: {} }; $.UI.toast('튜토리얼을 처음부터 다시 봅니다'); },
  run(key: string, then: string, manual: any) { try { this.run0(key, then, manual); } catch (e: any) { console.error('[tutorial]', e); this.close(); } },
  run0(key: string, then: string, manual: any) {
    const steps = this.scenes()[key]; if (!steps) return;
    this.key = key; this.then = then; this.steps = steps; this.i = 0; this.manual = manual;
    // 경기 중계는 안내하는 동안 멈춘다
    if (key === 'match-live' && typeof $.Live !== 'undefined') { this.wasPlaying = $.Live.playing; $.Live.playing = false; }
    this.show();
  },
  finish(skipAll: any) {
    const st = this.st(), key = this.key;
    if (key !== 'intro' && key !== 'returning') st.seen[key] = 1;
    if (skipAll) st.mode = 'off';
    this.close();
    if (key === 'match-live' && typeof $.Live !== 'undefined' && this.wasPlaying) $.Live.playing = true;
    if (key === 'settings-save') st.done = 1;
    // 첫 인사 뒤에는 이 화면(포털) 안내로 이어서
    if ((key === 'intro' || key === 'returning') && st.mode && st.mode !== 'off') { const r = this.then || $.Router.current(); if (this.scenes()[r] && !st.seen[r]) setTimeout(() => this.run(r), 250); }
  },
  next() { if (++this.i >= this.steps.length) this.finish(); else this.show(); },
  close() { if (this.box) { this.box.remove(); this.box = null; } window.removeEventListener('resize', this._rs); document.removeEventListener('keydown', this._kd); },

  // 다음 화면 (차례대로 보기)
  nextScene() { const C = this.chain(), i = C.findIndex((c: any) => c[0] === this.key), st = this.st(); for (let k = i + 1; k < C.length; k++) if (!st.seen[C[k][0]]) return C[k]; return null; },

  // 안내를 그리다 오류가 나면 어두운 막만 남아 모든 클릭을 막았다 (디스코드 제보) — 오류가 나면 안내를 닫는다
  show() { try { this.show0(); } catch (e: any) { console.error('[tutorial]', e); this.close(); } },
  show0() {
    const s = this.steps[this.i], P = this.people(), who = P[s.who], last = this.i === this.steps.length - 1, st = this.st();
    if (!this.box) {
      this.box = document.createElement('div'); this.box.className = 'tut';
      this.box.innerHTML = '<div class="tut-shade"></div><div class="tut-hole"></div><div class="tut-bub"></div>';
      document.body.appendChild(this.box);
      this._rs = () => this.place(); window.addEventListener('resize', this._rs);
      this._kd = (e: any) => { if (e.key === 'Escape') this.finish(); else if (e.key === 'Enter' && !this.steps[this.i].choose) this.next(); }; document.addEventListener('keydown', this._kd);
    }
    const text = typeof s.text === 'function' ? s.text() : s.text;
    const lockd = typeof $.MatchLock !== 'undefined' && $.MatchLock.on();
    const nx = last && !s.choose && !this.manual && st.mode === 'all' && !lockd && this.nextScene();
    const btns = s.choose
      ? `<button class="btn-primary" data-m="all">차례대로 안내받기</button><button class="btn-ghost" data-m="first">화면마다 처음만</button><button class="btn-ghost" data-m="off">안내 없이</button>`
      : `${!last && !this.manual ? '<button class="btn-ghost tut-skip">안내 끄기</button>' : ''}<span class="tut-n">${this.i + 1} / ${this.steps.length}</span>${nx ? `<button class="btn-ghost tut-done">여기까지</button><button class="btn-primary tut-go">다음: ${nx[1]}</button>` : `<button class="btn-primary tut-next">${last ? '알겠습니다' : '다음'}</button>`}`;
    const bub = this.box.querySelector('.tut-bub');
    bub.className = 'tut-bub ' + s.who;
    bub.innerHTML = `<div class="tut-who">${$.G.face(who, 'tut-ph')}<div><b>${$.UI.esc(who.name)}</b><small>${this.ROLE[s.who]}</small></div></div><p>${text}</p><div class="tut-btns">${btns}</div>`;
    bub.querySelectorAll('[data-m]').forEach((b: HTMLElement) => b.onclick = () => { st.mode = b.dataset.m; this.finish(); });
    const q = (c: string) => bub.querySelector(c);
    if (q('.tut-next')) q('.tut-next').onclick = () => this.next();
    // 안내 끄기 확인은 말풍선 안에서 (예전에는 확인창을 UI.modal로 띄웠는데, 안내 층(z-index 9000) 뒤에 깔려 [끄기]를 누를 수 없었다 — 베타 제보)
    if (q('.tut-skip')) q('.tut-skip').onclick = () => {
      const bt = q('.tut-btns'), keep = bt.innerHTML, p = bub.querySelector('p'), was = p.innerHTML;
      p.innerHTML = '앞으로 화면 안내를 띄우지 않습니다. 위쪽 <b>?</b> 단추나 설정에서 다시 볼 수 있어요.';
      bt.innerHTML = '<button class="btn-ghost tut-no">취소</button><button class="btn-primary tut-yes">안내 끄기</button>';
      q('.tut-yes').onclick = () => this.finish(true);
      q('.tut-no').onclick = () => this.show();
      requestAnimationFrame(() => { try { this.place(); } catch (e: any) {} });
    };
    if (q('.tut-done')) q('.tut-done').onclick = () => { st.mode = 'first'; this.finish(); };
    if (q('.tut-go')) q('.tut-go').onclick = () => { this.finish(); $.Router.go(nx[0]); };
    this.target = this.find(s.at);
    if (this.target) this.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    requestAnimationFrame(() => { try { this.place(); } catch (e: any) { console.error('[tutorial]', e); this.close(); } if (this.box && !this.box.querySelector('.tut-bub').textContent.trim()) this.close(); });
  },
  find(sel: any) { if (!sel) return null; for (const c of sel.split(',')) { const el = document.querySelector(c.trim()); const box = el && el.closest('details:not([open])'), sum = box && box.querySelector('summary'); if (sum && sum !== el && !sum.contains(el)) return sum; if (el && el.getClientRects().length) return el; } return null; },
  // 비출 곳 둘레에 구멍, 말풍선은 그 아래(자리가 없으면 위 · 옆), 비출 곳이 없으면 가운데
  place() {
    if (!this.box) return;
    const hole = this.box.querySelector('.tut-hole'), bub = this.box.querySelector('.tut-bub'), W = innerWidth, H = innerHeight, pad = 6;
    const bw = Math.min(440, W - 32); bub.style.width = bw + 'px';
    const bh = bub.offsetHeight;
    if (!this.target) { hole.style.display = 'none'; this.box.classList.add('dim'); bub.style.left = (W - bw) / 2 + 'px'; bub.style.top = Math.max(16, (H - bh) / 2) + 'px'; return; }
    this.box.classList.remove('dim');
    const r = this.target.getBoundingClientRect(), x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad), x2 = Math.min(W - 4, r.right + pad), y2 = Math.min(H - 4, r.bottom + pad);
    Object.assign(hole.style, { display: 'block', left: x + 'px', top: y + 'px', width: (x2 - x) + 'px', height: (y2 - y) + 'px' });
    const cx = Math.max(16, Math.min(W - bw - 16, (x + x2) / 2 - bw / 2));
    let left = cx, top: any;
    if (H - y2 >= bh + 24) top = y2 + 12;
    else if (y >= bh + 24) top = y - bh - 12;
    else if (W - x2 >= bw + 24) { left = x2 + 12; top = Math.max(16, Math.min(H - bh - 16, y)); }
    else if (x >= bw + 24) { left = x - bw - 12; top = Math.max(16, Math.min(H - bh - 16, y)); }
    else top = H - bh - 16;   // 비출 곳이 화면을 거의 다 차지하면 아래쪽에 겹쳐 띄운다
    bub.style.left = left + 'px'; bub.style.top = Math.max(16, Math.min(H - bh - 16, top)) + 'px';   // 어떤 경우에도 화면 안에 (비출 곳이 접혀 있으면 말풍선이 밖으로 나가 어두운 막만 남았다)
  },
};
  return { Tutorial };
}
