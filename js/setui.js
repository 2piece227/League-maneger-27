// 설정 화면 (1.0.0 개편): 타이틀 설정 창 · 커리어 > 설정·저장이 같은 모양을 쓴다
//   바꾸는 즉시 저장 (예전 타이틀 설정은 '저장'을 눌러야 했다). 묶음: 계정 · 화면 · 소리 · 데이터
const SetUI = {
  sw(id, on) { return `<label class="su-sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span></span></label>`; },
  row(ic, title, sub, ctl) { return `<div class="su-row"><i class="su-ic">${ic}</i><div class="su-t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="su-c">${ctl}</div></div>`; },
  acct() {
    if (typeof Cloud === 'undefined' || !Cloud.on()) return '';
    const on = Cloud.member && Cloud.member();
    return `<section class="su-sec"><header class="su-h"><i>👤</i><div><h4>계정</h4><p>로그인하면 세이브가 계정을 따라가요</p></div></header>${on
      ? this.row('👤', UI.esc(typeof Ranking !== 'undefined' ? Ranking.name() : Cloud.name()), `${UI.esc(Cloud.via())} 계정으로 로그인 · 세이브가 이 계정을 따라갑니다 (다른 기기에서 로그인하면 이어서) · 투표 · 랭킹`, `<button class="btn-ghost sm" data-su="logout">로그아웃</button>`)
      : `<div class="su-row su-login"><i class="su-ic">👤</i><div class="su-t"><b>로그인하지 않음</b><small>디스코드 · 구글로 로그인하면 세이브가 계정에 묶여 어느 기기에서든 이어집니다 · AP26 투표 · 랭킹 참여</small></div><div class="su-c">${Cloud.loginBtns ? Cloud.loginBtns('settings') : ''}</div></div>`}</section>`;
  },
  // 섹션 머리: 아이콘 · 이름 · 한 줄 설명 (2026-12-09 설정 화면 재구성 — 무엇을 바꾸는 곳인지 한눈에)
  sec(ic, title, desc, rows, cls = '') { return rows.trim() ? `<section class="su-sec ${cls}"><header class="su-h"><i>${ic}</i><div><h4>${title}</h4>${desc ? `<p>${desc}</p>` : ''}</div></header>${rows}</section>` : ''; },
  body(s, o = {}) {
    const mu = typeof Music !== 'undefined' ? Music.pref : {}, M = typeof Music !== 'undefined';
    const speed = `<div class="su-seg" data-su="speed">${[['slow', '느리게'], ['normal', '보통'], ['fast', '빠르게']].map(([v, l]) => `<button data-v="${v}" class="${s.simSpeed === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    return `<div class="su${o.career ? ' su-wide' : ''}">
      ${this.acct()}
      ${this.sec('🎮', '플레이', '경기 진행과 안내', `
        ${this.row('⏱', '기본 시뮬레이션 속도', '경기 화면에서도 언제든 바꿀 수 있어요', speed)}
        ${o.career ? this.row('🤝', '코치 계약 자동 연장', '켜 두면 재계약을 정하지 않은 코치는 사무국이 1년 연장해요. 끄면 계약이 끝나는 날 팀을 떠나요', this.sw('su-sxauto', App.state.sxAuto !== false)) : ''}
        ${o.career ? this.row('🎓', '튜토리얼 다시 보기', '코치진이 화면마다 처음 들어갈 때 안내해요', `<button class="btn-ghost sm" data-su="tut">처음부터</button>`) : ''}
        ${typeof Sim3 !== 'undefined' && Sim3.beta() ? this.row('⚙', '경기 엔진 (베타)', 'v3: 새 전투 · 운영 엔진 · v2: 예전 엔진. 다음 경기부터 적용돼요', `<div class="su-seg" data-su="engine">${[['v3', 'v3'], ['v2', 'v2']].map(([v, l]) => `<button data-v="${v}" class="${Sim3.pref() === v ? 'on' : ''}">${l}</button>`).join('')}</div>`) : ''}
        ${this.row('⏩', '인트로 건너뛰기', '다음 실행부터 스튜디오 영상과 시작 고지를 생략해요', this.sw('su-skip', s.skipIntro))}`)}
      ${this.sec('🔊', '소리', '효과음과 배경 음악', `
        ${this.row('🔈', '효과음 볼륨', '', `<div class="su-vol"><input type="range" id="su-vol" min="0" max="100" value="${s.volume}"><output>${s.volume}</output></div>`)}
        ${M ? this.row('🎵', '배경 음악', '밴픽에서는 밴픽 음악, 그 밖에는 월즈 주제가', this.sw('su-music', mu.on && !mu.hide)) : ''}
        ${M ? this.row('🙈', '음악 재생기 숨기기', '화면 아래 음악 버튼을 없애요 (음악도 꺼져요)', this.sw('su-muhide', mu.hide)) : ''}`)}
      ${this.sec('💾', '데이터', '저장 파일 옮기기 · 지키기', `
        ${this.row('📦', '세이브 백업', '모든 저장을 파일로 내보내거나, 다른 기기 · 주소에서 가져와요', `<button class="btn-ghost sm" data-su="backup">내보내기 / 가져오기</button>`)}`)}
      ${o.career ? this.sec('🚪', '나가기', '저장하지 않은 진행은 사라져요 — 먼저 저장하세요', `
        ${this.row('🏠', '메인 화면으로', '', `<button class="btn-ghost sm su-danger" data-su="title">메인 화면으로</button>`)}`, 'su-exit') : ''}
    </div>`;
  },
  bind(el, s, o = {}) {
    const q = x => el.querySelector(x), save = () => Settings.save(s);
    const sx = q('#su-sxauto'); if (sx) sx.onchange = () => { App.state.sxAuto = sx.checked; UI.toast(sx.checked ? '코치 계약 자동 연장 켜짐' : '코치 계약 자동 연장 꺼짐 — 재계약하지 않은 코치는 계약이 끝나면 떠나요'); };
    const sk = q('#su-skip'); if (sk) sk.onchange = () => { s.skipIntro = sk.checked; save(); };
    el.querySelectorAll('[data-su="speed"] button').forEach(b => b.onclick = () => { s.simSpeed = b.dataset.v; save(); el.querySelectorAll('[data-su="speed"] button').forEach(x => x.classList.toggle('on', x === b)); });
    el.querySelectorAll('[data-su="engine"] button').forEach(b => b.onclick = () => { Sim3.setPref(b.dataset.v); el.querySelectorAll('[data-su="engine"] button').forEach(x => x.classList.toggle('on', x === b)); UI.toast(`경기 엔진 ${b.dataset.v} — 다음 경기부터`); });
    const v = q('#su-vol'); if (v) { v.oninput = () => { v.nextElementSibling.textContent = v.value; }; v.onchange = () => { s.volume = +v.value; save(); }; }
    const mu = q('#su-music'), mh = q('#su-muhide');
    if (mu) mu.onchange = () => { if (mu.checked && mh && mh.checked) { mh.checked = false; Music.setHidden(false); } Music.setOn(mu.checked); UI.toast(mu.checked ? '배경 음악 켜짐' : '배경 음악 꺼짐'); };
    if (mh) mh.onchange = () => { Music.setHidden(mh.checked); if (mu) mu.checked = !mh.checked && !!Music.pref.on; UI.toast(mh.checked ? '음악 재생기를 숨겼습니다' : '음악 재생기를 다시 보여 줍니다'); };
    const act = { backup: () => Backup.open(), tut: () => Tutorial.reset(), title: o.toTitle, logout: async () => { await Cloud.logout(); o.redraw && o.redraw(); } };
    el.querySelectorAll('button[data-su]').forEach(b => { if (act[b.dataset.su]) b.onclick = act[b.dataset.su]; });
    if (typeof Cloud !== 'undefined' && Cloud.bindLogin) Cloud.bindLogin(el);
  },
};
