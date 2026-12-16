// 인트로: 스튜디오 영상(건너뛸 수 없음) → 한 장짜리 고지(잠깐 떴다가 자동으로) → 메인 타이틀
Screens.intro = {
  NOTE_MS: 3200,     // 고지가 떠 있는 시간
  VIDEO_MAX: 15000,  // 영상이 멈춰 버려도 갇히지 않도록

  init() {
    this.el = $('#screen-intro');
    this.video = this.el.querySelector('#intro-video video');
    this.el.addEventListener('click', () => this.next());
    this.onKey = () => this.next();
    if (this.video) {
      this.video.addEventListener('ended', () => this.note());
      this.video.addEventListener('error', () => this.note());
    }
  },

  enter() {
    this.done = false;
    this.el.classList.remove('note', 'out');
    document.addEventListener('keydown', this.onKey);
    if (!this.video) return this.note();
    this.phase = 'video';
    this.el.classList.add('video');
    this.video.currentTime = 0;
    this.video.muted = false;
    // 소리 있는 자동 재생이 막히면 음소거로 다시 시도, 그것도 막히면 고지로 넘어간다
    this.video.play().catch(() => { this.video.muted = true; return this.video.play(); }).catch(() => this.note());
    this.timer = setTimeout(() => this.note(), this.VIDEO_MAX);
  },

  // 영상이 끝나면: 짧은 고지 한 장 → 자동으로 타이틀
  note() {
    if (this.phase === 'note' || this.done) return;
    this.phase = 'note';
    clearTimeout(this.timer);
    if (this.video) try { this.video.pause(); } catch (e) {}
    this.el.classList.add('note');
    this.timer = setTimeout(() => this.finish(), this.NOTE_MS);
  },

  next() {
    if (this.phase === 'video') return;   // 영상은 건너뛸 수 없다
    this.finish();
  },

  leave() {
    clearTimeout(this.timer);
    document.removeEventListener('keydown', this.onKey);
    if (this.video) try { this.video.pause(); } catch (e) {}
  },

  finish() {
    if (this.done) return;
    this.done = true;
    clearTimeout(this.timer);
    this.el.classList.add('out');
    setTimeout(() => App.show('title'), 350);
  },
};
