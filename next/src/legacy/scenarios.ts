// 레거시 모드의 시작 연도 (고르는 화면 순서 그대로). 새 연도를 만들면 open을 켜고 추천 팀을 채운다
//   추천은 표시일 뿐이고, 정해진 목표는 없다 (사용자 결정 2026-12-22)
export interface Scenario {
  year: number;
  /** 고를 수 있는 연도. 꺼져 있으면 연도를 가린 COMING SOON 카드 */
  open: boolean;
  /** 고르는 화면의 배경: 그해 인상적인 팀 (assets/ceremony). 아직 안 연 연도는 알아볼 수 없게 흐려서 쓴다 */
  photo: string;
  /** 추천 팀 id · 고르는 화면에 쓰는 이름과 소개 */
  team?: string; teamName?: string; why?: string;
}
export const SCENARIOS: Scenario[] = [
  { year: 2022, open: true, photo: '2022-drx', team: 'kiwoom-drx', teamName: 'DRX', why: '실제 2022년에 LCK 4번 시드로 월즈에 나가 플레이-인부터 우승까지 올라갔습니다.' },
  { year: 2020, open: false, photo: '2020-dwg' },
  { year: 2017, open: false, photo: '2017-ssg' },
  { year: 2015, open: false, photo: '2016-skt' },   // 2015년 사진이 아직 없다 (열 때 바꾼다)
];
