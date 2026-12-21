import { describe, it, expect } from 'vitest';
import { upgrade, SAVE_VERSION, versionOf } from '../src/save/migrate';

describe('세이브 변환', () => {
  it('지금 번호는 그대로', () => {
    const d = { version: SAVE_VERSION, state: { a: 1 } };
    const r = upgrade(d);
    expect(r.ok).toBe(true);
    expect(d).toEqual({ version: SAVE_VERSION, state: { a: 1 } });
  });
  it('번호 없는 예전 저장은 0으로 보고 올린다', () => {
    const d: any = { state: { a: 1 } };
    expect(versionOf(d)).toBe(0);
    const r = upgrade(d);
    expect(r).toMatchObject({ ok: true, from: 0 });
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.state).toEqual({ a: 1 });
  });
  it('새 버전 저장은 불러오지 않는다', () => {
    const d = { version: SAVE_VERSION + 1, state: {} };
    expect(upgrade(d)).toMatchObject({ ok: false, reason: 'newer' });
    expect(d.version).toBe(SAVE_VERSION + 1);
  });
  it('상태가 없으면 깨진 저장', () => {
    expect(upgrade(null)).toMatchObject({ ok: false, reason: 'broken' });
    expect(upgrade({ version: 1 } as any)).toMatchObject({ ok: false, reason: 'broken' });
  });
  it('단계를 차례로 밟는다 (1 → 2 → 3 예시)', () => {
    const steps = { 0: () => {}, 1: (d: any) => { d.state.b = d.state.a * 2; }, 2: (d: any) => { delete d.state.a; } };
    const d: any = { version: 1, state: { a: 3 } };
    expect(upgrade(d, steps, 3)).toMatchObject({ ok: true, from: 1 });
    expect(d).toEqual({ version: 3, state: { b: 6 } });
  });
  it('빠진 단계가 있으면 멈춘다', () => {
    const d: any = { version: 0, state: {} };
    expect(upgrade(d, {}, 1)).toMatchObject({ ok: false, reason: 'broken' });
  });
});
