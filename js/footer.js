// 게임 화면(커리어 · 판타지)에서는 하단 정보(버전 · 제작 · 디스코드 · 인스타 · 고지)를 띄우지 않고 각 화면 내용 맨 아래에 붙인다.
// 화면을 새로 그릴 때마다(#game-body 자식이 바뀔 때) 맨 끝에 다시 붙인다.
(() => {
  const src = document.querySelector('footer.legal'), body = document.getElementById('game-body');
  if (!src || !body) return;
  const make = () => { const f = src.cloneNode(true); f.className = 'legal legal-in'; f.removeAttribute('id'); f.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); return f; };
  let foot = make();
  const fix = () => { if (body.lastElementChild !== foot) { if (!foot.querySelector('.lg-row b')) foot = make(); body.appendChild(foot); } };
  new MutationObserver(fix).observe(body, { childList: true });
  fix();
})();
