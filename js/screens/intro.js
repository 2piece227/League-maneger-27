// 인트로: 영상 → 비영리·비보증·중단 가능 고지 → 메인 타이틀
Screens.intro = {
  AUTO_MS: 14000,
  timer: null,

  init() {
    this.el = $('#screen-intro');
    this.video = this.el.querySelector('#intro-video video');
    this.el.addEventListener('click', () => this.next());
    this.onKey = () => this.next();
    if (this.video) {
      this.video.addEventListener('ended', () => this.endVideo());
      this.video.addEventListener('error', () => this.endVideo());
    }
  },

  enter() {
    this.done = false;
    this.inVideo = false;
    if (this.video) {
      this.inVideo = true;
      this.el.classList.add('video');
      this.el.classList.remove('play');
      document.addEventListener('keydown', this.onKey);
      this.video.currentTime = 0;
      this.video.muted = false;
      // 소리 있는 자동 재생이 막히면 음소거로 다시 시도, 그것도 막히면 고지로 넘어간다
      this.video.play().catch(() => {
        this.video.muted = true;
        return this.video.play();
      }).catch(() => this.endVideo());
      // 영상이 멈춰 버려도 갇히지 않도록
      this.vtimer = setTimeout(() => this.endVideo(), 15000);
    } else {
      this.startNotice();
    }
  },

  endVideo() {
    if (!this.inVideo) return;
    this.inVideo = false;
    clearTimeout(this.vtimer);
    document.removeEventListener('keydown', this.onKey);
    try { this.video.pause(); } catch (e) {}
    this.el.classList.remove('video');
    this.startNotice();
  },

  startNotice() {
    this.el.classList.remove('play');
    void this.el.offsetWidth;
    this.el.classList.add('play');
    // 고지문이 다 뜨기 전 실수로 넘어가지 않도록 키 입력은 잠깐 뒤부터 받는다
    this.ktimer = setTimeout(() => document.addEventListener('keydown', this.onKey), 600);
    this.timer = setTimeout(() => this.finish(), this.AUTO_MS);
  },

  next() {
    if (this.inVideo) this.endVideo();
    else this.finish();
  },

  leave() {
    clearTimeout(this.timer); clearTimeout(this.ktimer); clearTimeout(this.vtimer);
    document.removeEventListener('keydown', this.onKey);
    if (this.video) try { this.video.pause(); } catch (e) {}
  },

  finish() {
    if (this.done) return;
    this.done = true;
    App.show('title');
  },
};
