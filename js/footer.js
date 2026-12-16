// 게임 화면(커리어 · 판타지)에서는 하단 정보(버전 · 제작 · 디스코드 · 인스타 · 고지)를 띄우지 않고 각 화면 내용 맨 아래에 붙인다.
// 화면을 새로 그릴 때마다(#game-body 자식이 바뀔 때) 맨 끝에 다시 붙인다.
(() => {
  const src = document.querySelector('footer.legal'), body = document.getElementById('game-body');
  if (!src || !body) return;
  const make = () => {
    const f = document.createElement('footer'); f.className = 'legal legal-in';
    const ver = (src.querySelector('#lg-ver') || {}).textContent || '', law = [...src.querySelectorAll('.lg-law')].map(x => x.textContent);
    const ln = [...src.querySelectorAll('.lg-row a')].map(a => `<a href="${a.href}" target="_blank" rel="noopener">${a.textContent}</a>`).join('<span class="lg-dot">·</span>');
    f.innerHTML = `<div class="li-line">제작 <b>TRIP1EC0DE Team</b></div>`
      + `<div class="li-line li-links">${ln}</div>`
      + law.map(t => `<p class="li-p">${t}</p>`).join('')
      + `<div class="li-copy">© 2026 TRIP1EC0DE Team. Some rights reserved.</div>`
      + `<div class="li-brand"><b>LM 27</b><span class="li-ver">${ver}</span></div>`;
    return f;
  };
  let foot = make();
  const fix = () => { if (body.lastElementChild !== foot) { body.appendChild(foot); } };
  new MutationObserver(fix).observe(body, { childList: true });
  fix();
  // 게임 밖 화면(시작 · 타이틀 · 프로필 · 팀 선택): 화면 한 장 바로 아래에 붙여, 끝까지 내리면 보인다
  ['screen-intro', 'screen-title', 'screen-profile', 'screen-team'].forEach(id => { const sc = document.getElementById(id); if (sc) { const f = make(); f.classList.add('legal-out'); f.addEventListener('click', e => e.stopPropagation()); sc.appendChild(f); } });
})();
