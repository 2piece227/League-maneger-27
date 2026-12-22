// 옛 화면(HTML 글자를 넣는 방식) 안에 React 화면을 끼우는 다리.
//   mountReact(상자, <화면 />) — 상자 끝에 끼운다. 부르고 나면 바로 화면에 그려져 있다 (옛 bind()와 같은 순서)
//   showReact(상자, <화면 />) — 상자를 비우고 화면 전체를 React로 채운다
//   openModal(game, { title, body }) — 게임 팝업(UI.modal)의 제목 · 내용을 React로 채운다
//   openOverlay(game, 'pp-back', close => <창 />) — 화면을 덮는 창 (선수 프로필 · 협상 테이블)
//   옛 화면은 상자를 innerHTML = '…'로 갈아 끼우므로, 화면에서 떨어져 나간 React는 다음에 끼울 때 정리한다
import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { GameContext, type Game, type Globals } from './game';

const live = new Map<HTMLElement, Root>();

export function mountReact(box: Element, game: Globals, view: ReactNode): void {
  for (const [host, root] of live) if (!host.isConnected || host.parentElement === box) { root.unmount(); host.remove(); live.delete(host); }
  const host = document.createElement('div');
  host.dataset.react = ''; host.style.display = 'contents';   // 배치(CSS)에는 없는 것처럼
  box.append(host);
  // 처음 그리다 난 오류는 부른 쪽(화면 전환)으로 던져 옛 화면처럼 오류 카드가 뜨게 하고, 그 뒤에 난 오류는 이 자리에 알린다
  let failed: { error: unknown } | null = null, first = true;
  const root = createRoot(host, { onUncaughtError: error => {
    if (first) { failed = { error }; return; }
    console.error('[react]', error);
    if (host.isConnected) host.innerHTML = '<div class="cr-page"><div class="card fx-empty"><b>이 화면을 그리는 중 문제가 생겼습니다</b><span>다른 화면에 갔다 오면 다시 열립니다.</span></div></div>';
  } });
  live.set(host, root);
  flushSync(() => root.render(<GameContext value={game}>{view}</GameContext>));
  first = false;
  if (failed) { live.delete(host); host.remove(); throw (failed as { error: unknown }).error; }
}

export function showReact(box: Element, game: Globals, view: ReactNode): void {
  box.replaceChildren();
  mountReact(box, game, view);
}

/** 돌려주는 함수를 부르면 팝업이 닫힌다 */
export function openModal(game: Globals, { title, body, actions, className, onBackdrop }: { title: ReactNode; body: ReactNode; actions?: Game[]; className?: string; onBackdrop?: () => void }): () => void {
  const back: HTMLElement = game.UI.modal({ title: '', body: '', ...(actions && { actions }) });
  if (className) back.querySelector('.modal')!.classList.add(className);
  if (onBackdrop) back.addEventListener('click', e => { if (e.target === back) onBackdrop(); });
  mountReact(back.querySelector('.modal-head')!, game, title);
  mountReact(back.querySelector('.modal-body')!, game, body);
  return () => back.remove();
}

/** 화면을 덮는 창. 같은 class의 창이 떠 있으면 먼저 치운다. Esc로 닫힌다 (outside: 바탕을 눌러도). 돌려주는 함수를 부르면 닫힌다. onClose는 닫힌 뒤에 부른다 */
export function openOverlay(game: Globals, className: string, view: (close: () => void) => ReactNode, { outside, onClose }: { outside?: boolean; onClose?: () => void } = {}): () => void {
  document.querySelectorAll('.' + className).forEach(x => x.remove());
  const back = document.createElement('div'); back.className = className;
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e: KeyboardEvent) => { if (!back.isConnected) document.removeEventListener('keydown', onKey); else if (e.key === 'Escape') close(); };
  document.body.append(back);
  try { mountReact(back, game, view(close)); } catch (e) { back.remove(); throw e; }
  document.addEventListener('keydown', onKey);
  if (outside) back.addEventListener('click', e => { if (e.target === back) close(); });
  requestAnimationFrame(() => back.classList.add('on'));
  return close;
}

/** 화면 전체를 다시 그린다. 이미 이 상자에 떠 있으면 바뀐 곳만 고친다 (밴픽처럼 자주 다시 그리는 화면) */
export function drawReact(box: Element, game: Globals, view: ReactNode): void {
  const root = box.childNodes.length === 1 && live.get(box.firstChild as HTMLElement);
  if (root) flushSync(() => root.render(<GameContext value={game}>{view}</GameContext>)); else showReact(box, game, view);
}

/** 아직 HTML 글자로 만드는 화면에 끼울 조각: 그려진 모양을 글자로 돌려준다 (누름 처리는 바깥에서) */
export function htmlOf(game: Globals, view: ReactNode): string {
  const box = document.createElement('div'), root = createRoot(box);
  flushSync(() => root.render(<GameContext value={game}>{view}</GameContext>));
  const html = box.innerHTML; root.unmount(); return html;
}

/** 화면 전체를 덮는 무대(카드 프로필 · 팩 열기 · 강화 …). 상자 자체가 React의 뿌리라 사이에 낀 상자가 없다 */
export interface Stage { el: HTMLElement; draw: (view: ReactNode) => void; close: () => void }
export function openStage(game: Globals, className: string, view?: ReactNode): Stage {
  const el = document.createElement('div'), root = createRoot(el); el.className = className;
  const draw = (v: ReactNode) => flushSync(() => root.render(<GameContext value={game}>{v}</GameContext>));
  if (view) draw(view);
  document.body.appendChild(el);
  // 누른 자리에서 닫아도 같은 클릭을 보는 전역 처리(카드 → 프로필)가 무대 안이었는지 알 수 있게, 정리는 한 박자 뒤에
  return { el, draw, close: () => { el.remove(); setTimeout(() => root.unmount()); } };
}
