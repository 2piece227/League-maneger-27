// 사이트 이전 안내 (예전 주소 2piece227.github.io 전용 · 베타 경로에서는 띄우지 않는다)
//   저장은 브라우저에 주소별로 있어 새 주소로 자동으로 옮겨지지 않는다 → 내보내기 → 새 주소에서 가져오기
(() => {
  if (window.LM_BETA || !/github\.io$/.test(location.hostname)) return;
  const NEW = 'https://lm27.party/play/';
  const css = document.createElement('style');
  css.textContent = `
.mv-bar { position: fixed; left: 0; right: 0; top: 0; z-index: 9000; display: flex; align-items: center; justify-content: center; gap: 10px; flex-wrap: wrap; padding: 8px 14px; background: linear-gradient(90deg, #6b4c12, #c8a24a 50%, #6b4c12); color: #1c1404; font-size: 13px; font-weight: 700; box-shadow: 0 2px 12px #000a; }
.mv-bar button, .mv-bar a { padding: 4px 12px; border-radius: 6px; border: 1px solid #1c1404; background: #1c1404; color: #f0d58a; font-size: 12px; font-weight: 700; cursor: pointer; text-decoration: none; }
.mv-bar a { background: transparent; color: #1c1404; }
.mv-box p { margin: 0 0 10px; line-height: 1.6; } .mv-box ol { margin: 0 0 10px; padding-left: 20px; line-height: 1.8; } .mv-box b { color: #f0d58a; } .mv-box a { color: #f0d58a; }
`;
  document.head.appendChild(css);
  const exp = () => { if (typeof Backup !== 'undefined' && Backup.open) Backup.open(); else UI.toast('설정 › 세이브 내보내기를 이용해 주세요'); };
  const bar = () => {
    if (document.querySelector('.mv-bar')) return;
    const b = document.createElement('div'); b.className = 'mv-bar';
    b.innerHTML = `<span>📢 LM27이 <u>lm27.party</u>로 이사했습니다 · 이 주소는 더 이상 업데이트되지 않아요</span><button data-mv="exp">저장 내보내기</button><a href="${NEW}">새 사이트로 →</a>`;
    b.querySelector('[data-mv="exp"]').onclick = exp;
    document.body.appendChild(b);
  };
  const modal = () => {
    try { if (sessionStorage.getItem('lm27.moved')) return; sessionStorage.setItem('lm27.moved', '1'); } catch (e) {}
    if (typeof UI === 'undefined' || !UI.modal) return;
    UI.modal({ title: '📢 LM27 사이트 이전 안내', body: `<div class="mv-box">
      <p>LM27이 정식 출시와 함께 <b>lm27.party</b>로 옮겼습니다. 앞으로 업데이트 · 버그 수정 · 새 모드(판타지 · 온라인 대련 · 랭킹)는 <b>새 사이트에서만</b> 진행됩니다.</p>
      <p>저장은 브라우저에 주소별로 보관돼서 <b>새 사이트로 자동으로 옮겨지지 않습니다.</b> 아래 순서로 옮겨 주세요.</p>
      <ol><li>여기서 <b>저장 내보내기</b> → 파일로 내보내기(또는 코드 복사)</li><li><a href="${NEW}">lm27.party/play</a>의 <b>설정 › 내보내기 / 가져오기</b>에서 가져오기</li></ol>
      <p>그동안 베타를 함께해 주셔서 감사합니다!</p></div>`,
      actions: [{ label: '나중에' }, { label: '저장 내보내기', onClick: () => { setTimeout(exp, 50); } }, { label: '새 사이트로 가기', primary: true, onClick: () => { location.href = NEW; } }] });
  };
  const go = () => { bar(); setTimeout(modal, 1200); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
