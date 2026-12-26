// 카드팩: 상점 · 카드 자료 · 팩 열기 (옛 js/packs.js)
import type { Dict } from '../../engine/types';
import type { Player } from '../../types/game';
import { openCardProfile, openOdds, openPackStage, openStaffProfile, showShop } from '../../ui/react';
import { $ } from './env';
import { FzAI } from './ai';
import { Fantasy } from './club';
import { FzDraw } from './draw';
import { FzEvent } from './events';
import { PackFX } from './pack-fx';
import { Wallet } from './wallet';

export const Packs: Dict = {
  // 카드 종류: 라이브(지금 선수) · 시즌 카드("15 Faker" · "20 Faker" · "22 Faker", data/past — 준비 중) · ICON(연도와 상관없이 각 리그를 빛낸 레전드)
  ICON_DESC: '각 리그를 빛낸 레전드들',
  // ICON (LCK 우선, OVR은 임시 — 직접 정할 값)
  ICONS: [
    { id: 'icon-faker', name: 'Faker', role: 'MID', nation: 'South Korea', league: 'LCK', ovr: 103 },
    { id: 'icon-bengi', name: 'Bengi', role: 'JGL', nation: 'South Korea', league: 'LCK', ovr: 100 },
    { id: 'icon-wolf', name: 'Wolf', role: 'SUP', nation: 'South Korea', league: 'LCK', ovr: 100 },
    { id: 'icon-bang', name: 'Bang', role: 'BOT', nation: 'South Korea', league: 'LCK', ovr: 101 },
    { id: 'icon-pray', name: 'PraY', role: 'BOT', nation: 'South Korea', league: 'LCK', ovr: 100 },
    { id: 'icon-smeb', name: 'Smeb', role: 'TOP', nation: 'South Korea', league: 'LCK', ovr: 101 },
    { id: 'icon-pawn', name: 'PawN', role: 'MID', nation: 'South Korea', league: 'LCK', ovr: 100 },
    { id: 'icon-cuvee', name: 'CuVee', role: 'TOP', nation: 'South Korea', league: 'LCK', ovr: 100 },
  ],
  // RS27 (라이징 스타 27): 2027 시즌 유망 신인 시즌 카드 · OVR 고정 · [선수 id, OVR, 2027 소속팀(스토브 기준 · 2군 팀이면 1군 팀 로고), 전용 사진(assets/img/rs27)]
  //   현역 팩(스타터 · ELITE 선택)에는 안 나오고, 나머지 팩에는 모두 섞인다. 이벤트 › RS27 미션 · 상점 · 확률업 팩 (js/fantasy.js FzEvent)
  RS27: [
    ['haetae', 94, 'kiwoom-drx', 1], ['sharvel', 94, 'gen-g', 1], ['calix-syun-hyun-bin', 94, 'nongshim-redforce', 1], ['jiaqi', 94, 'invictus-gaming', 1], ['cloud-moon-hyeon-ho', 94, 'gen-g', 1],
    ['painter', 89, 't1-esports-academy'], ['eclipse-kim-min-jun', 89, 't1-esports-academy', 1], ['carim', 88, 'dn-soopers-challengers'], ['panther-park-ji-ho', 88, 'hanwha-life-esports-challengers'],
    ['hwichan', 87, 'kt-rolster-challengers'], ['flip-kim-sang-wook', 87, 'dn-soopers-challengers'], ['bluffing', 86, 'dn-soopers'], ['oddeye', 86, 'hanjin-brion-challengers'], ['janus-eom-ye-jun', 86, 'nongshim-esports-academy'],
    ['mihawk', 85, 'nongshim-esports-academy'], ['valiant-han-kang-hyun', 85, 'hanwha-life-esports-challengers'], ['fenrir-park-kang-jun', 85, 'kt-rolster'],
    ['garden-seol-jeong-won', 84, 'hanjin-brion-challengers'], ['jackal-lee-su-min', 84, 'hanwha-life-esports-challengers'], ['cracker-lee-jeong-wook', 83, 'kt-rolster-challengers'], ['lucy-hyun-soo-hoon', 82, 'nongshim-esports-academy'],
    ['lazyfeel', 82, 'kiwoom-drx'], ['solid-nam-hyeon-seo', 81, 'dplus-kia-challengers'], ['grizzly', 80, 'bnk-fearx-youth'],
  ],
  // RS 카드 능력치: 실제 선수 능력치를 같은 비율로 키워 카드 OVR에 맞춘다 (상한 없음 — 판타지)
  rsAttrs(x: any) {
    const h = this.who(x.pid), A = h && h.p.attributes; if (!A) return $.Attributes.generate(x.role, $.Attributes.caFor(x.ovr, x.role), 20, $.Sim.rng('rs:' + x.id));
    const a = JSON.parse(JSON.stringify(A)), G4 = ['physical', 'macro', 'mental', 'role'];
    for (let i = 0; i < 6; i++) { const b = $.Attributes.ovrFree(a, x.role) || 1; if (Math.abs(b - x.ovr) < .5) break; const k = x.ovr / b; G4.forEach((g) => Object.keys(a[g] || {}).forEach((q) => { a[g][q] *= k; })); }
    G4.forEach((g) => Object.keys(a[g] || {}).forEach((q) => { a[g][q] = Math.round(a[g][q] * 10) / 10; }));
    return a;
  },
  // 팩 = 후보 조건(라인 · 리그 · 최소 OVR) + 확률 곡선. FC 모바일처럼 조건에 맞는 선수는 전부 목록에 있지만,
  // 뽑힐 무게 = 1 / (1 + e^((OVR − mid) / k)) 라서 mid보다 높을수록 급격히 희귀해진다 (최상위는 사실상 안 나온다)
  //   ICON 팩이 아니면 ICON 무게 ×0.1 · 픽업 선수 ×3 (픽업 팩은 ×pickup)
  //   sure: 앞 칸부터 최소 OVR 확정 (예: [80] = 1장은 80+) · bulk: 10개 묶음 (9개 값 · 문자열이면 그 팩 1개 덤) · limit: 하루 한도 (한국 0시 초기화) · pity: 천장 집계 대상
  RK: { TOP: '탑', JGL: '정글', MID: '미드', BOT: '원딜', SUP: '서포터' },
  LGS: ['LCK', 'LPL', 'LEC', 'LCS'],
  LIST: [
    ...['TOP', 'JGL', 'MID', 'BOT', 'SUP'].map((r) => ({ id: 'start-' + r, g: 'start', role: r, name: '스타터 팩', n: 1, price: 0, live: 1, mid: 77, k: 2.5 })),
    { id: 'rookie', g: 'shop', name: '루키 팩', n: 3, price: 2000, mid: 72, k: 3, noIcon: 1, bulk: 'pro', skin: 'k-rookie', desc: '모든 선수' },
    // 상시 팩: 최저 OVR로 나눈다. OVR이 높을수록 급격히 드물다 (99는 스타 팩 약 1,600개에 한 장) · ICON은 안 나온다
    { id: 'pro', g: 'shop', name: '프로 팩', n: 5, price: 10000, min: 75, mid: 75, k: 3, noIcon: 1, bulk: 'star', skin: 'k-pro', desc: 'OVR 75+' },
    { id: 'star', g: 'shop', name: '스타 팩', n: 3, price: 30000, min: 80, mid: 80, k: 2.5, noIcon: 1, bulk: 1, pity: 1, eMul: 2, skin: 'k-plus', desc: 'OVR 80+' },
    { id: 'super', g: 'shop', name: '슈퍼스타 팩', n: 1, price: 40000, min: 85, mid: 85, k: 2.5, noIcon: 1, bulk: 1, pity: 1, skin: 'k-hl', desc: 'OVR 85+' },
    { id: 'elite', g: 'shop', name: '엘리트 팩', n: 1, price: 250000, min: 90, mid: 90, k: 2, noIcon: 1, limit: 1, pity: 1, skin: 'k-elite', desc: 'OVR 90+' },
    { id: 'role', g: 'shop', choose: 'role', name: '라인 팩', n: 3, price: 30000, min: 80, mid: 80, k: 2.5, noIcon: 1, bulk: 1, pity: 1, eMul: 2, skin: 'k-role', desc: 'OVR 80+' },
    { id: 'league', g: 'shop', choose: 'league', name: '리그 팩', n: 3, price: 30000, min: 80, mid: 80, k: 2.5, noIcon: 1, bulk: 1, pity: 1, eMul: 2, desc: 'OVR 80+' },
    // 3.0.0부터 상점에서 팔지 않는 팩: 보상 · 이미 받은 팩으로만 연다
    { id: 'plus', g: 'special', name: '프로 플러스 팩', n: 5, price: 0, mid: 82, k: 3, sure: [80], pity: 1, eMul: 2, skin: 'k-plus', desc: '80+ 1장 확정' },
    { id: 'highlight', g: 'special', name: '하이라이트 팩', n: 3, price: 0, mid: 84, k: 3, sure: [85], pity: 1, eMul: 2, skin: 'k-hl', desc: '85+ 1장 확정' },
    { id: 'scout', g: 'special', choose: 'role', scout: 1, name: '스카우트 팩', n: 3, price: 0, min: 80, mid: 86, k: 3, pity: 1, eMul: 2, skin: 'k-scout', desc: '3장 중 1장 선택' },
    { id: 'mega', g: 'special', name: '메가 팩', n: 12, price: 0, mid: 82, k: 3, sure: [80, 80, 80], pity: 1, eMul: 2, skin: 'k-mega', desc: '80+ 3장 확정' },
    { id: 'pickup', g: 'pickup', name: '픽업 팩', n: 3, price: 60000, mid: 84, k: 3, sure: [85], limit: 3, limitWk: 10, pity: 1, eMul: 2, pickup: 25, skin: 'k-pick', noIcon: 1, desc: '85+ 1장 · 픽업 확률 업' },
    // 기간 팩 (from ~ until: 한국 실제 날짜 · total: 계정당 구매 횟수). 서버 값: supabase/migrations/20270103000000_fz_shop.sql (node tools/fz-shop-sql.js로 만든다)
    { id: 'xmas26', g: 'time', from: '2026-12-24', until: '2026-12-28', bundle: ['ap26-mix', 'rs27', 'top1000'], prot: 3, name: '크리스마스 특가 패키지', n: 3, price: 30000, total: 1, skin: 'k-xmas', desc: 'AP26 · RS27 · TOP 1000 각 1장 + 강화 보호권 3장' },
    { id: 'lc22', g: 'time', from: '2026-12-24', until: '2027-01-20', lcOnly: 1, name: 'LC22 팩', n: 3, price: 30000, min: 80, mid: 80, k: 2.5, bulk: 1, pity: 1, eMul: 2, skin: 'k-lc', desc: '2022 시즌 카드 · OVR 80+' },
    { id: 'lc-scout', g: 'time', from: '2026-12-24', until: '2027-01-20', lcOnly: 1, choose: 'role', scout: 1, name: 'LC22 스카우트 팩', n: 3, price: 50000, min: 80, mid: 86, k: 3, total: 3, pity: 1, eMul: 2, skin: 'k-lc', desc: 'LC22 80+ · 3장 중 1장 선택' },
    { id: 'lc-worlds', g: 'time', from: '2026-12-24', until: '2027-01-20', lcOnly: 1, name: '2022 월즈 우승 팩', n: 1, price: 60000, total: 3, logo: 'worlds', skin: 'k-lcw', desc: '2022 월즈 우승팀 DRX 6명 중 1장',
      wt: { 'lc22-deft': 10, 'lc22-beryl': 10, 'lc22-zeka': 20, 'lc22-kingen': 20, 'lc22-pyosik': 20, 'lc22-juhan': 20 } },
    // 패키지 안에 든 팩 (따로 팔지 않는다)
    { id: 'ap26-mix', g: 'special', apOnly: 1, name: 'AP26 팩', n: 1, price: 0, apW: { 1: 5, 2: 10, 3: 20, 4: 65 }, skin: 'k-ap', desc: 'AP26 25장 중 1장' },
    { id: 'top1000', g: 'special', top: 1000, name: 'TOP 1000 팩', n: 1, price: 0, skin: 'k-hl', desc: '모든 카드 OVR 상위 1000장 · 같은 확률' },
    // 코칭스태프 카드: 실제 코치 능력치(밴픽 · 관리 · 전술 · 육성 1~20)와 특성을 그대로 가져온다 · OVR = 30 + 평균 × 3.4 (+헤드 2 · 특성당 1)
    { id: 'staff-start', g: 'staff', staff: 1, name: '스태프 스타터', n: 3, price: 0, mid: 70, k: 3, skin: 'k-staff', desc: '판타지 시작 시 1개 무료 · 코치 3명' },
    { id: 'staff', g: 'staff', staff: 1, name: '스태프 팩', n: 1, price: 8000, mid: 76, k: 3, bulk: 1, skin: 'k-staff' },
    { id: 'staff-field', g: 'staff', staff: 1, choose: 'field', name: '분야 스태프 팩', n: 1, price: 15000, mid: 80, k: 3, bulk: 1, skin: 'k-staff2', desc: '고른 분야 능력치가 높을수록 확률 업' },
    { id: 'staff-prem', g: 'staff', staff: 1, name: '스태프 프리미엄 팩', n: 3, price: 40000, mid: 82, k: 3, sure: [80], limit: 5, skin: 'k-staff3', desc: '80+ 1장 확정' },
    { id: 'icon-sure', g: 'special', iconOnly: 1, name: 'ICON 확정 팩', n: 1, price: 0, mid: 101, k: 3, skin: 'k-icon', desc: '리그 최종 우승 보상' },
    // 대회 우승 보상 (판타지): 월즈 = 모든 카드 OVR 상위 50장 · MSI = 상위 100장 (둘 다 같은 확률) · 퍼스트 스탠드 / EWC = 현역 90+ 3장 중 1장
    { id: 'worlds', g: 'special', top: 50, logo: 'worlds', name: '월즈 우승 팩', n: 1, price: 0, mid: 101, k: 3, skin: 'k-worlds', desc: '모든 카드 OVR 상위 50장 · 같은 확률' },
    { id: 'msi', g: 'special', top: 100, logo: 'msi', name: 'MSI 우승 팩', n: 1, price: 0, mid: 101, k: 3, skin: 'k-msi', desc: '모든 카드 OVR 상위 100장 · 같은 확률' },
    // 크리스마스 이벤트 보상 (game/fantasy/xmas.ts · 서버 20270107000001_fz_xmas_event.sql)
    { id: 'xmas-top100', g: 'special', top: 100, name: 'TOP 100 팩', n: 1, price: 0, skin: 'k-xmas', desc: '모든 카드 OVR 상위 100장 · 같은 확률' },
    { id: 'xmas-ap26', g: 'special', apOnly: 1, apMax: 3, flat: 1, name: 'AP26 1ST ~ 3RD 팩', n: 1, price: 0, mid: 101, k: 3, skin: 'k-ap', desc: 'Nominated 제외 15장 · 같은 확률' },
    { id: 'xmas-top50', g: 'special', top: 50, name: 'TOP 50 팩', n: 1, price: 0, skin: 'k-xmas', desc: '모든 카드 OVR 상위 50장 · 같은 확률' },
    { id: 'elite-pick', g: 'special', live: 1, min: 90, flat: 1, scout: 1, name: 'ELITE 선택 팩', n: 3, price: 0, mid: 95, k: 3, skin: 'k-elite', desc: '현역 90+ · 3장 중 1장' },
    // 관리자 전용: 현역 OVR 상위 N명 중 동일 확률 — 팩 설계 체감용
    // 모든 선수 카드(현역 + ICON, 앞으로 나올 시즌 카드도) OVR 상위 N장 — TOP 1000은 사실상 전체
    ...[50, 100, 200, 1000].map((n) => ({ id: 'adm-top' + n, g: 'admin', top: n, name: `TOP ${n} 동일 확률 팩`, n: 1, price: 1000, mid: 80, k: 3, skin: 'k-hl', desc: `모든 카드 OVR 상위 ${n}장 · 같은 확률` })),
    { id: 'adm-icon', g: 'admin', iconOnly: 1, flat: 1, name: 'ICON 동일 확률 팩', n: 1, price: 1000, mid: 101, k: 3, skin: 'k-icon', desc: '모든 ICON 같은 확률' },
    // 재료 카드: 경기에 못 나가는 강화 전용 카드. 등급(브론즈 · 실버 · 골드 · 다이아)이 강화 게이지 기준값 — OVR 숫자 대신 등급만 보인다
    { id: 'mat', g: 'mat', mat: { bronze: .7, silver: .25, gold: .045, dia: .005 }, name: '재료 팩', n: 3, price: 6000, bulk: 1, skin: 'k-mat', desc: '강화 재료 3장' },
    { id: 'mat-gold', g: 'mat', mat: { gold: .9, dia: .1 }, name: '골드 재료 팩', n: 1, price: 15000, limit: 5, skin: 'k-mat2', desc: '골드 이상 1장 확정' },
    { id: 'icon-pick', g: 'special', iconOnly: 1, choose: 'league', scout: 1, name: 'ICON 선택 팩', n: 3, price: 0, mid: 101, k: 3, skin: 'k-icon', desc: '시즌 최종 챌린저 · 3장 중 1장' },
    // RS27 이벤트 (js/fantasy.js FzEvent): 미션 보상 · 이벤트 상점 팩 — RS27 카드만 (OVR 높을수록 희귀: 94 한 장 약 0.6%)
    { id: 'rs27', g: 'event', rsOnly: 1, name: 'RS27 팩', n: 1, price: 0, mid: 86, k: 3, skin: 'k-rs', desc: 'RS27 24장 중 1장' },
    { id: 'rs27-85', g: 'event', rsOnly: 1, min: 85, name: 'RS27 85+ 팩', n: 1, price: 0, mid: 88, k: 3, skin: 'k-rs', desc: 'RS27 85+ 1장 확정' },
    { id: 'rs27-pick', g: 'event', rsOnly: 1, min: 88, scout: 1, name: 'RS27 선택 팩', n: 3, price: 0, mid: 90, k: 3, skin: 'k-rs', desc: 'RS27 88+ · 3장 중 1장' },
    // 상점 기간 한정: RS27 확률업 (이벤트 기간에만 · total: 이벤트 기간 구매 횟수)
    { id: 'rs-up', g: 'evshop', ev: 'rs27', name: 'RS27 확률업 팩', n: 3, price: 60000, mid: 84, k: 3, sure: [85], rsMul: 9, total: 3, pity: 1, eMul: 2, skin: 'k-rs', desc: '85+ 1장 · RS27 확률 ×9' },
  ],
  GROUPS: [['start', '스타터', '판타지 모드를 시작하면 라인마다 1개씩 무료로 받습니다 (그 라인 현역 선수만)'],
    ['time', '기간 팩', '정해진 기간에만 파는 팩'],
    ['shop', '상시 팩', '최저 OVR이 높을수록 비쌉니다 · 10개 묶음은 9개 값 (루키 · 프로는 윗급 팩 1개 덤)'],
    ['staff', '코칭스태프', '감독 · 코치 카드 — 밴픽 · 선수 관리 · 전술 · 육성 능력치와 특성이 그대로 팀에 적용됩니다'],
    ['mat', '재료 카드', '강화 전용 — 경기에는 못 나갑니다. 등급이 높을수록 강화 게이지가 많이 찹니다 (승리할 때도 1장)'],
    ['admin', '관리자 테스트', '관리자 전용 — 모든 카드(현역 + ICON) OVR 상위 N장 · ICON 전원 안에서 모두 같은 확률'],
    ['special', '특별 보상', '상점에서 팔지 않는 팩 — 미리보기에서만 열어볼 수 있습니다'],
    ['event', 'RS27 이벤트 보상', '이벤트 › RS27 미션 · 이벤트 상점에서 받는 팩 — 미리보기에서만 열어볼 수 있습니다']],
  // 재료 등급: 강화 게이지에서 이 OVR 카드로 친다 (게이지 기준 상한 95 = 다이아)
  MAT: { bronze: ['브론즈', 80], silver: ['실버', 86], gold: ['골드', 91], dia: ['다이아', 95] },
  // 재료 카드 얼굴: 4대 리그 밖 지역 스타 (월드 셀렉션) — 실제 경기 능력치는 없고 이름 · 국적 · 지역만
  MAT_P: [['Levi', 'JGL', 'Vietnam', 'VCS'], ['Optimus', 'MID', 'Vietnam', 'VCS'], ['Zeros', 'TOP', 'Vietnam', 'VCS'], ['Kiaya', 'TOP', 'Vietnam', 'VCS'], ['Palette', 'SUP', 'Vietnam', 'VCS'], ['Slayder', 'BOT', 'Vietnam', 'VCS'],
    ['Maple', 'MID', 'Taiwan', 'PCS'], ['Westdoor', 'MID', 'Taiwan', 'PCS'], ['Ziv', 'TOP', 'Taiwan', 'PCS'], ['SwordArt', 'SUP', 'Taiwan', 'PCS'], ['Bebe', 'BOT', 'Taiwan', 'PCS'], ['Hanabi', 'TOP', 'Taiwan', 'PCS'],
    ['Evi', 'TOP', 'Japan', 'LJL'], ['Ceros', 'MID', 'Japan', 'LJL'], ['Yutapon', 'BOT', 'Japan', 'LJL'], ['Steal', 'JGL', 'Japan', 'LJL'],
    ['brTT', 'BOT', 'Brazil', 'CBLOL'], ['Robo', 'TOP', 'Brazil', 'CBLOL'], ['Tinowns', 'MID', 'Brazil', 'CBLOL'], ['Titan', 'BOT', 'Brazil', 'CBLOL'], ['Ranger', 'JGL', 'Brazil', 'CBLOL'],
    ['Oddie', 'JGL', 'Peru', 'LLA'], ['Closer', 'JGL', 'Turkey', 'TCL'], ['Edward', 'SUP', 'Russia', 'LCL'], ['Darien', 'TOP', 'Russia', 'LCL']],
  matCard(tier: string, i: number) { const [name, role, nation, region] = this.MAT_P[i], [, ref] = this.MAT[tier];
    return { id: `mat-${tier}-${name.toLowerCase()}`, name, role, nation, league: region, mat: tier, ovr: ref }; },
  matOf(id: any) { const m = /^mat-(bronze|silver|gold|dia)-(.+)$/.exec(id || ''); if (!m) return null; const i = this.MAT_P.findIndex((p: any) => p[0].toLowerCase() === m[2]); return i < 0 ? null : this.matCard(m[1], i); },
  CL_W: .25,   // 2군 카드 가중치: 2군이 들어와도 팩 등급 확률이 크게 안 흔들리게
  LC_JOIN: '2027-01-21',   // LC22가 상시 팩에 섞이기 시작하는 날 (그 전에는 LC22 기간 팩에서만)
  // 날짜로 정한 픽업 (그 밖의 주는 현역 88+ 중 2명을 자동으로). fix: 카드 1장당 확률 · 천장은 현역 선수만
  PICKS: [{ from: '2026-12-24', until: '2026-12-30', ids: ['icon-faker', 'ruler'], fix: { 'icon-faker': .005, ruler: .03 } }] as { from: string; until: string; ids: string[]; fix: Record<string, number> }[],
  kday() { return new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); },   // 한국 실제 날짜
  open4(pk: Dict) { const t = this.kday(); return (!pk.from || t >= pk.from) && (!pk.until || t <= pk.until); },   // 지금 파는 기간인가
  pickNow() { const t = this.kday(); return this.PICKS.find((x: Dict) => t >= x.from && t <= x.until) || null; },
  // 2026-12-31부터: 픽업 배율 ×12 · 한 번 뽑은 픽업 선수는 그 픽업 동안 일반 확률 (서버: fz_const 'PICK2' · 20270109000000_fz_pick_once.sql)
  PICK2: { from: '2026-12-31', mul: 12 },
  got: { k: '', ids: [] } as { k: string; ids: string[] },
  once(): boolean { return this.kday() >= this.PICK2.from; },
  pickKey(): string { const n = this.pickNow(); return n ? n.from : 'w' + this.week(); },
  gotIds(): string[] { return this.once() && this.got.k === this.pickKey() ? this.got.ids : []; },
  /** 아직 안 뽑아 확률이 오른 픽업 선수 */
  ups(): string[] { const g = this.gotIds(); return this.pickups().filter((id: string) => !g.includes(id)); },
  /** 픽업 팩에서 나온 카드 id들: 픽업 선수면 뽑은 것으로 */
  pickHit(ids: string[]) { if (!this.once()) return; const hit = ids.filter((id) => this.ups().includes(id)); if (hit.length) this.got = { k: this.pickKey(), ids: [...new Set([...this.gotIds(), ...hit])] }; },
  PITY: { e: 120, i: 600, p: 30 },   // ELITE(90+) · ICON 천장 (카드 장수) · 픽업 천장 (픽업 팩 개수)
  coins: 500000, opened: [], sel: { role: 'MID', league: 'LCK', scout: 'MID', 'icon-pick': 'LCK', 'staff-field': 'draft' }, pity: { e: 0, i: 0, p: 0 }, used: { wk: null },
  mk(id: any, extra: any) { let fix = 0; if (!extra && typeof id === 'string' && id.includes(':')) { [id, extra] = id.split(':'); fix = 1; }   // 'role:TOP' = 탑 고정 라인 팩 (보상 팩)
    const b = this.LIST.find((x: any) => x.id === id); if (!b) return null; const v = extra || this.sel[id], pk: Dict = { ...b }; if (pk.pickup && this.once()) pk.pickup = this.PICK2.mul;
    if (b.choose === 'role') { pk.role = v || 'MID'; if (fix) { pk.fixed = 1; delete pk.choose; } } if (b.choose === 'league') pk.league = v || 'LCK'; if (b.choose === 'field') pk.field = v || 'draft'; return pk; },
  FIELD: { draft: '밴픽', manage: '관리', tactic: '전술', develop: '육성' },
  byDay: true,   // 서버가 하루 한도로 세는가 (FzSrv.apply가 맞춘다. 서버가 아직 주간이면 limitWk · '이번 주'로)
  limN(pk: Dict): number { return (!this.byDay && pk.limitWk) || pk.limit || 0; },
  usedN(pk: any) { const w = this.byDay ? this.kday() : this.week(); if (this.used.wk !== w) this.used = { wk: w }; return this.used[pk.id] || 0; },
  // 픽업: 주마다 현역 OVR 88+ 중 2명 (주 번호로 고정)
  pickups() { const now = this.pickNow(); if (now) return now.ids; const w = this.week(); if (this._pk && this._pk.w === w) return this._pk.ids;
    const L = this.pool().live.filter((c: any) => c.ovr >= 88).sort((a: any, b: any) => a.id < b.id ? -1 : 1), r = $.Sim.rng('pickup:' + w), ids: any[] = [];
    while (ids.length < 2 && ids.length < L.length) { const c = L[Math.floor(r() * L.length)]; if (!ids.includes(c.id)) ids.push(c.id); }
    this._pk = { w, ids }; return ids; },
  cands(pk: any) {
    const P = this.pool(), L = pk.staff ? P.staff : pk.iconOnly ? P.icon : pk.rsOnly ? P.rs : pk.lcOnly ? P.lc || [] : pk.live ? P.live : pk.top && !P.all.some((c: Dict) => c.ap) ? [...P.all, ...(P.ap || [])] : P.all, noLc = !pk.lcOnly && !pk.top && this.kday() < this.LC_JOIN;
    return L.filter((c: Dict) => (!pk.role || c.role === pk.role) && (!pk.league || c.league === pk.league) && (!pk.min || c.ovr >= pk.min) && (!pk.only || pk.only.includes(c.id)) && (!pk.noIcon || !c.icon) && !(noLc && c.lc) && (!pk.wt || pk.wt[c.id]));
  },
  odds(pk: any) {
    if (pk.mat) { const O: any[] = []; Object.entries(pk.mat).forEach(([t, p]: any) => this.MAT_P.forEach((x: string[], i: number) => O.push({ c: this.matCard(t, i), p: p / this.MAT_P.length }))); return O.sort((a: any, b: any) => b.c.ovr - a.c.ovr); }
    const now = pk.pickup && !pk.only && !pk.iconOnly ? this.pickNow() : null, up: string[] = pk.pickup ? this.ups() : [], fix: Record<string, number> = {}; if (now) Object.entries(now.fix).forEach(([id, p]) => { if (up.includes(id)) fix[id] = p as number; });   // 확률을 못 박은 픽업 선수
    const L = this.cands(pk).filter((c: Dict) => !fix[c.id]), F = now ? this.pool().all.filter((c: Dict) => fix[c.id]) : [], rest = 1 - F.reduce((a: number, c: Dict) => a + fix[c.id]!, 0);
    const byRank = (O: { c: Dict; p: number }[]) => O.sort((a: Dict, b: Dict) => b.c.ovr - a.c.ovr || b.p - a.p);
    if (pk.apW) { const n: Dict = {}; L.forEach((c: Dict) => { n[c.ap] = (n[c.ap] || 0) + 1; }); return byRank(L.map((c: Dict) => ({ c, p: pk.apW[c.ap] / 100 / n[c.ap] }))); }   // AP26: 순위마다 정한 확률을 나눠 갖는다
    if (pk.wt) { const t = L.reduce((a: number, c: Dict) => a + pk.wt[c.id], 0) || 1; return byRank(L.map((c: Dict) => ({ c, p: pk.wt[c.id] / t }))); }
    if (pk.flat) return L.map((c: any) => ({ c, p: 1 / L.length }));   // 관리자: 후보 전원 같은 확률
    if (pk.top) { const T = L.filter((c: any) => !c.staff).sort((a: Dict, b: Dict) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1)).slice(0, pk.top); return T.map((c: any) => ({ c, p: 1 / T.length })); }
    const w = L.map((c: Dict) => (c.icon && !pk.iconOnly ? .1 : 1) * (c.cl ? this.CL_W : 1) * (up.includes(c.id) ? pk.pickup || 1 : 1) * (!c.icon && c.ovr >= 90 ? pk.eMul || 1 : 1) * (c.rs ? pk.rsMul || 1 : 1) / (1 + Math.exp(((pk.field ? 30 + c.st[pk.field] * 3.4 : c.ovr) - pk.mid) / pk.k)));
    const s = w.reduce((a: number, b: number) => a + b, 0) || 1;
    return byRank([...L.map((c: Dict, i: number) => ({ c, p: w[i] / s * rest })), ...F.map((c: Dict) => ({ c, p: fix[c.id]! }))]);
  },
  tierP(pk: Dict) { if (pk.bundle) return []; if (pk.mat) return Object.entries(pk.mat).map(([t, p]: any) => ['m-' + t, p]); const o: Dict = {}; this.odds(pk).forEach(({ c, p }: any) => { const t = c.icon ? 'icon' : this.tierOf(c.ovr); o[t] = (o[t] || 0) + p; }); return ['base', 'star', 'elite', 'icon'].filter((t) => o[t] > 0).map((t) => [t, o[t]]); },
  pct(p: number) { const v = p * 100; return v >= 10 ? v.toFixed(0) + '%' : v >= 1 ? v.toFixed(1) + '%' : v >= .01 ? v.toFixed(2) + '%' : v > 0 ? v.toPrecision(2).replace(/e-(\d+)/, (m, e) => '×10⁻' + e) + '%' : '0%'; },
  tierOf(o: number) { return o >= 90 ? 'elite' : o >= 80 ? 'star' : 'base'; },   // 현역 카드 (ICON은 c.icon으로 따로) · 스타 기준 71 → 80 (스타가 너무 흔했다 — 베타 피드백)
  TIER_KO: { base: '베이스', star: '스타', elite: '엘리트', icon: 'ICON', 'm-bronze': '브론즈', 'm-silver': '실버', 'm-gold': '골드', 'm-dia': '다이아' },
  // 시즌 카드: 연도마다 무늬 · 모양이 바뀐다 (4가지가 돌아가며) · 'LIVE 27'
  yy() { let y = 0; try { y = typeof $.Schedule !== 'undefined' && $.Schedule.season ? +$.Schedule.season() : 0; } catch (e: any) {} return y > 2000 ? y : 2027; },
  // 원래 명단에는 있는데 지금 게임 속에는 없는 선수 (은퇴 · 입대)
  past() { const db = $.App.db; return [...db.teams.flatMap((t) => t._base ? [...t._base.players, ...(t._base.cl || [])] : []), ...((db.free && db.free._base) || [])]; },
  who(id: string) { const h = $.Player.find(id); if (h) return h; const p = this.past().find((x: Player) => x.id === id); return p ? { p, t: $.App.db.teams.find((x) => x.id === ((p._o && p._o.team) || p.team)) } : null; },
  pool() {
    if (this._pool) return this._pool;
    const out: Dict = { base: [], star: [], elite: [], icon: [], live: [] };
    // 카드 소속 = 원래(시즌 시작) 소속팀: 게임 속 이적 · 방출 · 판타지 FA 처리를 따라가지 않는다 (Faker가 이적해도 T1 카드)
    const home = (p: Player) => $.App.db.teams.find((x) => x.id === ((p._o && p._o.team) || p.team));
    // 2군(CL · 아카데미) 실명 선수도 현역 카드 — 게임이 만든 가상 2군(p.made)은 빼고, 카드 팀은 1군 팀 (T1 2군 Cloud → T1 카드)
    const seen = new Set();
    const now = [...$.App.db.teams.map((t) => [...t.players, ...(t.cl || [])]), ($.App.db.free && $.App.db.free.players) || []].flat();
    const clIds = new Set($.App.db.teams.flatMap((t) => ((t._base && t._base.cl) || t.cl || []).map((p: Player) => p.id)));   // 2군 표시는 원래 명단 기준 (서버와 같게)
    // 은퇴 · 입대한 선수도 카드로 남는다: 지금 명단 뒤에 원래 명단에서 빠진 사람을 붙인다 (해가 지나면 팩 확률이 바뀌고, 서버가 뽑은 은퇴 선수 카드가 화면에서 사라졌다 — 베타 제보)
    [...now, ...this.past()].forEach((p: Player) => { if (!p.ovr || p.role === 'COACH' || p.gen || p.made || p.rookie || p.fz || seen.has(p.id)) return; seen.add(p.id); const t = home(p); if (!t || !this.LGS.includes(t.league)) return;
      const c: Dict = { id: p.id, name: p.name, role: p.role, nation: p.nation, ovr: typeof FzAI !== 'undefined' ? FzAI.base(p) : p.ovr,   // 판타지 AI 강화분(+1~)은 카드 OVR에 넣지 않는다 (HongQ 89가 90 엘리트로 나왔다)
        photo: p.photo, team: t, league: t.league, ...(clIds.has(p.id) ? { cl: 1 } : {}) }; out[this.tierOf(p.ovr)].push(c); out.live.push(c); });
    out.icon = (this.iconData || this.ICONS).map((x: any) => ({ ...x, ovr: x.ovr || x.suggest || 100, tmp: !x.ovr, icon: true }));   // ovr을 아직 안 정한 ICON은 커리어 기록 참고값(suggest) · 없으면 100
    const TM = (id: string) => id && ($.App.db.teams.find((x) => x.id === id) || $.App.db.teams.find((x) => x.clTeam && x.clTeam.id === id));
    out.rs = this.RS27.map(([pid, ovr, tm, ph]: any) => { const h = this.who(pid), t = TM(tm) || (h && h.t); if (!h || !t) return null;
      return { id: 'rs27-' + pid, pid, rs: 1, season: 'RS27', name: h.p.name, role: h.p.role, nation: h.p.nation, ovr, photo: ph ? `assets/img/rs27/${pid}.webp` : h.p.photo, team: t, league: t.league || 'LCK' }; }).filter(Boolean);
    out.all = [...out.live, ...out.rs, ...out.icon];
    out.staff = [];
    $.App.db.teams.filter((t) => this.LGS.includes(t.league)).forEach((t) => (t._staff0 || t.staff || []).forEach((s: Player) => { const c = typeof $.Coach !== 'undefined' ? $.Coach.of(s, t) : null; if (!c) return;
      const st: Dict = { draft: c.draft, manage: c.manage, tactic: c.tactic, develop: c.develop }, avg = (st.draft + st.manage + st.tactic + st.develop) / 4, tr = (c.traits || []).map((k: string) => $.Coach.TRAITS[k]).filter(Boolean);
      out.staff.push({ id: s.id, name: s.name, role: 'COACH', staff: true, head: !!c.head, nation: s.nation, photo: s.photo, team: t, league: t.league, st, traits: tr.map((x: any) => x[0]), ovr: Math.min(99, Math.round(30 + avg * 3.4 + (c.head ? 2 : 0) + tr.length)) }); }));
    return (this._pool = out);
  },
  draw(O: any) { let r = Math.random(); for (const o of O) { r -= o.p; if (r <= 0) return o.c; } return O[O.length - 1].c; },
  // 한 팩 열기. 천장: ELITE 120장 · ICON 600장 (카드 장수, 고급 · 픽업 팩만 센다) · 천장 80%부터 ELITE 확률이 조금씩 오른다 (소프트 천장)
  //   픽업 팩 30개 동안 픽업 선수가 안 나오면 다음 팩 1장은 픽업 선수
  open(pk: any) {
    if (pk.mat) { const O = this.odds(pk); return Array.from({ length: pk.n }, () => this.draw(O)).sort((a: any, b: any) => b.ovr - a.ovr); }
    if (pk.bundle) return pk.bundle.flatMap((id: string) => this.open(this.mk(id))).sort((a: Dict, b: Dict) => b.ovr - a.ovr);   // 패키지: 안에 든 팩을 하나씩
    const cards: any[] = [], P = this.PITY, sure = pk.sure || [], up = this.ups().filter((id: string) => !id.startsWith('icon-'));   // 픽업 천장은 현역 선수로
    const forcePick = pk.pickup && up.length && this.pity.p >= P.p - 1;
    for (let i = 0; i < pk.n; i++) {
      let q: Dict = { ...pk, min: Math.max(pk.min || 0, sure[i] || 0) };
      if (pk.pity) {
        if (this.pity.i >= P.i - 1 && (pk.pickup || !pk.noIcon)) q = { ...q, iconOnly: 1, noIcon: 0, min: 0 };
        else if (this.pity.e >= P.e - 1) q.min = 90;
        else if (this.pity.e > P.e * .8) q.eMul = (pk.eMul || 1) + 4 * (this.pity.e - P.e * .8) / (P.e * .2);
      }
      if (forcePick && i === 0) q = { ...q, only: up, min: 0 };
      const O = this.odds(q); let c = this.draw(O);
      if (pk.scout) for (let t = 0; t < 30 && cards.some((x: any) => x.id === c.id && !!x.icon === !!c.icon); t++) c = this.draw(O);   // 3장 중 1장: 같은 카드가 두 번 나오지 않게
      cards.push(c); if (pk.pickup) this.pickHit([c.id]);
      if (pk.pity) { const el = c.icon || c.ovr >= 90; this.pity.e = el ? 0 : this.pity.e + 1; if (pk.pickup || !pk.noIcon) this.pity.i = c.icon ? 0 : this.pity.i + 1; }   // ICON 천장은 ICON이 나오는 팩만 센다
    }
    if (pk.pickup) this.pity.p = cards.some((c: any) => up.includes(c.id)) ? 0 : this.pity.p + (up.length ? 1 : 0);
    return pk.scout ? cards : cards.sort((a: any, b: any) => b.ovr - a.ovr);
  },
  // ---------- 카드 ----------
  flagUrl(n: string, w: number = 320) { const h = $.G.NATION[n]; return h ? `https://flagcdn.com/w${w}/${h[0]}.png` : ''; },
  // 카드 사진 · 국기는 화면 가까이 올 때 받는다 (data-src — 아래 「카드 사진 미리 받기」가 보이는 화면 위아래 4장 거리 안에 들어오면 src로 바꾼다).
  //   카드 수백 장인 내 카드 · 컬렉션에서 사진을 한꺼번에 받아 메모리를 크게 쓰던 것 (2.0.4)
  card(c: any, cls: any = '') {
    if (c.staff) return this.staffCard(c, cls);
    if (c.mat) return this.matHtml(c, cls);
    const tr = c.icon ? 'icon' : this.tierOf(c.ovr), f = this.flagUrl(c.nation, 80);
    const full = c.icon && c.photo, Y = this.yy() % 100;   // ICON 사진은 카드 전체 배경으로
    return `<div class="pk-card ${c.rs ? `t-rs rs-sv live sz3 ${c.ovr >= 94 ? 'rs-top ' : ''}` : `t-${tr} ${c.icon ? '' : `live sz${this.yy() % 4} `}`}${cls}${full ? ' art' : ''}${full && c.photoFit === 'head' ? ' head' : ''}"${c.icon ? ` data-icon="${c.id}"` : c.staff ? '' : ` data-live="${c.id}"`}${full ? ` style="--art:url('${$.UI.esc(new URL(c.photo, location.href).href)}')"` : ''}>
      ${c.icon ? '' : `<span class="pk-wm">${c.rs ? 27 : Y}</span>`}
      ${full ? '<i class="pk-photo"></i>' : ''}${c.rs && c.ovr >= 94 ? '<i class="rs-fx"><s></s><b></b></i>' : ''}<div class="pk-ovr"${c.tmp ? ' title="OVR 미정 (임시)"' : ''}><b>${c.ovr}${c.tmp ? '<sup>*</sup>' : ''}</b><span class="pk-pos">${c.role}</span>${c.lv ? `<em class="pk-lv l${c.lv >= 8 ? 3 : c.lv >= 5 ? 2 : 1}">${c.lv}</em>` : ''}</div>
      <div class="pk-art">${full ? '' : c.photo ? `<img data-src="${$.UI.esc(c.photo)}" alt="" decoding="async" data-pf="${$.UI.esc(c.name.slice(0, 1))}">` : `<i data-n="${$.UI.esc(c.name.slice(0, 1))}">${$.UI.esc(c.name.slice(0, 1))}</i>`}</div>
      <div class="pk-name">${c.season && !c.rs ? `<small class="pk-yy">${$.UI.esc(c.season)}</small>` : ''}${$.UI.esc(c.name)}</div>
      ${!c.icon && c.trait && c.trait.name ? `<div class="pk-trait" title="${$.UI.esc(c.trait.desc || '')}">✦ ${$.UI.esc(c.trait.name)}</div>` : ''}
      <div class="pk-meta">${f ? `<img class="pk-flag" data-src="${f}" alt="">` : ''}${c.icon ? `${this.lgLogo(c.league, 'sm')}<span class="pk-ictag">ICON</span>` : `${$.G.team(c.team, 'xs')}${this.lgMark(c.league)}`}</div>
    </div>`;
  },
  // 재료 카드: OVR 대신 등급 보석 · '강화 재료' 띠 — 한눈에 선수 카드와 다르게
  matHtml(c: any, cls: any = '') {
    const [tk] = this.MAT[c.mat] || ['재료'], f = this.flagUrl(c.nation, 80);
    return `<div class="pk-card pk-mat m-${c.mat} ${cls}" data-mat="${$.UI.esc(c.id)}" title="강화 재료 · ${tk} (게이지 기준 OVR ${c.ovr})">
      <div class="pm-gem"><i></i><b>${tk}</b></div><span class="pm-pos">${c.role}</span>
      <div class="pm-mono">${$.UI.esc(c.name.slice(0, 1).toUpperCase())}</div>
      <div class="pk-name">${$.UI.esc(c.name)}</div>
      <div class="pk-meta">${f ? `<img class="pk-flag" data-src="${f}" alt="">` : ''}${this.lgMark(c.league)}</div>
      <div class="pm-band">강화 재료</div>
    </div>`;
  },
  staffCard(c: any, cls: any = '') {
    const tr = this.tierOf(c.ovr), f = this.flagUrl(c.nation, 80), Y = this.yy() % 100;
    return `<div class="pk-card t-${tr} live staff sz${this.yy() % 4} ${cls}" data-staff="${c.id}"><span class="pk-wm">${Y}</span>
      <div class="pk-ovr"><b>${c.ovr}</b><span class="pk-pos">${c.head ? 'HEAD' : 'COACH'}</span></div>
      <div class="pk-art">${c.photo ? `<img data-src="${$.UI.esc(c.photo)}" alt="" onerror="this.remove()">` : `<i data-n="${$.UI.esc(c.name.slice(0, 1))}">${$.UI.esc(c.name.slice(0, 1))}</i>`}</div>
      <div class="pk-name">${$.UI.esc(c.name)}</div>
      <div class="pk-cst">${Object.entries(this.FIELD).map(([k, v]: any) => `<span><small>${v}</small><b>${((v: any) => Number.isInteger(+v) ? v : (+v).toFixed(1))(c.st[k])}</b></span>`).join('')}</div>
      ${c.traits.length ? `<div class="pk-trait">✦ ${$.UI.esc(c.traits[0])}${c.traits.length > 1 ? ` +${c.traits.length - 1}` : ''}</div>` : ''}
      <div class="pk-meta">${f ? `<img class="pk-flag" data-src="${f}" alt="">` : ''}${$.G.team(c.team, 'xs')}${this.lgMark(c.league)}</div>
    </div>`;
  },
  // ---------- 상점 ----------
  // ICON 데이터: data/icons.json (ovr 100~119 · 전용 특성). 없으면 위 임시 목록
  load() { return this._ld ||= fetch('data/icons.json').then((r) => r.ok ? r.json() : null).then((d: any) => { if (d && d.icons) { this.iconData = d.icons; this._pool = null; } }).catch(() => {}); },
  // ICON 세부 능력치: OVR에 맞춰 포지션 기준값을 고르게 올린다 (ICON은 능력치 상한 22 — 99를 넘는 OVR을 위해). 판타지 모드 경기에서 쓴다
  iconAttrs(x: any) {
    // ICON은 능력치 상한 30 (현역은 20 · OVR 99를 크게 넘기 위해). 포지션 목표 평균 주변으로 넓게 흩뿌려 강점이 드러나게 한 뒤 평균을 OVR에 맞춘다
    const MAX = 30, ca = $.Attributes.caFor(x.ovr || x.suggest || 100, x.role), r = $.Sim.rng('icon:' + x.id), cap = (v: number) => Math.max(1, Math.min(MAX, v));
    const spread = (keys: any) => Object.fromEntries(Object.keys(keys).map((k) => [k, cap(ca + (r() - .5) * 8)]));
    const a: Dict = { physical: spread($.Attributes.groups.physical.keys), macro: spread($.Attributes.groups.macro.keys), mental: spread($.Attributes.groups.mental.keys), role: spread($.Attributes.role[x.role] || {}), hidden: {} };
    for (let i = 0; i < 4; i++) { const k = ca / ($.Attributes.raw(a, x.role) || 1); ['physical', 'macro', 'mental', 'role'].forEach((g) => Object.keys(a[g]).forEach((q) => { a[g][q] = cap(a[g][q] * k); })); }
    ['physical', 'macro', 'mental', 'role'].forEach((g) => Object.keys(a[g]).forEach((q) => { a[g][q] = Math.round(a[g][q] * 10) / 10; }));
    const up = x.trait && x.trait.fx && x.trait.fx.attrGroup;   // 전용 특성: 능력치 분류 전체 +n (예: 고전파 = 기술 전부 +2)
    if (up && a[up[0]]) Object.keys(a[up[0]]).forEach((q) => { a[up[0]][q] = Math.round(cap(a[up[0]][q] + up[1]) * 10) / 10; });
    return a;
  },
  // 카드 시즌별 효과 (카드 뒷면에 표시). 새 시즌 카드가 생기면 여기에 더한다
  SEASON_FX: {
    icon: ['모든 챔피언 숙련도 20'],
    live: ['실제 선수의 챔피언 숙련도 · 특성', 'OVR은 강화로만 오름'],
    rs: ['RS27 — 2027 라이징 스타 · 유망 신인 특별 OVR', '실제 선수의 챔피언 숙련도 · 특성', 'OVR은 강화로만 오름'],
  },
  // ---------- ICON 프로필 ----------
  // 카드 프로필: ICON · 현역(LIVE) 모두. o.attr: 판타지 카드처럼 고정해 둔 능력치
  profile(x: any, o: any = {}) {
    if (x.staff) return this.staffProfile(x, o);
    const IC = !!x.icon, RS = !!x.rs, real = !IC && this.who(x.pid || x.id), live = IC ? x.photoOf && $.Player.find(x.photoOf) : real;
    const a = o.attr || (IC ? this.iconAttrs(x) : RS ? this.rsAttrs(x) : real && real.p.attributes); if (!a) return;
    const MAXV = Math.max(IC ? 30 : 20, ...(['physical', 'macro', 'mental', 'role'].flatMap((g) => Object.values(a[g] || {})) as any)), YY = x.yy || this.yy() % 100;
    const traits = IC ? (x.traits || []).map((id: any) => $.Traits.byId && $.Traits.byId[id]).filter(Boolean) : (typeof $.Traits !== 'undefined' ? $.Traits.of(x.pid || x.id) : []).filter(Boolean);
    const pool = x.champs && x.champs.length ? x.champs.map((c: any) => ({ c })) : live ? $.Mastery.pool(live.p.id).slice().sort((p: any, q: any) => (q.g || 0) - (p.g || 0)).slice(0, 5) : [];
    // o.base: 강화·진화 전 기본 능력치 · o.acts: 아래 할 일 단추 [{ key, label, primary }] · 현역 카드: 등급 색 · 시즌 무늬
    openCardProfile(`ip-stage${IC ? '' : RS ? ` t-${this.tierOf(x.ovr)} sz3 rs` : ` t-${this.tierOf(x.ovr)} sz${(x.yy || this.yy()) % 4}`}`,
      { x, card: IC ? { ...x, icon: true, photo: x.photo || (live && live.p.photo) } : x, attrs: a, base: o.base || a, max: MAXV, yy: YY, traits, pool, acts: o.acts }, o.onAct);
  },
  // 코치 카드 프로필
  staffProfile(x: any, o: any = {}) {
    const traits = typeof $.Coach !== 'undefined' ? (x.traits || []).map((n: string) => Object.values($.Coach.TRAITS).find((t: any) => t[0] === n)).filter(Boolean) : [];
    openStaffProfile(`ip-stage t-${this.tierOf(x.ovr)} sz${(x.yy || this.yy()) % 4}`, { x, yy: x.yy || this.yy() % 100, traits, acts: o.acts }, o.onAct);
  },
  // 어느 화면이든 카드를 누르면 프로필 (팩깡 연출 · 프로필 창 안은 제외). 판타지 내 카드는 Fantasy가 먼저 처리한다
  openAny(el: HTMLElement) {
    const P = this.pool();
    if (el.dataset.icon) { const x = P.icon.find((y: any) => y.id === el.dataset.icon); return x && this.profile(x); }
    if (el.dataset.live) { const x = P.live.find((y: any) => y.id === el.dataset.live) || P.rs.find((y: any) => y.id === el.dataset.live); return x && this.profile(x); }
    if (el.dataset.staff) { const x = P.staff.find((y: any) => y.id === el.dataset.staff); return x && this.profile(x); }
  },
  // 리그 로고 (assets/leagues) — 어두운 로고는 CSS에서 밝게
  // 전광판에 쓰는 이미지(뒷배경 · 국기 · 팀 로고 · 리그 로고 · 선수 사진)는 팩을 열기 전에 미리 받아 둔다 — 안 그러면 처음 열 때 전광판이 뜬 뒤에야 뒷배경이 늦게 채워진다
  BG: { live: 'assets/img/packs/bg-live.webp', icon: 'assets/img/packs/bg-icon.webp', rs: 'assets/img/packs/bg-rs27.webp' }, _img: {},
  preImg(u: string) { if (!u || this._img[u]) return; const im = new Image(); im.decoding = 'async'; im.src = u; this._img[u] = im; if (im.decode) im.decode().catch(() => {}); },
  warm(c: any) { Object.values(this.BG).forEach((u: any) => this.preImg(u)); if (!c) return;
    if (c.rs) { this.preImg(this.BG.rs); try { PackFX.scPrep(PackFX.BGM.rs.slice(3).split('@')[0]); } catch (e: any) {} }
    this.preImg(this.flagUrl(c.nation)); this.preImg(c.photo); if (c.team && c.team.logo) this.preImg(c.team.logo); if (c.icon && this.LGS.includes(c.league)) this.preImg(`assets/leagues/${c.league.toLowerCase()}.png`); },
  // 카드 아래 리그 표시: LCK · LPL · LEC · LCS는 리그 로고, 그 밖(CL 등)은 글자
  lgMark(lg: any) { return this.LGS.includes(lg) ? this.lgLogo(lg, 'sm pk-lgi') : `<span class="pk-lg">${$.UI.esc(lg || '')}</span>`; },
  lgLogo(lg: any, cls: any = '') { return this.LGS.includes(lg) ? `<img class="lg-logo lg-${lg.toLowerCase()} ${cls}" src="assets/leagues/${lg.toLowerCase()}.png" alt="${lg}" title="${lg}">` : `<b>${$.UI.esc(lg || '')}</b>`; },
  // ---------- 팩 디자인 ----------
  skin(pk: any) { return pk.g === 'start' ? 'k-start' : pk.choose === 'league' && !pk.iconOnly ? 'k-lg lg-' + pk.league : pk.skin || ''; },
  // 이벤트 기간 구매 횟수 (pk.total): 판타지는 저장에 (F.tot), 미리보기는 이 화면 동안만
  tot: {},
  totS() { return typeof Fantasy !== 'undefined' && Fantasy.on() ? (Fantasy.F().tot ||= {}) : this.tot; },
  totN(pk: any) { return this.totS()[pk.id] || 0; },
  totAdd(pk: any) { const T = this.totS(); T[pk.id] = (T[pk.id] || 0) + 1; },
  // 카드 시즌 표시 (확률표 등): RS27 · ICON · LIVE 27 · 스태프 · 재료
  seaOf(c: any) { const Y = this.yy() % 100; return c.rs ? [c.season || 'RS' + Y, 's-rs'] : c.icon ? ['ICON', 's-icon'] : c.mat ? ['재료', 's-mat'] : c.staff ? [`STAFF ${Y}`, 's-staff'] : [`LIVE ${Y}`, 's-live']; },
  showOdds(pk: any, onClose?: any) { openOdds(pk, onClose); },   // onClose: 닫으면 돌아갈 창 (예: 보상 팩 정보)
  // 판타지 리그 승급 보상 (판타지 모드 본편에서 — 지금은 안내만)
  PROMO: [['아이언', '-'], ['브론즈', '프로 팩 ×3'], ['실버', '프로 플러스 팩'], ['골드', '하이라이트 팩'], ['플래티넘', '스카우트 팩'], ['다이아', '메가 팩'], ['마스터', 'ELITE 선택 (90+ 3장 중 1장)'], ['챌린저', 'ICON 확정 팩']],
  async render(el: HTMLElement) {
    await this.load(); if (typeof $.Traits !== 'undefined') $.Traits.load();
    this.el = el; this.warm(); showShop(el, this, () => this.render(el));
  },
  // 받은 보상 팩 열기 (b: 누른 단추 — 서버 답을 기다리는 동안 다시 못 누르게)
  openGift(b: any, i: any, redraw: any) {
    if (Fantasy.srvNo()) return;   // 서버 전용
    const F = Fantasy.F(), gid = F.gift[i];
    if (FzDraw.on() && !Fantasy.admin()) { if (!gid || b._w) return; b._w = 1; return FzDraw.ent(gid, 1, redraw, () => { const at = F.gift.indexOf(gid); if (at >= 0) F.gift.splice(at, 1); }); }   // 서버가 뽑는다
    const pk = this.mk(gid); if (!pk) return; F.gift.splice(i, 1); PackFX.sfx('open');   // 목록에서 빼고 바로 연다 (빼는 것도 같은 저장에 묶인다)
    const cs = this.open(pk); if (pk.scout) return this.scout(pk, cs, redraw);
    FzEvent.hit('pack'); Fantasy.gain(cs); this.play(pk, cs, redraw);
  },
  // 스카우트: 고른 1장만 (고르기 전 3장은 저장해 둔다)
  scout(pk: any, cs: any, redraw: any) { Fantasy.pendScout(pk, cs); this.play(pk, cs, (sel: any) => { Fantasy.gain(sel); Fantasy.pendScout(null); redraw(); }); },
  // 팩 사기. b: 누른 단추 · x: 1 또는 10 · paid: 서버 지갑이 이미 뺐다
  buy(b: any, id: any, x: any, redraw: any, paid = false): any {
    const pk = this.mk(id), FZ = Fantasy.on(), adm = Fantasy.admin(); if (!pk) return;
    if (pk.g === 'admin' && !adm) return $.UI.toast('관리자 전용 팩입니다');   // 화면에 안 보여도 구매 단계에서 한 번 더 막는다
    if (pk.limit && this.usedN(pk) >= this.limN(pk)) return;
    if (pk.total && this.totN(pk) >= pk.total) return $.UI.toast('구매 횟수를 다 썼습니다');
    if (FZ && !this.open4(pk)) return $.UI.toast('판매 기간이 아닌 팩입니다');
    if (pk.ev && FZ && !FzEvent.live(pk.ev)) return $.UI.toast('이벤트가 끝난 팩입니다');
    const cost = pk.price * (x === 10 ? 9 : 1);
    if (FZ) { if (!pk.price) return; if (this.coins < cost) return $.UI.toast(`코인이 부족합니다 (🪙 ${(cost - this.coins).toLocaleString()} 더 필요)`); }
    if (FZ && Fantasy.srvNo()) return;   // 서버 전용: 서버가 뽑는다
    // 판타지 · 서버 뽑기: 서버가 코인을 빼고 카드를 뽑는다 (js/fzdraw.js)
    if (FZ && FzDraw.on() && !adm) { if (b._wait) return; b._wait = 1; return FzDraw.buy(pk, x, redraw).finally(() => { b._wait = 0; }); }
    // 판타지: 서버 지갑이 차감을 확인한 뒤에 연다 (js/wallet.js). 관리자 모드는 그대로
    if (FZ && !adm && !paid) {
      if (b._wait) return; b._wait = 1;
      return Wallet.spend(cost, 'pack', `${pk.id}:${x === 10 ? 10 : 1}`).then((ok: any) => { b._wait = 0; if (ok && b.isConnected) this.buy(b, id, x, redraw, true); });
    }
    if (pk.limit) this.used[pk.id] = this.usedN(pk) + 1;
    if (pk.total) this.totAdd(pk);
    if (FZ && pk.prot) Fantasy.F().prot = (Fantasy.F().prot || 0) + pk.prot;
    if (FZ) FzEvent.hit('pack', x === 10 ? 10 : 1);
    if (!paid) this.coins = FZ ? this.coins - cost : Math.max(0, this.coins - cost) || 500000; PackFX.sfx('open');   // 서버가 이미 뺐으면(paid) 화면 코인도 이미 맞춰져 있다
    const got = (cards: any) => { if (FZ) Fantasy.gain(cards); return cards; };
    if (x === 10) { const bonus = typeof pk.bulk === 'string' ? this.mk(pk.bulk) : null, cards: any[] = [];
      for (let i = 0; i < 10; i++) cards.push(...this.open(pk)); if (bonus) cards.push(...this.open(bonus));
      return this.play({ ...pk, bulkOf: 10, bonusName: bonus && bonus.name }, got(cards.sort((a: any, c: any) => c.ovr - a.ovr))); }
    if (pk.scout && FZ) return this.scout(pk, this.open(pk), redraw);
    this.play(pk, got(this.open(pk)));
  },
  title(pk: any) { return `${pk.role ? this.RK[pk.role] + ' ' : ''}${pk.league && !pk.iconOnly ? pk.league + ' ' : ''}${pk.name}${pk.bulkOf ? ' ×' + pk.bulkOf + (pk.bonusName ? ' + ' + pk.bonusName : '') : ''}`; },
  // 패키지로 받은 카드를 팩마다 나눈다 (서버는 한꺼번에 준다). 나올 수 있는 카드가 적은 팩부터 자기 카드를 가져간다
  unbundle(pk: Dict, cards: Dict[]): { pk: Dict; cards: Dict[] }[] {
    const left = cards.slice(), L = (pk.bundle as string[]).map((id) => { const p = { ...this.mk(id), part: 1 } as Dict; return { pk: p, ok: new Set(this.cands(p).map((c: Dict) => c.id)), cards: [] as Dict[] }; });
    [...L].sort((a, b) => a.ok.size - b.ok.size).forEach((x) => { while (x.cards.length < x.pk.n) { const i = left.findIndex((c) => x.ok.has(c.id)); if (i < 0) break; x.cards.push(...left.splice(i, 1)); } });
    if (left.length) L[L.length - 1]!.cards.push(...left);
    return L.filter((x) => x.cards.length);
  },
  // ---------- 팩깡 · 전광판 ----------
  // done(받은 카드들): 판타지 창단처럼 상점 밖에서 열 때 — 닫으면 호출
  play(pk: any, cards: any, done: any) {
    if (pk.bundle) {   // 패키지: 안에 든 팩을 하나씩 차례로 깐다
      const L = this.unbundle(pk, cards), next = (i: number) => { const x = L[i]; if (!x) return done && done(cards); this.play(x.pk, x.cards, i < L.length - 1 || done ? () => next(i + 1) : undefined); };
      return next(0);
    }
    // 스카우트(3장 중 1장): 다른 팩처럼 가장 좋은 카드로 전광판을 띄운 뒤, 마지막 화면에서 1장을 고른다. 고르기 전엔 닫을 수 없다 (새로고침하면 같은 3장)
    const SC = !!pk.scout, best = SC ? cards.reduce((a: any, c: any) => (c.ovr > a.ovr ? c : a), cards[0]) : cards[0], walk = !best.mat && (best.icon || best.ovr >= 80), tr = best.icon ? 'icon' : this.tierOf(best.ovr);
    this.warm(best);
    const st = openPackStage(`pk-stage f-${walk ? tr : 'none'}${best.icon ? '' : ` sz${best.rs ? 3 : this.yy() % 4}`}${best.rs ? ' rs' : ''}`), ov = st.el;
    const S: Dict = { i: 0, timer: null, pick: -1 };
    // 장면(그림은 ui/react FantasyPlay): { step, ms(이 시간이 지나면 저절로 다음), scr(모니터 속 화면 질감), bg(전광판 뒷그림), fx(소리) }
    // 1) 팩 흔들림 → 2) 모니터 속으로 → 3) 국적 → 4) 포지션 → 5) 팀 / 리그 → 6) 카드 + 환호 → 7) 나머지 카드
    // 전광판 없이 여는 팩: 흔들리던 팩이 하얗게 번쩍이며 터지고, 흰 화면이 걷히면서 카드가 나온다
    const steps: any[] = [{ step: 'idle', ms: 0 }, { step: 'shake', ms: walk ? 1300 : 1150, fx: () => PackFX.sfx('shake') }];
    if (walk) steps.push({ step: 'monitor', ms: 1900, fx: () => { PackFX.sfx('monitor'); PackFX.bgm(best.icon ? 'icon' : best.rs ? 'rs' : 'shop'); } },
      { step: 'nation', ms: 1700, scr: 1, bg: 1, fx: () => PackFX.sfx('nation') }, { step: 'role', ms: 1500, scr: 1, bg: 1, fx: () => PackFX.sfx('role') }, { step: 'team', ms: 1800, scr: 1, bg: 1, fx: () => PackFX.sfx(best.icon ? 'icon' : 'team') });
    const rv = steps.length;
    steps.push({ step: 'reveal', ms: cards.length > 1 ? (walk ? 4200 : 2600) : 0, bg: walk, fx: () => { PackFX.sfx(walk ? 'walkout' : 'card'); if (walk) setTimeout(() => PackFX.cheer(), 350); } });
    if (cards.length > 1) steps.push({ step: 'rest', ms: 0, fx: () => { if (S.pick < 0) { PackFX.fadeBgm(); PackFX.sfx('reveal'); } } });
    const last = () => S.i >= steps.length - 1;
    const draw = () => {
      clearTimeout(S.timer); const now = steps[S.i];
      ov.classList.toggle('scr', !!now.scr); ov.classList.toggle('bgimg', !!now.bg);
      if (now.fx) now.fx(); st.scene({ step: now.step, pk, cards, best, walk, pick: S.pick, last: last() });
      if (now.ms && !last()) S.timer = setTimeout(() => { if (ov.isConnected) { S.i++; draw(); } }, now.ms);   // 전광판은 누르지 않아도 저절로 넘어간다
    };
    const close = () => { clearTimeout(S.timer); const got = SC ? [cards[S.pick]] : cards; this.opened = [...got, ...this.opened].slice(0, 80); PackFX.stopBgm(); st.close(); if (done) return done(got); if (this.el && ['career-packs', 'fantasy-shop'].includes($.Router.current())) this.render(this.el); };
    ov.onclick = (e: any) => {
      if (e.target.closest('.pk-close')) return close();
      if (SC && last()) { const p = e.target.closest('[data-pick]'); if (p && S.pick < 0) { S.pick = +p.dataset.pick; const c = cards[S.pick]; PackFX.sfx(c.icon || c.ovr >= 90 ? 'walkout' : 'card'); if (c.icon || c.ovr >= 90) setTimeout(() => PackFX.cheer(), 350); draw(); } return; }
      if (e.target.closest('.pk-skip')) { S.i = S.i < rv ? rv : steps.length - 1; return draw(); }
      if (!S.i && !e.target.closest('.pk-box')) return;   // 처음엔 팩을 눌러야 열린다
      if (!last()) { S.i++; draw(); }   // 누르면 빨리 넘기기
    };
    draw();
  },
};

export function install() {
$.Views['career-packs'] = (el: any) => $.Router.go('career-profile');   // 커리어 메뉴의 '팩 미리보기'는 뺐다 (팩은 판타지 상점에서). 예전 링크는 프로필로

document.addEventListener('click', (e: any) => {
  if (e.defaultPrevented || e.target.closest('.pk-stage, .ip-stage, .ug-stage, button, a, [data-uid]')) return;
  const el = e.target.closest('.pk-card[data-icon], .pk-card[data-live], .pk-card[data-staff]'); if (!el) return;
  Packs.load().then(() => Packs.openAny(el));
});
// 카드 사진 미리 받기 (2.0.4): data-src 사진은 보이는 화면 위아래로 화면 4장 거리 안에 들어오면 받는다
//   (브라우저 기본 loading="lazy"는 거리를 정할 수 없어 크롬 기준 화면 1.5장 정도라, 빠르게 내리면 사진이 잠깐 비었다)
//   스크롤되는 상자(가장 가까운 overflow auto · scroll 조상) 기준으로 잰다. IntersectionObserver가 없는 브라우저는 바로 받는다
(function () {
  const load = (im: any) => { const s = im.getAttribute('data-src'); if (s == null) return; im.removeAttribute('data-src'); im.setAttribute('src', s); };
  if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined') {
    const all = (n: any) => { if (n.nodeType !== 1) return; if (n.hasAttribute && n.hasAttribute('data-src')) load(n); n.querySelectorAll && n.querySelectorAll('img[data-src]').forEach(load); };
    const go = () => { all(document.body); new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(all))).observe(document.body, { childList: true, subtree: true }); };
    document.body ? go() : document.addEventListener('DOMContentLoaded', go); return;
  }
  //   재는 대상은 사진이 아니라 카드(내 카드 화면은 카드를 감싼 칸): 화면 밖 카드는 그리기를 건너뛰어(content-visibility) 그 안의 사진으로는 거리를 잴 수 없다
  const IO = new Map(), seen = new WeakSet();
  const rootOf = (el: any) => { for (let x = el.parentElement; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x).overflowY; if (s === 'auto' || s === 'scroll') return x; } return null; };
  const hit = (es: any) => es.forEach((e: any) => { if (!e.isIntersecting) return; const T = e.target; IO.get(T._lzr).unobserve(T); if (T.hasAttribute('data-src')) load(T); T.querySelectorAll('img[data-src]').forEach(load); });
  const obs = (im: any) => {
    const T = im.closest('.fc-grid > div, [data-uid]') || im.closest('.pk-card') || im; if (seen.has(T)) return; seen.add(T);
    const r = rootOf(T); T._lzr = r;
    let io = IO.get(r); if (!io) { io = new IntersectionObserver(hit, { root: r, rootMargin: '400% 0px' }); IO.set(r, io); }
    io.observe(T);
  };
  const scan = (n: any) => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG' && n.hasAttribute('data-src')) obs(n); else if (n.firstElementChild) n.querySelectorAll('img[data-src]').forEach(obs); };
  const go = () => { scan(document.body); new MutationObserver((ms) => { for (const m of ms) m.addedNodes.forEach(scan); }).observe(document.body, { childList: true, subtree: true }); };
  document.body ? go() : document.addEventListener('DOMContentLoaded', go);
})();
// 반짝이는 카드(ICON · RS27 94) 렉 줄이기: 화면 밖에 있는 카드는 효과를 멈춘다 (컬렉션처럼 카드가 많은 화면)
(function () {
  if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined') return;
  const io = new IntersectionObserver((es: any) => es.forEach((e: any) => e.target.classList.toggle('fx-off', !e.isIntersecting)), { rootMargin: '100px' });
  const SEL = '.pk-card.t-icon, .pk-card.t-rs', seen = new WeakSet();
  const scan = (root: any) => { if (root.nodeType !== 1) return; if (root.matches && root.matches(SEL) && !seen.has(root)) { seen.add(root); io.observe(root); } root.querySelectorAll && root.querySelectorAll(SEL).forEach((c: any) => { if (!seen.has(c)) { seen.add(c); io.observe(c); } }); };
  const start = () => { scan(document.body); new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true }); };
  document.body ? start() : document.addEventListener('DOMContentLoaded', start);
})();
}
