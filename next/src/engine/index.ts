// 경기 엔진 조립 (3.0.0): 옛 index.html이 <script> 순서로 하던 일을 한 함수에서
//   1) 엔진 객체를 모두 빈 객체로 먼저 만든다 (서로 부르는 객체가 많아서, 채우기 전에 이름부터 있어야 한다)
//   2) 옛 파일 순서대로 채운다 — 훅 · 챔피언 등록 · 중계 문구 · 감싸기 순서가 결과를 정한다
//   3) 옛 파일 사이를 잇던 '엔진에 붙이기' 중 아직 한 벌로 합치지 않은 두 개(Kits.tick · Sim.useUlt)를 여기서 잇는다
// 게임 쪽 객체(선수 · 코치 · 패치 · 일정 …)는 받아서 쓴다: 브라우저에서는 게임 전역, 서버 · 시험에서는 대역
import { Rift as RiftMap, MAP } from './map';
import { Vision as VisionC } from './vision';
import { corePart } from './flow/core';
import { wavesPart } from './flow/waves';
import { objcallPart } from './flow/objcall';
import { commentaryPart } from './flow/commentary';
import { sim2Part } from './flow/sim2';
import * as base from './base/index';
import * as combat from './combat/index';

/** 엔진이 부르는 게임 쪽 객체 (없으면 undefined — 옛 코드는 typeof로 확인한다) */
export interface GameEnv {
  Champions?: unknown; Stats?: unknown; Draft?: unknown; Patch?: unknown; Player?: unknown; Cond?: unknown; Coach?: unknown; Style?: unknown;
  Rivalry?: unknown; Schedule?: unknown; Season?: unknown; Traits?: unknown; Mastery?: unknown; G?: unknown;
}
export interface EngineOpts {
  /** 자료 파일 읽기 (와드 자리 등). 없으면 읽지 않는다 */
  fetch?: (url: string) => Promise<{ ok: boolean; json(): Promise<any> }>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Obj = any;

export function createEngine(game: GameEnv, opts: EngineOpts = {}) {
  // 1) 빈 객체
  const Sim: Obj = {}, Sim2: Obj = {};
  const R: Obj = { ...game, Sim, Sim2, ...base.createShells(), ...combat.createShells(Sim2) };
  const Rift: Obj = Object.assign(new RiftMap(), MAP, { init() {} });
  R.Rift = Rift;
  const Vision: Obj = new VisionC(R);
  for (const k of ['RIVER', 'OWN', 'LANE_PTS', 'LIMIT', 'BUSH0'] as const) Vision[k] = (VisionC as Obj)[k];
  R.Vision = Vision;

  // 2) 옛 순서대로 채우기: champstats · lines → matchsim(Sim) · waves → vision → skills · kits · spells → engine2(Sim2) → 전투 13개 → objcall · commentary2/3
  const inst = (M: { install: (e: Obj) => void }) => M.install(R);
  inst(base.ORDER[0][1]); inst(base.ORDER[1][1]);
  Object.assign(Sim, corePart(R));
  Object.assign(Sim, wavesPart(R));
  inst(base.ORDER[2][1]); inst(base.ORDER[3][1]); inst(base.ORDER[4][1]);
  Object.assign(Sim2, sim2Part(R));
  // 3) 옛 engine2.js 끝의 '엔진에 붙이기' 중 남은 두 개 (kit3.js가 이 위를 다시 감싼다)
  const E = (g: Obj) => (g.v3 ? R.Sim3 : Sim2);
  { const kt = R.Kits.tick.bind(R.Kits); R.Kits.tick = (g: Obj) => (g.v2 ? E(g).laneTick(g) : kt(g)); }
  Sim.useUlt = (g: Obj, p: Obj) => { if (!g.v2) return Sim.useUltBase(g, p); p.cd2.R = g.t + E(g).cdReal(p, 'R'); p.ultAt = p.cd2.R; };
  for (const [, M] of combat.ORDER) inst(M);
  Object.assign(Sim, objcallPart(R));
  Object.assign(Sim, commentaryPart(R));

  // 자료: 와드 자리 (옛 vision.js가 읽던 것)
  const ready = opts.fetch
    ? opts.fetch('data/ward-spots.json?v=2612122300').then(r => (r.ok ? r.json() : null)).then(d => { if (d && d.spots) Vision.SD = d.spots; }).catch(() => {})
    : Promise.resolve();
  return { ...R, ready } as Obj;
}
