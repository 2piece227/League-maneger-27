// 개발 빌드 첫 화면: 아직 게임은 없다. 옮긴 모듈이 옛 코드와 같은 값을 내는지 바로 볼 수 있게만
import { seeded, hash01 } from './core/rng';

const r = seeded('gm0:1:sim');
const el = document.getElementById('app');
if (el) el.innerHTML = `<h1>LM27 3.0.0 개발 빌드</h1>
<p>구조 개편 중입니다 (동작은 그대로, 구조는 새로 짓기).</p>
<pre>seeded('gm0:1:sim') 첫 값: ${[r(), r(), r()].map(v => v.toFixed(6)).join(', ')}
hash01('faker', 'mt'): ${hash01('faker', 'mt')}</pre>`;
