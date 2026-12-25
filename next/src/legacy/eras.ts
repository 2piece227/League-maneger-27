// 연도별 규칙 (레거시). until: 이 해까지. 표에 없는 해(2026~)는 지금 게임 규칙
//   유충 · 전령: 공허 유충은 14.1 패치에서 추가. 그 전 전령은 8:00 등장 · 13:45 전에 잡으면 6분 뒤 한 번 더 · 19:45 사라짐
//   샐러리캡: LEC 지출 규정(SFR)은 2024 시즌부터, LCK 균형 지출 제도는 2024년 스토브리그부터(= 2025 시즌)
//   포탑 방패: objectives가 있는 해는 옛 규칙(14분에 떨어짐). 26.1 패치부터 지금 규칙이라 2024 · 2025 시즌을 열 때는 objectives를 적어야 한다
//   피어리스는 2025년부터. 시작 아이템은 2024 시즌부터 지금과 같다
import type { EraRules } from '../rules/types';

const past = { ranking: false, realMeta: true };
export const ERAS: { until: number; rules: EraRules }[] = [
  { until: 2023, rules: { ...past, fearless: false, startItems: 's12', salaryCap: [], objectives: { grubs: false, herald: [480, 1185], heraldAgain: [825, 360] } } },
  { until: 2024, rules: { ...past, fearless: false, startItems: 'now', salaryCap: ['LEC'], objectives: null } },
  { until: 2025, rules: { ...past, fearless: true, startItems: 'now', salaryCap: ['LCK', 'LEC'], objectives: null } },
];
