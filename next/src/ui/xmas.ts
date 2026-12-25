// 크리스마스 꾸미기 (2026-12-24 ~ 28, 한국 날짜): 타이틀 · 홈의 눈, 타이틀 장식, 선수 프로필 산타 모자
//   켜진 날에만 <html class="xmas">가 붙고 모양은 전부 css/xmas.css. 기간이 지나면 저절로 꺼진다
const FROM = '2026-12-24', UNTIL = '2026-12-28', REVEAL = '2026-12-25';   // UNTIL은 크리스마스 특가 패키지(packs.ts xmas26)와 같은 날. REVEAL: 크리스마스 이벤트 공개일
const OPEN = Date.parse('2026-12-25T18:00:00+09:00'), CLOSE = Date.parse('2026-12-29T00:00:00+09:00');   // 서버(fz_xmas_open)와 같은 시각
// 한국 날짜. Date.now를 부르지 않는다: 정답지 검사(tools/golden)는 Date.now를 부른 횟수로 시각이 흐른다
const now = () => performance.timeOrigin + performance.now(), today = () => new Date(now() + 9 * 36e5).toISOString().slice(0, 10);
export const xmasOn = () => { const t = today(); return t >= FROM && t <= UNTIL; };
/** 이벤트 화면 맨 위 예고 (공개일까지만) */
export const xmasTeaser = () => { const t = today(); return t < FROM || t > REVEAL ? '' : now() >= OPEN ? '' : `크리스마스 이벤트 ${t < REVEAL ? '내일' : '오늘'} 저녁 6시 공개`; };
/** 크리스마스 이벤트가 열렸나 (12.25 저녁 6시 ~ 12.28). 베타 · 내 컴퓨터는 미리 볼 수 있게 시작 시각 전에도 연다 */
const beta = () => (/github\.io$/.test(location.hostname) && !(window as { LM_COPY?: boolean }).LM_COPY) || /^(localhost|127\.)/.test(location.hostname);   // CloudSave.ns()의 'dev'와 같은 기준
export const xmasEvent = () => { const t = now(); return (t >= OPEN || beta()) && t < CLOSE; };
/** 산타에게 진 뒤 다시 도전하기까지: 8배속으로 한 판을 다 보는 평균 시간 (36판을 재서 53~103초, 평균 72초) */
const WAIT = 75e3;
export const xmasNow = now, xmasWait = (at?: number) => { const d = at ? now() - at : WAIT; return d < 0 ? WAIT : Math.max(0, WAIT - d); };
export const xmasLeft = () => Math.max(0, CLOSE - now());
/** 산타와 승부하기 경기인가 (경기 화면은 스크림 자리를 쓴다) */
export const isSanta = (scrim: unknown): scrim is string => typeof scrim === 'string' && scrim.startsWith('xmas:');
export function xmasMark() { document.documentElement.classList.toggle('xmas', xmasOn()); }

/** 눈송이 층을 el 안에 한 번 넣는다. 움직임은 CSS(transform)뿐이라 계산이 없다. Math.random은 쓰지 않는다 (게임 난수 순서가 밀린다) */
export function snow(el: Element | null, n = 48) {
  if (!el || !xmasOn() || el.querySelector(':scope > .xm-snow')) return;
  let k = 27; const r = (a: number, b: number) => { k = k * 16807 % 2147483647; return +(a + k / 2147483647 * (b - a)).toFixed(2); }, box = document.createElement('div');
  box.className = 'xm-snow'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: n }, () => { const s = r(2, 6.5), t = r(9, 20) - s; return `<i style="left:${r(-4, 100)}%;width:${s}px;height:${s}px;opacity:${r(.35, .95)};--x:${r(-50, 90)}px;animation-duration:${t.toFixed(2)}s;animation-delay:-${r(0, 20)}s"></i>`; }).join('');
  el.appendChild(box);
}
