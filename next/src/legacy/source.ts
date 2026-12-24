// 자료 파일 고르기: 게임 모듈은 fetch('data/…') 대신 dataFetch('data/…')를 부른다
//   레거시면 data/past/<시작 연도>/ (선수 · 팀 · 일정 …) 또는 data/past/era/<지금 연도>/ (프로 기록 · 아이템 …)에서 읽는다
//   만드는 도구: tools/past-build.py · tools/past-champ.py
import type { Dict } from '../engine/types';
import { itemsPast } from '../engine/combat/items-past';
import { legacyYear } from './mode';
import { syncReworks } from './reworks';

import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['CStats', 'Clock', 'Season', 'Stats'] as const;
export function link(env: Env) { $ = env; }

const V = '2612248';   // data/past/ 자료를 바꾸면 올린다 (캐시 갱신)
/** 시작 연도 자료로 바꾸는 파일 */
const START_FILES = new Set(['teams.json', 'players.json', 'cl.json', 'attributes.json', 'attributes-auto.json', 'attributes-auto-v2.json', 'potential.json',
  'reputation.json', 'reputation-auto.json', 'tenures.json', 'overrides.json', 'custom.json', 'loyalty.json', 'traits.json', 'season-template.json', 'sponsors.json', 'champion-pools.json', 'careers.json', 'coaches-auto.json']);
/** 게임 안 연도를 따라 바뀌는 파일. 2026년부터는 지금 자료 */
const ERA_FILES = new Set(['champ-stats.json', 'draft-model.json', 'items.json', 'item-stats.json']);
const ERA_YEARS = [2022, 2023, 2024, 2025];
/** 비워 두는 파일: 2027 스토브리그 공식 흐름 · 실제 결과 기록(results-<연도>.json) */
const EMPTY = /^(stove-2027|results-\d+)\.json$/;
/** 없는 것으로 치는 파일: 2026 솔로 랭크 메타 (메타 = 그해 프로 밴픽률만) */
const GONE = new Set(['soloq-meta.json']);

export const eraOf = (y: number): number => y >= 2026 ? 0 : ERA_YEARS.filter(e => e <= y).at(-1) ?? ERA_YEARS[0]!;
let era: number | null = null;
const eraNow = (): number => era ?? (era = eraOf(legacyYear()));

export function dataFetch(u: string, o?: RequestInit): Promise<Response> {
  const Y = legacyYear(); if (!Y) return fetch(u, o);
  const f = (/^data\/([\w.-]+\.json)(\?.*)?$/.exec(u) || [])[1];
  if (f && GONE.has(f)) return Promise.resolve(new Response('', { status: 404 }));
  if (f && EMPTY.test(f)) return Promise.resolve(new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
  if (f && START_FILES.has(f)) u = `data/past/${Y}/${f}?v=${V}`;
  else if (f && eraNow() && ERA_FILES.has(f)) u = `data/past/era/${eraNow()}/${f}?v=${V}`;
  return fetch(u, o);
}

/** 게임 날짜가 다른 해로 넘어갔으면 그해 경기 자료를 다시 읽는다 */
export function syncEra(): void {
  if (!legacyYear()) return;
  const e = eraOf(+String($.Clock.today()).slice(0, 4)); if (e === eraNow()) return;
  era = e; itemsPast.y = e;
  [$.Stats, $.CStats].forEach((O: any) => { const p0 = O._p || Promise.resolve(); O._p = p0.catch(() => null).then(() => { O._p = null; return O.load(); }); });
  $.CStats._p.then(() => syncReworks($.Clock.today()));   // 다시 읽은 자료에 리메이크 전 챔피언을 다시 얹는다
}

// ── 레거시에만 있는 자료 ──
export const past: { debuts: Dict[]; last: Dict; intl: Dict; exempt: string[]; moves: Dict; old: Dict; patches: Dict; damage: Dict; icons: Dict; names: Dict; patchDays: [string, string][] } = { debuts: [], last: {}, intl: {}, exempt: [], moves: {}, old: {}, patches: {}, damage: {}, icons: {}, names: {}, patchDays: [] };
let ready: Promise<void> | null = null;
/** 신인 · 은퇴 · 국제대회 방식 · 이적 · 그해 대진 연결표. 일정과 선수 자료보다 먼저 읽는다 */
export function pastReady(): Promise<void> {
  const get = (n: string): Promise<Dict> => fetch(`data/past/${n === 'old-champs' || n.startsWith('champ-') || n === 'team-names' ? '' : legacyYear() + '/'}${n}.json?v=${V}`).then(r => r.ok ? r.json() : null).catch(() => null).then(d => d || {});
  return ready ||= Promise.all(['debuts', 'retire', 'intl', 'custom', 'moves', 'brackets', 'old-champs', 'champ-patches', 'champ-damage', 'champ-icons', 'team-names'].map(get)).then(([d, r, i, c, m, b, o, p, dm, ic, nm]) => {
    past.names = nm!.names || {}; past.patchDays = (p!.meta || {}).patches || p!.patches || [];
    past.patches = p!.champs || {}; past.damage = dm!; past.icons = ic!;
    past.old = o!.champs || {};
    past.debuts = d!.players || []; past.last = r!.last || {}; past.intl = i!; past.exempt = (c!.military || {}).exempt || []; past.moves = m!.moves || {};
    const B: Dict = b!.brackets || {}, S = $.Season; S._wire = { ...B };   // 2026 연결표 대신 그해 연결표
    // 진출 팀 수: 연결표에 나오는 정규 시즌 순위(R숫자) 중 가장 큰 값
    Object.entries(B).forEach(([id, w]: [string, any]) => { const n = Math.max(0, ...w.m.flat().map((s: string) => +((/^R(\d+)$/.exec(s) || [])[1] || 0))); if (n) S.Q[id] = n; });
  });
}
