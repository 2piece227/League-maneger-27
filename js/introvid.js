// 인트로 영상: 타이틀에서 커리어 · 판타지를 새로 시작하거나 이어할 때 한 번 틀고 나서 들어간다 (건너뛸 수 없음)
const IntroVideo = {
  SRC: 'assets/intro/intro.mp4',
  busy: false,

  play(done) {
    if (this.busy) return;
    this.busy = true;
    const box = document.createElement('div');
    box.className = 'introvid';
    box.innerHTML = `<video src="${this.SRC}" playsinline preload="auto"></video>`;
    document.body.appendChild(box);
    const v = box.querySelector('video');
    let ended = false;
    const end = () => {
      if (ended) return; ended = true;
      clearTimeout(t);
      try { v.pause(); } catch (e) {}
      box.remove();
      this.busy = false;
      done();
    };
    v.addEventListener('ended', end);
    v.addEventListener('error', end);
    // 영상이 멈춰 버려도 갇히지 않도록
    const t = setTimeout(end, 15000);
    // 버튼을 누른 직후라 소리 재생이 대부분 허용된다. 막히면 음소거, 그것도 막히면 바로 들어간다
    v.play().catch(() => { v.muted = true; return v.play(); }).catch(end);
  },

  // 타이틀 화면에서 부른 경우에만 영상을 먼저 튼다
  gate(fn) {
    return function (...a) {
      if (!(App.current && App.current.id === 'screen-title')) return fn.apply(this, a);
      IntroVideo.play(() => fn.apply(this, a));
      return true;
    };
  },
};

(() => {
  const A = Screens.title.actions;
  A.new = IntroVideo.gate(A.new);                       // 새 커리어
  SaveSystem.load = IntroVideo.gate(SaveSystem.load);   // 이어하기 · 불러오기 (커리어 · 판타지)
  Fantasy.start = IntroVideo.gate(Fantasy.start);       // 판타지 시작 · 새로 시작
})();
