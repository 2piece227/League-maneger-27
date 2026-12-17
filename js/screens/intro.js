// 인트로: 스튜디오 영상(TRIP1EC0DE, 약 7초) → 한 줄 고지(잠깐 떴다 사라짐) → 메인 타이틀
//   소리: 브라우저가 소리 있는 자동 재생을 막으면 소리 없이 재생한다 (첫 방문 등). 영상은 끝까지 보고(건너뛰기 없음), 고지 화면은 누르면 바로 넘어간다
//   고지 전문은 예전처럼 길게 띄우지 않고 요약만 잠깐 (Riot 정책 문구 영어 원문은 화면 아래 바닥글에 늘 있다)
Screens.intro = {
  NOTE_MS: 2600,     // 고지가 떠 있는 시간
  VIDEO_MAX: 9000,   // 영상을 못 불러오거나 멈춰도 이 시간 뒤에는 넘어간다

  init() {
    this.el = $('#screen-intro');
    this.vid = $('.intro-vid', this.el);
    this.el.addEventListener('click', () => this.next());
    this.onKey = e => { if (!e.repeat) this.next(); };
    this.vid.addEventListener('ended', () => { if (this.phase === 'video') this.note(); });
    this.vid.addEventListener('error', () => { if (this.phase === 'video') this.note(); });
  },

  enter() {
    this.done = false;
    this.el.classList.remove('note', 'out');
    document.addEventListener('keydown', this.onKey);
    this.phase = 'video';
    const v = this.vid;
    try { v.currentTime = 0; } catch (e) {}
    v.muted = false; v.volume = .8;
    const p = v.play();
    if (p && p.catch) p.catch(() => { v.muted = true; v.play().catch(() => this.note()); });
    this.timer = setTimeout(() => { if (this.phase === 'video') this.note(); }, this.VIDEO_MAX);
  },

  leave() {
    clearTimeout(this.timer);
    document.removeEventListener('keydown', this.onKey);
    try { this.vid.pause(); } catch (e) {}
  },

  next() { if (this.phase === 'note') this.finish(); },   // 영상은 건너뛸 수 없고, 그다음 고지 화면만 눌러서 넘긴다

  note() {
    if (this.phase !== 'video') return;
    this.phase = 'note';
    clearTimeout(this.timer);
    try { this.vid.pause(); } catch (e) {}
    this.el.classList.add('note');
    this.timer = setTimeout(() => this.finish(), this.NOTE_MS);
  },

  finish() {
    if (this.done) return;
    this.done = true; this.phase = 'end';
    clearTimeout(this.timer);
    this.el.classList.add('out');
    setTimeout(() => App.show('title'), 350);
  },
};
