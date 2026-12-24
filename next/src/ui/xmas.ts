// 크리스마스 꾸미기 (2026-12-24 ~ 28, 한국 날짜): 타이틀 · 홈의 눈, 타이틀 장식, 선수 프로필 산타 모자
//   켜진 날에만 <html class="xmas">가 붙고 모양은 전부 css/xmas.css. 기간이 지나면 저절로 꺼진다
const FROM = '2026-12-24', UNTIL = '2026-12-28', REVEAL = '2026-12-25';   // UNTIL은 크리스마스 특가 패키지(packs.ts xmas26)와 같은 날. REVEAL: 크리스마스 이벤트 공개일
// 한국 날짜. Date.now를 부르지 않는다: 정답지 검사(tools/golden)는 Date.now를 부른 횟수로 시각이 흐른다
const today = () => new Date(performance.timeOrigin + performance.now() + 9 * 36e5).toISOString().slice(0, 10);
export const xmasOn = () => { const t = today(); return t >= FROM && t <= UNTIL; };
/** 이벤트 화면 맨 위 예고 (공개일까지만) */
export const xmasTeaser = () => { const t = today(); return t < FROM || t > REVEAL ? '' : `크리스마스 이벤트 ${t < REVEAL ? '내일' : '오늘'} 공개`; };
export function xmasMark() { document.documentElement.classList.toggle('xmas', xmasOn()); }

/** 눈송이 층을 el 안에 한 번 넣는다. 움직임은 CSS(transform)뿐이라 계산이 없다. Math.random은 쓰지 않는다 (게임 난수 순서가 밀린다) */
export function snow(el: Element | null, n = 48) {
  if (!el || !xmasOn() || el.querySelector(':scope > .xm-snow')) return;
  let k = 27; const r = (a: number, b: number) => { k = k * 16807 % 2147483647; return +(a + k / 2147483647 * (b - a)).toFixed(2); }, box = document.createElement('div');
  box.className = 'xm-snow'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: n }, () => { const s = r(2, 6.5), t = r(9, 20) - s; return `<i style="left:${r(-4, 100)}%;width:${s}px;height:${s}px;opacity:${r(.35, .95)};--x:${r(-50, 90)}px;animation-duration:${t.toFixed(2)}s;animation-delay:-${r(0, 20)}s"></i>`; }).join('');
  el.appendChild(box);
}
