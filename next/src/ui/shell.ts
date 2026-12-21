// @ts-nocheck
// 화면 바탕 (3.0.0 10단계): 이미지 · 코인 · 아바타 · 라우터 · 메뉴 · 단축키 · 바닥글 · 게임 표시 · 앱 시작 · 음악 · 얼굴 · 행동 기록 · 플레이 통계 · 세트 · 계정 · 쿠폰
//   1차 옮김 (tools/port/screens.py가 만듦): 옛 파일 본문을 그대로 installN() 안에 (전역은 $.이름). 옛 파일 자리에서 불러 계산 시점 · 순서가 같다
import { flags, flatSeries } from '../game/flags';
import { seriesAfter } from '../game/season';
import { sqx } from '../game/contract';
let $: any = {};
export const ENV = ['$', '$$', 'Act', 'App', 'Avatar', 'Backup', 'BigStore', 'Clock', 'Cloud', 'Cond', 'CupDraft', 'Data', 'Draft', 'Engine', 'FameDyn', 'Fantasy', 'Fin', 'FzEvent', 'G', 'LMHash', 'Live', 'Match', 'Music', 'NAV', 'Nav', 'Online', 'Packs', 'Play', 'Player', 'Portal', 'Ranking', 'Results', 'Rivalry', 'Roster', 'Router', 'SaveSystem', 'Schedule', 'Screens', 'Scrim', 'Season', 'Settings', 'Sim3', 'Squad', 'StaffC', 'Stats', 'Tutorial', 'UI', 'Updates', 'Vote', 'Wallet'] as const;
export function link(env) { $ = env; flags.shell = true; }

// ---------- js/imgfix.js ----------
export function install1() {
// 이미지가 가끔 깨져 보이는 문제 (네트워크 순간 끊김 등): 실패하면 잠시 뒤 한 번 다시 받고, 그래도 안 되면 깨진 아이콘 대신 숨긴다.
(function () {
  document.addEventListener('error', e => {
    const im = e.target;
    if (!im || im.tagName !== 'IMG' || !im.isConnected || im.hasAttribute('onerror') || im.onerror || !im.getAttribute('src')) return;   // 자체 대체 처리가 있는 이미지는 건드리지 않음
    const n = +(im.dataset.retry || 0);
    if (n < 3) {
      im.dataset.retry = n + 1;
      const src = im.getAttribute('src').replace(/([?&])r=\d+$/, '').replace(/[?&]$/, '');
      setTimeout(() => { im.loading = 'eager'; im.src = src + (src.includes('?') ? '&' : '?') + 'r=' + (n + 1); }, 300 * (n + 1));
    } else if (im.dataset.pf != null) { const i = document.createElement('i'); i.textContent = im.dataset.pf; i.dataset.n = im.dataset.pf; im.replaceWith(i); }   // 팩 카드 사진: 끝내 안 되면 이름 첫 글자로
    else im.style.visibility = 'hidden';
  }, true);
})();

// 위키(fandom) 이미지는 작은 크기로 받는다: 팀 로고 원본이 5000×5000 PNG라 한 장을 펼치면 약 100MB —
//   휴대폰 브라우저가 메모리 부족으로 페이지를 다시 읽던(강제 새로고침) 원인 (2.0.1). 데이터 파일은 tools/img-small.py로 이미 바꿨고,
//   여기서는 예전 세이브 · 캐시된 데이터처럼 원본 주소가 들어와도 화면에 넣는 순간 작은 주소로 바꾼다 (로고 512px · 그 밖 640px)
(function () {
  const RX = /^(https:\/\/static\.wikia\.nocookie\.net\/[^?#]+?\/revision\/latest)(?!\/scale)([?#].*)?$/;
  const small = u => { if (typeof u !== 'string') return u; const m = RX.exec(u); if (!m) return u;
    return m[1] + '/scale-to-width-down/' + (/logo/i.test(m[1].split('/revision/')[0].split('/').pop()) ? 512 : 640) + (m[2] || ''); };
  window.LMImg = { small };
  try {
    const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (d && d.set) Object.defineProperty(HTMLImageElement.prototype, 'src', { ...d, set(v) { d.set.call(this, small(String(v))); } });   // im.src = … · new Image()
  } catch (e) {}
  const sa = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) { return sa.call(this, n, this.tagName === 'IMG' && n === 'src' ? small(String(v)) : v); };
  const fix = im => { const s = im.getAttribute('src'), t = small(s); if (t !== s) sa.call(im, 'src', t); };
  // innerHTML로 들어온 이미지: 화면에 붙자마자 (그리기 전) 주소를 바꿔 원본을 펼치지 않게
  const scan = n => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG') fix(n); else if (n.firstElementChild) n.querySelectorAll('img[src*="static.wikia"]').forEach(fix); };
  new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(scan); }).observe(document.documentElement, { childList: true, subtree: true });
})();
}

// ---------- js/coin.js ----------
export function install2() {
// 코인 · 강화 보호권 아이콘 통일 (🛡 → assets/img/prot.png, 2026-12-08):
// 코인 아이콘 통일: 화면에 나오는 🪙 이모지를 모두 같은 그림(assets/img/coin.png)으로 바꾼다.
//   이모지는 기기마다(아이폰 · 갤럭시 · 윈도우) 모양이 달라서, 글자 대신 그림을 넣는다. 토스트 · 메일 · 버튼 등 어디서 나오든 자동으로.
(function () {
  const RE = /🪙|🛡\uFE0F?/, IMG = { '🪙': ['assets/img/coin.png', '코인'], '🛡': ['assets/img/prot.png?v=2', '강화 보호권'] }, SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, OPTION: 1, TITLE: 1 };
  const st = document.createElement('style');
  st.textContent = '.coin-i{display:inline-block;width:1.05em;height:1.05em;vertical-align:-.17em;margin:0 .08em;object-fit:contain;user-select:none;pointer-events:none}';
  document.head.appendChild(st);
  const fix = n => {
    const p = n.parentNode; if (!p || SKIP[p.nodeName] || p.isContentEditable) return;
    const parts = n.nodeValue.split(/(🪙|🛡\uFE0F?)/); if (parts.length < 2) return;
    const f = document.createDocumentFragment();
    parts.forEach((s, i) => { if (i % 2) { const [src, alt] = IMG[s.replace('\uFE0F', '')]; const im = document.createElement('img'); im.src = src; im.alt = alt; im.className = 'coin-i'; im.draggable = false; f.appendChild(im); } else if (s) f.appendChild(document.createTextNode(s)); });
    p.replaceChild(f, n);
  };
  const scan = root => {
    if (root.nodeType === 3) { if (RE.test(root.nodeValue)) fix(root); return; }
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: t => RE.test(t.nodeValue) ? 1 : 3 }), L = [];
    while (w.nextNode()) L.push(w.currentNode);
    L.forEach(fix);
  };
  const start = () => {
    scan(document.body);
    new MutationObserver(ms => ms.forEach(m => { if (m.type === 'characterData') scan(m.target); else m.addedNodes.forEach(scan); }))
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  document.body ? start() : document.addEventListener('DOMContentLoaded', start);
})();
}

// ---------- js/avatar.js ----------
export function install3() {
// 감독 아바타: 옵션 조합 → SVG 문자열 (사실적인 증명사진 느낌: 실제 비율 + 그라데이션 음영)
const Avatar = {
  options: {
    face: [{ id: 'oval', label: '갸름형' }, { id: 'round', label: '둥근형' }, { id: 'square', label: '각진형' }],
    skin: ['#f3d5bf', '#e8bf9f', '#d4a07c', '#b27b57', '#80563b'],
    hair: [
      { id: 'short', label: '단정한 숏컷' }, { id: 'part', label: '가르마' }, { id: 'slick', label: '넘긴 머리' },
      { id: 'long', label: '장발' }, { id: 'curly', label: '곱슬' }, { id: 'buzz', label: '짧게 깎음' }, { id: 'none', label: '민머리' },
    ],
    hairColor: ['#17171a', '#2f241d', '#4f3a2a', '#7a5a3c', '#5d5f66', '#a9abb0'],
    beard: [{ id: 'none', label: '없음' }, { id: 'stubble', label: '수염 자국' }, { id: 'mustache', label: '콧수염' }, { id: 'full', label: '턱수염' }],
    glasses: [{ id: 'none', label: '없음' }, { id: 'round', label: '얇은 금속테' }, { id: 'square', label: '뿔테' }],
    outfit: [{ id: 'suit', label: '정장' }, { id: 'jacket', label: '팀 재킷' }, { id: 'shirt', label: '셔츠' }],
    outfitColor: ['#1c2436', '#2a2b2f', '#14151a', '#3b4250', '#4a2228', '#24372f'],
  },

  // UI에 노출할 그룹 정의 (key, 라벨, 타입)
  groups: [
    ['face', '얼굴형', 'text'], ['skin', '피부톤', 'color'],
    ['hair', '헤어스타일', 'text'], ['hairColor', '머리색', 'color'],
    ['beard', '수염', 'text'], ['glasses', '안경', 'text'],
    ['outfit', '복장', 'text'], ['outfitColor', '복장 색', 'color'],
  ],

  defaults() {
    return { face: 'oval', skin: 1, hair: 'short', hairColor: 0, beard: 'none', glasses: 'none', outfit: 'suit', outfitColor: 0 };
  },

  random() {
    const a = {};
    for (const [key, opts] of Object.entries(this.options)) {
      const i = Math.floor(Math.random() * opts.length);
      a[key] = typeof opts[0] === 'string' ? i : opts[i].id;
    }
    if (Math.random() < .6) a.beard = 'none';
    if (Math.random() < .6) a.glasses = 'none';
    return a;
  },

  shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const f = c => Math.max(0, Math.min(255, Math.round(c + 255 * amt)));
    return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
  },

  FACE: {
    oval: 'M100,40 C126,40 138,60 138,92 C138,112 134,126 124,138 C116,147 108,152 100,152 C92,152 84,147 76,138 C66,126 62,112 62,92 C62,60 74,40 100,40 Z',
    round: 'M100,42 C128,42 140,62 140,94 C140,116 135,131 123,141 C115,148 107,151 100,151 C93,151 85,148 77,141 C65,131 60,116 60,94 C60,62 72,42 100,42 Z',
    square: 'M100,40 C127,40 139,58 139,90 C139,110 138,124 133,135 C126,147 113,151 100,151 C87,151 74,147 67,135 C62,124 61,110 61,90 C61,58 73,40 100,40 Z',
  },

  _n: 0,

  render(a) {
    a = { ...this.defaults(), ...a };
    if (a.outfit === 'hoodie') a.outfit = 'shirt'; // 예전 저장 호환
    const id = 'av' + (++this._n);
    const skin = this.options.skin[a.skin] || this.options.skin[1];
    const hc = this.options.hairColor[a.hairColor] || this.options.hairColor[0];
    const oc = this.options.outfitColor[a.outfitColor] || this.options.outfitColor[0];
    const face = this.FACE[a.face] || this.FACE.oval;
    const sD = this.shade(skin, -0.12), sDD = this.shade(skin, -0.22), sL = this.shade(skin, 0.06);
    const hL = this.shade(hc, 0.14);
    const p = [];

    p.push(`<defs>
      <radialGradient id="${id}f" cx="50%" cy="42%" r="62%"><stop offset="0" stop-color="${sL}"/><stop offset=".65" stop-color="${skin}"/><stop offset="1" stop-color="${sD}"/></radialGradient>
      <linearGradient id="${id}n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sDD}"/><stop offset=".55" stop-color="${sD}"/><stop offset="1" stop-color="${skin}"/></linearGradient>
      <linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hL}"/><stop offset="1" stop-color="${hc}"/></linearGradient>
      <linearGradient id="${id}o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${this.shade(oc, 0.07)}"/><stop offset="1" stop-color="${this.shade(oc, -0.05)}"/></linearGradient>
      <clipPath id="${id}c"><path d="${face}"/></clipPath>
    </defs>`);

    // 뒷머리 (장발)
    if (a.hair === 'long') p.push(`<path d="M57,96 C52,48 148,48 143,96 L146,150 Q139,160 131,150 L132,112 L68,112 L69,150 Q61,160 54,150 Z" fill="url(#${id}h)"/>`);

    // 몸통
    p.push(`<path d="M4,220 C8,192 24,180 50,172 C62,168 74,164 86,159 L114,159 C126,164 138,168 150,172 C176,180 192,192 196,220 Z" fill="url(#${id}o)"/>`);

    // 목 (턱 아래 그림자)
    p.push(`<path d="M84,132 L84,164 C90,171 110,171 116,164 L116,132 Z" fill="url(#${id}n)"/>`);

    // 복장
    if (a.outfit === 'suit') {
      const tie = [3, 5].includes(a.outfitColor) ? '#6e1f2b' : a.outfitColor === 4 ? '#1d2a44' : '#7b1d2a';
      p.push(`<path d="M86,159 L100,202 L114,159 C108,166 92,166 86,159 Z" fill="#eef0f3"/>`);
      p.push(`<path d="M86,158 L94,177 L100,166 Z M114,158 L106,177 L100,166 Z" fill="#fff"/>`);
      p.push(`<path d="M96,167 L104,167 L102.5,175 L97.5,175 Z" fill="${this.shade(tie, -0.06)}"/><path d="M97.5,175 L102.5,175 L106,204 L100,212 L94,204 Z" fill="${tie}"/>`);
      p.push(`<path d="M85,159 L100,203 L91,208 L74,180 L81,171 L77,165 Z" fill="${this.shade(oc, -0.07)}"/><path d="M115,159 L100,203 L109,208 L126,180 L119,171 L123,165 Z" fill="${this.shade(oc, -0.07)}"/>`);
      p.push(`<path d="M85,159 L100,203 M115,159 L100,203" stroke="#000" stroke-opacity=".25" stroke-width="1"/>`);
      p.push(`<path d="M140,190 L156,188" stroke="#fff" stroke-opacity=".45" stroke-width="2"/>`);
    } else if (a.outfit === 'jacket') {
      p.push(`<path d="M80,156 C88,170 112,170 120,156 L124,168 C114,180 86,180 76,168 Z" fill="${this.shade(oc, -0.08)}"/>`);
      p.push(`<path d="M100,176 L100,220" stroke="#c9ccd3" stroke-width="1.6"/>`);
      p.push(`<path d="M34,188 C46,178 60,172 74,168 M166,188 C154,178 140,172 126,168" stroke="#c8a24a" stroke-opacity=".8" stroke-width="3" fill="none"/>`);
      p.push(`<circle cx="138" cy="192" r="6" fill="#c8a24a" fill-opacity=".85"/>`);
    } else {
      p.push(`<path d="M86,158 L100,186 L114,158 C108,165 92,165 86,158 Z" fill="url(#${id}n)"/>`);
      p.push(`<path d="M84,156 L100,188 L86,184 L78,166 Z M116,156 L100,188 L114,184 L122,166 Z" fill="${this.shade(oc, 0.1)}"/>`);
      p.push(`<path d="M100,188 L100,220" stroke="#000" stroke-opacity=".2" stroke-width="1.2"/><circle cx="100" cy="198" r="1.4" fill="#000" fill-opacity=".3"/><circle cx="100" cy="212" r="1.4" fill="#000" fill-opacity=".3"/>`);
    }

    // 귀
    p.push(`<path d="M63,94 C54,90 51,102 54,110 C56,118 61,120 65,118 Z M137,94 C146,90 149,102 146,110 C144,118 139,120 135,118 Z" fill="${sD}"/>`);
    p.push(`<path d="M60,100 C58,104 59,110 62,113 M140,100 C142,104 141,110 138,113" stroke="${sDD}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`);

    // 얼굴
    p.push(`<path d="${face}" fill="url(#${id}f)"/>`);
    // 음영: 광대 아래·관자놀이·턱선
    p.push(`<g clip-path="url(#${id}c)">
      <ellipse cx="70" cy="118" rx="10" ry="16" fill="${sDD}" opacity=".18"/><ellipse cx="130" cy="118" rx="10" ry="16" fill="${sDD}" opacity=".18"/>
      <path d="M62,128 C74,150 126,150 138,128 L140,160 L60,160 Z" fill="${sDD}" opacity=".12"/>
    </g>`);

    // 수염
    if (a.beard !== 'none') {
      const op = a.beard === 'stubble' ? .22 : .55;
      if (a.beard !== 'mustache') p.push(`<g clip-path="url(#${id}c)"><path d="M64,112 C66,132 80,150 100,152 C120,150 134,132 136,112 C130,124 122,132 112,134 C108,130 92,130 88,134 C78,132 70,124 64,112 Z" fill="${hc}" opacity="${op}"/></g>`);
      p.push(`<path d="M86,127 C92,122 108,122 114,127 C108,126 103,125.5 100,126.5 C97,125.5 92,126 86,127 Z" fill="${hc}" opacity="${a.beard === 'stubble' ? .3 : .85}"/>`);
    }

    // 눈썹
    const brow = this.shade(hc, a.hairColor >= 4 ? -0.1 : 0.04);
    p.push(`<path d="M73,90 C78,86 86,85 93,88 L93,91 C86,89 79,89.5 74,92.5 Z M127,90 C122,86 114,85 107,88 L107,91 C114,89 121,89.5 126,92.5 Z" fill="${brow}"/>`);

    // 눈
    for (const cx of [84, 116]) {
      const dir = cx < 100 ? 1 : -1;
      p.push(`<path d="M${cx - 8},100.5 Q${cx},94.5 ${cx + 8},100.5 Q${cx},104.5 ${cx - 8},100.5 Z" fill="#f3efe9"/>`);
      p.push(`<circle cx="${cx + dir * 0.6}" cy="100.2" r="3.4" fill="#3a2a20"/><circle cx="${cx + dir * 0.6}" cy="100.2" r="1.6" fill="#120d0a"/><circle cx="${cx + dir * 0.6 + 1}" cy="99" r=".8" fill="#fff" opacity=".85"/>`);
      p.push(`<path d="M${cx - 8.5},100.5 Q${cx},93.8 ${cx + 8.5},100.5" stroke="#2a1f1a" stroke-width="1.4" fill="none" stroke-linecap="round"/>`);
      p.push(`<path d="M${cx - 6},103.6 Q${cx},105.4 ${cx + 6},103.6" stroke="${sDD}" stroke-width=".8" fill="none" opacity=".7"/>`);
    }

    // 코
    p.push(`<path d="M98,100 C97,108 95,113 94,116" stroke="${sDD}" stroke-width="1.2" fill="none" opacity=".55" stroke-linecap="round"/>`);
    p.push(`<path d="M93.5,117.5 Q97,121 100,119.5 Q103,121 106.5,117.5" stroke="${sDD}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`);
    p.push(`<ellipse cx="100" cy="114.5" rx="3" ry="2.2" fill="#fff" opacity=".12"/>`);

    // 입
    const lip = this.shade(skin, -0.2);
    p.push(`<path d="M89,130 Q95,127.6 100,129 Q105,127.6 111,130 Q100,131.5 89,130 Z" fill="${lip}"/>`);
    p.push(`<path d="M90,130.4 Q100,136.5 110,130.4 Q100,132.8 90,130.4 Z" fill="${this.shade(skin, -0.12)}"/>`);
    p.push(`<path d="M89,130 Q100,132 111,130" stroke="${this.shade(skin, -0.3)}" stroke-width="1" fill="none" stroke-linecap="round"/>`);

    // 앞머리
    const front = {
      short: 'M61,94 C56,58 72,35 102,34 C131,34 146,56 139,94 C138,82 135,72 130,66 C118,60 104,62 92,58 C80,62 68,74 63,90 Z',
      part: 'M60,96 C53,56 73,31 104,32 C135,33 149,58 140,96 C139,80 136,69 130,62 C120,56 108,52 96,56 C82,60 68,74 62,94 Z',
      slick: 'M61,90 C57,52 76,33 101,33 C126,33 144,52 139,90 C137,74 131,62 120,57 C108,53 92,53 80,57 C69,62 63,74 61,90 Z',
      long: 'M60,100 C52,18 148,18 140,100 C137,80 128,66 112,60 C106,58 102,60 100,64 C98,60 94,58 88,60 C72,66 63,80 60,100 Z',
      buzz: 'M62,90 C60,50 76,38 100,38 C124,38 140,50 138,90 C136,76 129,66 118,62 C106,59 94,59 82,62 C71,66 64,76 62,90 Z',
    };
    if (a.hair === 'curly') {
      // 짧은 곱슬: 두피를 덮는 돔 + 촘촘한 컬 두 줄
      p.push(`<path d="M60,94 C55,54 72,32 100,32 C128,32 145,54 140,94 C137,80 132,70 126,64 C112,58 88,58 74,64 C68,70 63,80 60,94 Z" fill="${hc}"/>`);
      for (const [ry, n, r] of [[40, 13, 5.2], [33, 11, 4.6]]) {
        for (let i = 0; i < n; i++) {
          const t = Math.PI * (1.14 + i * (0.72 / (n - 1)));
          const x = 100 + Math.cos(t) * (ry === 40 ? 39 : 30), y = 84 + Math.sin(t) * (ry === 40 ? 46 : 40);
          p.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${(i + ry) % 2 ? hc : this.shade(hc, 0.05)}"/>`);
        }
      }
    } else if (front[a.hair]) {
      p.push(`<path d="${front[a.hair]}" fill="url(#${id}h)" ${a.hair === 'buzz' ? 'opacity=".72"' : ''}/>`);
      // 결: 가는 하이라이트
      if (a.hair === 'part') p.push(`<path d="M96,36 C92,44 88,52 84,60 M108,36 C118,42 128,52 134,64" stroke="${this.shade(hc, 0.22)}" stroke-width="1.2" fill="none" opacity=".5"/>`);
      if (a.hair === 'slick') p.push(`<path d="M80,56 C86,44 96,38 108,37 M92,55 C98,46 108,41 120,42 M106,54 C112,48 122,46 132,52" stroke="${this.shade(hc, 0.22)}" stroke-width="1.2" fill="none" opacity=".45"/>`);
      if (a.hair === 'short') p.push(`<path d="M74,52 C86,42 104,38 122,44" stroke="${this.shade(hc, 0.22)}" stroke-width="1.2" fill="none" opacity=".4"/>`);
    } else {
      p.push(`<ellipse cx="94" cy="54" rx="18" ry="7" fill="#fff" opacity=".1"/>`);
    }

    // 안경
    if (a.glasses === 'round') {
      p.push(`<g stroke="#9a8a6a" stroke-width="1.3" fill="#cfe3ff" fill-opacity=".1"><circle cx="84" cy="100" r="10.5"/><circle cx="116" cy="100" r="10.5"/><path d="M94.5,99 Q100,96 105.5,99 M73.5,98 L62,96 M126.5,98 L138,96" fill="none"/></g>`);
    } else if (a.glasses === 'square') {
      p.push(`<g stroke="#15151a" stroke-width="2.6" fill="#cfe3ff" fill-opacity=".08"><rect x="71" y="91.5" width="26" height="17" rx="3.5"/><rect x="103" y="91.5" width="26" height="17" rx="3.5"/><path d="M97,98 Q100,96 103,98 M71,97 L62,95 M129,97 L138,95" fill="none"/></g>`);
    }

    return `<svg viewBox="0 0 200 220" xmlns="http://www.w3.org/2000/svg">${p.join('')}</svg>`;
  },
};
  return { Avatar };
}

// ---------- js/router.js ----------
export function install4() {
// 게임 화면 안의 해시 라우팅 (#portal-overview 등) + 뒤로/앞으로 기록
const Router = {
  stack: [],
  pos: -1,
  handlers: [],

  init() {
    window.addEventListener('hashchange', () => this.onChange());
  },

  onRoute(fn) {
    this.handlers.push(fn);
  },

  go(route) {
    if (location.hash === '#' + route) this.onChange();
    else location.hash = route;
  },

  back() { if (this.canBack()) history.back(); },
  forward() { if (this.canForward()) history.forward(); },
  canBack() { return this.pos > 0; },
  canForward() { return this.pos < this.stack.length - 1; },

  current() {
    return location.hash.replace(/^#/, '');
  },

  onChange() {
    const route = this.current();
    if (!route) return;
    // 브라우저 뒤로/앞으로와 우리 기록을 맞춘다
    if (this.stack[this.pos] === route) {
      // 같은 화면 재요청
    } else if (this.stack[this.pos - 1] === route) {
      this.pos--;
    } else if (this.stack[this.pos + 1] === route) {
      this.pos++;
    } else {
      this.stack = this.stack.slice(0, this.pos + 1);
      this.stack.push(route);
      this.pos = this.stack.length - 1;
    }
    this.handlers.forEach(fn => fn(route));
  },
};
  return { Router };
}

// ---------- js/nav.js ----------
export function install5() {
// 메인 게임 화면 메뉴 (PC 기준 왼쪽 사이드바): 대메뉴 7개 → 탭. 탭: [id, 이름, 'hidden'?, 세그먼트?]
//   세그먼트: 한 탭 안에서 기존 화면 여럿을 버튼으로 바꿔 본다 ([[라우트, 이름], …]). 예전 라우트(#roster-challengers 등)로 와도 해당 탭 · 세그먼트가 열린다
//   메뉴에서 뺀 화면: 챔피언 · 스카우트 리포트 · 스카우트 배정 → 가까운 화면으로 돌린다. 상대 분석(팀 상세) · 이적 제안은 숨김 (팀 클릭 · 메시지 바로가기용)
const NAV = [
  { id: 'portal', label: '홈', icon: 'home', tabs: [['overview', '대시보드'], ['messages', '메시지'], ['schedule', '일정', 0, [['portal-calendar', '캘린더'], ['portal-fixtures', '경기 일정']]], ['news', '뉴스']] },
  { id: 'roster', label: '선수단', icon: 'squad', tabs: [['squad', '선수단', 0, [['roster-first-team', '1군'], ['roster-challengers', '챌린저스'], ['roster-academy', '아카데미'], ['roster-compare', '선수 비교']]], ['status', '선수 상태', 0, [['roster-condition', '컨디션·폼'], ['roster-relations', '선수 관계'], ['training-soloq', '솔랭 순위']]], ['contracts', '계약'], ['mastery', '챔피언 숙련도']] },
  { id: 'recruit', label: '영입', icon: 'search', tabs: [['find', '찾기', 0, [['recruit-search', '전체 선수'], ['recruit-fa', 'FA 시장'], ['recruit-youth', '유망주'], ['recruit-teams', '팀별'], ['recruit-coaches', '코치'], ['recruit-retired', '은퇴 선수']]], ['shortlist', '관심 목록'], ['offers', '이적 제안', 'hidden']] },
  { id: 'match', label: '경기', icon: 'trophy', tabs: [['comp', '대회', 0, [['match-next', '다음 경기'], ['match-event', '대회'], ['match-standings', '순위표'], ['match-swiss', '스위스 추첨'], ['career-other-teams', '다른 팀 보기']]], ['records', '기록·통계', 0, [['match-history', '경기 기록'], ['match-results', '대회 결과'], ['match-stats', '선수 통계'], ['match-champ-stats', '챔피언 통계']]], ['meta', '메타'],
    ['draft', '밴픽', 'hidden'], ['live', '경기', 'hidden'], ['opponent', '팀 정보', 'hidden'], ['register', '국제대회 등록', 'hidden'], ['locker', '라커룸', 'hidden'], ['cupdraft', 'LCK컵 그룹', 'hidden']] },
  { id: 'training', label: '훈련', icon: 'train', tabs: [['schedule', '팀 훈련 일정'], ['individual', '개인 훈련'], ['scrims', '스크림']] },
  { id: 'club', label: '구단', icon: 'club', tabs: [['money', '재정', 0, [['club-finance', '재정'], ['club-salary-cap', '샐러리캡'], ['club-sponsors', '스폰서']]], ['staff', '코칭스태프'], ['board', '이사회'], ['meeting', '이사회 회의실', 1], ['history', '구단 역사']] },
  { id: 'career', label: '커리어', icon: 'career', tabs: [['me', '감독', 0, [['career-profile', '프로필'], ['career-reputation', '평판'], ['career-record', '기록']]], ['chal', '업적'], ['ranking', '랭킹']] },
  { id: 'settings', label: '설정', icon: 'gear', tabs: [['save', '저장'], ['game', '게임 설정']] },
  { id: 'admin', get hidden() { try { return localStorage.getItem('lm27.adminStats') !== '1'; } catch (e) { return true; } }, label: '관리자', icon: 'career', tabs: [['log', '통계'], ['graph', '그래프'], ['events', '코인 · 쿠폰'], ['access', '로그'], ['ban', '관리']] },   // 베타: 접속 통계 (js/adminlog.js)
];
// 메뉴에서 뺀 화면 → 갈 곳
const NAV_GONE = { 'match-champions': 'match-meta', 'recruit-reports': 'recruit-shortlist', 'recruit-assignments': 'recruit-shortlist', 'portal-opponent-report': 'match-opponent', 'career-settings': 'settings-save', 'settings-play': 'career-record', 'career-play': 'career-record', 'career-updates': 'career-profile', 'training-personal': 'training-individual' };
const NAV_ICON = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  squad: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 10v-1a6 6 0 0 1 12 0v1M17 11a3 3 0 1 0 0-6M22 21v-1a5 5 0 0 0-4-4.9',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm10 3l-5-5',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 21h8M9 17h6',
  train: 'M6 9v6M18 9v6M3 11v2M21 11v2M6 12h12',
  club: 'M3 21h18M5 21V11M10 21V11M14 21V11M19 21V11M2 11l10-6 10 6z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  career: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 7h18v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 12h18',
};

// 경기 중 잠금 (FM 방식): 경기로·스크림으로 들어가면 그 시리즈가 끝날 때까지 밴픽 · 경기 · 라커룸 화면만 쓴다.
// 잠금 여부는 저장 상태에서 계산한다(진행 중인 오늘의 공식전 또는 스크림 밴픽이 있으면 잠김). 저장을 불러와도 이어진다.
const MatchLock = {
  ROUTES: ['match-draft', 'match-live', 'match-locker'],
  on() {
    const D = $.App.state.draft; if (!D || !$.App.state.teamId) return false;
    // 일정 데이터가 아직 안 읽혔어도(불러오기 직후) 저장 상태만으로 판단한다
    // 일정을 읽은 뒤에는 오늘 경기인지까지 본다 (예전 저장에 남은 다른 날 밴픽으로 갇히지 않게)
    const today = $.Clock.today();
    if (D.official) {
      if (($.App.state.season || {})[D.series.key]) return false;
      const m = typeof $.Schedule !== 'undefined' && ($.Schedule.all || []).find(x => x.id === D.series.key);
      if (!m) return !($.Schedule.all || []).length;   // 일정을 읽었는데 그 경기가 없으면(예전 저장을 옮긴 뒤 경기 번호가 바뀜) 갇히지 않게 푼다
      return m.t.slice(0, 10) === today;
    }
    if (D.scrim) { const s = ($.App.state.scrims || []).find(x => x.id === D.scrim); return !!s && !s.result && (!s.on || s.on === today); }
    return false;
  },
  // 지금 있어야 할 화면
  home() {
    const D = $.App.state.draft, L = $.App.state.locker;
    if (L && D && L.key === D.series.key) return 'match-locker';
    if (typeof $.Live !== 'undefined' && $.Live.g && $.Live.g.S === D && !$.Live.g.over) return 'match-live';
    return 'match-draft';
  },
  allows(route) { return !this.on() || this.ROUTES.includes(route); },
  // 하위 탭 자리에 보이는 진행 표시
  bar(route) {
    const D = $.App.state.draft, my = $.Roster.team(), opp = $.Draft.side(D, D.us === 'B' ? 'R' : 'B');
    const m = D.official && ($.Schedule.all || []).find(x => x.id === D.series.key), title = D.official ? (m && ($.Schedule.eventOf(m) || {}).label) || '공식전' : '스크림';
    const steps = [['match-draft', '밴픽·전술'], ['match-live', '경기'], ['match-locker', '라커룸']];
    const rv = $.Rivalry.of(my.id, opp.id);
    return `<span class="ml-title"><b>${$.UI.esc(title)}</b>${rv ? ` <em class="ml-rv">⚔ ${$.UI.esc(rv.name)}</em>` : ''} ${$.UI.esc(my.short)} vs ${$.UI.esc(opp.short)} · ${D.series.fixed ? `${D.series.fixed}판 중 ${D.game}판` : D.series.bo > 1 ? `Bo${D.series.bo} ${D.game}세트` : '단판'}</span>
      ${steps.map(([r, l]) => `<span class="ml-step ${r === route ? 'on' : ''}">${l}</span>`).join('')}
      <span class="ml-note">경기가 끝나면 다른 화면으로 이동할 수 있습니다</span>`;
  },
};

const Nav = {
  DEFAULT: 'portal-overview',
  seg: {},   // 탭마다 마지막으로 본 세그먼트

  // 라우트 → { menu, tab, seg(세그먼트 라우트 | null), view(실제로 그릴 화면 라우트) }
  parse(route) {
    for (const menu of NAV) for (const t of menu.tabs) {
      const tab = { id: t[0], label: t[1], hidden: !!t[2], group: t[3] || null, key: menu.id + '-' + t[0] };
      if (route === tab.key) { const seg = tab.group ? (this.seg[tab.key] && tab.group.some(g => g[0] === this.seg[tab.key]) ? this.seg[tab.key] : tab.group[0][0]) : null; return { menu, tab, seg, view: seg || route }; }
      if (tab.group && tab.group.some(g => g[0] === route)) return { menu, tab, seg: route, view: route };
    }
    return null;
  },
  // 왼쪽 사이드바 모드: 구단 로고 밑에 재화 (판타지 🪙 코인 · 🛡 보호권 / 커리어 구단 잔고). 읽기만 한다
  resDraw() {
    const el = $.$('#sb-res'); if (!el) return;
    let h = '';
    try {
      if (typeof $.Fantasy !== 'undefined' && $.Fantasy.on && $.Fantasy.on() && $.App.state && $.App.state.fantasy) { const F = $.App.state.fantasy; h = F.admin ? '<span>🪙 <b>∞</b></span><span>🛡 <b>∞</b></span>' : `<span title="코인">🪙 <b>${(F.coins || 0).toLocaleString()}</b></span><span title="강화 보호권">🛡 <b>${(F.prot || 0).toLocaleString()}</b></span>`; }
      else { const t = $.Roster.team && $.Roster.team(), b = t && typeof $.Fin !== 'undefined' && $.App.state && $.App.state.fin ? ($.App.state.fin.bal || {})[t.id] : null; if (b != null) h = `<span title="구단 잔고">💰 <b class="${b < 0 ? 'neg' : ''}">${$.Fin.money(b)}</b></span>`; }
    } catch (e) {}
    if (el.innerHTML !== h) el.innerHTML = h;
    if (!this._resT) this._resT = setInterval(() => { if (!document.hidden && Nav.mode() !== 'top') Nav.resDraw(); }, 1500);
  },
  icon(k) { return `<svg class="sb-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${NAV_ICON[k] || ''}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`; },

  // 메뉴 모양: side(왼쪽 사이드바) | top(위쪽 툴바). 마지막 선택을 기억한다
  mode() { try { return localStorage.getItem('lm27.navmode') || 'top'; } catch (e) { return 'top'; } },   // 기본값: 위쪽 툴바
  setMode(m) { try { localStorage.setItem('lm27.navmode', m); } catch (e) {} $.$('#screen-game').classList.toggle('nav-top', m === 'top'); },
  init() {
    this.setMode(this.mode());
    $.$('#nav-mode').onclick = () => { this.setMode(this.mode() === 'top' ? 'side' : 'top'); $.UI.toast(this.mode() === 'top' ? '위쪽 툴바 메뉴' : '왼쪽 사이드바 메뉴', 1500); };
    this.drawMenu();
    $.$('#nav-back').onclick = () => $.Router.back();
    $.$('#nav-fwd').onclick = () => $.Router.forward();
    $.$('#nav-burger').onclick = () => $.$('#screen-game').classList.toggle('menu-open');
    $.$('#tb-menu').addEventListener('click', e => { if (e.target.closest('a')) $.$('#screen-game').classList.remove('menu-open'); });
    const sc = $.$('.sb-scrim'); if (sc) sc.onclick = () => $.$('#screen-game').classList.remove('menu-open');
    $.$$('.btn-continue').forEach(b => b.onclick = () => $.Engine.continue());
    $.Router.onRoute(route => this.render(route));
  },
  drawMenu(cur) {
    $.$('#tb-menu').innerHTML = NAV.filter(m => !m.hidden).map(m => `
      <div class="tb-item ${cur && cur.menu.id === m.id ? 'on' : ''}" data-menu="${m.id}">
        <a class="tb-link" href="#${m.id}-${m.tabs[0][0]}">${this.icon(m.icon)}<span>${m.label}</span></a>
        <div class="sb-tabs">${m.tabs.filter(t => !t[2]).map(([id, label]) => `<a href="#${m.id}-${id}" class="${cur && cur.tab.key === m.id + '-' + id ? 'on' : ''}">${label}</a>`).join('')}</div>
      </div>`).join('');
  },

  // 경기날이면 계속 버튼이 "경기로"가 된다
  continueLabel() {
    const lock = typeof MatchLock !== 'undefined' && MatchLock.on();
    document.querySelectorAll('.btn-continue').forEach(b => { b.classList.toggle('locked', lock); b.disabled = lock; });
    if (lock) { document.querySelectorAll('.btn-continue').forEach(b => { b.classList.remove('match'); b.firstChild.textContent = '경기 중 '; }); return; }
    const cd = typeof $.CupDraft !== 'undefined' && $.CupDraft.todayLive(), day = !cd && typeof $.Season !== 'undefined' && $.App.state.teamId && $.Season.today(), scr = !cd && !day && typeof $.Scrim !== 'undefined' && $.App.state.teamId && $.Scrim.today();
    document.querySelectorAll('.btn-continue').forEach(b => { b.classList.toggle('match', !!(cd || day || scr)); b.firstChild.textContent = cd ? '드래프트로 ' : day ? '경기로 ' : scr ? '스크림으로 ' : '계속 '; });
  },
  render(route) {
    if (!$.App.current || $.App.current.id !== 'screen-game') return;
    if (NAV_GONE[route]) { history.replaceState(null, '', '#' + NAV_GONE[route]); $.Router.onChange(); return; }
    const hit = this.parse(route);
    if (!hit) { $.Router.go(this.DEFAULT); return; }
    // 경기 중에는 밴픽 · 경기 · 라커룸 밖으로 나갈 수 없다
    const lock = MatchLock.on();
    if (lock && !MatchLock.ROUTES.includes(route)) {
      if ($.Router.pos > 0) $.UI.toast('경기가 끝날 때까지 다른 화면으로 이동할 수 없습니다');
      history.replaceState(null, '', '#' + MatchLock.home()); $.Router.onChange(); return;
    }
    // 밴픽 · 경기 · 라커룸은 진행 중인 경기(공식전 · 스크림)가 있을 때만
    if (!lock && MatchLock.ROUTES.includes(route) && !(typeof $.Live !== 'undefined' && $.Live.g && !$.Live.g.over && route === 'match-live') && !(route === 'match-draft' && (() => { try { return $.Season.today(); } catch (e) { return null; } })())) {
      history.replaceState(null, '', '#' + this.DEFAULT); $.Router.onChange(); return;
    }
    $.$('#screen-game').classList.toggle('locked', lock);
    $.$('#screen-game').classList.remove('menu-open');
    const { menu, tab, seg, view } = hit;
    if (seg) this.seg[tab.key] = seg;

    this.drawMenu(hit);
    const t = $.Roster.team && $.Roster.team(), nm = $.$('#sb-tname'); if (nm) nm.innerHTML = t ? `<b>${$.UI.esc(t.name)}</b><small>${$.UI.esc(t.league || '')}</small>` : '';
    $.$('#tb-tabs').innerHTML = menu.tabs.filter(x => !x[2] || menu.id + '-' + x[0] === tab.key).map(([id, label]) => `<a href="#${menu.id}-${id}" class="${menu.id + '-' + id === tab.key ? 'on' : ''}">${label}</a>`).join('');
    { const on = $.$('#tb-tabs a.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' }); }   // 휴대폰: 고른 탭이 보이게
    $.$('#tb-crumb').innerHTML = `<span>${menu.label}</span><svg viewBox="0 0 10 10"><path d="M3 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><b>${tab.label}</b>`;
    this.resDraw();
    this.continueLabel();
    const sub = $.$('#subtabs');
    if (lock) { sub.innerHTML = MatchLock.bar(route); sub.hidden = false; }
    else if (tab.group) { sub.innerHTML = tab.group.map(([r, l]) => `<a href="#${r}" class="${r === seg ? 'on' : ''}">${l}</a>`).join(''); sub.hidden = false; }
    else { sub.innerHTML = ''; sub.hidden = true; }

    $.$('#nav-back').disabled = !$.Router.canBack();
    $.$('#nav-fwd').disabled = !$.Router.canForward();

    const fn = Views[view];
    const body = $.$('#game-body');
    body.scrollTop = 0;
    // 무직이면 구단 운영 화면(선수단 · 훈련 · 구단)은 볼 수 없다
    if ($.App.state.unemployed && ['roster', 'training', 'club'].includes(menu.id)) {
      body.innerHTML = `<div class="cr-page"><div class="card fx-empty"><b>무직 — 맡은 구단이 없습니다</b><span>${menu.label} 화면은 새 팀에 부임하면 다시 열립니다.</span><a class="btn-primary" href="#career-other-teams">다른 팀 보기</a></div></div>`;
      return;
    }
    // 화면마다 새 자리에 그린다: 자료를 읽고 늦게 그리는 화면(메타 등)이 그 사이 바뀐 화면(경기 중 밴픽)을 덮어써
    // 경기 중 잠금 때문에 빠져나올 수 없던 문제 (베타 제보). 늦게 끝난 예전 화면은 떨어져 나간 자리에 그려져 보이지 않는다
    // 화면을 그리다 오류가 나면 빈 화면으로 남지 않게 오류 카드를 띄운다 (디스코드 제보: 예전 저장을 불러온 뒤 대시보드가 비고 아무것도 안 눌림)
    if (fn) {
      const host = document.createElement('div'); host.className = 'gb-host'; body.replaceChildren(host);
      const fail = e => { console.error('[view ' + view + ']', e); if (!host.isConnected) return; host.innerHTML = `<div class="cr-page"><div class="card fx-empty"><b>이 화면을 여는 중 문제가 생겼습니다</b><span>${$.UI.esc(String((e && e.message) || e))}</span><small class="fx-where">화면 ${$.UI.esc(view)}${(() => { const m = String((e && e.stack) || '').match(/js\/[\w/.-]+\.js[^:\s]*:\d+/); return m ? ' · ' + $.UI.esc(m[0].replace(/\?v=\d+/, '')) : ''; })()}</small><span>다른 메뉴는 그대로 쓸 수 있고, 계속 버튼으로 진행할 수 있습니다. 이 문구를 캡처해 디스코드로 보내 주세요.</span><a class="btn-ghost" href="#career-profile">감독 프로필로</a></div></div>`; };
      try { const r = fn(host); if (r && typeof r.catch === 'function') r.catch(fail); } catch (e) { fail(e); }
    }
    else body.innerHTML = `<div class="placeholder-view"><div class="ph-crumb">${menu.label} › ${tab.label}</div><h2>${tab.label}</h2><p>준비 중인 화면입니다.</p></div>`;
  },
};

// 라우트별 화면 렌더러. 없으면 "준비 중" 자리표시.
const Views = {};

$.Screens.game = {
  init() {
    $.Router.init();
    Nav.init();
    if (typeof $.Tutorial !== 'undefined') $.Tutorial.init();
    if (typeof $.Stats !== 'undefined') $.Stats.load();   // 메타 · 챔피언 자료 미리 (밴픽 화면에 안 가고 코치에게 맡겨도 패치 · 엔진이 쓴다)   // 코치 안내 (js/tutorial.js)
  },

  enter() {
    // 나이는 데이터를 읽을 때 커리어 시작일 기준이라, 게임에 들어올 때 오늘 날짜로 다시 계산한다 (불러오기 후 나이가 되돌아가던 문제)
    const today = $.Clock.today();
    if ($.Data.useSheet() && typeof $.Squad !== 'undefined') $.Squad.apply();   // 1.1.0 새 커리어: 새 능력치표
    if (typeof $.FameDyn !== 'undefined') $.FameDyn.syncAll();   // 게임 중 바뀐 구단 명성 → 별 · 이사회 기대
    $.Player.all().forEach(({ p }) => { if (p.birthdate) p.age = $.Data.ageOn(p.birthdate, today); });
    const team = $.App.db.teams.find(t => t.id === $.App.state.teamId);
    $.Portal.setTeam(team);
    $.Router.stack = [];
    $.Router.pos = -1;
    $.Router.go($.Router.current() && Nav.parse($.Router.current()) ? $.Router.current() : Nav.DEFAULT);
    // 일정이 읽힌 뒤 경기 중 표시(대회 이름)를 다시 쓴다
    // 일정이 읽힌 뒤: 경기 중 표시(대회 이름)와 계속 버튼(경기날이면 경기로)을 다시 쓴다
    $.Portal.ready.then(() => { this.continueLabelLater(); });
  },
  continueLabelLater() {
    Promise.resolve(typeof $.Results !== 'undefined' && $.Results.load ? $.Results.load() : null).finally(() => {
      Nav.continueLabel();
      if (MatchLock.on()) { $.$('#subtabs').innerHTML = MatchLock.bar($.Router.current()); $.$('#subtabs').hidden = false; }
    });
  },

  leave() {
    $.$('#screen-game').classList.remove('menu-open');
    history.replaceState(null, '', location.pathname + location.search);
  },
};
  return { NAV, NAV_GONE, NAV_ICON, MatchLock, Nav, Views };
}

// ---------- js/hotkeys.js ----------
export function install6() {
// 단축키 (FM 방식). PC 전용 · 글 입력 중에는 꺼진다 (Esc 제외). ? 키로 도움말, 도움말 창에서 켜고 끈다.
const Hotkeys = {
  KEY: 'lm27.hotkeys', SLOT: 'lm27.lastSlot',
  on() { try { return localStorage.getItem(this.KEY) !== 'off'; } catch (e) { return true; } },
  set(v) { try { localStorage.setItem(this.KEY, v ? 'on' : 'off'); } catch (e) {} },
  slot() { try { return localStorage.getItem(this.SLOT) || '1'; } catch (e) { return '1'; } },

  HELP: [
    ['전체', [['Space', '계속 (하루 진행)'], ['Backspace · Alt+←', '뒤로'], ['Alt+→', '앞으로'], ['Ctrl+S', '빠른 저장 (이 커리어의 저장 칸)'], ['Ctrl+L', '불러오기'],
      ['Alt+1~7', '메뉴: 포털 · 로스터 · 영입 · 경기 · 훈련 · 구단 · 커리어'], ['[ · ]', '하위 탭 이전 · 다음'], ['/', '선수 · 팀 검색'], ['M', '메시지'], ['?', '이 도움말'], ['Esc', '창 · 메뉴 닫기']]],
    ['밴픽', [['글자 입력', '챔피언 검색'], ['Enter', '밴 · 픽 확정'], ['0~5', '포지션 필터 (0 전체 · 1 탑 … 5 서폿)'], ['T', '타이머 바꾸기']]],
    ['경기 중계', [['Space', '일시정지 · 재생'], ['+ · −', '배속 올리기 · 내리기'], ['S', '결과로 (건너뛰기)']]],
    ['라커룸 · 창', [['1~4', '선택지 고르기'], ['Enter', '기본 버튼']]],
  ],

  init() {
    document.addEventListener('keydown', e => this.key(e));
  },
  vis(el) { return !!el && !el.disabled && el.offsetParent !== null; },
  click(sel, root = document) { const b = typeof sel === 'string' ? $.$(sel, root) : sel; if (this.vis(b)) { b.click(); return true; } return false; },
  typing(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); },
  inGame() { return !!document.querySelector('#screen-game.active'); },

  key(e) {
    if (e.key === '?' && !this.typing(e.target)) { e.preventDefault(); return this.help(); }
    if (!this.on() || e.isComposing) return;
    const k = e.key, r = this.inGame() ? $.Router.current() : '', modal = $.$$('.modal-back').pop();
    if (!modal && $.$$('.ug-stage, .pk-stage, .ip-stage, .proc-back, .ol-stage').length && !this.typing(e.target)) return;   // 판타지 강화 · 팩 · 카드 화면 위에서는 단축키가 뒤 화면을 건드리지 않게
    if (this.typing(e.target)) {
      if (k === 'Enter' && e.target.classList.contains('dr-q') && this.click('.dr-lockin')) e.preventDefault();
      return;
    }
    // 창이 떠 있으면: Enter = 기본 버튼, 1~4 = 선택지
    if (modal) {
      if (k === 'Enter') { const b = $.$('.modal-foot .btn-primary', modal) || $.$('.modal-foot button', modal); if (this.click(b)) e.preventDefault(); }
      return;
    }
    if (!this.inGame()) return;
    const go = (fn) => { e.preventDefault(); fn(); };
    if (e.ctrlKey || e.metaKey) {
      if (k === 's' || k === 'S') return go(() => this.quickSave());
      if (k === 'l' || k === 'L') return go(() => $.Screens.title.actions.load.call($.Screens.title));
      return;
    }
    if (e.altKey) {
      if (k === 'ArrowLeft') return go(() => this.click('#nav-back'));
      if (k === 'ArrowRight') return go(() => this.click('#nav-fwd'));
      if (/^[1-7]$/.test(k)) return go(() => { const m = $.NAV[+k - 1]; if (m) $.Router.go(m.id + '-' + m.tabs.find(t => !t[2])[0]); });
      return;
    }
    // 화면별
    if (r === 'match-draft') {
      if (k === 'Enter') return go(() => this.click('.dr-lockin'));
      if (/^[0-5]$/.test(k)) { const b = $.$$('.dr-rf button')[+k]; if (b) return go(() => b.click()); }
      if (k === 't' || k === 'T') { if (this.click('.dr-timer-t')) return e.preventDefault(); }
      if (k.length === 1 && /\S/.test(k) && !/[\[\]\/m]/i.test(k)) { const q = $.$('.dr-q'); if (this.vis(q)) { q.focus(); return; } }   // 바로 검색창으로 (글자는 그대로 입력된다)
    }
    if (r === 'match-live') {
      if (k === ' ') return go(() => this.click('.lv-pause') || this.click('.lv-res-btn .btn-primary'));
      if (k === '+' || k === '=' || k === '-') return go(() => { const bs = $.$$('.lv-speed button'), i = bs.findIndex(b => b.classList.contains('on')), j = Math.max(0, Math.min(bs.length - 1, i + (k === '-' ? -1 : 1))); if (bs[j]) bs[j].click(); });
      if (k === 's' || k === 'S') return go(() => this.click('.lv-skip'));
      if (k === 'Enter') return go(() => this.click('.lv-res-btn .btn-primary'));
    }
    if (r === 'match-locker') {
      if (/^[1-4]$/.test(k)) { const b = $.$$('.lk-opts button')[+k - 1]; if (b) return go(() => b.click()); }
      if (k === 'Enter') return go(() => this.click('.lk-opts .btn-primary'));
    }
    // 전체
    if (k === ' ') return go(() => this.click('.btn-continue'));
    if (k === 'Backspace') return go(() => this.click('#nav-back'));
    if (k === '[' || k === ']') return go(() => this.tab(k === ']' ? 1 : -1));
    if (k === '/') return go(() => this.search());
    if (k === 'm' || k === 'M') return go(() => $.Router.go('portal-messages'));
    if (k === 'Escape') $.$('#screen-game').classList.remove('menu-open');
  },

  tab(d) {
    const hit = $.Nav.parse($.Router.current()); if (!hit) return; const m = hit.menu;
    const tabs = m.tabs.filter(t => !t[2]).map(t => m.id + '-' + t[0]), i = tabs.indexOf(hit.tab.key);
    $.Router.go(tabs[(i + d + tabs.length) % tabs.length] || tabs[0]);
  },
  quickSave() {
    if ($.SaveSystem.fz()) return $.UI.toast($.SaveSystem.commit() ? '판타지는 진행이 바로바로 저장됩니다' : '지금은 저장할 수 없습니다', 2200);
    if ($.SaveSystem.save('main')) $.UI.toast('저장했습니다 (Ctrl+S)', 2200); else $.UI.toast('지금은 저장할 수 없습니다 (경기 중 등)', 2600);
  },

  // / : 선수 · 팀 검색 → Enter 또는 클릭으로 이동
  search() {
    $.UI.modal({ title: '선수 · 팀 검색', body: `<input class="ch-search hk-q" type="search" placeholder="이름 · 팀 약칭 (예: Faker, T1)" autocomplete="off"><div class="hk-res"></div>` });
    const back = $.$$('.modal-back').pop(), q = $.$('.hk-q', back), res = $.$('.hk-res', back);
    const norm = s => String(s || '').toLowerCase().replace(/\s/g, '');
    const draw = () => {
      const v = norm(q.value); if (!v) { res.innerHTML = '<p class="cr-dim">두 글자 이상 입력하세요</p>'; return; }
      const teams = $.App.db.teams.filter(t => norm(t.name).includes(v) || norm(t.short).includes(v)).slice(0, 4);
      const pls = $.Player.all().filter(({ p }) => p.role !== 'COACH' && (norm(p.name).includes(v) || norm(p.realName).includes(v))).sort((a, b) => (norm(a.p.name) === v ? -1 : 0) - (norm(b.p.name) === v ? -1 : 0) || (b.p.ovr || 0) - (a.p.ovr || 0)).slice(0, 8);
      res.innerHTML = [...teams.map(t => `<button class="hk-row" data-tid="${t.id}">${$.G.team(t, 'xs')}<b>${$.UI.esc(t.name)}</b><small>${t.league}</small></button>`),
        ...pls.map(({ p, t }) => `<button class="hk-row" data-pid="${p.id}">${$.G.pos(p.role)}<b>${$.UI.esc(p.name)}</b><small>${$.UI.esc(t.short || '')} · OVR ${p.ovr || '-'}</small></button>`)].join('') || '<p class="cr-dim">결과 없음</p>';
    };
    const open = b => { if (!b) return; $.$('.modal-foot button', back).click(); if (b.dataset.pid) $.Player.open(b.dataset.pid); else { const id = b.dataset.tid; if (id === $.App.state.teamId) $.Router.go('roster-first-team'); else { $.Match.oppId = id; $.Router.go('match-opponent'); } } };
    q.oninput = draw; q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); open($.$('.hk-row', res)); } };
    res.onclick = e => open(e.target.closest('.hk-row'));
    draw(); setTimeout(() => q.focus(), 30);
  },

  help() {
    $.UI.modal({ title: '단축키', body: `<label class="hk-toggle"><input type="checkbox" class="hk-on" ${this.on() ? 'checked' : ''}> 단축키 사용 <small>(PC · 글 입력 중에는 꺼짐)</small></label>
      ${this.HELP.map(([h, l]) => `<h4 class="hk-h">${h}</h4><table class="hk-t">${l.map(([a, b]) => `<tr><td><kbd>${a}</kbd></td><td>${b}</td></tr>`).join('')}</table>`).join('')}` });
    const back = $.$$('.modal-back').pop(); $.$('.hk-on', back).onchange = e => this.set(e.target.checked);
  },
};
document.addEventListener('DOMContentLoaded', () => Hotkeys.init());
  return { Hotkeys };
}

// ---------- js/footer.js ----------
export function install7() {
// 게임 화면(커리어 · 판타지)에서는 하단 정보(버전 · 제작 · 디스코드 · 인스타 · 고지)를 띄우지 않고 각 화면 내용 맨 아래에 붙인다.
// 화면을 새로 그릴 때마다(#game-body 자식이 바뀔 때) 맨 끝에 다시 붙인다.
(() => {
  const src = document.querySelector('footer.legal'), body = document.getElementById('game-body');
  if (!src || !body) return;
  const make = () => {
    const f = document.createElement('footer'); f.className = 'legal legal-in';
    const ver = (src.querySelector('#lg-ver') || {}).textContent || '', law = [...src.querySelectorAll('.lg-law')].map(x => x.textContent);
    const ln = [...src.querySelectorAll('.lg-row a')].map(a => `<a href="${a.href}" target="_blank" rel="noopener">${a.textContent}</a>`).join('<span class="lg-dot">·</span>');
    f.innerHTML = `<div class="li-line">제작 <b>TRIP1EC0DE Team</b></div>`
      + `<div class="li-line li-links">${ln}</div>`
      + law.map(t => `<p class="li-p">${t}</p>`).join('')
      + `<div class="li-copy">© 2026 TRIP1EC0DE Team. Some rights reserved.</div>`
      + `<div class="li-brand"><b>LM 27</b><span class="li-ver">${ver}</span></div>`;
    return f;
  };
  let foot = make();
  const fix = () => { if (body.lastElementChild !== foot) { body.appendChild(foot); } };
  new MutationObserver(fix).observe(body, { childList: true });
  fix();
  // 게임 밖 화면(시작 · 타이틀 · 프로필 · 팀 선택): 화면 한 장 바로 아래에 붙여, 끝까지 내리면 보인다
  ['screen-intro', 'screen-title', 'screen-profile', 'screen-team'].forEach(id => { const sc = document.getElementById(id); if (sc) { const f = make(); f.classList.add('legal-out'); f.addEventListener('click', e => e.stopPropagation()); sc.appendChild(f); } });
})();
}

// ---------- js/gameui.js ----------
export function install8() {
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
    const mono = `<span class="team-badge ${cls}" style="--c:${t.color || '#555'}">${$.UI.esc(t.short || '?')}</span>`;
    const tt = t.id && t.id !== 'free' ? ` data-tt="${t.id}"` : '';
    return t.logo ? `<span class="team-logo ${cls}"${tt} title="${$.UI.esc(t.name)}">${$.UI.img(t.logo, '', mono)}</span>` : mono.replace('<span ', `<span${tt} `);
  },

  // 선수 이름 앞에 붙는 OVR 배지 (코치·능력치 없는 선수는 비움)
  ovr(p, cls = '') {
    if (!p || p.role === 'COACH' || p.ovr == null) return '';
    const v = p.ovr, c = v >= 90 ? 'top' : v >= 80 ? 'hi' : v >= 70 ? 'mid' : 'lo';
    // 컨디션 · 사기 · 감독 관계로 오르내린 만큼 (경기에 실제로 들어가는 값). 1 미만이면 표시하지 않는다
    const b = typeof $.Cond !== 'undefined' && $.App.state.teamId && !p.free ? $.Cond.parts(p) : null, d = b ? Math.round(b.total) : 0;
    const tip = b ? `오버롤 ${v} · 컨디션 ${b.form >= 0 ? '+' : ''}${b.form.toFixed(1)} · 사기 ${b.morale >= 0 ? '+' : ''}${b.morale.toFixed(1)} · 관계 ${b.rel >= 0 ? '+' : ''}${b.rel.toFixed(1)} → 경기 오버롤 ${Math.round(v + b.total)}` : '오버롤 · 누르면 프로필';
    return `<i class="ovr-b ${c} ${cls}" data-pp="${p.id}" title="${tip}">${v}${d ? `<em class="ovr-d ${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</em>` : ''}</i>`;
  },

  // 선수 사진(없으면 이니셜)
  face(p, cls = 'pl-ph') {
    const pp = p.id && !(p.name || '').startsWith('?') ? ` data-pp="${p.id}"` : '';
    return $.UI.img(p.photo, cls, `<div class="${cls} pl-ph-empty"${pp}>${$.UI.esc((p.name || '?').slice(0, 1))}</div>`).replace('<img class=', `<img${pp} class=`);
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
    if (!svg) return `<span class="pos-ic none">${$.UI.esc(role || '-')}</span>`;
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
    const teams = ($.App.db && $.App.db.teams) || [], n = teams.reduce((s, t) => s + t.players.length + (t.cl || []).length, 0) + (($.App.db && $.App.db.free && $.App.db.free.players.length) || 0) + Object.keys(($.App.state && $.App.state.gen) || {}).length;
    if (this._ix && this._ixN === n) return this._ix;
    const map = new Map(), add = (k, v) => { if (k && k.length >= 2 && !map.has(k)) map.set(k, v); };
    teams.forEach(t => { add(t.name, ['tt', t.id]); add(t.short, ['tt', t.id]); });
    teams.forEach(t => t.players.forEach(p => { if (p.fz) add(p.name, ['pp', p.id]); }));   // 판타지: 같은 이름의 실제 선수보다 내 카드 선수가 먼저
    // 같은 이름이 둘 이상이면(예전 저장의 유스 ↔ 실제 선수) 엉뚱한 선수로 가지 않게 링크하지 않는다
    const cnt = new Map(), seen = p => cnt.set(p.name, (cnt.get(p.name) || 0) + 1);
    const ppl = [...teams.flatMap(t => [...t.players, ...(t.cl || [])]), ...(($.App.db.free || {}).players || [])].filter(p => p.role !== 'COACH' && !p.made && !p.fz);
    ppl.forEach(seen); if (typeof $.Squad !== 'undefined' && $.App.state && $.App.state.gen) Object.values($.Squad.gen()).forEach(g => { if (!ppl.some(p => p.id === g.id)) seen(g); });
    ppl.forEach(p => { if (cnt.get(p.name) > 1) { if (!map.has(p.name)) map.set(p.name, null); } else add(p.name, ['pp', p.id]); });
    const keys = [...map.keys()].sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    this._ix = { map, re: keys.length ? new RegExp(`(?<![A-Za-z0-9])(${keys.join('|')})(?![A-Za-z0-9])`, 'g') : null }; this._ixN = n;
    return this._ix;
  },
  text(s) {
    const e = $.UI.esc(s == null ? '' : String(s)), ix = this.index(); if (!ix.re) return e;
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
      if (pid && $.Player.find(pid)) { e.stopPropagation(); e.preventDefault(); $.Player.open(pid); return; }
      let tl = t.closest('[data-tt]');
      if (!tl) { const nm = t.closest('b, span.fx-team > b, .fx-team b'); const prev = nm && nm.previousElementSibling; if (prev && prev.matches('[data-tt]')) tl = prev; else if (prev && prev.querySelector && prev.querySelector('[data-tt]')) tl = prev.querySelector('[data-tt]'); }   // 로고 바로 뒤 팀 이름
      if (tl && !tl.closest('tr[data-tid], .nav, .topbar, header')) {
        e.stopPropagation(); e.preventDefault();
        const id = tl.dataset.tt, my = $.App.state.teamId;
        if (id === my) $.Router.go('roster-first-team'); else { $.Match.oppId = id; $.Router.go('match-opponent'); }
      }
    }, true);
  },
};
Links.init();
  return { G, Links };
}

// ---------- js/cloud.js ----------
export function install9() {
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
      const { data } = await sb.auth.getSession(); this.session = data.session; this.ready = true; this.emit();
      return sb;
    })().catch(e => { this._sb = null; console.warn('[cloud] 연결 실패', e); return null; });
    return this._sb;
  },
  // 로그인 (디스코드 · 구글). 이 브라우저에 익명 계정(예전 투표)이 있으면 그 계정에 연결해 투표를 그대로 살린다
  //   돌아오면 ?code=… 를 라이브러리가 받아 세션으로 바꾼다. after: 돌아온 뒤 할 일 (vote · rank)
  async login(provider = 'discord', after) {
    const sb = await this.sb(); if (!sb) return $.UI.toast('서버에 연결하지 못했습니다');
    const back = location.origin + location.pathname;   // 게임 주소 그대로 (해시 라우트는 버린다)
    try { localStorage.setItem('lm27.login', JSON.stringify({ provider, after: after || '', at: Date.now() })); } catch (e) {}
    const opt = { provider, options: { redirectTo: back } };
    const { error } = this.anon() && sb.auth.linkIdentity ? await sb.auth.linkIdentity(opt) : await sb.auth.signInWithOAuth(opt);
    if (error) $.UI.toast('로그인하지 못했습니다: ' + (/not enabled|Unsupported provider/i.test(error.message) ? '이 로그인은 아직 준비 중입니다' : /manual linking/i.test(error.message) ? '서버 설정(계정 연결)이 꺼져 있습니다' : error.message), 4500);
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
      setTimeout(() => $.UI.toast('로그인하지 못했습니다: ' + (q.get('error_description') || err), 5000), 1500);
      return;
    }
    await this.sb();
    if (!L || Date.now() - L.at > 10 * 60 * 1000) return;
    if (!this.member()) return;
    try { localStorage.removeItem('lm27.login'); } catch (e) {}
    this._after = L.after || '';
    setTimeout(() => {
      $.UI.toast(`${typeof $.Ranking !== 'undefined' ? $.Ranking.name() : this.via()} 님, ${this.via()} 계정으로 로그인했습니다`, 3500);
      if (this._after === 'vote' && typeof $.Vote !== 'undefined') $.Vote.show(true);
      else if (this._after === 'rank' && typeof $.Ranking !== 'undefined') $.Ranking.open();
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
    if (!this.on() || !this.DISCORD) return typeof $.Ranking !== 'undefined' ? $.Ranking.box('fz_duel') : '';
    const u = this.user();
    return `<div class="card cl-acct">${u ? `<span>온라인 계정 <b>${$.UI.esc(this.name())}</b></span><button class="btn-ghost sm" data-cl="out">로그아웃</button>` : `<span>온라인 계정으로 로그인하면 토큰 · 온라인 카드 · 이적시장을 쓸 수 있습니다 (준비 중)</span><button class="btn-primary sm" data-cl="in">디스코드로 로그인</button>`}</div>`;
  },
  bind(el) {
    if (typeof $.Ranking !== 'undefined') $.Ranking.bind(el); el.querySelectorAll('[data-cl]').forEach(b => { b.onclick = () => b.dataset.cl === 'in' ? this.login() : this.logout(); }); },
};
// 로그인에서 돌아왔거나(?code=) 예전에 로그인했으면 바로 연결해 세션을 살린다
if (Cloud.on()) { let had = false; try { had = !!localStorage.getItem('lm27.cloud'); } catch (e) {} if (had || /[?&#](code|error)=/.test(location.search + location.hash)) Cloud.back(); }
  return { Cloud };
}

// ---------- js/setui.js ----------
export function install10() {
// 설정 화면 (1.0.0 개편): 타이틀 설정 창 · 커리어 > 설정·저장이 같은 모양을 쓴다
//   바꾸는 즉시 저장 (예전 타이틀 설정은 '저장'을 눌러야 했다). 묶음: 계정 · 화면 · 소리 · 데이터
const SetUI = {
  sw(id, on) { return `<label class="su-sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span></span></label>`; },
  row(ic, title, sub, ctl) { return `<div class="su-row"><i class="su-ic">${ic}</i><div class="su-t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="su-c">${ctl}</div></div>`; },
  acct() {
    if (typeof $.Cloud === 'undefined' || !$.Cloud.on()) return '';
    const on = $.Cloud.member && $.Cloud.member();
    return `<section class="su-sec"><header class="su-h"><i>👤</i><div><h4>계정</h4><p>로그인하면 세이브가 계정을 따라가요</p></div></header>${on
      ? this.row('👤', $.UI.esc(typeof $.Ranking !== 'undefined' ? $.Ranking.name() : $.Cloud.name()), `${$.UI.esc($.Cloud.via())} 계정으로 로그인 · 세이브가 이 계정을 따라갑니다 (다른 기기에서 로그인하면 이어서) · 투표 · 랭킹`, `<button class="btn-ghost sm" data-su="logout">로그아웃</button>`)
      : `<div class="su-row su-login"><i class="su-ic">👤</i><div class="su-t"><b>로그인하지 않음</b><small>디스코드 · 구글로 로그인하면 세이브가 계정에 묶여 어느 기기에서든 이어집니다 · AP26 투표 · 랭킹 참여</small></div><div class="su-c">${$.Cloud.loginBtns ? $.Cloud.loginBtns('settings') : ''}</div></div>`}</section>`;
  },
  // 섹션 머리: 아이콘 · 이름 · 한 줄 설명 (2026-12-09 설정 화면 재구성 — 무엇을 바꾸는 곳인지 한눈에)
  sec(ic, title, desc, rows, cls = '') { return rows.trim() ? `<section class="su-sec ${cls}"><header class="su-h"><i>${ic}</i><div><h4>${title}</h4>${desc ? `<p>${desc}</p>` : ''}</div></header>${rows}</section>` : ''; },
  body(s, o = {}) {
    const mu = typeof $.Music !== 'undefined' ? $.Music.pref : {}, M = typeof $.Music !== 'undefined';
    const speed = `<div class="su-seg" data-su="speed">${[['slow', '느리게'], ['normal', '보통'], ['fast', '빠르게']].map(([v, l]) => `<button data-v="${v}" class="${s.simSpeed === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    return `<div class="su${o.career ? ' su-wide' : ''}">
      ${this.acct()}
      ${this.sec('🎮', '플레이', '경기 진행과 안내', `
        ${this.row('⏱', '기본 시뮬레이션 속도', '경기 화면에서도 언제든 바꿀 수 있어요', speed)}
        ${o.career ? this.row('🤝', '코치 계약 자동 연장', '켜 두면 재계약을 정하지 않은 코치는 사무국이 1년 연장해요. 끄면 계약이 끝나는 날 팀을 떠나요', this.sw('su-sxauto', $.App.state.sxAuto !== false)) : ''}
        ${o.career ? this.row('🎓', '튜토리얼 다시 보기', '코치진이 화면마다 처음 들어갈 때 안내해요', `<button class="btn-ghost sm" data-su="tut">처음부터</button>`) : ''}
        ${typeof $.Sim3 !== 'undefined' && $.Sim3.beta() ? this.row('⚙', '경기 엔진 (베타)', 'v3: 새 전투 · 운영 엔진 · v2: 예전 엔진. 다음 경기부터 적용돼요', `<div class="su-seg" data-su="engine">${[['v3', 'v3'], ['v2', 'v2']].map(([v, l]) => `<button data-v="${v}" class="${$.Sim3.pref() === v ? 'on' : ''}">${l}</button>`).join('')}</div>`) : ''}`)}
      ${this.sec('🔊', '소리', '효과음과 배경 음악', `
        ${this.row('🔈', '효과음 볼륨', '', `<div class="su-vol"><input type="range" id="su-vol" min="0" max="100" value="${s.volume}"><output>${s.volume}</output></div>`)}
        ${M ? this.row('🎵', '배경 음악', '밴픽에서는 밴픽 음악, 그 밖에는 월즈 주제가', this.sw('su-music', mu.on && !mu.hide)) : ''}
        ${M ? this.row('🙈', '음악 재생기 숨기기', '화면 아래 음악 버튼을 없애요 (음악도 꺼져요)', this.sw('su-muhide', mu.hide)) : ''}`)}
      ${this.sec('💾', '데이터', '저장 파일 옮기기 · 지키기', `
        ${this.row('📦', '세이브 백업', '모든 저장을 파일로 내보내거나, 다른 기기 · 주소에서 가져와요', `<button class="btn-ghost sm" data-su="backup">내보내기 / 가져오기</button>`)}`)}
      ${o.career ? this.sec('🚪', '나가기', '저장하지 않은 진행은 사라져요 — 먼저 저장하세요', `
        ${this.row('🏠', '메인 화면으로', '', `<button class="btn-ghost sm su-danger" data-su="title">메인 화면으로</button>`)}`, 'su-exit') : ''}
    </div>`;
  },
  bind(el, s, o = {}) {
    const q = x => el.querySelector(x), save = () => $.Settings.save(s);
    const sx = q('#su-sxauto'); if (sx) sx.onchange = () => { $.App.state.sxAuto = sx.checked; $.UI.toast(sx.checked ? '코치 계약 자동 연장 켜짐' : '코치 계약 자동 연장 꺼짐 — 재계약하지 않은 코치는 계약이 끝나면 떠나요'); };
    el.querySelectorAll('[data-su="speed"] button').forEach(b => b.onclick = () => { s.simSpeed = b.dataset.v; save(); el.querySelectorAll('[data-su="speed"] button').forEach(x => x.classList.toggle('on', x === b)); });
    el.querySelectorAll('[data-su="engine"] button').forEach(b => b.onclick = () => { $.Sim3.setPref(b.dataset.v); el.querySelectorAll('[data-su="engine"] button').forEach(x => x.classList.toggle('on', x === b)); $.UI.toast(`경기 엔진 ${b.dataset.v} — 다음 경기부터`); });
    const v = q('#su-vol'); if (v) { v.oninput = () => { v.nextElementSibling.textContent = v.value; }; v.onchange = () => { s.volume = +v.value; save(); }; }
    const mu = q('#su-music'), mh = q('#su-muhide');
    if (mu) mu.onchange = () => { if (mu.checked && mh && mh.checked) { mh.checked = false; $.Music.setHidden(false); } $.Music.setOn(mu.checked); $.UI.toast(mu.checked ? '배경 음악 켜짐' : '배경 음악 꺼짐'); };
    if (mh) mh.onchange = () => { $.Music.setHidden(mh.checked); if (mu) mu.checked = !mh.checked && !!$.Music.pref.on; $.UI.toast(mh.checked ? '음악 재생기를 숨겼습니다' : '음악 재생기를 다시 보여 줍니다'); };
    const act = { backup: () => $.Backup.open(), tut: () => $.Tutorial.reset(), title: o.toTitle, logout: async () => { await $.Cloud.logout(); o.redraw && o.redraw(); } };
    el.querySelectorAll('button[data-su]').forEach(b => { if (act[b.dataset.su]) b.onclick = act[b.dataset.su]; });
    if (typeof $.Cloud !== 'undefined' && $.Cloud.bindLogin) $.Cloud.bindLogin(el);
  },
};
  return { SetUI };
}

// ---------- js/coupon.js ----------
export function install11() {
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
    V3CHULSIGINYEOM: { name: '2.0.0업데이트기념 !!!', coins: 2000, desc: '🪙 2,000 · 2.0.0 업데이트 기념' },   // 2026-12-16 · 공개 쿠폰 (보상테스트처럼 목록에 코드 표시)
  },
  // 비밀 쿠폰은 원문 대신 '#' + SHA-256(정리한 코드)로만 둔다 (js/sha.js). 원문 · 효과는 드라이브 대외비 문서 'secret code'
  find(code) { return this.LIST[code] || (typeof $.LMHash === 'function' ? this.LIST['#' + $.LMHash(code)] : null) || null; },
  norm(v) { return String(v || '').replace(/\s+/g, '').normalize('NFC').toUpperCase(); },
  redeem(raw) {
    const code = this.norm(raw); if (!code) return '쿠폰 코드를 입력하세요.';
    const c = this.find(code); if (!c) return '없는 쿠폰입니다.';
    const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);   // 한국 날짜
    if (c.until && today > c.until) return '기간이 끝난 쿠폰입니다.';
    if (c.from && today < c.from) return '아직 시작하지 않은 쿠폰입니다.';
    if (c.stats) { try { localStorage.setItem('lm27.adminStats', '1'); } catch (e) {} try { if (typeof $.Router !== 'undefined' && document.getElementById('tb-menu')) $.Router.onChange(); } catch (e) {} return { ok: true, msg: '관리자 메뉴가 열렸어요 — 상단바 설정 옆' }; }
    if (c.admin) return this.admin();
    if (c.unadmin) return this.unadmin();
    if (c.adminOnly && !($.App.state && $.App.state.fantasy && $.App.state.fantasy.admin)) return '관리자만 사용할 수 있는 쿠폰입니다.';
    if (!$.App.state || !$.App.state.teamId) return '게임을 시작하거나 불러온 뒤 입력하세요.';
    const used = ($.App.state.coupons ||= {}); if (used[code] && !c.infinite) return '이미 사용한 쿠폰입니다.';
    const got = [];
    if (c.puzzle) { const F = $.App.state.fantasy; if (!F) return '판타지 모드에서 쓸 수 있는 쿠폰입니다.'; const P = (F.puzzle ||= { have: {} }); const had = !!P.have[c.puzzle]; P.have[c.puzzle] = 1; got.push(had ? '스페셜 퍼즐 조각 (이미 있음)' : '스페셜 퍼즐 조각'); try { $.FzEvent.puzReward(); } catch (e) {} }
    if (c.coins) { const F = $.App.state.fantasy; if (!F) return '판타지 모드에서 쓸 수 있는 쿠폰입니다.'; if (!F.admin) $.Wallet.gain(c.coins, 'coupon', $.LMHash(code)); got.push(`🪙 ${c.coins.toLocaleString()}`); }
    if (!c.infinite) used[code] = today;
    try { $.Fantasy.saveSoon(); } catch (e) {}
    try { if (typeof $.Act !== 'undefined') { $.Act.ev('coupon', code, 1, 0, `쿠폰 사용 · ${code}`); if (c.coins) $.Act.gain('coupon', c.coins, `쿠폰 ${code}`); } } catch (e) {}
    return { ok: true, msg: `쿠폰 사용 완료: ${c.name || code}${got.length ? ' — ' + got.join(' · ') : ''}` };
  },
  // 개발자 권한: 이 기기에 기억해 두고(새 판타지도 관리자로 시작 — js/fantasy.js begin) 진행 중인 판타지에도 바로 준다
  ADMIN_KEY: 'lm27.fzAdmin',
  isDev() { try { return localStorage.getItem(this.ADMIN_KEY) === '1'; } catch (e) { return false; } },
  unadmin() {
    try { localStorage.removeItem(this.ADMIN_KEY); } catch (e) {}
    const F = $.App.state && $.App.state.fantasy;
    if (F && F.admin) { delete F.admin; delete F.adk; F.coins = 50000; F.prot = 0; try { $.Fantasy.saveSoon(); } catch (e) {} }
    try { $.FzEvent.badge(); } catch (e) {}
    return { ok: true, msg: '개발자 권한 해제 — 이제 일반 계정과 같아요 (코인 50,000 · 보호권 0)' };
  },
  admin() {
    try { localStorage.setItem(this.ADMIN_KEY, '1'); } catch (e) { return '이 브라우저에서는 저장할 수 없어 권한을 줄 수 없습니다.'; }
    const F = $.App.state && $.App.state.fantasy;
    if (!F) return { ok: true, msg: '개발자 권한 등록 — 다음에 새로 시작하는 판타지부터 관리자 모드입니다' };
    Object.assign(F, { admin: 1, adk: 2, prot: 999, coins: $.Fantasy.INF }); delete F.exAdmin;
    try { $.Fantasy.saveSoon(); } catch (e) {}
    return { ok: true, msg: '개발자 권한 적용 — 이 판타지는 관리자 모드입니다 (무제한 코인 · 관리자 팩)' };
  },
};
}

// ---------- js/playstats.js ----------
export function install12() {
// 플레이 기록: 모드별 · 화면별 플레이 시간 (이 기기) + 익명 통계 (운영자가 사람들이 무엇을 많이 하는지 본다)
//   시간은 화면이 보이고 최근 3분 안에 손을 댄 동안만 센다 (켜 두고 자리를 비운 시간은 빼고)
//   기기 기록: localStorage lm27.play — { first, total, sess, m: {career, fantasy, online, menu}, d: {날짜: 초}, r: {화면: 초} }
//   익명 통계: 기기마다 무작위 번호 하나(lm27.dev)와 오늘 모드별 · 화면별 초, PC/모바일, 버전만 보낸다. 계정 · 이름 · 세이브는 보내지 않는다
//     로그인한 채면 토큰을 붙여 서버가 '로그인함' 표시만 남긴다 (계정 id는 저장하지 않는다 · 20261208000000_play_member.sql)
//     받는 곳: Supabase log_play() (supabase/migrations/20261206020000_play_stats.sql). 설정에서 끌 수 있다
const Play = {
  KEY: 'lm27.play', DEV: 'lm27.dev', TICK: 15, IDLE: 180,
  MODES: [['career', '커리어', '#3aa0ff'], ['fantasy', '판타지', '#c8a24a'], ['online', '온라인 대련', '#3ddc84'], ['menu', '메인 화면 · 기타', '#7b8aa8']],
  last: Date.now(), sentAt: 0, day: null,

  get() {
    let s = null; try { s = JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch (e) {}
    if (!s || typeof s !== 'object') s = {};
    return { first: s.first || this.today(), total: s.total || 0, sess: s.sess || 0, m: s.m || {}, d: s.d || {}, r: s.r || {}, t: s.t || {} };
  },
  put(s) { try { localStorage.setItem(this.KEY, JSON.stringify(s)); } catch (e) {} },
  today() { const t = new Date(Date.now() + 9 * 3600e3); return t.toISOString().slice(0, 10); },   // 한국 날짜
  dev() { let d = null; try { d = localStorage.getItem(this.DEV); if (!d) { d = crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)); localStorage.setItem(this.DEV, d); } } catch (e) {} return d; },
  share() { const s = typeof $.Settings !== 'undefined' ? $.Settings.load() : {}; return s.shareStats !== false; },

  mode() {
    if (document.body.classList.contains('ol-live')) return 'online';
    if (typeof $.App === 'undefined' || !$.App.careerActive) return 'menu';
    const fz = typeof $.Fantasy !== 'undefined' && $.Fantasy.on();
    if (fz && typeof $.Router !== 'undefined' && $.Router.current() === 'fantasy-online') return 'online';
    return fz ? 'fantasy' : 'career';
  },
  route() {
    const m = this.mode(); if (m === 'menu') return 'title';
    const r = (typeof $.Router !== 'undefined' && $.Router.current()) || 'home';
    return (m === 'online' && r !== 'fantasy-online' ? 'online-duel' : r).replace(/[^a-z0-9-]/gi, '').slice(0, 40) || 'home';
  },

  tick() {
    if (document.hidden || Date.now() - this.last > this.IDLE * 1000) return;
    const s = this.get(), m = this.mode(), r = this.route(), day = this.today(), n = this.TICK;
    s.total += n; s.m[m] = (s.m[m] || 0) + n; s.d[day] = (s.d[day] || 0) + n; s.r[r] = (s.r[r] || 0) + n;
    if (s.t.day !== day) s.t = { day, m: {}, r: {} };          // 오늘 몫 (익명 통계로 보낼 것)
    s.t.m[m] = (s.t.m[m] || 0) + n;
    if (s.t.r[r] || Object.keys(s.t.r).length < 80) s.t.r[r] = (s.t.r[r] || 0) + n;
    const days = Object.keys(s.d).sort(); while (days.length > 90) delete s.d[days.shift()];
    this.put(s);
    if (Date.now() - this.sentAt > 5 * 60e3) this.send();
  },

  // 로그인(디스코드 · 구글)한 채면 토큰을 붙인다: 서버는 계정 id 없이 '로그인했나'만 남긴다 (만료가 가까운 토큰은 붙이지 않는다 — 거절되면 통계가 빠지니까)
  auth() { try { const s = $.Cloud.session; return $.Cloud.member() && s && s.access_token && (s.expires_at || 0) * 1000 > Date.now() + 60000 ? { Authorization: 'Bearer ' + s.access_token } : {}; } catch (e) { return {}; } },
  // 오늘 누적을 통째로 보낸다 (서버는 더 큰 값을 남긴다 → 여러 번 보내도 두 번 세지 않는다)
  send(leaving) {
    if (!this.share() || typeof $.Cloud === 'undefined' || !$.Cloud.on()) return;
    const s = this.get(); if (!s.t.day || !Object.keys(s.t.m).length) return;
    this.sentAt = Date.now();
    const body = JSON.stringify({ p_dev: this.dev(), p_day: s.t.day, p_m: s.t.m, p_r: s.t.r, p_mobile: matchMedia('(hover:none)').matches, p_ver: (typeof $.Updates !== 'undefined' && $.Updates.LIST && $.Updates.LIST[0] && $.Updates.LIST[0].v) || '' });
    try { fetch(`${$.Cloud.URL}/rest/v1/rpc/log_play`, { method: 'POST', keepalive: !!leaving, headers: { apikey: $.Cloud.KEY, 'Content-Type': 'application/json', ...this.auth() }, body }).catch(() => {}); } catch (e) {}
  },

  fmt(sec, short) {
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
    if (short) return h ? `${h}시간${m ? ` ${m}분` : ''}` : `${m}분`;
    return h ? `${h.toLocaleString('ko-KR')}시간 ${m}분` : `${m}분`;
  },
  label(r) {
    if (r === 'title') return '메인 화면';
    const fix = { 'online-duel': '온라인 대련', 'fantasy-online': '판타지 · 온라인 대련 로비', 'fantasy-club': '판타지 · 내 카드', 'fantasy-collection': '판타지 · 컬렉션', 'fantasy-shop': '판타지 · 팩 상점', 'match-live': '경기 · 경기 중계', 'match-draft': '경기 · 밴픽' };
    if (fix[r]) return fix[r];
    if (typeof $.NAV !== 'undefined') for (const g of $.NAV) for (const t of g.tabs) {
      if (`${g.id}-${t[0]}` === r) return `${g.label} · ${t[1]}`;
      if (Array.isArray(t[3])) { const x = t[3].find(y => y[0] === r); if (x) return `${g.label} · ${x[1]}`; }
    }
    if (/^fantasy-/.test(r)) return `판타지 · ${r.slice(8)}`;
    return r;
  },

  // 설정 화면에 넣는 카드
  card() {
    const s = this.get(), tot = s.total || 0;
    const modes = this.MODES.map(([k, l, c]) => ({ k, l, c, v: s.m[k] || 0 })).filter(x => x.v > 0);
    const days = []; for (let i = 6; i >= 0; i--) { const t = new Date(Date.now() + 9 * 3600e3 - i * 86400e3).toISOString().slice(0, 10); days.push([t, s.d[t] || 0]); }
    const mx = Math.max(60, ...days.map(d => d[1]));
    const top = Object.entries(s.r).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const wk = ['일', '월', '화', '수', '목', '금', '토'];
    return `<div class="pl-card">
      <div class="pl-sum">
        <div><small>총 플레이</small><b>${this.fmt(tot)}</b></div>
        <div><small>오늘</small><b>${this.fmt(s.d[this.today()] || 0)}</b></div>
        <div><small>처음 시작</small><b>${$.UI.esc(s.first.replace(/-/g, '.'))}</b></div>
      </div>
      ${tot ? `<div class="pl-bar">${modes.map(x => `<i style="width:${(x.v / tot * 100).toFixed(1)}%;background:${x.c}" title="${x.l}"></i>`).join('')}</div>
      <ul class="pl-modes">${modes.map(x => `<li><i style="background:${x.c}"></i>${x.l}<b>${this.fmt(x.v, 1)}</b><small>${Math.round(x.v / tot * 100)}%</small></li>`).join('')}</ul>` : '<p class="pl-none">아직 기록이 없습니다. 플레이한 시간이 여기 쌓입니다.</p>'}
      <h5>최근 7일</h5>
      <div class="pl-week">${days.map(([t, v]) => `<div title="${t} · ${this.fmt(v)}"><i style="height:${Math.max(v ? 6 : 2, v / mx * 100)}%"></i><small>${wk[new Date(t + 'T00:00:00').getDay()]}</small></div>`).join('')}</div>
      ${top.length ? `<h5>많이 본 화면</h5><ol class="pl-top">${top.map(([r, v]) => `<li><span>${$.UI.esc(this.label(r))}</span><b>${this.fmt(v, 1)}</b></li>`).join('')}</ol>` : ''}
      <label class="pl-share"><input type="checkbox" class="pl-share-in" ${this.share() ? 'checked' : ''}><span><b>익명 플레이 통계 보내기</b><small>모드 · 화면별 플레이 시간만 이름 없이 보냅니다. 어떤 기능을 더 다듬을지 정하는 데 씁니다.</small></span></label>
    </div>`;
  },
  bind(el) {
    const c = el.querySelector('.pl-share-in'); if (!c) return;
    c.onchange = () => { const s = $.Settings.load(); s.shareStats = c.checked; $.Settings.save(s); if ($.App.state && $.App.state.settings) $.App.state.settings.shareStats = c.checked; $.UI.toast(c.checked ? '익명 통계를 보냅니다' : '익명 통계를 보내지 않습니다'); };
  },

  init() {
    const s = this.get(); s.sess++; this.put(s);
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(e => addEventListener(e, () => { this.last = Date.now(); }, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.send(true); else this.last = Date.now(); });
    addEventListener('pagehide', () => this.send(true));
    setInterval(() => { try { this.tick(); } catch (e) { console.warn('[play]', e); } }, this.TICK * 1000);
  },
};
Play.init();
  return { Play };
}

// ---------- js/faces.js ----------
export function install13() {
// 선수 · 감독 사진 직접 넣기 (베타 건의: 얼굴 없는 유망주 · 내 얼굴): 이미지 주소나 파일. 파일은 160px로 줄여 저장 파일에 둔다.
//   넣은 사진은 불러올 때 선수 사진(p.photo) 자리에 바꿔 끼워 프로필 · 중계 · 뉴스 · 메시지 어디서나 보인다
const Faces = {
  st() { return ($.App.state.faces ||= {}); },
  apply() {
    if (!$.App.db || typeof $.Player === 'undefined' || !$.Player.all) return;
    const F = this.st();
    // 원래 사진은 따로 적어 둔다 (0.3.11): 코치 풀 · 이적한 코치는 저장 파일에 든 객체라, 바꾼 사진이 그대로 저장돼
    //   다시 불러오면 바꾼 사진을 원래 사진으로 알아 '원래대로'가 듣지 않았다
    const O = ($.App.state.faces0 ||= {});
    const put = p => { if (!p || !p.id) return;
      if (!('_ph0' in p)) { let ph = p.photo || null; if (F[p.id] && ph === F[p.id]) ph = O[p.id] ?? null; Object.defineProperty(p, '_ph0', { value: ph, writable: true, enumerable: false }); }
      if (F[p.id] && !(p.id in O)) O[p.id] = p._ph0;
      p.photo = F[p.id] || p._ph0; };
    $.Player.all().forEach(({ p }) => put(p));
    if (typeof $.StaffC !== 'undefined' && $.StaffC.st) ($.StaffC.st().pool || []).forEach(put);   // 코치 찾기의 FA 코치 후보도 (코칭스태프 사진 바꾸기, 0.3.9)
  },
  set(pid, url) { const F = this.st(); if (url) F[pid] = url; else delete F[pid]; this.apply(); },
  // 파일 → 160px 정사각 JPEG (data URL)
  shrink(file) {
    return new Promise((ok, no) => {
      const rd = new FileReader(); rd.onerror = no;
      rd.onload = () => { const im = new Image(); im.onerror = no; im.onload = () => {
        const S = 160, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), m = Math.min(im.width, im.height);
        x.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, S, S); ok(c.toDataURL('image/jpeg', .82)); }; im.src = rd.result; };
      rd.readAsDataURL(file);
    });
  },
  // 사진 고르기 창. cur: 지금 사진, orig: 원래 사진(있으면 '원래대로')
  pick(title, cur, onSave) {
    let val = cur || '';
    const back = $.UI.modal({ title, body: `<div class="fc-pick">
        <div class="fc-prev">${val ? `<img src="${$.UI.esc(val)}" alt="" referrerpolicy="no-referrer">` : '<span>사진 없음</span>'}</div>
        <label class="field"><span>이미지 주소 (https://…)</span><input class="fc-url" type="url" placeholder="https://example.com/photo.png" value="${val.startsWith('data:') ? '' : $.UI.esc(val)}"></label>
        <label class="btn-ghost fc-file">파일에서 고르기<input type="file" accept="image/*" hidden></label>
        <p class="cr-note">사진은 이 브라우저의 저장 파일에만 남습니다. 정사각형으로 잘려 보입니다.</p></div>`,
      actions: [{ label: '원래대로', onClick: () => { onSave(null); } }, { label: '취소' }, { label: '저장', primary: true, onClick: () => { onSave(val || null); } }] });
    const prev = u => { back.querySelector('.fc-prev').innerHTML = u ? `<img src="${$.UI.esc(u)}" alt="" referrerpolicy="no-referrer">` : '<span>사진 없음</span>'; };
    back.querySelector('.fc-url').oninput = e => { val = e.target.value.trim(); prev(val); };
    back.querySelector('.fc-file input').onchange = async e => { const f = e.target.files && e.target.files[0]; if (!f) return; try { val = await this.shrink(f); prev(val); } catch (x) { $.UI.toast('이미지를 읽지 못했습니다'); } };
  },
  // 감독 얼굴: 사진이 있으면 사진, 없으면 만든 아바타
  manager(m, cls = '') { return m && m.photo ? `<img class="fc-man ${cls}" src="${$.UI.esc(m.photo)}" alt="" referrerpolicy="no-referrer">` : (typeof $.Avatar !== 'undefined' && m ? $.Avatar.render(m.avatar) : ''); },
};
document.addEventListener('DOMContentLoaded', () => {
  if (typeof $.Squad === 'undefined') return;
  if (flags.fzInject) { sqx.faces = () => Faces.apply(); return; }   // 선수단 모듈의 Squad.apply 끝에서 (squad.ts) — 옛 파일처럼 페이지를 다 읽은 뒤부터
  const ap = $.Squad.apply.bind($.Squad); $.Squad.apply = (...a) => { const r = ap(...a); Faces.apply(); return r; };
});
  return { Faces };
}

// ---------- js/app.js ----------
export function install14() {
const App = {
  db: null,
  current: null,
  state: {
    settings: $.Settings.load(),
    manager: null,
    leagueId: 'LCK',
    teamId: null,
  },

  show(id) {
    const next = document.getElementById('screen-' + id);
    if (this.current === next) return;
    if (this.current) {
      const leaving = $.Screens[this.current.id.replace('screen-', '')];
      if (leaving && leaving.leave) leaving.leave();
      this.current.classList.remove('active');
    }
    next.classList.add('active');
    this.current = next;
    try { if (id === 'game') sessionStorage.setItem('lm27.tab', '1'); else if (id === 'title' || id === 'intro') sessionStorage.removeItem('lm27.tab'); } catch (e) {}   // 새로고침 이어 가기 (js/save.js)
    const s = $.Screens[id];
    if (s && s.enter) s.enter();
  },
};

document.addEventListener('DOMContentLoaded', async () => {
  [App.db] = await Promise.all([$.Data.loadDatabase(), $.BigStore.init()]);   // 저장본(IndexedDB)도 같이 읽어 둔다
  try { $.Data.useSheet(); } catch (e) { console.warn('[data] 능력치표', e); }   // 1.1.0: 커리어 밖 화면은 새 능력치표 (커리어에 들어가면 그 세이브에 맞게 다시 바꾼다)
  Object.values($.Screens).forEach(s => s.init && s.init());

  // data-nav="화면id" 버튼은 해당 화면으로 이동
  document.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]');
    if (nav) App.show(nav.dataset.nav);
  });

  { let t = null; try { t = sessionStorage.getItem('lm27.toTitle'); sessionStorage.removeItem('lm27.toTitle'); } catch (e) {} if (t) { App.show('title'); return; } }   // 설정의 '메인 화면으로' (js/career.js)
  if ($.SaveSystem.resume()) return;      // 커리어를 바꾸느라 새로 읽은 페이지
  if ($.SaveSystem.reconnected) { App.show('title'); return; }   // 접속이 끊겼다 다시 열림: 모드 선택부터
  App.show('intro');   // 인트로 영상은 건너뛸 수 없다 (건너뛰기 설정 없음)
});
  return { App };
}

// ---------- js/music.js ----------
export function install15() {
/* LM 27 — 배경 음악
   화면마다 플레이리스트가 바뀐다: 밴픽(match-draft)은 밴픽 음악(연주곡), 그 밖의 메뉴는 월즈 주제가.
   경기 중계(match-live)에서는 같은 곡을 작게 깔아 둔다.
   음원은 라이엇 공식 사운드클라우드(soundcloud.com/leagueoflegends)를 사운드클라우드 퍼가기 재생기로 튼다
   (광고 없음 · 저장소에 음원 파일을 올리지 않는다). 곡을 바꾸려면 LISTS만 고치면 된다.
   음원 파일: assets/music/worlds/ · draft/ · victory/ · decider/(Bo5 5세트 입장) 폴더에 mp3를 넣으면 그 폴더 곡이 플레이리스트가 된다
   (GitHub 웹에서 올리기만 하면 됨, 코드 수정 없음). 파일 이름은 "가수 - 제목 (연도).mp3".
   폴더 목록은 GitHub API로 읽고, 안 되면 assets/music/playlist.json을 읽는다. 폴더 곡과 아래 사운드클라우드 곡을 함께 튼다.
   화면: 오른쪽 아래 떠 있는 재생기. 접으면 음표 버튼 하나. 밴픽 · 중계 화면에서는 자동으로 접힌다. */
const Music = {
  SC: 'https://soundcloud.com/leagueoflegends/',
  LISTS: {
    worlds: { name: '월즈 플레이리스트', tracks: [
      { sc: 'worlds-collide-2015-world-championship-ft-nicki-taylor', title: 'Worlds Collide', artist: 'Nicki Taylor', year: 2015 },
      { sc: 'legends-never-die', title: 'Legends Never Die', artist: 'Against The Current', year: 2017 },
      { sc: 'rise-ft-the-glitch-mob-mako-1', title: 'RISE', artist: 'The Glitch Mob, Mako, The Word Alive', year: 2018 },
      { sc: 'phoenix-ft-cailin-russo-and-chrissy-costanza-worlds-2019', title: 'Phoenix', artist: 'Cailin Russo, Chrissy Costanza', year: 2019 },
      { sc: 'take-over-worlds-2020', title: 'Take Over', artist: 'Jeremy McKinnon, MAX, Henry', year: 2020 },
      { sc: 'burn-it-all-down', title: 'Burn It All Down', artist: 'PVRIS', year: 2021 },
      { sc: 'gods', title: 'GODS', artist: 'NewJeans', year: 2023 },
      { sc: 'awaken-ft-valerie-broussard-ray-chen', title: 'Awaken', artist: 'Valerie Broussard, Ray Chen', year: 2019 },
    ] },
    victory: { name: '승리', tracks: [] },
    decider: { name: '마지막 세트', tracks: [] },   // assets/music/decider/ : Bo5 5세트 밴픽 들어가기 전에 잠깐 (비어 있으면 없음)   // assets/music/victory/ (비어 있으면 승리 음악 없음)
    draft: { name: '밴픽', tracks: [
      { sc: 'worlds-2020-orchestral-theme', title: 'Worlds 2020 Orchestral Theme', artist: 'League of Legends', year: 2020 },
      { sc: 'rise-ft-the-glitch-mob-mako', title: 'RISE (Instrumental)', artist: 'The Glitch Mob', year: 2018 },
      { sc: 'worlds-collide-instrumental', title: 'Worlds Collide (Instrumental)', artist: 'League of Legends', year: 2015 },
      { sc: 'awaken', title: 'Awaken', artist: 'League of Legends', year: 2019 },
    ] },
  },
  KEY: 'lm27.music',
  pref: { on: true, vol: 50, open: false, hide: false },   // open: 처음에는 접어 둔다 (화면 구석을 가리지 않게 — UI 개편)   // hide: 재생기 자체를 숨긴다 (휴대폰에서 화면을 가린다 — 베타 건의). 숨기면 음악도 끈다
  list: null, idx: 0, order: [], w: null, audio: null, ready: false, playing: false, unlocked: false, duck: 1, bad: new Set(), art: {},

  init() {
    this.files = this.scan();
    try { Object.assign(this.pref, JSON.parse(localStorage.getItem(this.KEY) || '{}')); } catch (e) {}
    this.mount();
    $.Router.onRoute(r => this.route(r));
    // 브라우저는 사용자가 화면을 한 번 누르기 전에는 소리를 못 낸다 (어느 사이트나 같다).
    // 그래서 첫 곡을 미리 불러와 대기시켜 두고, 첫 터치 · 클릭 · 키 입력 그 순간에 바로 튼다.
    // 휴대폰은 손을 뗄 때(touchend · click)가 '누름'으로 쳐지므로 여러 이벤트에서 시도하고, 소리가 나면 그만둔다
    this.files.then(() => this.cue());
    const EV = ['pointerdown', 'touchend', 'click', 'keydown'];
    this._kick = e => {
      if (e.target && e.target.closest && e.target.closest('.mu')) return;   // 재생기 버튼은 그 버튼이 처리
      this.unlocked = true; this.unlockAudio();
      if (this.pref.on && !this.playing) { if (this.cued && this.list === this.want()) this.play(); else this.start(); }
    };
    this._unkick = () => EV.forEach(k => document.removeEventListener(k, this._kick, true));
    EV.forEach(k => document.addEventListener(k, this._kick, true));
    // 메인 화면 · 감독 만들기 화면에서도 같은 월즈 플레이리스트가 이어진다. 게임 화면에서는 화면에 맞는 목록으로
    const show = $.App.show.bind($.App);
    $.App.show = id => { show(id); this.screen(); };
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.pref)); } catch (e) {} },
  inGame() { return !!document.querySelector('#screen-game.active'); },
  want(r = $.Router.current()) { return this.inGame() && r === 'match-draft' ? 'draft' : 'worlds'; },
  // 화면(메인 ↔ 게임)이 바뀔 때: 게임 밖에서는 늘 월즈 목록, 작게 줄인 소리도 원래대로
  screen() {
    const r = this.inGame() ? $.Router.current() : '';
    if (this.el.classList.contains('out') !== !this.inGame()) this._userOpen = false;
    this.el.classList.toggle('out', !this.inGame());   // 게임 밖(메인 화면): 아래 날짜 바가 없다
    this.layout(r); this.duck = r === 'match-live' ? .35 : 1; this.applyVol();
    if (!this.pref.on || !this.unlocked) return;
    const w = this.want(r); if (w !== this.list) this.fade(() => this.use(w)); else if (!this.playing && !this.held) this.play();
  },
  // ---------- 음원 폴더 ----------
  EXT: /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i,
  IMG: /\.(jpe?g|png|webp)$/i,
  async scan() {
    const KEY = 'lm27.music.files3', now = Date.now();
    let got = null;
    try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c && now - c.t < 30 * 60 * 1000) got = c.d; } catch (e) {}   // 30분 캐시 (GitHub API는 시간당 60번 제한)
    if (!got) {
      got = {};
      const gh = location.hostname.match(/^([^.]+)\.github\.io$/), repo = location.pathname.split('/')[1];
      if (gh && repo) {
        for (const k of ['worlds', 'draft', 'victory', 'decider']) {
          try {
            const r = await fetch(`https://api.github.com/repos/${gh[1]}/${repo}/contents/assets/music/${k}`);
            if (r.ok) got[k] = (await r.json()).filter(f => f.type === 'file' && (this.EXT.test(f.name) || this.IMG.test(f.name))).map(f => f.name);
          } catch (e) {}
        }
      }
      // 폴더마다 API가 실패하면(로컬 · 시간당 60번 제한 초과) 그 폴더만 목록 파일로 채운다.
      //   예전에는 메뉴 · 밴픽이 둘 다 실패할 때만 목록 파일을 읽어, 밴픽만 실패하면 밴픽 곡이 사운드클라우드 기본 곡으로 바뀌고 그 상태로 30분 저장됐다 (베타 제보)
      const K4 = ['worlds', 'draft', 'victory', 'decider'], full = K4.every(k => got[k]);
      if (!full) { try { const r = await fetch('assets/music/playlist.json', { cache: 'no-cache' }); if (r.ok) { const pl = await r.json(); K4.forEach(k => { if (!got[k] && pl[k]) got[k] = pl[k]; }); } } catch (e) {} }
      if (full) try { localStorage.setItem(KEY, JSON.stringify({ t: now, d: got })); } catch (e) {}   // 다 읽었을 때만 저장
    }
    for (const k of ['worlds', 'draft', 'victory', 'decider']) {
      const names = (got[k] || []).filter(n => this.EXT.test(n));
      // 메뉴(worlds)만: 올린 파일 + 원래 사운드클라우드 월즈 주제가를 함께 (밴픽은 올린 연주곡만 — 사운드클라우드 곡은 폴더가 비었을 때만). 예전에는 파일을 올리면 사운드클라우드 곡이 목록에서 빠졌다). 같은 제목은 파일 쪽을 쓴다
      this._sc ||= Object.fromEntries(Object.entries(this.LISTS).map(([x, L]) => [x, L.tracks.filter(t => t.sc)]));
      if (names.length) { const files = names.map(n => this.parse(n, `assets/music/${k}/`)), low = t => t.title.toLowerCase(); this.LISTS[k].tracks = [...files, ...(k === 'worlds' ? this._sc[k] || [] : []).filter(t => !files.some(f => low(f) === low(t)))]; }
      // 표지: 곡과 같은 이름의 이미지(예: "가수 - 제목 (2024).jpg"), 없으면 폴더의 cover.jpg
      const imgs = (got[k] || []).filter(n => this.IMG.test(n)), base = n => n.replace(this.EXT, '').replace(this.IMG, '');
      const cover = imgs.find(n => /^cover\./i.test(n));
      names.forEach((n, i) => { const im = imgs.find(x => base(x) === base(n)) || cover; if (im && this.LISTS[k].tracks[i]) this.art[this.LISTS[k].tracks[i].src] = `assets/music/${k}/` + encodeURIComponent(im); });
    }
    if (this.el) this.paint();
  },
  // "가수 - 제목 (2024).mp3" → { artist, title, year }. 하이픈이 없으면 파일 이름이 제목
  parse(n, dir) {
    let b = n.replace(this.EXT, '').replace(/_/g, ' ').trim(), year = null, start = 0;
    const st = b.match(/\s*\[(\d+)s\]/); if (st) { start = +st[1]; b = b.replace(st[0], '').trim(); }   // "[55s]": 55초부터 (하이라이트가 뒤에 있는 곡)
    const y = b.match(/[\(\[]\s*((?:19|20)\d\d)\s*[\)\]]/); if (y) { year = +y[1]; b = b.replace(y[0], '').trim(); }
    const i = b.indexOf(' - ');
    return { src: dir + encodeURIComponent(n), title: i > 0 ? b.slice(i + 3).trim() : b, artist: i > 0 ? b.slice(0, i).trim() : 'League of Legends', year, start };
  },
  track() { const L = this.LISTS[this.list]; return L && L.tracks[this.order[this.idx]]; },
  url(t) { return t.sc ? this.SC + t.sc : t.src; },

  // ---------- 화면: 오른쪽 아래 떠 있는 재생기 ----------
  mount() {
    const el = document.createElement('div'); el.className = 'mu'; el.id = 'mu';
    el.innerHTML = `
      <div class="mu-card" role="region" aria-label="배경 음악">
        <div class="mu-art"><img alt=""><i class="mu-eq"><b></b><b></b><b></b></i></div>
        <div class="mu-main">
          <div class="mu-now"><b class="mu-t">음악</b><small class="mu-a"></small></div>
          <div class="mu-ctl">
            <button class="mu-btn mu-prev" aria-label="이전 곡">${this.ic('prev')}</button>
            <button class="mu-btn big mu-play" aria-label="재생">${this.ic('play')}</button>
            <button class="mu-btn mu-next" aria-label="다음 곡">${this.ic('next')}</button>
            <button class="mu-btn mu-more" aria-label="곡 목록 · 음량">${this.ic('list')}</button>
          </div>
        </div>
        <div class="mu-pop" hidden>
          <div class="mu-pop-h"><b class="mu-list"></b><label class="mu-off"><input type="checkbox" id="mu-on"> 켜기</label></div>
          <label class="mu-vol">${this.ic('vol')}<input type="range" min="0" max="100" id="mu-vol" aria-label="음량"></label>
          <ol class="mu-tracks"></ol>
          <a class="mu-src" href="https://soundcloud.com/leagueoflegends" target="_blank" rel="noopener">League of Legends 공식 사운드클라우드</a>
        </div>
      </div>
      <button class="mu-fab" aria-label="음악 플레이어">${this.ic('note')}</button>
      <div class="mu-sc" aria-hidden="true"></div>`;
    document.body.appendChild(el);
    this.el = el; el.style.display = this.pref.hide ? 'none' : '';
    $.$('.mu-play', el).onclick = () => this.toggle();
    $.$('.mu-next', el).onclick = () => this.step(1);
    $.$('.mu-prev', el).onclick = () => this.step(-1);
    $.$('.mu-more', el).onclick = () => { const p = $.$('.mu-pop', el); p.hidden = !p.hidden; this.paint(); };
    $.$('.mu-fab', el).onclick = () => { const open = !this.el.classList.contains('open'); if (this.el.classList.contains('busy')) this._userOpen = open; else { this.pref.open = open; this.save(); } this.layout(); };
    const vol = $.$('#mu-vol', el); vol.value = this.pref.vol; vol.oninput = () => { this.pref.vol = +vol.value; this.applyVol(); this.save(); };
    const on = $.$('#mu-on', el); on.checked = this.pref.on; on.onchange = () => this.setOn(on.checked);
    $.$('.mu-tracks', el).onclick = e => { const li = e.target.closest('[data-i]'); if (!li) return; if (!this.pref.on) this.setOn(true); this.idx = this.order.indexOf(+li.dataset.i); this.load(true); };
    document.addEventListener('pointerdown', e => { if (!el.contains(e.target)) $.$('.mu-pop', el).hidden = true; });
    this.layout(); this.paint();
  },
  // 밴픽 · 중계 · 휴대폰에서는 접은 채로 (게임 화면을 가리지 않게), 그 밖에는 마지막으로 둔 대로
  layout(r = $.Router.current()) {
    // 밴픽 · 중계 · 라커룸, 그리고 게임 밖 화면(처음 화면 · 감독 만들기 · 팀 선택: 오른쪽 아래에 '다음' 버튼이 있다)에서는 접어 둔다
    const busy = !this.inGame() || r === 'match-draft' || r === 'match-live' || r === 'match-locker';
    this.el.classList.toggle('busy', busy);
    this.el.classList.toggle('open', busy ? !!this._userOpen : !!this.pref.open);
  },
  ic(k) {
    return { play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
      next: '<svg viewBox="0 0 24 24"><path d="M6 5v14l9-7zM16 5h2v14h-2z"/></svg>', prev: '<svg viewBox="0 0 24 24"><path d="M18 5v14l-9-7zM6 5h2v14H6z"/></svg>',
      list: '<svg viewBox="0 0 24 24"><path d="M4 6h12v2H4zM4 11h12v2H4zM4 16h8v2H4zM18 13v-7h3v2h-1.5v8a2.5 2.5 0 1 1-1.5-2.3z"/></svg>',
      note: '<svg viewBox="0 0 24 24"><path d="M9 4v10.6A3.5 3.5 0 1 0 11 18V8h7V4z"/></svg>',
      vol: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a4.5 4.5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2"/></svg>' }[k];
  },
  paint() {
    if (!this.el) return;
    const t = this.track(), L = this.LISTS[this.list || this.want()], el = this.el;
    el.classList.toggle('off', !this.pref.on);
    el.classList.toggle('on', this.playing);
    $.$('.mu-t', el).textContent = !this.pref.on ? '음악 꺼짐' : t ? t.title : '월즈 플레이리스트';
    $.$('.mu-a', el).textContent = !this.pref.on ? '재생 버튼을 누르면 켜집니다' : t ? `${t.artist}${t.year ? ' · ' + t.year : ''}` : (this.unlocked ? '불러오는 중…' : '화면을 누르면 시작합니다');
    const pb = $.$('.mu-play', el); pb.innerHTML = this.ic(this.playing ? 'pause' : 'play'); pb.setAttribute('aria-label', this.playing ? '일시정지' : '재생');
    const img = $.$('.mu-art img', el), a = t && this.art[this.url(t)];
    img.style.visibility = a ? '' : 'hidden'; if (a && img.src !== a) img.src = a;
    $.$('.mu-list', el).textContent = L ? L.name : '';
    $.$('.mu-src', el).hidden = !!(t && t.src);
    $.$('.mu-tracks', el).innerHTML = L ? L.tracks.map((x, i) => `<li data-i="${i}" class="${t === x ? 'cur' : ''} ${this.bad.has(this.url(x)) ? 'bad' : ''}"><b>${$.UI.esc(x.title)}</b><small>${x.year || ''}</small></li>`).join('') : '';
  },

  // ---------- 재생 ----------
  // 첫 곡을 미리 불러 둔다 (첫 터치에서 기다림 없이 바로 나오게)
  cue() {
    if (!this.pref.on || this.list) return;
    const L = this.LISTS[this.want()]; this.list = this.want();
    this.order = L.tracks.map((_, i) => i);
    for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
    this.idx = 0; const t = this.track(); this.paint();
    if (t.src) { const a = this.mkAudio(); a.src = t.src; a.load(); this.cued = true; }
    else this.withSC(() => { this.cued = true; this.applyVol(); this.w.getCurrentSound(s => { if (s && s.artwork_url) { this.art[this.url(t)] = s.artwork_url.replace('-large', '-t300x300'); this.paint(); } }); });
  },
  // 승리 음악: 세트 승리는 앞 25초(끝에서 서서히 줄임), 매치 승리는 최대 90초. 그동안 원래 음악은 멈췄다가 끝나면 이어서
  victory(kind = 'set') { this.shot('victory', kind === 'match' ? 90 : 25); },
  // Bo5 마지막(5)세트: 밴픽 들어가기 전에 입장 음악을 잠깐 (밴픽이 시작되거나 중계로 넘어가면 줄어들며 끝난다)
  decider(S) {
    if (!S || S.series.bo !== 5 || S.game !== 5 || S.series._dec) return;
    S.series._dec = 1; this.shot('decider', 60);
  },
  shot(list, lim) {
    const L = this.LISTS[list].tracks; if (!L.length || !this.pref.on || this.pref.hide || this.held || !this.unlocked) return;
    const t = L[Math.floor(Math.random() * L.length)], was = this.playing;
    if (this.vAudio) { this.vAudio.pause(); clearInterval(this._vf); }
    if (was) this.pause();
    this._resume = false; this.shotKind = list;
    const a = this.vAudio = new Audio(t.src), vol = (this.pref.vol / 100) * .9;
    const t0 = t.start || 0;
    a.volume = vol; if (t0) { a.currentTime = t0; a.addEventListener('loadedmetadata', () => { if (a.currentTime < t0) a.currentTime = t0; }, { once: true }); } a.play().catch(() => {});
    const done = () => { clearInterval(this._vf); a.pause(); if (this.vAudio !== a) return; this.vAudio = null; this.endShot = null; if ((was || this._resume) && !this.held) this.play(); };
    this.endShot = () => { lim = Math.min(lim, a.currentTime - t0 + 3); };   // 3초에 걸쳐 줄이고 끝
    a.onended = done;
    this._vf = setInterval(() => { const left = lim - (a.currentTime - t0); if (left <= 3) a.volume = Math.max(0, vol * left / 3); if (left <= 0) done(); }, 200);
  },
  setHidden(h) {
    this.pref.hide = h; this.save(); if (this.el) this.el.style.display = h ? 'none' : '';
    if (h) this.setOn(false); else if (!this.pref.on) this.setOn(true);
  },
  setOn(on) {
    this.pref.on = on; this.save(); $.$('#mu-on', this.el).checked = on;
    if (on) { this.unlocked = true; this.start(); } else { this.pause(); this.dropSC(); }
    this.paint();
  },
  async start() {
    if (!this.pref.on) return;
    await this.files;
    const w = this.want();
    if (this.list !== w || !this.order.length) this.use(w); else this.play();
  },
  // 화면이 바뀌면: 밴픽 ↔ 메뉴 플레이리스트 전환, 중계 중에는 작게, 재생기 접기
  route(r) {
    this._userOpen = false; this.layout(r);
    this.duck = r === 'match-live' ? .35 : 1; this.applyVol();
    if (!this.pref.on || !this.unlocked) return;
    if (this.endShot && this.shotKind === 'decider' && r !== 'match-draft') this.endShot();
    if (this.endShot && this.shotKind === 'victory' && !/^match-(live|locker|draft)$/.test(r)) this.endShot();   // 승리 음악이 메인 화면까지 따라오지 않게
    const w = this.want(r); if (w !== this.list) this.fade(() => this.use(w));
  },
  async use(name) {
    await this.files;
    const L = this.LISTS[name]; this.list = name;
    this.order = L.tracks.map((_, i) => i);
    for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }   // 매번 다른 순서
    this.idx = 0; this.load(!this.held);   // 일시정지해 둔 상태면 목록만 바꾸고 멈춘 채로
  },
  step(d) {
    this.held = false;
    if (!this.pref.on) return this.setOn(true);
    if (!this.list) return this.start();
    const n = this.order.length; this.idx = (this.idx + d + n) % n; this.load(true);
  },
  load(play) {
    const t = this.track(); if (!t) return;
    if (play && this.vAudio) { this._resume = true; play = false; }   // 승리 · 입장 음악이 끝나면 이어서 튼다
    this.paint();
    if (t.src) {
      if (this.w && this.ready) this.w.pause();
      this.mkAudio();
      this.audio.src = t.src; if (t.start) { const a = this.audio; a.addEventListener('loadedmetadata', () => { if (this.track() === t) a.currentTime = t.start; }, { once: true }); }   // 곡을 빨리 넘기면 다음 곡에 시작 위치가 붙지 않게
      this.applyVol(); if (play) this.audio.play().catch(() => this.set(false));   // (예전에는 이 줄이 위 주석 안에 들어가 있어 다음 곡이 저절로 재생되지 않았다)
      return;
    }
    if (this.audio) this.audio.pause();
    this.withSC(() => {
      clearTimeout(this._to);
      if (play) this._to = setTimeout(() => { if (this.track() === t && !this.playing && !this.held) this.skip(t); }, 15000);   // 15초 안에 안 나오면(지워진 곡 등) 다음 곡
      this.w.load(this.url(t), { auto_play: !!play, show_artwork: true, visual: false, callback: () => {
        this.applyVol();
        if (play && this.track() === t && !this.held) this.w.play();   // auto_play만으로는 곡이 바뀐 뒤 바로 재생되지 않는 경우가 있어 직접 한 번 더 튼다
        this.w.getCurrentSound(s => { if (s && s.artwork_url) { this.art[this.url(t)] = s.artwork_url.replace('-large', '-t300x300'); this.paint(); } });
      } });
    });
  },
  mkAudio() { return this.audio ||= Object.assign(new Audio(), { preload: 'auto', onended: () => { if (!this.audio.src.startsWith('data:')) this.step(1); }, onerror: () => { if (this.audio.src.startsWith('data:')) return; this.skip(this.track()); }, onplay: () => { if (!this.audio.src.startsWith('data:')) this.set(true); }, onpause: () => { if (!this.audio.src.startsWith('data:') && this.fileNow()) this.set(false); } }); },   // 무음(잠금 풀기)은 재생으로 치지 않는다
  // 지금 곡이 파일 곡인지 (사운드클라우드 · 파일 재생기의 늦게 오는 멈춤 신호가 다른 쪽 재생 상태를 덮지 않게)
  fileNow() { const t = this.track(); return !t || !!t.src; },
  // 아이폰 사파리는 사용자가 누른 그 순간에 한 번 재생해 둔 오디오만 나중에 틀 수 있다: 첫 터치에서 무음으로 한 번 열어 둔다
  unlockAudio() {
    const a = this.mkAudio(); if (a.src) return;
    a.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
    const p = a.play(); if (p) p.then(() => { a.pause(); }).catch(() => {});
  },
  skip(t) {
    if (!t) return; this.bad.add(this.url(t));
    if (this.LISTS[this.list].tracks.every(x => this.bad.has(this.url(x)))) { this.set(false); $.$('.mu-a', this.el).textContent = '사운드클라우드에 연결할 수 없습니다'; return; }
    this.step(1);
  },
  play() { const t = this.track(); if (!t) return; if (t.src && this.audio) this.audio.play().catch(() => {}); else this.withSC(() => this.w.play()); },
  pause() { if (this.audio) this.audio.pause(); if (this.w && this.ready) this.w.pause(); this.set(false); },
  // 사용자가 직접 일시정지하면 화면을 옮겨도 다시 켜지 않는다 (베타 건의). 다시 재생 · 다음 곡을 누르면 풀린다
  toggle() { if (!this.pref.on) return this.setOn(true); this.unlocked = true; if (this.playing) { this.held = true; this.pause(); } else { this.held = false; if (!this.list) this.start(); else this.play(); } },
  set(p) { this.playing = p; if (p) { clearTimeout(this._to); if (this._unkick) { this._unkick(); this._unkick = null; } } this.paint(); },
  vol() { return Math.round(this.pref.vol * this.duck * (this.fadeK ?? 1)); },
  applyVol() { const v = this.vol(); if (this.audio) this.audio.volume = v / 100; if (this.w && this.ready) this.w.setVolume(v); },
  // 플레이리스트가 바뀔 때 0.6초 동안 소리를 줄였다가 넘긴다
  fade(then) {
    if (!this.playing) { then(); return; }
    let k = 1; clearInterval(this._fade);
    this._fade = setInterval(() => { k -= .1; this.fadeK = Math.max(0, k); this.applyVol(); if (k <= 0) { clearInterval(this._fade); this.fadeK = 1; then(); } }, 60);
  },
  // 음악을 끄면 숨은 사운드클라우드 재생기(웹페이지 하나만큼 메모리를 쓴다)를 내려놓는다. 다시 켜면 withSC가 새로 만든다 (2.0.4)
  dropSC() { const f = this.el && $.$('.mu-sc iframe', this.el); if (!f) return; f.remove(); this.w = null; this.ready = false; this._loading = false; this._q = []; },
  // 사운드클라우드 퍼가기 재생기: 처음 한 번만 만든다 (소리만 쓰므로 화면 밖에 둔다)
  withSC(fn) {
    if (this.ready) return fn();
    (this._q ||= []).push(fn);
    if (this._loading) return; this._loading = true;
    const make = () => {
      const f = document.createElement('iframe');
      f.allow = 'autoplay'; f.title = '사운드클라우드 재생기';
      f.src = 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(this.url(this.track() || this.LISTS.worlds.tracks[0])) + '&auto_play=false&visual=false';
      $.$('.mu-sc', this.el).appendChild(f);
      this.w = SC.Widget(f);
      const E = SC.Widget.Events;
      this.w.bind(E.READY, () => { this.ready = true; const q = this._q; this._q = []; q.forEach(g => g()); });
      this.w.bind(E.PLAY, () => { if (!this.fileNow()) this.set(true); else this.w.pause(); });
      this.w.bind(E.PAUSE, () => { if (!this.fileNow()) this.set(false); });
      this.w.bind(E.FINISH, () => { if (!this.fileNow()) this.step(1); });
      this.w.bind(E.ERROR, () => { if (!this.fileNow()) this.skip(this.track()); });
    };
    if (window.SC && SC.Widget) return make();
    const s = document.createElement('script'); s.src = 'https://w.soundcloud.com/player/api.js';
    s.onload = make; s.onerror = () => { this._loading = false; $.$('.mu-a', this.el).textContent = '사운드클라우드에 연결할 수 없습니다'; };
    document.head.appendChild(s);
  },
};
document.addEventListener('DOMContentLoaded', () => Music.init());
  return { Music };
}

// ---------- js/actlog.js ----------
export function install16() {
// 관리자 메뉴용 기록 보내기 (Supabase: supabase/migrations/20261211000000_admin_log.sql)
//   log_event: 접속 · 나감 · 경기 · 판타지 경기 · 온라인 대련 · 팩 · 강화 · 쿠폰 · 자원 획득 · 교환
//   log_hour : 시간대별 플레이 초 (js/playstats.js의 15초 틱을 시간마다 모은다)
//   log_coins: 판타지 코인 보유 · 지금까지 번 코인
//   설정 '익명 통계 보내기'(Play.share)가 꺼져 있으면 아무것도 보내지 않는다. 실패해도 게임에는 영향 없음
const Act = {
  HOUR: 'lm27.hour', EARN: 'lm27.earned', t0: Date.now(), active: 0,
  ok() { try { return typeof $.Play !== 'undefined' && $.Play.share() && typeof $.Cloud !== 'undefined' && $.Cloud.on(); } catch (e) { return false; } },
  rpc(fn, args, leaving) {
    if (!this.ok()) return;
    try { fetch(`${$.Cloud.URL}/rest/v1/rpc/${fn}`, { method: 'POST', keepalive: !!leaving, headers: { apikey: $.Cloud.KEY, 'Content-Type': 'application/json', ...$.Play.auth() }, body: JSON.stringify(args) }).catch(() => {}); } catch (e) {}
  },
  modeKo() { try { return typeof $.Fantasy !== 'undefined' && $.Fantasy.on() ? '판타지' : $.App.careerActive ? '커리어' : '메인'; } catch (e) { return ''; } },
  ev(kind, sub = '', n = 1, v = 0, content = '', leaving) {
    this.rpc('log_event', { p_dev: $.Play.dev(), p_kind: kind, p_sub: String(sub || '').slice(0, 40), p_n: Math.max(1, Math.round(n) || 1), p_v: Math.max(0, Math.round(v) || 0), p_mode: this.modeKo(), p_content: String(content || '').slice(0, 120) }, leaving);
  },
  // 자원(코인) 획득: 통계 + 로그, 번 코인 누적 → 보유 코인도 같이
  gain(src, amt, label) {
    amt = Math.round(+amt || 0); if (amt <= 0) return;
    try { const F = $.Fantasy.on() && $.Fantasy.F(); if (F && F.admin) return; } catch (e) {}   // 관리자 모드(무제한 코인)는 빼고
    let e = 0; try { e = (+localStorage.getItem(this.EARN) || 0) + amt; localStorage.setItem(this.EARN, String(e)); } catch (x) {}
    this.ev('gain', src, 1, amt, `자원 획득 · ${label || src} · 🪙 +${amt.toLocaleString()}`);
    this.coins();
  },
  coins() {
    try { if (!$.Fantasy.on()) return; const F = $.Fantasy.F(); if (!F || F.admin) return;
      this.rpc('log_coins', { p_dev: $.Play.dev(), p_coins: Math.max(0, Math.round(F.coins || 0)), p_earned: Math.max(0, +localStorage.getItem(this.EARN) || 0) }); } catch (e) {}
  },
  // 시간대별: Play.tick이 센 초를 지금 시(한국 시간)에 더하고, Play.send 때 오늘 몫을 보낸다
  hourAdd(n) {
    const t = new Date(Date.now() + 9 * 36e5), day = t.toISOString().slice(0, 10), h = t.getUTCHours();
    let s = {}; try { s = JSON.parse(localStorage.getItem(this.HOUR) || '{}') || {}; } catch (e) {}
    if (s.day !== day) s = { day, h: {} };
    s.h[h] = Math.min(3600, (s.h[h] || 0) + n);
    try { localStorage.setItem(this.HOUR, JSON.stringify(s)); } catch (e) {}
  },
  hourSend(leaving) {
    let s = {}; try { s = JSON.parse(localStorage.getItem(this.HOUR) || '{}') || {}; } catch (e) {}
    if (!s.day) return; const now = new Date(Date.now() + 9 * 36e5).getUTCHours();
    Object.entries(s.h || {}).forEach(([h, sec]) => { if (+h >= now - 1 || leaving) this.rpc('log_hour', { p_dev: $.Play.dev(), p_day: s.day, p_hour: +h, p_sec: sec }, leaving); });
  },
  wire() {
    // 접속 · 나감 (머문 시간 = 실제로 플레이한 초)
    setTimeout(() => this.ev('in', '', 1, 0, '접속'), 4000);   // 로그인 확인을 조금 기다린다
    let out = false;
    addEventListener('pagehide', () => { if (out) return; out = true; this.hourSend(true); this.ev('out', '', 1, this.active, `나감 · 머문 시간 ${$.Play.fmt(this.active)}`, true); });
    // 시간대: Play.tick이 실제로 센 때만
    if (typeof $.Play !== 'undefined') {
      const tk = $.Play.tick; $.Play.tick = function () { const a = this.get().total; const r = tk.apply(this, arguments); const d = this.get().total - a; if (d > 0) { Act.active += d; Act.hourAdd(d); } return r; };
      const sd = $.Play.send; $.Play.send = function (leaving) { const r = sd.apply(this, arguments); Act.hourSend(leaving); Act.coins(); return r; };
    }
    // 커리어 공식 경기: 내 팀 경기만 (직접 관전 = live.js, 그 밖 = 결과만 보기). 시간 = 직접 관전한 경기의 게임 시간(초), 결과만은 0. 판타지는 판타지 보상 때 따로
    if (typeof $.Season !== 'undefined') { const after = function (id, series, had) {   // 공식 경기 기록 뒤 (this: Season)
      try { const m = $.Schedule.all.find(x => x.id === id), my = $.App.state && $.App.state.teamId;
        if (!had && this.st()[id] && m && my && (m.t1 === my || m.t2 === my) && !this._stale && !$.Fantasy.on()) {
          const gs = (series.games || []).filter(x => x.result), sec = Act._direct ? gs.reduce((a, x) => a + (+x.result.t || 0), 0) : 0, won = this.winner(m) === my;
          const kind = m.league === 'INTL' ? 'intl' : Act._direct ? 'official' : 'auto';
          Act.ev('match', kind, 1, sec, `${kind === 'intl' ? '국제대회' : '공식 경기'}${Act._direct ? ' · 직접 관전' : ' · 결과만'} · ${won ? '승리' : '패배'}`);
        } } catch (e) {}
    };
      if (flatSeries()) seriesAfter.act = after;   // 시즌 모듈의 recordSeries 끝에서 (season.ts)
      else { const rs = $.Season.recordSeries; $.Season.recordSeries = function (id, series) { const had = this.st()[id], r = rs.apply(this, arguments); after.call(this, id, series, had); return r; }; } }
    // 스크림 (커리어 · 판타지)
    if (typeof $.Scrim !== 'undefined') { const sf = $.Scrim.finish; $.Scrim.finish = function (id, series) {
      const s0 = this.find && this.find(id), had = s0 && s0.result, r = sf.apply(this, arguments);
      try { if (s0 && !had && s0.result) { const gs = (series.games || []).filter(x => x.result), sec = gs.reduce((a, x) => a + (+x.result.t || 0), 0);
        if (!$.Fantasy.on()) Act.ev('match', 'scrim', 1, sec, `스크림 · ${gs.length}세트`);
        else { const w = gs.filter(x => x.result.win === $.App.state.teamId).length; Act.ev('fz_match', 'scrim', gs.length, sec, `판타지 스크림 · ${gs.length}세트 · ${w}승 ${gs.length - w}패`); } } } catch (e) {}   // 판타지 스크림은 경기 판 수(승 · 패)에 넣지 않는다
      return r; }; }
    // 팩 개봉 (판타지): 연출(Packs.play)을 시작할 때 한 번
    if (typeof $.Packs !== 'undefined') { const pl = $.Packs.play; $.Packs.play = function (pk, cards) {
      try { if ($.Fantasy.on() && pk && !pk.mat) { const n = pk.bulkOf || 1, best = Math.max(0, ...(cards || []).map(c => +c.ovr || 0));
        Act.ev('pack', pk.id, n, 0, `팩 개봉 · ${pk.name || pk.id}${n > 1 ? ` ×${n}` : ''}${best ? ` · 최고 OVR ${best}` : ''}`); } } catch (e) {}
      return pl.apply(this, arguments); }; }
    // 온라인 대련: 무대(ol-live)가 열리면 시작, 닫히면 끝 (승리 · 패배 · 기권/끊김)
    let ol = null;
    const opp = () => { try { const R = $.Online.room, o = $.Online.slot === 1 ? 2 : 1, s = R && R.seats && R.seats[o]; return (s && s.name) || '상대'; } catch (e) { return '상대'; } };
    new MutationObserver(() => {
      const on = document.body.classList.contains('ol-live');
      if (on && !ol) { ol = { t: Date.now(), vs: opp() }; this.ev('online_start', '', 1, 0, `온라인 경기 시작 · vs ${ol.vs}`); }
      else if (!on && ol) { let res = 'quit', sc = ''; try { const f = $.Online.M && $.Online.over && $.Online.over(), s = $.Online.score && $.Online.score(); if (f) res = f === $.Online.slot ? 'win' : 'loss'; if (s) sc = ` ${s[$.Online.slot] || 0}:${s[$.Online.slot === 1 ? 2 : 1] || 0}`; } catch (e) {}
        this.ev('online', res, 1, (Date.now() - ol.t) / 1000, `온라인 경기 끝 · vs ${ol.vs} · ${res === 'win' ? '승리' : res === 'loss' ? '패배' : '기권 · 끊김'}${sc}`); ol = null; }
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  },
};
Act.wire();
  return { Act };
}
