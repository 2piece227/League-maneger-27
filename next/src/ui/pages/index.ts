// 게임 화면 (3.0.0 10단계): 관리 기록 · 밴픽 · 전술 · 중계 · 라커룸 · 훈련 · 시상 포스터 · 계약 · 행사 · 메타 · 투표
//   1차 옮김 (tools/port/screens.py가 만듦): 옛 파일 본문을 그대로 installN() 안에 (전역은 $.이름). 옛 파일 자리에서 불러 계산 시점 · 순서가 같다
export { ENV, link } from './env';

// 옛 파일 자리마다 부르는 연결 (tools/golden/career-next.js). 번호 = 부르는 순서
export { install as install1 } from './admin-log';
export { install as install2 } from './draft';
export { install as install3 } from './tactics';
export { install as install4 } from './live';
export { install as install5 } from './locker';
export { install as install6 } from './training';
export { install as install7 } from './award-poster';
export { install as install8 } from './contracts';
export { install as install9 } from './event';
export { install as install10 } from './meta';
export { install as install11 } from './vote';
