// 온라인 계정 (Supabase) — 준비 단계: URL · 공개 키를 넣기 전까지는 아무 것도 하지 않는다 (Cloud.on() = false)
//   공개 키(anon / publishable)는 브라우저에 그대로 나가도 되는 값이다 — 쓰기 권한은 서버의 행 보안(RLS) · 함수가 막는다
//   비밀 키(service_role / secret)는 절대 여기 · 저장소 · 채팅에 넣지 않는다 (Supabase 대시보드의 Edge Function 비밀 값에만)
//   서버 쪽: supabase/migrations (테이블 · 함수) · supabase/functions/open-pack (팩) · 설정 순서는 docs/supabase.md
const Cloud = {
  URL: 'https://hehqavwgpeuwlzehwtst.supabase.co',
  KEY: 'sb_publishable_kusdYrAnhdngNNM3hK5Jqw_wLadC6nr',   // 공개 키 (publishable) — 브라우저에 나가도 되는 값
  DISCORD: false,   // 예전 온라인 계정 줄 (토큰 · 카드 거래) — 쓰지 않음
  // 로그인 (투표 · 랭킹 · AP26 보상은 로그인 계정 하나에 한 번): Supabase Authentication → Providers에서 켠 것만
  PROVIDERS: [['discord', '디스코드'], ['google', '구글']],
  LIB: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm',
  session: null, _sb: null, _subs: [],
  on() { return !!(this.URL && this.KEY); },
  user() { return (this.session && this.session.user) || null; },
  // 로그인한 진짜 계정인가 (브라우저 익명 계정 제외)
  member() { const u = this.user(); return !!(u && !u.is_anonymous); },
  anon() { const u = this.user(); return !!(u && u.is_anonymous); },
  // 계정 이름: 디스코드 표시 이름 → 이름 → 이메일 앞부분
  name() { const m = (this.user() || {}).user_metadata || {}, c = m.custom_claims || {}; return String(c.global_name || m.full_name || m.name || m.user_name || (m.email || '').split('@')[0] || '감독').slice(0, 16); },
  via() { const u = this.user(), p = u && u.app_metadata && u.app_metadata.provider; return (this.PROVIDERS.find(x => x[0] === p) || [p, p || ''])[1]; },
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
  // 로그인 (디스코드 · 구글). 이 브라우저에 익명 계정(예전 투표)이 있으면 그 계정에 연결해 투표를 그대로 살린다
  //   돌아오면 ?code=… 를 라이브러리가 받아 세션으로 바꾼다. after: 돌아온 뒤 할 일 (vote · rank)
  async login(provider = 'discord', after) {
    const sb = await this.sb(); if (!sb) return UI.toast('서버에 연결하지 못했습니다');
    const back = location.origin + location.pathname;   // 게임 주소 그대로 (해시 라우트는 버린다)
    try { localStorage.setItem('lm27.login', JSON.stringify({ provider, after: after || '', at: Date.now() })); } catch (e) {}
    const opt = { provider, options: { redirectTo: back } };
    const { error } = this.anon() && sb.auth.linkIdentity ? await sb.auth.linkIdentity(opt) : await sb.auth.signInWithOAuth(opt);
    if (error) UI.toast('로그인하지 못했습니다: ' + (/not enabled|Unsupported provider/i.test(error.message) ? '이 로그인은 아직 준비 중입니다' : /manual linking/i.test(error.message) ? '서버 설정(계정 연결)이 꺼져 있습니다' : error.message), 4500);
  },
  // 로그인에서 돌아왔을 때: 그 소셜 계정이 이미 다른 계정에 연결돼 있으면(다른 브라우저에서 먼저 로그인) 익명 계정을 버리고 그 계정으로 로그인
  async back() {
    let L = null; try { L = JSON.parse(localStorage.getItem('lm27.login') || 'null'); } catch (e) {}
    const q = new URLSearchParams(location.search + '&' + location.hash.replace(/^#/, ''));
    const err = q.get('error_code') || q.get('error');
    if (err) {
      history.replaceState(null, '', location.pathname);
      if (L && /identity_already_exists|already linked|exists/i.test(err + ' ' + (q.get('error_description') || '')) && !L.retry) {
        try { localStorage.setItem('lm27.login', JSON.stringify({ ...L, retry: 1 })); } catch (e) {}
        const sb = await this.sb(); if (sb) { await sb.auth.signOut(); await sb.auth.signInWithOAuth({ provider: L.provider, options: { redirectTo: location.origin + location.pathname } }); }
        return;
      }
      try { localStorage.removeItem('lm27.login'); } catch (e) {}
      setTimeout(() => UI.toast('로그인하지 못했습니다: ' + (q.get('error_description') || err), 5000), 1500);
      return;
    }
    await this.sb();
    if (!L || Date.now() - L.at > 10 * 60 * 1000) return;
    if (!this.member()) return;
    try { localStorage.removeItem('lm27.login'); } catch (e) {}
    this._after = L.after || '';
    setTimeout(() => {
      UI.toast(`${typeof Ranking !== 'undefined' ? Ranking.name() : this.via()} 님, ${this.via()} 계정으로 로그인했습니다`, 3500);
      if (this._after === 'vote' && typeof Vote !== 'undefined') Vote.show(true);
      else if (this._after === 'rank' && typeof Ranking !== 'undefined') Ranking.open();
      else if (this._after === 'save' && typeof CloudSave !== 'undefined') CloudSave.open();
      this._after = '';
    }, 1800);
  },
  // 로그인 버튼 줄 (투표 · 랭킹 · 설정)
  loginBtns(after, label = '로 로그인') { return `<span class="cl-login">${this.PROVIDERS.map(([k, n]) => `<button class="cl-lg ${k}" data-login="${k}" data-after="${after || ''}">${this.icon(k)}<span>${n}${label}</span></button>`).join('')}</span>`; },
  icon(k) {
    if (k === 'discord') return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18 18 0 0 0-5.6 0L8.6 3a19.6 19.6 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.8 19.8 0 0 0 6 3l1.3-2.1a12.8 12.8 0 0 1-2-1l.5-.4a14 14 0 0 0 12.2 0l.5.4-2 1 1.3 2.1a19.7 19.7 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.7ZM8 15.4c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.6 8 10.6s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"/></svg>';
    return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7Z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3a7.2 7.2 0 0 1-10.8-3.8h-4v3.1A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8Z"/></svg>';
  },
  bindLogin(el) { el.querySelectorAll('[data-login]').forEach(b => { b.onclick = () => this.login(b.dataset.login, b.dataset.after); }); },
  // 계정이 없으면 익명 계정을 만든다 (랭킹용 · Supabase Authentication → Allow anonymous sign-ins)
  async ensure() {
    const sb = await this.sb(); if (!sb) return null;
    if (this.user()) return this.user();
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) throw new Error(/anonymous/i.test(error.message) ? '서버에서 익명 계정이 꺼져 있습니다' : error.message);
    this.session = data.session; this.emit(); return this.user();
  },
  async logout() { const sb = await this.sb(); if (sb) await sb.auth.signOut(); this.session = null; this.emit(); },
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
if (Cloud.on()) { let had = false; try { had = !!localStorage.getItem('lm27.cloud'); } catch (e) {} if (had || /[?&#](code|error)=/.test(location.search + location.hash)) Cloud.back(); }
