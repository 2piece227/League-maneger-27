// 쿠폰: 설정 › 데이터 아래 입력창 (js/setui.js). 코드는 대소문자 · 띄어쓰기를 가리지 않는다
//   LIST에 쿠폰을 추가한다:  'CODE': { name: '표시 이름', coins: 판타지 코인, until: 'YYYY-MM-DD'(선택, 그날까지) }
//   한 세이브(진행 중인 게임)에 쿠폰마다 한 번씩만 받는다 (App.state.coupons)
window.Coupon = {
  LIST: {
  },
  norm(v) { return String(v || '').replace(/\s+/g, '').normalize('NFC').toUpperCase(); },
  redeem(raw) {
    const code = this.norm(raw); if (!code) return '쿠폰 코드를 입력하세요.';
    const c = this.LIST[code]; if (!c) return '없는 쿠폰입니다.';
    const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);   // 한국 날짜
    if (c.until && today > c.until) return '기간이 끝난 쿠폰입니다.';
    if (!App.state || !App.state.teamId) return '게임을 시작하거나 불러온 뒤 입력하세요.';
    const used = (App.state.coupons ||= {}); if (used[code]) return '이미 사용한 쿠폰입니다.';
    const got = [];
    if (c.coins) { const F = App.state.fantasy; if (!F) return '판타지 모드에서 쓸 수 있는 쿠폰입니다.'; if (!F.admin) F.coins += c.coins; got.push(`🪙 ${c.coins.toLocaleString()}`); }
    used[code] = today;
    try { if (typeof Save !== 'undefined' && Save.auto) Save.auto(); } catch (e) {}
    return { ok: true, msg: `쿠폰 사용 완료: ${c.name || code}${got.length ? ' — ' + got.join(' · ') : ''}` };
  },
};
