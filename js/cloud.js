// 온라인 계정 (Supabase) — 준비 단계: URL · 공개 키를 넣기 전까지는 아무 것도 하지 않는다 (Cloud.on() = false)
//   공개 키(anon / publishable)는 브라우저에 그대로 나가도 되는 값이다 — 쓰기 권한은 서버의 행 보안(RLS) · 함수가 막는다
//   비밀 키(service_role / secret)는 절대 여기 · 저장소 · 채팅에 넣지 않는다 (Supabase 대시보드의 Edge Function 비밀 값에만)
//   서버 쪽: supabase/migrations (테이블 · 함수) · supabase/functions/open-pack (팩) · 설정 순서는 docs/supabase.md
const Cloud = {
  URL: 'https://hehqavwgpeuwlzehwtst.supabase.co',
  KEY: 'sb_publishable_kusdYrAnhdngNNM3hK5Jqw_wLadC6nr',   // 공개 키 (publishable) — 브라우저에 나가도 되는 값
  DISCORD: false,   // 디스코드 로그인 (Supabase Authentication → Discord 설정을 마치면 true)
  LIB: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm',
  session: null, _sb: null, _subs: [],
  on() { return !!(this.URL && this.KEY); },
  user() { return (this.session && this.session.user) || null; },
  name() { const m = (this.user() || {}).user_metadata || {}; return m.full_name || m.name || '감독'; },
  sub(fn) { this._subs.push(fn); return () => { this._subs = this._subs.filter(f => f !== fn); }; },
  emit() { this._subs.forEach(f => { try { f(this.user()); } catch (e) { console.warn('[cloud]', e); } }); },
  // 라이브러리는 처음 쓸 때만 받는다 (게임 시작이 느려지지 않게)
  async sb() {
    if (!this.on()) return null;
    if (!this._sb) this._sb = (async () => {
      const { createClient } = await import(this.LIB);
      const sb = createClient(this.URL, this.KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'lm27.cloud' } });
      sb.auth.onAuthStateChange((ev, s) => { this.session = s; this.emit(); });
      const { data } = await sb.auth.getSession(); this.session = data.session; this.emit();
      return sb;
    })().catch(e => { this._sb = null; console.warn('[cloud] 연결 실패', e); return null; });
    return this._sb;
  },
  // 디스코드 로그인 (사이트 위쪽 디스코드 버튼과 어울리게). 돌아오면 ?code=… 를 라이브러리가 받아 세션으로 바꾼다
  async login(provider = 'discord') {
    const sb = await this.sb(); if (!sb) return;
    const back = location.origin + location.pathname;   // 게임 주소 그대로 (해시 라우트는 버린다)
    const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: back } });
    if (error) UI.toast('로그인 실패: ' + error.message, 4000);
  },
  // 계정이 없으면 익명 계정을 만든다 (랭킹용 · Supabase Authentication → Allow anonymous sign-ins)
  async ensure() {
    const sb = await this.sb(); if (!sb) return null;
    if (this.user()) return this.user();
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) throw new Error(/anonymous/i.test(error.message) ? '서버에서 익명 계정이 꺼져 있습니다' : error.message);
    this.session = data.session; this.emit(); return this.user();
  },
  async logout() { const sb = await this.sb(); if (sb) await sb.auth.signOut(); },
  async call(fn, args) { const sb = await this.sb(); if (!sb) throw new Error('온라인 계정이 꺼져 있습니다'); const { data, error } = await sb.rpc(fn, args || {}); if (error) throw new Error(error.message); return data; },
  async wallet() { const sb = await this.sb(); if (!sb || !this.user()) return null; const { data } = await sb.from('wallets').select('tokens,last_daily').maybeSingle(); return data; },
  async myCards() { const sb = await this.sb(); if (!sb || !this.user()) return []; const { data } = await sb.from('cards').select('*').eq('owner', this.user().id).order('created_at', { ascending: false }); return data || []; },
  async market(limit = 50) { const sb = await this.sb(); if (!sb) return []; const { data } = await sb.from('listings').select('id,price,created_at,seller,card:cards(id,card_key,season,ovr,lvl)').order('created_at', { ascending: false }).limit(limit); return data || []; },
  daily() { return this.call('claim_daily'); },
  list(card, price) { return this.call('list_card', { p_card: card, p_price: price }); },
  unlist(id) { return this.call('cancel_listing', { p_listing: id }); },
  buy(id) { return this.call('buy_listing', { p_listing: id }); },
  async openPack(pack) { const sb = await this.sb(); if (!sb) throw new Error('온라인 계정이 꺼져 있습니다'); const { data, error } = await sb.functions.invoke('open-pack', { body: { pack } }); if (error) throw new Error(error.message); return data.cards; },
  // 온라인 대련 화면 위쪽 계정 줄 (켜져 있을 때만)
  box() {
    if (!this.on() || !this.DISCORD) return typeof Ranking !== 'undefined' ? Ranking.box('fz_duel') : '';
    const u = this.user();
    return `<div class="card cl-acct">${u ? `<span>온라인 계정 <b>${UI.esc(this.name())}</b></span><button class="btn-ghost sm" data-cl="out">로그아웃</button>` : `<span>온라인 계정으로 로그인하면 토큰 · 온라인 카드 · 이적시장을 쓸 수 있습니다 (준비 중)</span><button class="btn-primary sm" data-cl="in">디스코드로 로그인</button>`}</div>`;
  },
  bind(el) {
    if (typeof Ranking !== 'undefined') Ranking.bind(el); el.querySelectorAll('[data-cl]').forEach(b => { b.onclick = () => b.dataset.cl === 'in' ? this.login() : this.logout(); }); },
};
// 로그인에서 돌아왔거나(?code=) 예전에 로그인했으면 바로 연결해 세션을 살린다
if (Cloud.on()) { let had = false; try { had = !!localStorage.getItem('lm27.cloud'); } catch (e) {} if (had || /[?&]code=/.test(location.search)) Cloud.sb(); }
