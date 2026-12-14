// 게임 화면 공용 그래픽: 팀 로고 배지, 포지션 아이콘, 국기, 결정적 목업 값
const G = {
  DISCORD: 'https://discord.com/invite/exEqjKpTQ',   // 베타 디스코드 (타이틀 메뉴 · 상단바)
  // 경기 단계 이름 (일정 데이터는 영어): Week 3 → 3주 차, Playoffs Round 1 → 플레이오프 1라운드
  tab(t) {
    if (!t) return '';
    const R = [[/^Week (\d+)$/, '$1주 차'], [/^Group Stage Day (\d+)$/, '그룹 $1일 차'], [/^Groups Day (\d+)$/, '그룹 $1일 차'], [/^Group Stage$/, '그룹 스테이지'], [/^Playoffs Round (\d+)$/, '플레이오프 $1라운드'], [/^Bracket Round (\d+)$/, '토너먼트 $1라운드'], [/^Swiss Round (\d+)$/, '스위스 스테이지 $1라운드'], [/^Play-In Round (\d+)$/, '플레이-인 $1라운드'], [/^Play-In Day (\d+)$/, '플레이-인 $1일 차'], [/^Play-In$/, '플레이-인'], [/^Round (\d+)$/, '$1라운드'], [/^Quarterfinals$/, '8강'], [/^Semifinals$/, '4강'], [/^Finals$/, '결승'], [/^Third-Place Match$/, '3·4위전'], [/^Tiebreakers$/, '순위 결정전'], [/^Last Chance$/, '최종 선발전'], [/^Knight's Road$/, '나이츠 로드']];
    for (const [re, to] of R) if (re.test(t)) return t.replace(re, to);
    return t;
  },
  ROLES: ['TOP', 'JGL', 'MID', 'BOT', 'SUP'],
  // 포지션 정규화: 데이터에 'Bot,Support' · 'Support' 같은 값이 섞여 오면 다섯 포지션 중 하나로 (첫 항목 기준). 모르면 null
  role(x) {
    if (G.ROLES.includes(x)) return x;
    const s = String(x || '').toLowerCase().split(/[,/]/)[0].trim();
    return /^top/.test(s) ? 'TOP' : /^(jun|jgl|jg)/.test(s) ? 'JGL' : /^mid/.test(s) ? 'MID' : /^(bot|adc|ad)/.test(s) ? 'BOT' : /^sup/.test(s) ? 'SUP' : null;
  },
  ROLE_KO: { TOP: '탑', JGL: '정글', MID: '미드', BOT: '원딜', SUP: '서포터' },

  // 팀 로고. 로고가 없거나 깨지면 팀 컬러 원 + 약칭.
  team(t, cls = '') {
    if (!t) return '';
    const mono = `<span class="team-badge ${cls}" style="--c:${t.color || '#555'}">${UI.esc(t.short || '?')}</span>`;
    const tt = t.id && t.id !== 'free' ? ` data-tt="${t.id}"` : '';
    return t.logo ? `<span class="team-logo ${cls}"${tt} title="${UI.esc(t.name)}">${UI.img(t.logo, '', mono)}</span>` : mono.replace('<span ', `<span${tt} `);
  },

  // 선수 이름 앞에 붙는 OVR 배지 (코치·능력치 없는 선수는 비움)
  ovr(p, cls = '') {
    if (!p || p.role === 'COACH' || p.ovr == null) return '';
    const v = p.ovr, c = v >= 90 ? 'top' : v >= 80 ? 'hi' : v >= 70 ? 'mid' : 'lo';
    // 컨디션 · 사기 · 감독 관계로 오르내린 만큼 (경기에 실제로 들어가는 값). 1 미만이면 표시하지 않는다
    const b = typeof Cond !== 'undefined' && App.state.teamId && !p.free ? Cond.parts(p) : null, d = b ? Math.round(b.total) : 0;
    const tip = b ? `오버롤 ${v} · 컨디션 ${b.form >= 0 ? '+' : ''}${b.form.toFixed(1)} · 사기 ${b.morale >= 0 ? '+' : ''}${b.morale.toFixed(1)} · 관계 ${b.rel >= 0 ? '+' : ''}${b.rel.toFixed(1)} → 경기 오버롤 ${Math.round(v + b.total)}` : '오버롤 · 누르면 프로필';
    return `<i class="ovr-b ${c} ${cls}" data-pp="${p.id}" title="${tip}">${v}${d ? `<em class="ovr-d ${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</em>` : ''}</i>`;
  },

  // 선수 사진(없으면 이니셜)
  face(p, cls = 'pl-ph') {
    const pp = p.id && !(p.name || '').startsWith('?') ? ` data-pp="${p.id}"` : '';
    return UI.img(p.photo, cls, `<div class="${cls} pl-ph-empty"${pp}>${UI.esc((p.name || '?').slice(0, 1))}</div>`).replace('<img class=', `<img${pp} class=`);
  },

  // 포지션 아이콘: 롤 클라이언트 공식 아이콘 모양 (assets/positions/*.svg 와 동일)
  POS_SVG: {
    TOP: '<path class="pi-dim" fill-rule="evenodd" d="M21,14H14v7h7V14Zm5-3V26L11.014,26l-4,4H30V7.016Z"/><polygon class="pi-on" points="4 4 4.003 28.045 9 23 9 9 23 9 28.045 4.003 4 4"/>',
    JGL: '<path class="pi-on" fill-rule="evenodd" d="M25,3c-2.128,3.3-5.147,6.851-6.966,11.469A42.373,42.373,0,0,1,20,20a27.7,27.7,0,0,1,1-3C21,12.023,22.856,8.277,25,3ZM13,20c-1.488-4.487-4.76-6.966-9-9,3.868,3.136,4.422,7.52,5,12l3.743,3.312C14.215,27.917,16.527,30.451,17,31c4.555-9.445-3.366-20.8-8-28C11.67,9.573,13.717,13.342,13,20Zm8,5a15.271,15.271,0,0,1,0,2l4-4c0.578-4.48,1.132-8.864,5-12C24.712,13.537,22.134,18.854,21,25Z"/>',
    MID: '<path class="pi-dim" fill-rule="evenodd" d="M30,12.968l-4.008,4L26,26H17l-4,4H30ZM16.979,8L21,4H4V20.977L8,17,8,8h8.981Z"/><polygon class="pi-on" points="25 4 4 25 4 30 9 30 30 9 30 4 25 4"/>',
    BOT: '<path class="pi-dim" fill-rule="evenodd" d="M13,20h7V13H13v7ZM4,4V26.984l3.955-4L8,8,22.986,8l4-4H4Z"/><polygon class="pi-on" points="29.997 5.955 25 11 25 25 11 25 5.955 29.997 30 30 29.997 5.955"/>',
    SUP: '<path class="pi-on" fill-rule="evenodd" d="M26,13c3.535,0,8-4,8-4H23l-3,3,2,7,5-2-3-4h2ZM22,5L20.827,3H13.062L12,5l5,6Zm-5,9-1-1L13,28l4,3,4-3L18,13ZM11,9H0s4.465,4,8,4h2L7,17l5,2,2-7Z"/>',
  },
  pos(role, withLabel = false) {
    const svg = this.POS_SVG[role];
    if (!svg) return `<span class="pos-ic none">${UI.esc(role || '-')}</span>`;
    return `<span class="pos-ic" title="${this.ROLE_KO[role]}"><svg viewBox="0 0 34 34" aria-hidden="true">${svg}</svg>${withLabel ? `<b>${role}</b>` : ''}</span>`;
  },

  NATION: {
    'South Korea': ['kr', '대한민국'], China: ['cn', '중국'], Taiwan: ['tw', '대만'], 'Hong Kong': ['hk', '홍콩'],
    Vietnam: ['vn', '베트남'], Spain: ['es', '스페인'], Germany: ['de', '독일'], Romania: ['ro', '루마니아'],
    Greece: ['gr', '그리스'], Denmark: ['dk', '덴마크'], France: ['fr', '프랑스'], Sweden: ['se', '스웨덴'],
    Croatia: ['hr', '크로아티아'], Portugal: ['pt', '포르투갈'], 'Czech Republic': ['cz', '체코'],
    'United Kingdom': ['gb', '영국'], 'United States': ['us', '미국'], Canada: ['ca', '캐나다'],
    Ukraine: ['ua', '우크라이나'], Turkey: ['tr', '튀르키예'], Poland: ['pl', '폴란드'], Slovenia: ['si', '슬로베니아'],
    Norway: ['no', '노르웨이'], Lithuania: ['lt', '리투아니아'], Australia: ['au', '호주'], Japan: ['jp', '일본'], Argentina: ['ar', '아르헨티나'],
    // 국기가 안 뜨던 국적 (데이터에는 있는데 표에 없던 것 — 1.0 전 점검)
    Belgium: ['be', '벨기에'], Netherlands: ['nl', '네덜란드'], Italy: ['it', '이탈리아'], Algeria: ['dz', '알제리'], Jordan: ['jo', '요르단'],
    Brazil: ['br', '브라질'], Russia: ['ru', '러시아'], Bulgaria: ['bg', '불가리아'], Thailand: ['th', '태국'], Mexico: ['mx', '멕시코'],
    Philippines: ['ph', '필리핀'], 'New Zealand': ['nz', '뉴질랜드'], Armenia: ['am', '아르메니아'], Belarus: ['by', '벨라루스'], Chile: ['cl', '칠레'],
    'Dominican Republic': ['do', '도미니카 공화국'], Estonia: ['ee', '에스토니아'], Finland: ['fi', '핀란드'], Hungary: ['hu', '헝가리'], Serbia: ['rs', '세르비아'],
    Slovakia: ['sk', '슬로바키아'], Switzerland: ['ch', '스위스'], Venezuela: ['ve', '베네수엘라'], Austria: ['at', '오스트리아'], Ireland: ['ie', '아일랜드'],
    Latvia: ['lv', '라트비아'], Israel: ['il', '이스라엘'], Morocco: ['ma', '모로코'], Egypt: ['eg', '이집트'], Peru: ['pe', '페루'], Colombia: ['co', '콜롬비아'],
    Malaysia: ['my', '말레이시아'], Singapore: ['sg', '싱가포르'], Indonesia: ['id', '인도네시아'], Kazakhstan: ['kz', '카자흐스탄'], Mongolia: ['mn', '몽골'], Macau: ['mo', '마카오'],
  },
  nationName(n) { return (this.NATION[n] || [null, n || '-'])[1]; },
  // 팀 연고 국가 (데이터의 city 칸은 국가명, 비어 있으면 리그 기준)
  country(t) { const c = t.city || { LCK: 'South Korea', LPL: 'China' }[t.league] || ''; return c ? this.nationName(c) : t.league || ''; },
  flag(n) {
    const hit = this.NATION[n];
    if (!hit) return '<span class="flag none"></span>';
    return `<img class="flag" src="https://flagcdn.com/w40/${hit[0]}.png" alt="" title="${hit[1]}" loading="lazy">`;
  },

  // 같은 선수는 항상 같은 값이 나오는 목업 난수 (0~1). TODO: 실제 시뮬레이션 값으로 교체
  rand(key, salt = '') {
    // 예전 for...of(글자 단위)와 같은 값: 글자마다 첫 코드 단위만 섞는다 (이모지 같은 두 칸 글자는 뒤 칸을 건너뜀) — 문자열을 쪼개지 않아 빠르다
    const s = key + '|' + salt, L = s.length; let h = 2166136261;
    for (let i = 0; i < L; i++) { const c = s.charCodeAt(i); h ^= c; h = Math.imul(h, 16777619); if (c >= 0xD800 && c <= 0xDBFF && i + 1 < L) { const d = s.charCodeAt(i + 1); if (d >= 0xDC00 && d <= 0xDFFF) i++; } }
    return ((h >>> 0) % 10000) / 10000;
  },
};

// ---------- 바로가기 (편의성) ----------
// 게임 화면 어디서든 선수 사진 · OVR 배지 · 이름(배지 바로 뒤) → 선수 프로필, 팀 로고 → 상대 분석(우리 팀은 1군 로스터).
// 캡처 단계에서 먼저 받아서, 행 전체에 걸린 다른 동작(솔랭 상세 등)보다 프로필이 우선한다. 입력·버튼·대화상자 안은 건드리지 않는다.
const Links = {
  // 글 속 이름을 링크로 (FM처럼 어디서든 이름을 누르면 프로필 · 팀으로): 선수 이름 → data-pp, 팀 이름 · 약칭 → data-tt. 베타 피드백
  //   영문 이름은 앞뒤가 영문 · 숫자가 아닐 때만 (조사가 붙은 'Zeus가'는 된다). 긴 이름부터 맞춘다
  _ix: null, _ixN: -1,
  index() {
    const teams = (App.db && App.db.teams) || [], n = teams.reduce((s, t) => s + t.players.length + (t.cl || []).length, 0) + ((App.db && App.db.free && App.db.free.players.length) || 0) + Object.keys((App.state && App.state.gen) || {}).length;
    if (this._ix && this._ixN === n) return this._ix;
    const map = new Map(), add = (k, v) => { if (k && k.length >= 2 && !map.has(k)) map.set(k, v); };
    teams.forEach(t => { add(t.name, ['tt', t.id]); add(t.short, ['tt', t.id]); });
    teams.forEach(t => t.players.forEach(p => { if (p.fz) add(p.name, ['pp', p.id]); }));   // 판타지: 같은 이름의 실제 선수보다 내 카드 선수가 먼저
    // 같은 이름이 둘 이상이면(예전 저장의 유스 ↔ 실제 선수) 엉뚱한 선수로 가지 않게 링크하지 않는다
    const cnt = new Map(), seen = p => cnt.set(p.name, (cnt.get(p.name) || 0) + 1);
    const ppl = [...teams.flatMap(t => [...t.players, ...(t.cl || [])]), ...((App.db.free || {}).players || [])].filter(p => p.role !== 'COACH' && !p.made && !p.fz);
    ppl.forEach(seen); if (typeof Squad !== 'undefined' && App.state && App.state.gen) Object.values(Squad.gen()).forEach(g => { if (!ppl.some(p => p.id === g.id)) seen(g); });
    ppl.forEach(p => { if (cnt.get(p.name) > 1) { if (!map.has(p.name)) map.set(p.name, null); } else add(p.name, ['pp', p.id]); });
    const keys = [...map.keys()].sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    this._ix = { map, re: keys.length ? new RegExp(`(?<![A-Za-z0-9])(${keys.join('|')})(?![A-Za-z0-9])`, 'g') : null }; this._ixN = n;
    return this._ix;
  },
  text(s) {
    const e = UI.esc(s == null ? '' : String(s)), ix = this.index(); if (!ix.re) return e;
    return e.replace(ix.re, m => { const v = ix.map.get(m); return v ? `<span class="lk" data-${v[0]}="${v[1]}">${m}</span>` : m; });
  },
  player(target) {
    const hit = target.closest('[data-pp]');
    if (hit) return hit.dataset.pp;
    const name = target.closest('b, h2, h3, .ng-name');
    if (!name) return null;
    const prev = name.previousElementSibling;
    if (prev && prev.matches('.ovr-b[data-pp]')) return prev.dataset.pp;
    const inner = name.querySelector(':scope > .ovr-b[data-pp]');
    return inner ? inner.dataset.pp : null;
  },
  init() {
    document.addEventListener('click', e => {
      const t = e.target;
      if (!(t instanceof Element) || !t.closest('#screen-game')) return;
      if (t.closest('input, select, textarea, button, a, label, .modal, .modal-back, [role="dialog"], .pp-modal, .cr-row[data-mid]')) return;   /* 결과 행은 경기 리포트 */
      const pid = this.player(t);
      if (pid && Player.find(pid)) { e.stopPropagation(); e.preventDefault(); Player.open(pid); return; }
      let tl = t.closest('[data-tt]');
      if (!tl) { const nm = t.closest('b, span.fx-team > b, .fx-team b'); const prev = nm && nm.previousElementSibling; if (prev && prev.matches('[data-tt]')) tl = prev; else if (prev && prev.querySelector && prev.querySelector('[data-tt]')) tl = prev.querySelector('[data-tt]'); }   // 로고 바로 뒤 팀 이름
      if (tl && !tl.closest('tr[data-tid], .nav, .topbar, header')) {
        e.stopPropagation(); e.preventDefault();
        const id = tl.dataset.tt, my = App.state.teamId;
        if (id === my) Router.go('roster-first-team'); else { Match.oppId = id; Router.go('match-opponent'); }
      }
    }, true);
  },
};
Links.init();
