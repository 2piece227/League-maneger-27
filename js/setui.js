// 설정 화면 (1.0.0 개편): 타이틀 설정 창 · 커리어 > 설정·저장이 같은 모양을 쓴다
//   바꾸는 즉시 저장 (예전 타이틀 설정은 '저장'을 눌러야 했다). 묶음: 계정 · 화면 · 소리 · 데이터
const SetUI = {
  sw(id, on) { return `<label class="su-sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span></span></label>`; },
  row(ic, title, sub, ctl) { return `<div class="su-row"><i class="su-ic">${ic}</i><div class="su-t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="su-c">${ctl}</div></div>`; },
  acct() {
    if (typeof Cloud === 'undefined' || !Cloud.on()) return '';
    const on = Cloud.member && Cloud.member();
    return `<section class="su-sec"><h4>계정</h4>${on
      ? this.row('👤', UI.esc(typeof Ranking !== 'undefined' ? Ranking.name() : Cloud.name()), `${UI.esc(Cloud.via())} 계정으로 로그인 · 투표와 랭킹에 쓰입니다`, `<button class="btn-ghost sm" data-su="logout">로그아웃</button>`)
      : `<div class="su-row su-login"><i class="su-ic">👤</i><div class="su-t"><b>로그인하지 않음</b><small>디스코드 · 구글로 로그인하면 AP26 투표 · 랭킹에 참여합니다 (세이브는 그대로 이 기기에)</small></div><div class="su-c">${Cloud.loginBtns ? Cloud.loginBtns('settings') : ''}</div></div>`}</section>`;
  },
  body(s, o = {}) {
    const mu = typeof Music !== 'undefined' ? Music.pref : {};
    return `<div class="su">
      ${this.acct()}
      <section class="su-sec"><h4>화면</h4>
        ${this.row('⏩', '인트로 건너뛰기', '다음 실행부터 고지 화면을 생략합니다', this.sw('su-skip', s.skipIntro))}
        ${this.row('⏱', '기본 시뮬레이션 속도', '경기 화면에서 언제든 바꿀 수 있습니다', `<div class="su-seg" data-su="speed">${[['slow', '느리게'], ['normal', '보통'], ['fast', '빠르게']].map(([v, l]) => `<button data-v="${v}" class="${s.simSpeed === v ? 'on' : ''}">${l}</button>`).join('')}</div>`)}
      </section>
      <section class="su-sec"><h4>소리</h4>
        ${this.row('🔊', '효과음 볼륨', '', `<div class="su-vol"><input type="range" id="su-vol" min="0" max="100" value="${s.volume}"><output>${s.volume}</output></div>`)}
        ${typeof Music !== 'undefined' ? this.row('🎵', '배경 음악', '밴픽에서는 밴픽 음악, 그 밖의 화면에서는 월즈 주제가', this.sw('su-music', mu.on && !mu.hide)) : ''}
        ${typeof Music !== 'undefined' ? this.row('🙈', '음악 재생기 숨기기', '화면 아래 음악 버튼과 재생기를 없앱니다 (음악도 꺼집니다)', this.sw('su-muhide', mu.hide)) : ''}
      </section>
      <section class="su-sec"><h4>데이터</h4>
        ${typeof CloudSave !== 'undefined' && typeof Cloud !== 'undefined' && Cloud.on() ? this.row('☁️', '클라우드 세이브', '로그인한 계정에 저장을 올려 두고 다른 기기 · 브라우저에서 이어 합니다', `<button class="btn-ghost sm" data-su="cloudsave">열기</button>`) : ''}
        ${this.row('💾', '세이브 백업', '모든 저장을 파일로 내보내거나 다른 기기 · 주소에서 가져옵니다', `<button class="btn-ghost sm" data-su="backup">내보내기 / 가져오기</button>`)}
        ${o.career ? this.row('🎓', '튜토리얼', '코치진이 화면마다 처음 들어갈 때 안내합니다', `<button class="btn-ghost sm" data-su="tut">처음부터 다시 보기</button>`) : ''}
        ${o.career ? this.row('🏠', '메인 화면으로', '저장하지 않은 진행은 사라집니다', `<button class="btn-ghost sm" data-su="title">메인 화면으로</button>`) : ''}
      </section>
      <section class="su-sec"><h4>쿠폰</h4>
        ${this.row('🎟️', '쿠폰', '받은 쿠폰 코드를 입력합니다 (진행 중인 게임에 적용)', `<div class="su-cp"><input id="su-coupon" type="text" maxlength="40" placeholder="쿠폰 코드" autocomplete="off" spellcheck="false"><button class="btn-ghost sm" data-su="coupon">입력</button></div>`)}
      </section>
    </div>`;
  },
  bind(el, s, o = {}) {
    const q = x => el.querySelector(x), save = () => Settings.save(s);
    const sk = q('#su-skip'); if (sk) sk.onchange = () => { s.skipIntro = sk.checked; save(); };
    el.querySelectorAll('[data-su="speed"] button').forEach(b => b.onclick = () => { s.simSpeed = b.dataset.v; save(); el.querySelectorAll('[data-su="speed"] button').forEach(x => x.classList.toggle('on', x === b)); });
    const v = q('#su-vol'); if (v) { v.oninput = () => { v.nextElementSibling.textContent = v.value; }; v.onchange = () => { s.volume = +v.value; save(); }; }
    const mu = q('#su-music'), mh = q('#su-muhide');
    if (mu) mu.onchange = () => { if (mu.checked && mh && mh.checked) { mh.checked = false; Music.setHidden(false); } Music.setOn(mu.checked); UI.toast(mu.checked ? '배경 음악 켜짐' : '배경 음악 꺼짐'); };
    if (mh) mh.onchange = () => { Music.setHidden(mh.checked); if (mu) mu.checked = !mh.checked && !!Music.pref.on; UI.toast(mh.checked ? '음악 재생기를 숨겼습니다' : '음악 재생기를 다시 보여 줍니다'); };
    const cp = q('#su-coupon'), useCp = () => { const r = Coupon.redeem(cp.value); UI.toast(r.ok ? r.msg : r, 3200); if (r.ok) cp.value = ''; };
    if (cp) cp.onkeydown = e => { if (e.key === 'Enter') useCp(); };
    const act = { backup: () => Backup.open(), cloudsave: () => CloudSave.open(), coupon: useCp, tut: () => Tutorial.reset(), title: o.toTitle, logout: async () => { await Cloud.logout(); o.redraw && o.redraw(); } };
    el.querySelectorAll('button[data-su]').forEach(b => { if (act[b.dataset.su]) b.onclick = act[b.dataset.su]; });
    if (typeof Cloud !== 'undefined' && Cloud.bindLogin) Cloud.bindLogin(el);
  },
};
