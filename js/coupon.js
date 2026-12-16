// 쿠폰: 이벤트 › 쿠폰센터 입력창 (js/fantasy.js FzEvent.coupon · 설정 쿠폰창은 2026-12-08 없앰). 코드는 대소문자 · 띄어쓰기를 가리지 않는다
//   LIST에 쿠폰을 추가한다:  'CODE': { name: '표시 이름', coins: 판타지 코인, desc: '보상 설명', from: 'YYYY-MM-DD'(선택, 그날부터), until: 'YYYY-MM-DD'(선택, 그날까지), limit: 선착순 인원(선택 · 관리자 통계 표시용, 서버 집계 연결 전), hidden: 1(목록에서 숨김) }
//   쿠폰센터(이벤트 › 쿠폰센터) 아래에 hidden이 아닌 쿠폰이 목록으로 뜬다 — 새 쿠폰은 LIST 맨 아래에 추가 (화면에는 최신이 맨 앞)
//   한 세이브(진행 중인 게임)에 쿠폰마다 한 번씩만 받는다 (App.state.coupons)
window.Coupon = {
  LIST: {
    '#b52f4f8a4db7b27a1bd5e6695e075bc493db243ab7043e0a1d1e71c2bc7097da': { name: '개발자 권한', admin: 1, hidden: 1 },   // hidden: 쿠폰센터 목록에 안 보임
    '#902e85732af39ef72279070ba9b94e44799e4f4c4918ac4743740a8dca046467': { name: '개발자 권한 해제', unadmin: 1, hidden: 1 },   // 관리자 권한을 빼고 일반 계정처럼 본다
    '#c1777d9c0a381a9e19ef22d41881001297f12727faeaaf5f24c1f28c9509d93e': { name: '관리자 통계', stats: 1, hidden: 1 },   // 상단바 '관리자 통계' 메뉴를 이 기기에서 보이게
    '#3d914f9348c9cc0ff8a79716700b9fcd4d2f3e711608004eb8f138bcba7f14d9': { name: '스페셜 퍼즐 조각', puzzle: '4-1', infinite: 1, adminOnly: 1, hidden: 1, desc: '스페셜 퍼즐판 조각 · 무제한 사용' },   // infinite: 몇 번이든 사용 가능
    BOSANGTEST: { name: '보상테스트', coins: 1000, desc: '🪙 1,000 · 쿠폰 사용 테스트용' },   // 2026-12-08   // 판타지 관리자 모드(무제한 코인 · 관리자 팩 등)를 이 세이브와 이 기기에 준다. 이름 ADMIN과 같은 권한
    '#00a31ecdd52de27642c3951c330605c6b7e1f6946acad0d7c4f01fef6310dfb5': { name: '2.0.0업데이트기념 !!!', coins: 2000, desc: '🪙 2,000 · 2.0.0 업데이트 기념' },   // 2026-12-16 · 원문은 드라이브 대외비 문서
  },
  // 비밀 쿠폰은 원문 대신 '#' + SHA-256(정리한 코드)로만 둔다 (js/sha.js). 원문 · 효과는 드라이브 대외비 문서 'secret code'
  find(code) { return this.LIST[code] || (typeof LMHash === 'function' ? this.LIST['#' + LMHash(code)] : null) || null; },
  norm(v) { return String(v || '').replace(/\s+/g, '').normalize('NFC').toUpperCase(); },
  redeem(raw) {
    const code = this.norm(raw); if (!code) return '쿠폰 코드를 입력하세요.';
    const c = this.find(code); if (!c) return '없는 쿠폰입니다.';
    const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);   // 한국 날짜
    if (c.until && today > c.until) return '기간이 끝난 쿠폰입니다.';
    if (c.from && today < c.from) return '아직 시작하지 않은 쿠폰입니다.';
    if (c.stats) { try { localStorage.setItem('lm27.adminStats', '1'); } catch (e) {} try { if (typeof Router !== 'undefined' && document.getElementById('tb-menu')) Router.onChange(); } catch (e) {} return { ok: true, msg: '관리자 메뉴가 열렸어요 — 상단바 설정 옆' }; }
    if (c.admin) return this.admin();
    if (c.unadmin) return this.unadmin();
    if (c.adminOnly && !(App.state && App.state.fantasy && App.state.fantasy.admin)) return '관리자만 사용할 수 있는 쿠폰입니다.';
    if (!App.state || !App.state.teamId) return '게임을 시작하거나 불러온 뒤 입력하세요.';
    const used = (App.state.coupons ||= {}); if (used[code] && !c.infinite) return '이미 사용한 쿠폰입니다.';
    const got = [];
    if (c.puzzle) { const F = App.state.fantasy; if (!F) return '판타지 모드에서 쓸 수 있는 쿠폰입니다.'; const P = (F.puzzle ||= { have: {} }); const had = !!P.have[c.puzzle]; P.have[c.puzzle] = 1; got.push(had ? '스페셜 퍼즐 조각 (이미 있음)' : '스페셜 퍼즐 조각'); try { FzEvent.puzReward(); } catch (e) {} }
    if (c.coins) { const F = App.state.fantasy; if (!F) return '판타지 모드에서 쓸 수 있는 쿠폰입니다.'; if (!F.admin) F.coins += c.coins; got.push(`🪙 ${c.coins.toLocaleString()}`); }
    if (!c.infinite) used[code] = today;
    try { Fantasy.saveSoon(); } catch (e) {}
    try { if (typeof Act !== 'undefined') { Act.ev('coupon', code, 1, 0, `쿠폰 사용 · ${code}`); if (c.coins) Act.gain('coupon', c.coins, `쿠폰 ${code}`); } } catch (e) {}
    return { ok: true, msg: `쿠폰 사용 완료: ${c.name || code}${got.length ? ' — ' + got.join(' · ') : ''}` };
  },
  // 개발자 권한: 이 기기에 기억해 두고(새 판타지도 관리자로 시작 — js/fantasy.js begin) 진행 중인 판타지에도 바로 준다
  ADMIN_KEY: 'lm27.fzAdmin',
  isDev() { try { return localStorage.getItem(this.ADMIN_KEY) === '1'; } catch (e) { return false; } },
  unadmin() {
    try { localStorage.removeItem(this.ADMIN_KEY); } catch (e) {}
    const F = App.state && App.state.fantasy;
    if (F && F.admin) { delete F.admin; delete F.adk; F.coins = 50000; F.prot = 0; try { Fantasy.saveSoon(); } catch (e) {} }
    try { FzEvent.badge(); } catch (e) {}
    return { ok: true, msg: '개발자 권한 해제 — 이제 일반 계정과 같아요 (코인 50,000 · 보호권 0)' };
  },
  admin() {
    try { localStorage.setItem(this.ADMIN_KEY, '1'); } catch (e) { return '이 브라우저에서는 저장할 수 없어 권한을 줄 수 없습니다.'; }
    const F = App.state && App.state.fantasy;
    if (!F) return { ok: true, msg: '개발자 권한 등록 — 다음에 새로 시작하는 판타지부터 관리자 모드입니다' };
    Object.assign(F, { admin: 1, adk: 2, prot: 999, coins: Fantasy.INF }); delete F.exAdmin;
    try { Fantasy.saveSoon(); } catch (e) {}
    return { ok: true, msg: '개발자 권한 적용 — 이 판타지는 관리자 모드입니다 (무제한 코인 · 관리자 팩)' };
  },
};
