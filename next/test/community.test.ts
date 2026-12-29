import { describe, expect, it } from 'vitest';
import { Community } from '../src/game/people';

const pool = (title: string) => { const k = Community.kind({ title }); return k === 'sign' ? Community.signKind({ title }) : k; };

describe('기사 댓글 종류', () => {
  it.each([
    '[이적설] Career, HLE와 재계약 보류… "시장 평가 받아 보겠다"',
    '[이적설] Career, HLE와 결별 수순?',
    '[이적설] Career, HLE와 트레이드 카드로?',
    '[이적설] Career, T1에게서 사전 계약 제안',
    '[이적설] Career, HLE와 계약 만료 앞두고 T1 관심설',
    '[루머] FA Career, 3개 구단 영입 경쟁',
  ])('소문: %s', (title) => { expect(pool(title)).toBe('rumor'); });

  it.each([
    ['[오피셜] T1, Faker와 재계약', 'stay'],
    ['[오피셜] Faker, T1 잔류', 'stay'],
    ['[오피셜] T1, 홍길동 감독과 결별', 'fire'],
    ['[FA] cvMax 헤드 코치, DK와 결별', 'fire'],
    ['[FA] Hachani 코치, DK와 결별', 'coachOut'],
    ['[오피셜] DK, Hachani와 결별', 'coachOut'],
    ['[오피셜] DK, Hachani 코치와 결별', 'coachOut'],
  ])('확정: %s', (title, want) => { expect(pool(title)).toBe(want); });
});
