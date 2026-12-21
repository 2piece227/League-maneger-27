// 옛 화면(HTML 글자를 넣는 방식) 안에 React 화면을 끼우는 다리.
//   mountReact(상자, <화면 />) — 부르고 나면 바로 화면에 그려져 있다 (옛 bind()와 같은 순서)
//   옛 화면은 상자를 innerHTML = '…'로 갈아 끼우므로, 화면에서 떨어져 나간 React는 다음에 끼울 때 정리한다
import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';

const live = new Map<HTMLElement, Root>();

export function mountReact(box: Element, view: ReactNode): void {
  for (const [host, root] of live) if (!host.isConnected || host.parentElement === box) { root.unmount(); host.remove(); live.delete(host); }
  const host = document.createElement('div');
  host.dataset.react = ''; host.style.display = 'contents';   // 배치(CSS)에는 없는 것처럼
  box.append(host);
  const root = createRoot(host); live.set(host, root);
  flushSync(() => root.render(view));
}
