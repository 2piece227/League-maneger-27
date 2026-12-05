// 메인 타이틀: 트로피 + 역대 우승팀 스트립 + 메뉴
Screens.title = {
  played: false,

  init() {
    this.el = $('#screen-title');
    this.renderWinners();
    // 베타: 판타지 모드 미리보기 (새 게임 아래)
    if (window.LM_BETA && typeof Fantasy !== 'undefined' && !$('.main-menu [data-action="fantasy"]', this.el)) $('.main-menu [data-action="new"]', this.el).insertAdjacentHTML('afterend', '<button data-action="fantasy"><b>판타지 모드 <small>미리보기</small></b><span>팀을 골라 선수 전원을 내보내고, 카드로 다시 꾸립니다</span></button>');
    // lm27.party: 게임은 /play/ 아래 — 소개 페이지로 돌아가는 길 (예전에는 한 번 들어오면 나갈 버튼이 없었다)
    if (/^\/play\//.test(location.pathname) && !$('.main-menu [data-action="home"]', this.el)) $('.main-menu', this.el).insertAdjacentHTML('beforeend', '<button data-action="home"><b>홈페이지</b><span>LM 27 소개 페이지로 나갑니다</span></button>');
    $$('.main-menu button', this.el).forEach(b => {
      b.addEventListener('click', () => this.actions[b.dataset.action].call(this));
    });
  },

  enter() {
    // 첫 진입만 천천히 밝아지는 연출, 이후에는 바로 표시
    this.el.classList.add('play');
    if (this.played) this.el.classList.add('instant');
    this.played = true;
    this.startCeremony();
    if (typeof Updates !== 'undefined') Updates.title();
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
    const box = $('#ceremony');
    const cap = $('#ceremony-cap');
    if (!box.children.length) {
      box.innerHTML = this.CEREMONY.map(([f]) => `<div class="cer-slide" style="background-image:url('assets/ceremony/${f}.webp')"></div>`).join('');
    }
    const slides = [...box.children];
    const show = i => {
      // 휴대폰(특히 아이폰 사파리) 그래픽 메모리: 지금 사진과 막 사라지는 사진 두 장만 그린다 (나머지는 display:none)
      const prev = slides.findIndex(x => x.classList.contains('on'));
      slides.forEach((s, j) => { s.classList.toggle('on', j === i); s.classList.toggle('off', j === prev && j !== i); });
      clearTimeout(this._cerOff); this._cerOff = setTimeout(() => slides.forEach(s => s.classList.remove('off')), 2500);
      const [, year, team, mvp] = this.CEREMONY[i];
      cap.classList.add('hide');
      setTimeout(() => {
        cap.innerHTML = `${year ? `<b>${year}</b>` : ''}${UI.esc(team)} · WORLD CHAMPION${mvp ? ` <small>· FINALS MVP ${UI.esc(mvp)}</small>` : ''}`;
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
    const worlds = App.db.history.worlds;
    const logo = w => w.logo ? `<img class="win-logo" src="${w.logo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
    const cards = worlds.map(w => w.photo ? `
      <div class="win-card photo" style="--c:${w.color}">
        <img class="win-photo" src="${w.photo}" alt="${UI.esc(w.team)} ${w.year}" referrerpolicy="no-referrer" onerror="this.closest('.win-card').classList.remove('photo');this.remove()">
        ${logo(w)}
        <div class="win-head"><div class="win-year">${w.year}</div><div class="win-team">${UI.esc(w.team)}</div></div>
        <div class="win-meta">WORLD CHAMPION · ${w.region}${w.mvp ? ` · FINALS MVP ${UI.esc(w.mvp)}` : ''}</div>
      </div>` : `
      <div class="win-card" style="--c:${w.color}">
        ${logo(w)}
        <div class="win-year">${w.year}</div>
        <div>
          <div class="win-team">${UI.esc(w.team)}</div>
          <div class="win-meta">WORLD CHAMPION · ${w.region}</div>
        </div>
      </div>`).join('');
    $('.winners-strip', this.el).classList.toggle('has-photos', worlds.some(w => w.photo));
    // 끊김 없는 루프를 위해 두 번 반복
    $('#winners-track').innerHTML = cards + cards;
  },

  actions: {
    ranking() { if (typeof Ranking !== 'undefined') Ranking.open(); },
    discord() { window.open(G.DISCORD, '_blank', 'noopener'); },
    home() { location.href = '/'; },
    updates() { Updates.open(); },
    new() {
      App.show('profile');
    },
    fantasy() { Fantasy.start(); },

    // 불러오기: 커리어마다 한 줄(가장 최근 저장) → 누르면 그 커리어의 저장 시점(저장 · 자동 저장 · 따로 남긴 시점)
    load() {
      const ymd = d => (d || '').replace(/-/g, '.'), logo = t => t && t.logo ? `<img src="${t.logo}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : `<b>${UI.esc((t && t.short) || '?')}</b>`;
      const F = window.LM_BETA || SaveSystem.fantasy() ? SaveSystem.fantasy() : null;
      const back = UI.modal({ title: '불러오기', body: '<div class="ld-list"></div>' }), box = $('.ld-list', back);
      const close = () => $('.modal-foot button', back).click();
      const draw = open => {
        const C = SaveSystem.careers();
        box.innerHTML = `${C.length ? '' : '<p class="ld-empty">저장된 커리어가 없습니다.</p>'}${C.map(c => { const d = c.last.d;
          return `<div class="ld-car${open === c.cid ? ' on' : ''}">
            <button class="ld-row" data-cid="${c.cid}"><span class="ld-logo">${logo(d.team)}</span><span class="ld-t"><b>${UI.esc(d.label || '')}</b><small>게임 날짜 ${ymd(d.date)} · ${SaveSystem.when(d.savedAt)} · 저장 ${c.saves.length}개</small></span><i>${open === c.cid ? '▴' : '▾'}</i></button>
            ${open === c.cid ? `<div class="ld-saves">${c.saves.map(x => `<button class="ld-save" data-k="${x.k}"><b>${SaveSystem.TAG[x.tag] || x.tag}</b><span>${ymd(x.d.date)}</span><small>${SaveSystem.when(x.d.savedAt)}</small></button>`).join('')}
              <button class="ld-del" data-del="${c.cid}">이 커리어 삭제</button></div>` : ''}</div>`; }).join('')}
          ${F ? `<h4 class="save-grp">판타지</h4><button class="ld-row ld-fz" data-k="${SaveSystem.FZ}"><span class="ld-logo">${logo(F.team)}</span><span class="ld-t"><b>${UI.esc(F.label || '')}</b><small>게임 날짜 ${ymd(F.date)} · ${SaveSystem.when(F.savedAt)}</small></span></button>` : ''}`;
      };
      box.onclick = e => {
        const r = e.target.closest('[data-cid]'), s = e.target.closest('[data-k]'), del = e.target.closest('[data-del]');
        if (s) { close(); return SaveSystem.load(s.dataset.k); }
        if (del) { const c = SaveSystem.careers().find(x => x.cid === del.dataset.del); if (!c) return;
          return UI.modal({ title: '커리어 삭제', body: `<b>${UI.esc(c.last.d.label || '')}</b>의 저장 ${c.saves.length}개를 모두 삭제합니다. 되돌릴 수 없습니다.`, actions: [{ label: '취소' }, { label: '삭제', primary: true, onClick: () => { SaveSystem.removeCareer(c.cid); draw(null); this.modes && this.modes(); } }] }); }
        if (r) return draw(box.querySelector(`.ld-car.on [data-cid="${r.dataset.cid}"]`) ? null : r.dataset.cid);
      };
      draw(SaveSystem.careers().length === 1 ? SaveSystem.careers()[0].cid : null);
    },

    settings() {
      const s = App.state.settings;
      UI.modal({
        title: '설정',
        body: `
          <div class="set-row"><div>인트로 건너뛰기<small>다음 실행부터 고지 화면 생략</small></div>
            <input type="checkbox" id="set-skip" ${s.skipIntro ? 'checked' : ''}></div>
          <div class="set-row"><div>기본 시뮬레이션 속도</div>
            <select id="set-speed">
              <option value="slow">느리게</option><option value="normal">보통</option><option value="fast">빠르게</option>
            </select></div>
          <div class="set-row"><div>효과음 볼륨</div>
            <input type="range" id="set-vol" min="0" max="100" value="${s.volume}"></div>
          <div class="set-row"><div>음악 재생기 숨기기<small>화면 아래 음악 버튼과 재생기를 아예 없앱니다 (음악도 꺼집니다)</small></div>
            <input type="checkbox" id="set-muhide" ${typeof Music !== 'undefined' && Music.pref.hide ? 'checked' : ''}></div>
          <div class="set-row"><div>세이브 백업<small>모든 저장을 파일로 내보내거나 다른 기기·주소에서 가져옵니다</small></div>
            <button class="btn-ghost sm" id="set-backup">내보내기 / 가져오기</button></div>`,
        actions: [
          { label: '취소' },
          {
            label: '저장', primary: true,
            onClick: m => {
              s.skipIntro = $('#set-skip', m).checked;
              s.simSpeed = $('#set-speed', m).value;
              s.volume = +$('#set-vol', m).value;
              if (typeof Music !== 'undefined') { const h = $('#set-muhide', m).checked; if (h !== !!Music.pref.hide) Music.setHidden(h); }
              Settings.save(s);
            },
          },
        ],
      });
      $('#set-speed').value = s.simSpeed;
      $('#set-backup').onclick = () => Backup.open();
    },

    quit() {
      UI.modal({
        title: '게임 종료',
        body: '게임을 종료하시겠습니까?',
        actions: [
          { label: '취소' },
          {
            label: '종료', primary: true,
            onClick: () => {
              Game.quit();
              // 브라우저가 창 닫기를 막으면 안내만 띄운다
              setTimeout(() => UI.modal({ title: '게임 종료', body: '브라우저 탭을 닫아 종료해 주세요.' }), 150);
            },
          },
        ],
      });
    },
  },
};
