// @ts-nocheck — 5단계 1차 옮김: 옛 js/champstats.js를 그대로 옮겼다. 엔진 조립이 미리 만든 빈 객체(CStats)를 채운다
// 챔피언별 실제 스탯: 체력 · 방어력 · 마법 저항력 · 공격력 · 공격 속도 · 사거리 · 이동 속도 · 마나 (레벨 성장 + 아이템)
// 데이터: data/champ-base.json · data/item-stats.json (tools/scrape/champ-base.mjs, Riot 게임 파일 기반)
// 한타 피해 = (평타 DPS + 스킬 DPS)를 방어력 · 마저로 줄인 값 ÷ 상대 최대 체력. 엔진의 체력은 0~1 비율 그대로.
import { DMath } from '../../core/dmath';
import { def } from '../combat/def';

export const ENV = ["Sim", "Sim3", "Kits", "Skills", "CStats", "Champions", "G"] as const;

// 옛 코드가 부르는 다른 엔진 객체. 이 파일이 설치될 때 아직 없는 것(뒤 파일이 만드는 Sim 등)은 나중에 link()로 다시 잇는다
let Sim, Sim3, Kits, Skills, CStats, Champions, G;
export const link = (env) => { ({ Sim, Sim3, Kits, Skills, CStats, Champions, G } = env); };

export const install = (env) => {
  link(env);
  def(CStats, {
    base: {}, items: {},
    load() {
      if (!this._p) this._p = Promise.all([
        fetch('data/champ-base.json').then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('data/item-stats.json').then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('data/champ-shields.json').then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('data/skill-fx.json').then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('data/skill-dmg.json').then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('data/champ-clear.json').then(r => r.ok ? r.json() : null).catch(() => null),   // 챔피언별 라인 클리어 계수 (tools/clear-auto.py) → Kits.clearOf
      ]).then(([b, i, sh, fx, dm, cl]) => { if (cl) this.clear = cl.clear; if (dm) this.dmg = dm.champs; if (b) this.base = b.champs; if (i) this.items = i.items; if (sh) this.shields = sh.champs; if (fx) { this.fx = fx.champs; if (typeof Skills !== 'undefined') Skills.cache = {}; } });
      return this._p;
    },
    // 데이터에 아직 없는 새 챔피언: 같은 공격 방식의 평균으로
    avg(type) {
      const k = 'avg' + type; if (this[k]) return this[k];
      const L = Object.values(this.base).filter(b => b.type === type); if (!L.length) return null;
      const o = { res: 'MANA', type, sk: {} };
      ['hp', 'hpL', 'hp5', 'hp5L', 'mp', 'mpL', 'mp5', 'mp5L', 'arm', 'armL', 'mr', 'mrL', 'ad', 'adL', 'as', 'asL', 'asR', 'range', 'ms'].forEach(f => { o[f] = L.reduce((a, b) => a + (b[f] || 0), 0) / L.length; });
      return (this[k] = o);
    },
    of(c) { const b = this.base[c]; if (b) return b; const ch = Champions.byId[c] || {}; return this.avg(ch.attackType === 'RANGED' ? 'RANGED' : 'MELEE'); },   // 기본 스탯이 있으면 바로 (같은 결과)
    grow: L => (L - 1) * (.7025 + .0175 * (L - 1)),     // 라이엇 레벨 성장 공식
    // 스킬 피해 비중 (유형별): 메이지 · 포킹은 스킬이 대부분, 원딜은 평타가 대부분
    SPELL_K: .25,
    SPELL: { tank: .5, bruiser: .55, dive: .98, adc: .45, mage: 1.0, arti: .8, ench: .5 },
    AUTO: { tank: .68, bruiser: .82, dive: .9, adc: 1.42, mage: .3, arti: .25, ench: .4 },   // 메이지 · 포킹은 스킬(실제 피해)이 주력이라 평타 몫은 작게
    // 지금 스탯 (레벨 · 아이템이 바뀔 때만 다시 계산)
    // now()의 캐시 키 (예전 map · join과 같은 문자열을 배열 없이 만든다)
    nowKey(p, AO, X) {
      let k = p.lvl + '|' + (p.vgC ? p.c : ''); const I = p.inv;
      for (let i = 0; i < I.length; i++) k += (i ? ',' : '') + I[i].n;
      if (AO) k += '|AO';
      if (X) { k += '|'; let f = 1; for (const v of Object.values(X)) { k += (f ? '' : ',') + Math.round(v * 100); f = 0; } }
      return k;
    },
    // now() 빠른 확인: 키를 이루는 값(레벨 · 빙의 챔피언 · 아이템 이름들 · 총공세 · v3 영구 스탯)을 그대로 기억해 둔다
    mark(p, AO, X) {
      const I = p.inv, n = p._csn || (p._csn = []); n.length = I.length; for (let i = 0; i < I.length; i++) n[i] = I[i].n;
      p._csl = p.lvl; p._csv = p.vgC ? p.c : ''; p._csa = !!AO; p._csxo = X || null;
      const x = p._csx || (p._csx = []); x.length = 0; if (X) for (const k in X) x.push(k, Math.round(X[k] * 100));
    },
    same(p, AO, X) {
      if (p._csk == null || p._csn === undefined || p._csl !== p.lvl || p._csv !== (p.vgC ? p.c : '') || p._csa !== !!AO || p._csxo !== (X || null)) return false;
      const I = p.inv, n = p._csn; if (n.length !== I.length) return false; for (let i = 0; i < I.length; i++) if (n[i] !== I[i].n) return false;
      if (X) { const x = p._csx; let j = 0; for (const k in X) { if (x[j] !== k || x[j + 1] !== Math.round(X[k] * 100)) return false; j += 2; } if (j !== x.length) return false; }
      return true;
    },
    now(p) {
      const AO = typeof Kits !== 'undefined' && Kits.allout(p), X = p.k3x;   // k3x: v3 영구 스탯 (Kit3.addX)
      if (p._cs && this.same(p, AO, X)) return p._cs;   // 키 문자열을 만들지 않고 지난번 값들과 바로 비교 (같으면 키도 같다)
      const key = this.nowKey(p, AO, X);
      if (p._cs && p._csk === key) { this.mark(p, AO, X); return p._cs; }
      const b = this.of(p.vgC || p.c); if (!b) return null;   // vgC: 빙의 중에도 스탯은 자기 것 (v3 비에고)
      const G = this.grow(p.lvl), it = { hp: 0, ad: 0, ap: 0, arm: 0, mr: 0, as: 0, crit: 0, critD: 0, ms: 0, msP: 0, mp: 0, leth: 0, armPen: 0, mpen: 0, mpenP: 0, mp5: 0, hp5: 0, ls: 0, omni: 0, ah: 0, hsp: 0 };
      let boots = 0;
      p.inv.forEach(i => { const s = this.items[i.n]; if (!s) return; if (i.boots) boots = Math.max(boots, s.ms || 0); Object.keys(it).forEach(k => { if (k !== 'ms' || !i.boots) it[k] += s[k] || 0; }); });
      const ad0 = b.ad + b.adL * G, bonusAS = b.asL * G + it.as;
      const s = {
        maxHP: b.hp + b.hpL * G + it.hp, arm: b.arm + b.armL * G + it.arm, mr: b.mr + b.mrL * G + it.mr,
        ad: ad0 + it.ad, bonusAD: it.ad, ap: it.ap, as: Math.min(2.5, b.as + (b.asR || b.as) * bonusAS / 100), crit: Math.min(1, it.crit / 100), critX: .75 + it.critD / 100,   // 치명타 추가 피해 (기본 75%, 무한의 대검 +30%)
        leth: it.leth, armPen: it.armPen / 100, mpen: it.mpen, mpenP: it.mpenP / 100,
        ms: (b.ms + boots + it.ms) * (1 + it.msP / 100), mpMax: b.res === 'MANA' ? b.mp + b.mpL * G + it.mp : 0, mp5: (b.mp5 + b.mp5L * G) * (1 + it.mp5 / 100),
        // v3에서 쓰는 것: 체력 재생(5초당) · 흡혈 · 모든 피해 흡혈 · 스킬 가속 · 회복 및 보호막 효과
        hp5: (b.hp5 + b.hp5L * G) * (1 + it.hp5 / 100), ls: it.ls / 100, omni: it.omni / 100, ah: it.ah, hsp: it.hsp / 100,
      };
      if (X) {   // v3 영구 스탯: 추가 체력 · 공격력 · 주문력 · 방어 · 마저 · 마나 · 공속(%) · 이속
        s.maxHP += X.hp || 0; s.ad += X.ad || 0; s.bonusAD += X.ad || 0; s.ap += X.ap || 0; s.arm += X.arm || 0; s.mr += X.mr || 0; if (s.mpMax) s.mpMax += X.mp || 0;
        if (X.as) s.as = Math.min(2.5, s.as + (b.asR || b.as) * X.as / 100); if (X.ms) s.ms += X.ms;
      }
      // 크산테 총공세: 방어력 · 마저가 추가 방어 · 마저의 85%만큼 줄고, 공격 속도 40/60/80% · 추가 방어구 관통 50% (대략 방어 관통 35%)
      if (AO) {
        const bArm = s.arm - (b.arm + b.armL * G), bMr = s.mr - (b.mr + b.mrL * G), rk = Math.min(3, Math.max(1, Math.floor((p.lvl - 1) / 5)));
        s.aoB = .01 + bArm / 100 * .01 + bMr / 100 * .01;   // 총공세 추가 피해: 평타 · 스킬마다 대상 최대 체력의 1% (+ 추가 방어 · 마저 100당 1%)
        s.arm = Math.max(0, s.arm - bArm * .85); s.mr = Math.max(0, s.mr - bMr * .85);
        s.as = Math.min(2.5, s.as + b.as * [.4, .6, .8][rk - 1]); s.armPen = Math.min(.6, s.armPen + .35);
      }
      // 스킬 피해 종류 비중 (스킬 데이터의 피해 종류로)
      const dm = Object.values(b.sk || {}).map(x => x.dmg).filter(Boolean), mag = dm.length ? dm.filter(x => /MAGIC/.test(x)).length / dm.length : .5;
      s.magic = mag;
      p._cs = s; p._csk = key; this.mark(p, AO, X); return s;
    },
    // 평타에 붙는 스킬 (스킬 데이터 설명의 'basic attacks ... on-hit / bonus damage for N seconds'): 쓰면 지속 동안 평타마다 그 스킬 피해가 붙는다
    //  d 지속(엔진 초, 실제의 절반) · e 평타 몇 번에 한 번(1 = 매번) · always 패시브처럼 늘 · rep 평타를 대신한다 (아지르 병사 · 제리 Q)
    // 스킬 랭크: v2는 레벨에 따라 Q · W · E가 똑같이 오른다. v3 경기 중이면 챔피언 선마 순서대로 (js/combat3.js Sim3.rank)
    rankOf(p, key) {
      if (typeof Sim3 !== 'undefined' && typeof Sim !== 'undefined' && Sim.cur3) return Sim3.rank(p, key);
      return key === 'R' ? Math.min(3, Math.max(1, Math.floor((p.lvl - 1) / 5))) : Math.min(5, Math.max(1, Math.ceil(p.lvl / 3.6)));
    },
    OH: { Azir: { W: { d: 5, e: 1, rep: 1 } }, Zeri: { Q: { always: 1, e: 1, rep: 1 } }, KogMaw: { W: { d: 4, e: 1 } }, MasterYi: { E: { d: 2.5, e: 1 } },
      Varus: { W: { always: 1, e: .33 } }, Vayne: { W: { always: 1, e: 1 / 3 } }, Vi: { W: { always: 1, e: 1 / 3 } }, Teemo: { E: { always: 1, e: 1 } },
      Gwen: { E: { d: 2, e: 1 } }, Shen: { Q: { d: 4, e: .5 } }, Sett: { Q: { d: 2.5, e: .6 } }, Udyr: { Q: { d: 2, e: .6 } }, Yunara: { Q: { d: 3, e: 1 } },
      Shyvana: { W: { d: 1.5, e: 1 } }, Ivern: { W: { d: 1.5, e: .5 } } },
    ohOn(a, key) { const c = (this.OH[a.c] || {})[key]; return !!c && (c.always || (a.oh && a.oh[key] > (typeof Sim !== 'undefined' ? Sim.T ?? 0 : 0))); },
    // 1초 동안 a가 v에게 주는 피해 (v 최대 체력 대비 비율). 마나가 바닥나면 스킬 피해가 크게 준다
    hit(a, v) {
      const A = this.now(a), V = this.now(v); if (!A || !V) return null;
      let auto = A.ad * A.as * (1 + A.crit * A.critX) * this.AUTO[a.kind], ohP = 0, ohM = 0, ohT = 0;
      const OH = this.OH[a.c];
      if (OH) for (const [key, c] of Object.entries(OH)) {
        if (!this.ohOn(a, key)) continue;
        const d = this.skillDmg(a, key, v); if (!d) continue;
        const n = A.as * c.e * Math.max(1, this.AUTO[a.kind]);                  // 평타 횟수 (원딜 보정 배율은 그대로)
        ohP += (d.p || 0) * n; ohM += (d.m || 0) * n; ohT += (d.t || 0) * n;
        if (c.rep) auto = 0;                                                    // 병사 · Q가 평타를 대신한다
      }
      const oom = A.mpMax && (a.mpCur ?? A.mpMax) < A.mpMax * .1;
      const spell = this.SPELL_K * this.SPELL[a.kind] * (9 * a.lvl + .6 * A.ap + .35 * A.bonusAD + 20) * (oom ? .35 : 1);   // 스킬 피해는 이제 스킬을 쓸 때 실제로 (Kits.deal) — 여기는 패시브 · 자잘한 효과 몫만
      const ao = A.aoB ? A.aoB * V.maxHP * (A.as * this.AUTO[a.kind] + .35) : 0;   // 총공세: 평타마다 + 스킬 몇 번
      const phys = auto + ao + ohP + spell * (1 - A.magic), mag = spell * A.magic + ohM;
      const ea = Math.max(0, V.arm * (1 - A.armPen) - A.leth), em = Math.max(0, V.mr * (1 - A.mpenP) - A.mpen);
      return (phys * 100 / (100 + ea) + mag * 100 / (100 + em) + ohT) / V.maxHP;
    },
    // 평타 사거리 → 맵 % (맵 가로 약 14,900 = 100%). 아이콘 몸집(서로 닿는 거리 약 3.6)을 더한 실제 거리
    //  근접 125 → 3.6 · 175 → 3.9 · 원딜 550 → 6.4 · 650 → 7.1. 메이지 · 포킹은 스킬 사거리(중간값의 80%, 최대 1000)
    range(p) {
      const b = this.of(p.c); if (!b) return null;
      let R = b.range;
      if (p.kind === 'mage' || p.kind === 'arti') { const rs = Object.values(b.sk || {}).map(x => x.range).filter(x => x && x > 300 && x < 3000).sort((x, y) => x - y); if (rs.length) R = Math.max(R, Math.min(1000, rs[Math.floor(rs.length / 2)] * .8)); }
      return 3.6 + Math.max(0, R - 125) / 150;
    },
    // 보호막: 그 스킬이 주는 보호막 (받는 사람 최대 체력 대비 비율) · 지속(초). 없으면 null
    shields: {}, fx: {}, dmg: {},
    // 데이터에 '지속시간 동안 전부 맞았을 때 합계'로 들어 있는 스킬: 한 교전에서 실제로 맞는 비율 (베타 제보: 직스 · 럼블 · 레넥톤 · 사이온 · 오른 딜이 비정상적으로 높았다)
    ADJ: { Leblanc: { Q: .7, E: .75, R: .65 }, Ziggs: { Q: .6, E: .25, W: .5 }, Renekton: { R: .3 }, Rumble: { Q: .24, E: .55, R: .5 }, Ornn: { Q: .5, W: .3, E: .55, R: .45 }, Sion: { Q: .3, W: .3, E: .55, R: .35 },
      // 여러 번 나눠 맞거나 오래 깔리는 스킬 (데이터는 끝까지 다 맞은 합계 · 최대 충전 · 최대 거리 기준) — 실제 경기에서 보통 맞는 몫으로 (1.0 전 점검)
      Fiddlesticks: { R: .45 }, Nunu: { R: .5 }, AurelionSol: { Q: .4 }, Briar: { E: .5 }, Viktor: { R: .45 }, Gangplank: { R: .35 }, Nasus: { R: .3 }, Corki: { W: .6 },
      Kennen: { R: .6 }, Gwen: { R: .6 }, Sejuani: { W: .55 }, Nidalee: { Q: .6 }, Morgana: { R: .8 }, Samira: { R: .7 }, Zoe: { Q: .8 } },   // 세주아니 W: 두 번 휘두르기를 한 번에 최대 체력 12% · 니달리 Q: 최대 거리 피해 (전체 점검)
    // 스킬 한 방의 피해 (data/skill-dmg.json, 현재 랭크 · 스탯 · 대상 체력으로): { p 물리, m 마법, t 고정 } (실제 수치)
    skillDmg(p, key, v) {
      const d = (p.dmgOv && p.dmgOv[key]) || (this.dmg[p.c] || {})[key], A = this.now(p), V = this.now(v), b = this.of(p.vgC || p.c); if (!d || !A || !V || !b) return null;   // dmgOv: 선수별 덮어쓰기 (사일러스 강탈)
      const rank = this.rankOf(p, key), at = x => Array.isArray(x) ? x[Math.min(x.length, rank) - 1] : x;
      const G = this.grow(p.lvl), AO = typeof Kits !== 'undefined' && Kits.allout(p), keep = AO ? 1 / .15 : 1;   // 총공세 중에도 계수용 추가 방어 · 마저는 그대로
      const st = { ap: A.ap, ad: A.ad, bad: A.bonusAD, hp: A.maxHP, bhp: A.maxHP - (b.hp + b.hpL * G), arm: A.arm, barm: Math.max(0, A.arm - (b.arm + b.armL * G)) * keep, bmr: Math.max(0, A.mr - (b.mr + b.mrL * G)) * keep, mp: A.mpMax };
      const tHP = V.maxHP, tCur = Math.max(0, v.hp) * tHP;
      let amt = at(d.b) || 0;
      for (const [val, k, ex] of d.r) {
        let pc = at(val); if (ex) for (const [ek, ev] of Object.entries(ex)) pc += ev / 100 * (st[ek] || 0);
        amt += pc / 100 * (k === 'tmax' ? tHP : k === 'tmiss' ? tHP - tCur : k === 'tcur' ? tCur : (st[k] || 0));
      }
      amt *= (d.n || 1) * ((this.ADJ[p.c] || {})[key] ?? 1);   // 나눠 맞는 스킬 보정 (데이터가 지속시간 전체 합계)
      return d.t === 'p' ? { p: amt } : d.t === 't' ? { t: amt } : d.t === 'x' ? { p: amt / 2, m: amt / 2 } : { m: amt };
    },
    shield(p, key, to = p) {
      const d = (this.shields[p.c] || {})[key], A = this.now(p), T = this.now(to), b = this.of(p.c); if (!d || !A || !T) return null;
      const rank = this.rankOf(p, key), at = v => Array.isArray(v) ? v[Math.min(v.length, rank) - 1] : v;
      const G = this.grow(p.lvl), baseHP = b.hp + b.hpL * G, baseArm = b.arm + b.armL * G, baseMR = b.mr + b.mrL * G;
      const st = { ap: A.ap, ad: A.ad, bad: A.bonusAD, hp: A.maxHP, bhp: A.maxHP - baseHP, arm: A.arm - baseArm, mr: A.mr - baseMR, mp: A.mpMax };
      const amt = at(d.b) + d.r.reduce((a, [v, t]) => a + at(v) / 100 * (st[t] || 0), 0);
      return amt > 0 ? { v: amt / T.maxHP, dur: d.dur } : null;
    },
    // 이동 속도 배율 (345 = 1)
    speed(p) { const s = this.now(p); return s ? s.ms / 345 : 1; },
    // 스킬 소모 (현재 레벨의 랭크)
    cost(p, key) {
      const b = this.of(p.c), s = b && b.sk && b.sk[key]; if (!s || !s.cost || (s.resource && !/MANA/.test(s.resource))) return 0;
      const rank = this.rankOf(p, key);
      return s.cost[rank - 1] || s.cost[0] || 0;
    },
    // 스킬 재사용 대기 (초, 현재 랭크)
    cd(p, key) {
      const b = this.of(p.c), s = b && b.sk && b.sk[key]; if (!s || !s.cd) return null;
      const rank = this.rankOf(p, key);
      return s.cd[rank - 1] || s.cd[0];
    },
  });
};
