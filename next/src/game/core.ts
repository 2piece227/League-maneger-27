// 능력치 · 정체성 · 감독 · 일정 · 로스터 · 챔피언 · 특성 · 대진 · 커리어 · 선수 · 경기 결과 · 통계 (3.0.0 7단계): 옛 js/attributes.js + identity.js + manager.js + schedule.js + roster.js + champions.js + traits.js + fixtures.js + career.js + player.js + match.js + stats.js + champstats.js
//   게임의 바탕 객체들. 뒤 파일들이 감싸는 것은 그 파일 쪽에서 (옮긴 모듈은 flags로 한 벌). 화면(Views · render)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
import type { Team, LeagueEvent, ScheduledMatch, Player as PlayerT, PlayerHit } from '../types/game';
import * as Res from '../rules/residency';
import { likeChamp, startS12 } from '../legacy/items';
import { legacyYear } from '../legacy/mode';
import { dataFetch, pastReady } from '../legacy/source';
import { released } from '../legacy/timeline';
import { rulesAt } from '../rules';
import { openProfile, openResume, showCalendar, showCompare, showCondition, showFixtures, showMatchHistory, showNextMatch, showOpponent, showOtherTeams, showPlayTime, showProfile, showRecord, showReputation, showRoster, showSaves, showSettings, showStandings } from '../ui/react';
import type { Dict } from '../engine/types';
import type { Env } from '../core/env';
let $ = {} as Env;
export const ENV = ['$', '$$', 'App', 'Avatar', 'Awards', 'Board', 'Bonus', 'CStats', 'Clock', 'Coach', 'CompResults', 'Cond', 'Contract', 'CupDraft', 'Draft', 'Engine', 'Faces', 'Fame', 'Fantasy', 'Fmt', 'FzAI', 'G', 'GameStubs', 'Growth', 'Icons', 'Inbox', 'Kits', 'LPL', 'Lapse', 'Life', 'Mastery', 'Meet', 'Mutual', 'Neg', 'Packs', 'Patch', 'Persona', 'Play', 'Portal', 'Rel', 'Retired', 'Rivalry', 'Router', 'SaveSystem', 'Season', 'SetUI', 'Settings', 'Sim', 'Sim3', 'Skills', 'SoloQ', 'Squad', 'Store', 'Style', 'Trade', 'Training', 'Transfer', 'UI', 'Views', 'World'] as const;
export function link(env: Env) { $ = env; }

// ---------- js/attributes.js ----------
export const Attributes: Dict = {
  DEFAULT: 10,

  // 저장 키(physical/macro/mental/role)는 예전 세이브와 호환되게 유지한다
  groups: {
    physical: { label: '기술', w: .4, keys: { mechanics: '피지컬', laning: '라인전', farming: '성장', reflex: '반응속도' } },
    macro: { label: '운영', w: .3, keys: { mapAwareness: '맵 리딩', rotation: '합류·로테이션', objective: '오브젝트 판단', vision: '시야', teamfight: '한타' } },
    mental: { label: '멘탈', w: .1, keys: { composure: '침착함', focus: '집중력' } },
  },
  ROLE_W: .2,
  role: {
    TOP: { splitPush: '스플릿', durability: '버티기' },
    JGL: { pathing: '동선', smite: '강타' },
    MID: { roaming: '로밍', crack: '크랙 플레이' },
    BOT: { lateCarry: '후반 캐리', survival: '생존' },
    SUP: { engage: '이니쉬', protect: '보호' },
  },
  // 포지션별로 계산에서 빼는 능력치: 정글은 라인전, 서폿은 성장
  SKIP: { JGL: ['laning'], SUP: ['farming'] },
  // 포지션 1위의 원점수 → OVR 99 (기인·캐니언·쵸비·페이즈·케리아)
  REF: { TOP: 19.34, JGL: 19.65, MID: 19.67, BOT: 19.39, SUP: 19.80 },

  hidden: { consistency: '꾸준함', ambition: '야망', loyalty: '충성도', potential: '잠재력' },
  INJURY: .002, // 부상 위험: 모든 선수 공통 (경기당 확률). TODO: 경기 엔진에서 사용

  // 나이에 따라 깎이는 능력치 / 오르는 능력치
  AGE_DOWN: ['mechanics', 'laning', 'reflex'],
  AGE_UP: ['mapAwareness', 'rotation', 'objective', 'vision', 'teamfight'],

  create(role: string) {
    const v = this.DEFAULT, pick = (obj: any) => Object.fromEntries(Object.keys(obj).map((k) => [k, v]));
    return { physical: pick(this.groups.physical.keys), macro: pick(this.groups.macro.keys), mental: pick(this.groups.mental.keys), role: pick(this.role[role] || {}), hidden: pick(this.hidden) };
  },

  // 산정표 형식 {t:[피지컬,라인전,성장,반응], o:[맵리딩,합류,오브젝트,시야,한타], m:[침착,집중], s:[특화1,특화2]} → 능력치
  fromSheet(x: any, role: string) {
    const zip = (keys: any, vals: number[]) => Object.fromEntries(Object.keys(keys).map((k, i) => [k, vals[i] ?? this.DEFAULT]));
    const a = this.create(role);
    a.physical = zip(this.groups.physical.keys, x.t); a.macro = zip(this.groups.macro.keys, x.o);
    a.mental = zip(this.groups.mental.keys, x.m); a.role = zip(this.role[role] || {}, x.s);
    Object.assign(a.hidden, x.h || {});
    return a;
  },

  // 생성 선수: 현재 기량(ca, 1~20) 주변으로 능력치를 흩뿌린다. pa = 잠재력. r: 시드 고정 난수
  generate(role: string, ca: number, pa: number, r: any) {
    const near = () => Math.max(1, Math.min(20, Math.round((ca + (r() - .5) * 6) * 10) / 10));
    const pick = (obj: any) => Object.fromEntries(Object.keys(obj).map((k) => [k, near()]));
    const hidden = Object.fromEntries(Object.keys(this.hidden).map((k) => [k, Math.round(4 + r() * 14)]));
    hidden.potential = Math.round(pa);
    const a: Dict = { physical: pick(this.groups.physical.keys), macro: pick(this.groups.macro.keys), mental: pick(this.groups.mental.keys), role: pick(this.role[role] || {}), hidden };
    if (role === 'SUP') a.physical.farming = Math.max(1, Math.round(ca * .4)); // 서폿은 성장이 낮다
    if (role === 'JGL') a.physical.laning = Math.max(1, Math.round(ca * .5));
    return a;
  },

  // 예전 스키마 세이브 → 빠진 능력치는 같은 분류의 평균으로 채우고 없어진 키는 버린다
  fix(a: any, role: string) {
    if (!a) return this.create(role);
    const fill = (keys: any, vals: any = {}) => {
      const known = Object.values(vals).filter((v: any) => typeof v === 'number'), avg = known.length ? known.reduce((s: number, v: any) => s + v, 0) / known.length : this.DEFAULT;
      return Object.fromEntries(Object.keys(keys).map((k) => [k, vals[k] ?? Math.round(avg * 10) / 10]));
    };
    const rv = Object.values(a.role || {}), ravg = rv.length ? (rv.reduce((s: any, v: any) => s + v, 0) as any) / rv.length : this.DEFAULT;
    const role2 = Object.fromEntries(Object.keys(this.role[role] || {}).map((k) => [k, (a.role || {})[k] ?? Math.round(ravg * 10) / 10]));
    const hid = Object.fromEntries(Object.keys(this.hidden).map((k) => [k, (a.hidden || {})[k] ?? this.DEFAULT]));
    return { physical: fill(this.groups.physical.keys, a.physical), macro: fill(this.groups.macro.keys, a.macro), mental: fill(this.groups.mental.keys, a.mental), role: role2, hidden: hid };
  },

  // 원점수 = 0.4·기술평균 + 0.3·운영평균 + 0.1·멘탈평균 + 0.2·특화평균
  raw(a: any, role: string) {
    const skip = this.SKIP[role] || [];
    const avg = (vals: any, keys: string[]) => { let s = 0, n = 0; for (const k of keys) { if (skip.includes(k)) continue; s += vals?.[k] ?? this.DEFAULT; n++; } return s / (n || 1); };   // 배열을 만들지 않고 같은 순서로 더한다 (결과 같음)
    const g = this.groups;
    return g.physical.w * avg(a.physical, Object.keys(g.physical.keys)) + g.macro.w * avg(a.macro, Object.keys(g.macro.keys))
      + g.mental.w * avg(a.mental, Object.keys(g.mental.keys)) + this.ROLE_W * avg(a.role, Object.keys(this.role[role] || a.role || {}));
  },
  // OVR = 원점수 / 포지션 1위 원점수 × 99
  overall(a: any, role: string) {
    const ref = this.REF[role] || 19.5;
    return Math.max(1, Math.min(99, this.ovrFree(a, role)));
  },
  // 상한 없는 OVR (판타지 카드: 강화 · ICON으로 99를 넘을 수 있다)
  ovrFree(a: any, role: string) { return Math.max(1, Math.round(this.raw(a, role) / (this.REF[role] || 19.5) * 99)); },
  // OVR 목표값 → 그 근처 현재 기량(1~20). 기록이 없는 실명 선수 능력치를 만들 때 쓴다
  caFor(ovr: number, role: string) { return (this.REF[role] || 19.5) * ovr / 99; },

  // 현재 기량·잠재력을 별 5개로 (1~20 → ★1~5)
  stars(v: number) { return Math.max(1, Math.min(5, Math.round(v / 4))); },
  starText(v: number) { const n = this.stars(v); return '★'.repeat(n) + '☆'.repeat(5 - n); },
};

// ---------- js/identity.js ----------
export const Ident: Dict = {
  rng(seed: string) {
    let h = 2166136261 >>> 0; for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    let a = h;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  },
  pick(r: any, a: any) { return a[Math.floor(r() * a.length)]; },

  // 국적별 이름표: [성, 이름] (본명은 Leaguepedia 표기처럼 "성 이름", 한국 · 중국은 원어 이름도)
  KO: {
    fam: [['Kim', '김'], ['Lee', '이'], ['Park', '박'], ['Choi', '최'], ['Jung', '정'], ['Kang', '강'], ['Cho', '조'], ['Yoon', '윤'], ['Jang', '장'], ['Lim', '임'], ['Han', '한'], ['Oh', '오'], ['Seo', '서'], ['Shin', '신'], ['Kwon', '권'], ['Hwang', '황'], ['Ahn', '안'], ['Song', '송'], ['Yoo', '유'], ['Hong', '홍'], ['Jeon', '전'], ['Moon', '문'], ['Baek', '백'], ['Noh', '노']],
    given: [['Cheol-su', '철수'], ['Yeong-ho', '영호'], ['Min-jun', '민준'], ['Seo-jun', '서준'], ['Do-yun', '도윤'], ['Ye-jun', '예준'], ['Si-u', '시우'], ['Ha-jun', '하준'], ['Ji-ho', '지호'], ['Jun-seo', '준서'], ['Geon-u', '건우'], ['Hyeon-u', '현우'], ['U-jin', '우진'], ['Ji-hun', '지훈'], ['Seon-u', '선우'], ['Yeon-u', '연우'], ['Jeong-u', '정우'], ['Seung-u', '승우'], ['Seung-hyeon', '승현'], ['Min-jae', '민재'], ['Hyeon-jun', '현준'], ['Ji-hwan', '지환'], ['Dong-hyeon', '동현'], ['Jae-won', '재원'], ['Tae-yun', '태윤'], ['Seong-min', '성민'], ['Jun-hyeok', '준혁'], ['Min-seok', '민석'], ['Gyu-min', '규민'], ['Tae-hun', '태훈'], ['Su-hwan', '수환'], ['Chan-yeong', '찬영'], ['Ju-won', '주원'], ['Dong-ha', '동하']],
  },
  CN: {
    fam: [['Wang', '王'], ['Li', '李'], ['Zhang', '张'], ['Liu', '刘'], ['Chen', '陈'], ['Yang', '杨'], ['Zhao', '赵'], ['Huang', '黄'], ['Zhou', '周'], ['Wu', '吴'], ['Xu', '徐'], ['Sun', '孙'], ['Hu', '胡'], ['Zhu', '朱'], ['Gao', '高'], ['Lin', '林'], ['He', '何'], ['Guo', '郭'], ['Ma', '马'], ['Luo', '罗'], ['Tang', '唐'], ['Song', '宋']],
    given: [['Hao-Ran', '浩然'], ['Zi-Xuan', '子轩'], ['Yu-Hang', '宇航'], ['Jun-Jie', '俊杰'], ['Hao-Yu', '浩宇'], ['Yi-Fan', '一帆'], ['Tian-Yu', '天宇'], ['Ming-Hao', '明浩'], ['Jia-Hao', '嘉豪'], ['Wen-Bo', '文博'], ['Zhi-Hao', '志豪'], ['Yu-Xuan', '宇轩'], ['Rui', '睿'], ['Kai', '凯'], ['Chen-Xi', '晨曦'], ['Bo-Wen', '博文'], ['Si-Yuan', '思远'], ['Xin-Yu', '鑫宇'], ['Jun-Hao', '俊豪'], ['Zi-Hao', '子豪'], ['Yi-Chen', '奕辰'], ['Peng', '鹏']],
  },
  // 서양 · 기타: [이름들, 성들] — 본명은 "이름 성"
  WEST: {
    en: [['James', 'John', 'Michael', 'David', 'Daniel', 'Matthew', 'Ryan', 'Tyler', 'Kevin', 'Jason', 'Brandon', 'Andrew', 'Ethan', 'Noah', 'Lucas', 'Nathan', 'Jacob', 'Alex', 'Chris', 'Kyle', 'Logan', 'Owen'],
      ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Miller', 'Davis', 'Wilson', 'Anderson', 'Taylor', 'Thomas', 'Moore', 'Martin', 'Walker', 'Hall', 'Young', 'King', 'Wright', 'Scott', 'Baker', 'Carter', 'Mitchell']],
    fr: [['Lucas', 'Hugo', 'Louis', 'Théo', 'Nathan', 'Mathis', 'Enzo', 'Raphaël', 'Arthur', 'Maxime', 'Antoine', 'Julien', 'Clément', 'Quentin'],
      ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau', 'Simon', 'Laurent', 'Lefebvre', 'Michel']],
    es: [['Pablo', 'Javier', 'Alejandro', 'Daniel', 'Adrián', 'Álvaro', 'Sergio', 'Carlos', 'Diego', 'Marcos', 'Hugo', 'Iván'],
      ['García', 'Martínez', 'López', 'Sánchez', 'Pérez', 'Gómez', 'Fernández', 'Ruiz', 'Díaz', 'Moreno', 'Romero', 'Navarro']],
    de: [['Lukas', 'Leon', 'Jonas', 'Finn', 'Paul', 'Felix', 'Maximilian', 'Niklas', 'Tim', 'Jan', 'Moritz', 'Tobias'],
      ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Hoffmann', 'Schulz', 'Koch', 'Richter']],
    pl: [['Jakub', 'Kacper', 'Szymon', 'Mateusz', 'Filip', 'Bartosz', 'Michał', 'Piotr', 'Kamil', 'Paweł', 'Adam', 'Wiktor'],
      ['Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kowalczyk', 'Kamiński', 'Lewandowski', 'Zieliński', 'Szymański', 'Woźniak', 'Dąbrowski', 'Mazur']],
    dk: [['Mads', 'Rasmus', 'Emil', 'Oscar', 'William', 'Mikkel', 'Jonas', 'Magnus', 'Frederik', 'Christian'],
      ['Jensen', 'Nielsen', 'Hansen', 'Pedersen', 'Andersen', 'Christensen', 'Larsen', 'Sørensen', 'Rasmussen', 'Madsen']],
    se: [['Erik', 'Oscar', 'William', 'Elias', 'Viktor', 'Axel', 'Hugo', 'Filip', 'Linus', 'Albin'],
      ['Andersson', 'Johansson', 'Karlsson', 'Nilsson', 'Eriksson', 'Larsson', 'Olsson', 'Persson', 'Svensson', 'Gustafsson']],
    nl: [['Lars', 'Daan', 'Sem', 'Milan', 'Thomas', 'Ruben', 'Jesse', 'Bram', 'Thijs', 'Wout'],
      ['De Jong', 'Jansen', 'Peeters', 'Janssens', 'Maes', 'Visser', 'Smit', 'Bakker', 'Mertens', 'Willems']],
    it: [['Luca', 'Marco', 'Matteo', 'Alessandro', 'Lorenzo', 'Andrea', 'Davide', 'Simone', 'Riccardo', 'Federico'],
      ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco']],
    pt: [['Gabriel', 'Lucas', 'Matheus', 'Rafael', 'Pedro', 'Felipe', 'Gustavo', 'Bruno', 'Thiago', 'João'],
      ['Silva', 'Santos', 'Oliveira', 'Souza', 'Costa', 'Pereira', 'Almeida', 'Ferreira', 'Rodrigues', 'Carvalho']],
    vn: [['Minh', 'Anh', 'Duc', 'Huy', 'Khoa', 'Long', 'Nam', 'Phuc', 'Quang', 'Tuan', 'Bao', 'Hieu'],
      ['Nguyen', 'Tran', 'Le', 'Pham', 'Hoang', 'Phan', 'Vu', 'Dang', 'Bui', 'Do']],
    jp: [['Haruto', 'Yuto', 'Sota', 'Riku', 'Ren', 'Kaito', 'Daiki', 'Takumi', 'Kenta', 'Shota'],
      ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato']],
    tr: [['Emre', 'Burak', 'Mert', 'Can', 'Kaan', 'Arda', 'Ege', 'Yusuf', 'Berk', 'Efe'],
      ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan']],
    gr: [['Giorgos', 'Nikos', 'Dimitris', 'Kostas', 'Giannis', 'Christos', 'Panagiotis', 'Vasilis'],
      ['Papadopoulos', 'Pappas', 'Georgiou', 'Nikolaou', 'Dimitriou', 'Ioannou', 'Vlachos', 'Konstantinou']],
    cz: [['Jakub', 'Jan', 'Tomáš', 'Matěj', 'Ondřej', 'Lukáš', 'Vojtěch', 'Adam'],
      ['Novák', 'Svoboda', 'Novotný', 'Dvořák', 'Černý', 'Procházka', 'Kučera', 'Veselý']],
  },
  LANG: {
    'United States': 'en', 'Canada': 'en', 'United Kingdom': 'en', 'England': 'en', 'Scotland': 'en', 'Wales': 'en', 'Ireland': 'en', 'Australia': 'en', 'New Zealand': 'en',
    'France': 'fr', 'Spain': 'es', 'Argentina': 'es', 'Mexico': 'es', 'Chile': 'es', 'Peru': 'es', 'Colombia': 'es', 'Germany': 'de', 'Austria': 'de', 'Switzerland': 'de',
    'Poland': 'pl', 'Denmark': 'dk', 'Norway': 'dk', 'Sweden': 'se', 'Finland': 'se', 'Netherlands': 'nl', 'Belgium': 'nl', 'Italy': 'it', 'Portugal': 'pt', 'Brazil': 'pt',
    'Vietnam': 'vn', 'Japan': 'jp', 'Turkey': 'tr', 'Greece': 'gr', 'Cyprus': 'gr', 'Czech Republic': 'cz', 'Czechia': 'cz', 'Slovakia': 'cz',
  },
  // 국적 → { realName, nativeName }
  name(nation: string, r: any) {
    if (nation === 'South Korea') { const f = this.pick(r, this.KO.fam), g = this.pick(r, this.KO.given); return { realName: `${f[0]} ${g[0]}`, nativeName: f[1] + g[1] }; }
    if (['China', 'Taiwan', 'Hong Kong', 'Macau'].includes(nation)) { const f = this.pick(r, this.CN.fam), g = this.pick(r, this.CN.given); return { realName: `${f[0]} ${g[0]}`, nativeName: f[1] + g[1] }; }
    const [first, last] = this.WEST[this.LANG[nation] || 'en'];
    if (this.LANG[nation] === 'vn') return { realName: `${this.pick(r, last)} ${this.pick(r, ['Van', 'Duc', 'Minh', 'Quoc', 'Thanh'])} ${this.pick(r, first)}`, nativeName: '' };
    return { realName: `${this.pick(r, first)} ${this.pick(r, last)}`, nativeName: '' };
  },
  // ref 날짜에 age살이 되는 생년월일 (그 해 안에서 날짜는 난수)
  birth(age: number, ref: string, r: any) {
    const [y, m, d] = ref.split('-').map(Number), base = Date.UTC(y! - age - 1, m! - 1, d) + 86400000;   // ref에 정확히 age살 (다음 생일 전)
    const t = new Date(base + Math.floor(r() * 364) * 86400000);
    return t.toISOString().slice(0, 10);
  },
  // 국적이 빈 선수: Leaguepedia 문서 이름의 본명 "Lime (Zhang Xing-Che)" → 본명 · 성으로 국적, 없으면 소속 리그(LPL 중국 · LCK 한국)
  //   (예전에는 국적이 비면 영어 가상 이름이 붙었다 — 베타 제보: AL 2군 Lime이 'Ethan Mitchell')
  guess(p: any, league?: string) {
    if (p.nation) return;
    const m = /\(([^)]+)\)\s*$/.exec(p.sourcePage || '');
    if (m && /^[A-Z][a-z]+ [A-Z][a-z]+(-[A-Za-z]+)?$/.test((m[1] as any))) {
      const fam = m[1]!.split(' ')[0];
      if (!p.realName) p.realName = m[1];
      if (this.KO.fam.some((f: string[]) => f[0] === fam)) p.nation = 'South Korea'; else if (this.CN.fam.some((f: string[]) => f[0] === fam)) p.nation = 'China';
    }
    if (!p.nation) {
      const tid = p.team || '', t = (typeof $.App !== 'undefined' && $.App.db && $.App.db.teams || []).find((x) => x.id === tid || tid.startsWith(x.id + '-') || tid.replace(/-(young|youth-team|academy)$/, '') === x.id);
      const lg = league || (t ? t.league : /young|youth/.test(tid) ? 'LPL' : '');
      if (lg === 'LPL') p.nation = 'China'; else if (lg === 'LCK') p.nation = 'South Korea';
    }
    if (p.nation) p.nationGuess = true;
  },
  // 빈 칸만 채운다. opt: { ref: 기준일, age: 기준일 나이, level: 'first' | 'cl' }. 실명 선수는 Clock.START 기준으로 고정
  fill(p: any, opt: any = {}) {
    if (!p) return p;
    const r = this.rng('id:' + p.id);
    if (!p.birthdate) {
      const age = opt.age ?? p.age0 ?? p.age ?? (p.role === 'COACH' ? 27 + Math.floor(r() * 11) : opt.level === 'cl' ? 17 + Math.floor(r() * 4) : 19 + Math.floor(r() * 5));
      p.birthdate = this.birth(age, opt.ref || $.Clock.START, r); p.synth = true;
    }
    this.guess(p, opt.league);
    if (!p.realName && !p.nativeName) { Object.assign(p, this.name(p.nation, this.rng('nm:' + p.id + ':' + (p.nation || '')))); p.synthName = true; }
    return p;
  },
};

// ---------- js/manager.js ----------
export const Manager: Dict = {
  // 국적 → 기본 사용 언어
  NATIONS: [
    ['South Korea', 'ko'], ['China', 'zh'], ['Taiwan', 'zh'], ['Vietnam', 'vi'], ['Japan', 'ja'],
    ['United States', 'en'], ['Canada', 'en'], ['United Kingdom', 'en'], ['Germany', 'de'], ['France', 'fr'],
    ['Spain', 'es'], ['Denmark', 'da'], ['Sweden', 'sv'], ['Poland', 'pl'], ['Turkey', 'tr'], ['Australia', 'en'],
  ],
  LANGS: { ko: '한국어', zh: '중국어', en: '영어', vi: '베트남어', ja: '일본어', de: '독일어', fr: '프랑스어', es: '스페인어', da: '덴마크어', sv: '스웨덴어', pl: '폴란드어', tr: '튀르키예어' },
  HOME_LEAGUE: { 'South Korea': 'LCK', China: 'LPL', Taiwan: 'LPL', 'United States': 'LCS', Canada: 'LCS' },

  // 경력 배경: 시작 평판이 달라진다
  BACKGROUNDS: {
    'ex-pro': { label: '전직 프로게이머', desc: '선수 시절의 감각과 인맥. 선수단 장악력이 높다.', rep: 20 },
    coach: { label: '코치 출신', desc: '프로팀 코치로 다년간 일했다. 균형 잡힌 지도자.', rep: 26 },
    analyst: { label: '분석관 출신', desc: '데이터와 메타 분석에 강하지만 선수단과의 거리는 멀다.', rep: 18 },
    caster: { label: '해설·방송인 출신', desc: '미디어와 팬에게 친숙하다. 현장 지도 경험은 적다.', rep: 24 },
    amateur: { label: '아마추어·일반인', desc: '무명에서 시작한다. 모든 것을 증명해야 한다.', rep: 4 },
  },
  PRO_PEAK: {
    worlds: ['월즈 우승', 24], intl: ['국제대회 우승', 18], league: ['리그 우승', 12],
    worldsApp: ['월즈 출전', 8], first: ['1군 주전', 4], academy: ['2군·아카데미', 0],
  },
  // 평판 0~100 → 단계
  REP_LEVELS: [[0, '무명'], [10, '지역 무명'], [22, '지역 인지도'], [35, '국내 인지도'], [50, '리그 정상급'], [65, '대륙급'], [80, '세계적'], [92, '전설']],
  repLabel(v: number) { return [...this.REP_LEVELS].reverse().find(([min]: any) => v >= min)[1]; },
  repStars(v: number) { return Math.max(1, Math.min(5, Math.round(v / 20 + .3))); },

  // 생성 정보로 시작 평판 계산
  startRep(m: any) {
    const bg = this.BACKGROUNDS[m.background.type];
    let v = bg.rep;
    if (m.background.type === 'ex-pro') v += this.PRO_PEAK[m.background.peak || 'first'][1] + Math.min(8, (m.background.years || 0));
    v += Math.min(10, (m.coachYears || 0) * 2);
    return Math.max(1, Math.min(60, Math.round(v))); // 시작 평판은 '리그 정상급'까지
  },
  // 리그별 평판: 출신 리그가 가장 높고 다른 리그는 낮다
  regionRep(m: any) {
    const home = this.HOME_LEAGUE[m.nation] || (['Germany', 'France', 'Spain', 'Denmark', 'Sweden', 'Poland', 'Turkey', 'United Kingdom'].includes(m.nation) ? 'LEC' : null);
    const base = m.reputation;
    return Object.fromEntries(['LCK', 'LPL', 'LEC', 'LCS'].map((l) => [l, Math.round(l === home ? base : l === $.App.state.leagueId ? base * .85 : base * .55)]));
  },
  age(m: any, today: string) { return m.birthdate ? $.Store.ageOn(m.birthdate, today) : m.age; },
  langs(m: any) { return (m.languages || []).map((l: any) => this.LANGS[l] || l); },

  // ---------- 구인 시장 (다른 팀 보기) ----------
  // 감독 = 코칭스태프 첫 번째 (수집 데이터에 직책 구분이 없어 근사)
  headCoach(t: Team) { return (t.staff || [])[0] || null; },
  // 상태: mine | vacant(공석) | seeking(감독 구함) | unstable(경질설) | stable(재임)
  jobStatus(t: Team, today: string) {
    if (t.id === $.App.state.teamId && !$.App.state.unemployed) return 'mine';
    if ($.App.state.unemployed && t.id === $.App.state.unemployed.from) return 'stable';   // 나를 내보낸 구단은 새 감독을 앉혔다
    const hc = this.headCoach(t);
    if (!hc) return 'vacant';
    if (hc.contractEnd && hc.contractEnd <= $.Store.addDays(today, 45)) return 'seeking';
    const r = $.G.rand(t.id, 'job:' + today.slice(0, 7));
    return r < .12 ? 'seeking' : r < .27 ? 'unstable' : 'stable';
  },
  JOB: {
    mine: ['현재 소속', 'mine'], vacant: ['감독 공석', 'vacant'], seeking: ['감독 구함', 'seeking'],
    unstable: ['경질설', 'unstable'], stable: ['재임 중', 'stable'],
  },
  canApply(status: string) { return status === 'vacant' || status === 'seeking'; },
  // 구단 평판(1~5) 대비 내 평판으로 가능성
  chance(m: any, t: Team) {
    const need = [0, 8, 20, 35, 52, 68][t.rep || 2];
    const mine = this.regionRep(m)[t.league];
    const d = mine - need!;
    return d >= 12 ? ['높음', 'hi'] : d >= 0 ? ['보통', 'mid'] : d >= -12 ? ['낮음', 'lo'] : ['희박', 'no'];
  },
};

// ---------- js/schedule.js ----------
export const Schedule: Dict = {
  events: [],
  all: [],
  key: null,

  KIND: {
    stove: ['스토브리그', 'stove'], regular: ['정규 시즌', 'reg'], playoffs: ['플레이오프', 'po'],
    intl: ['국제대회', 'intl'], event: ['이벤트 대회', 'evt'],
  },

  load() {
    if (!this._p) this._p = (legacyYear() ? pastReady() : Promise.resolve()).then(() => dataFetch('data/season-template.json')).then((r) => r.json()).then((d: any) => { d.events.push(...this.EXTRA.filter((x: any) => !d.events.some((e: any) => e.id === x.id))); this.tpl = d; }).catch((e: any) => console.warn('[schedule] 일정 없음', e));
    return this._p.then(() => this.ensure());
  },

  realYear(): number { return this.BASE + (legacyYear() ? 1 : 0); },   // 일정 틀이 된 실제 시즌 (레거시는 첫 시즌이 그해 그대로)
  get BASE() { return (this.tpl && this.tpl.meta.baseYear) || $.Clock.year($.Clock.START); },

  // 커리어 시드나 현재 시즌이 바뀌면 다시 만든다 (지금 시즌 + 다음 시즌)
  ensure() {
    if (!this.tpl) return;
    const seed = this.careerSeed(), cur = this.season();
    const key = seed + '|' + cur;
    if (key !== this.key) { this.key = key; this.build(seed, cur); }
  },
  careerSeed() {
    if (!$.App.state.seed) {
      const m = $.App.state.manager || {};
      $.App.state.seed = `${m.name || 'guest'}:${$.App.state.teamId || ''}:${m.createdAt || ''}`;
    }
    return $.App.state.seed;
  },
  today() { return $.Clock.today(); },

  // ---------- 날짜 ----------
  // 하루 진행 때 수만 번 불려서 결과를 기억해 둠 (순수 함수)
  _dn: new Map(), _kc: new Map(),
  dayNum(ymd: any) { const k = ymd.slice(0, 10); let v = this._dn.get(k); if (v === undefined) { const [y, m, d] = k.split('-').map(Number); v = Date.UTC(y, m - 1, d) / 864e5; if (this._dn.size > 20000) this._dn.clear(); this._dn.set(k, v); } return v; },
  // 시즌 Y의 이동 폭: 1월 1일 차이를 가장 가까운 주 단위로
  shiftFor(Y: number) { return Math.round((this.dayNum(`${Y}-01-01`) - this.dayNum(`${this.BASE}-01-01`)) / 7) * 7; },
  // UTC ISO → KST "YYYY-MM-DDTHH:MM" (+shift일)
  kst(iso: string, shift: number) { const k = iso + '|' + shift; let v = this._kc.get(k); if (v === undefined) { v = new Date(new Date(iso).getTime() + 9 * 36e5 + shift * 864e5).toISOString().slice(0, 16); if (this._kc.size > 20000) this._kc.clear(); this._kc.set(k, v); } return v; },
  shiftDate(ymd: string, shift: number) { return ymd ? this.kst(ymd.slice(0, 10) + 'T00:00:00Z', shift).slice(0, 10) : null; },
  addDays(ymd: string, n: number) { return $.Store.addDays(ymd, n); },
  tplEvent(id: string) { return this.tpl.events.find((e: any) => e.id === id); },
  // Y년 월즈 결승일 (기준 연도는 실제 날짜)
  // 결승은 유럽·미국 저녁 = 한국 새벽이라, 마지막 경기의 한국 날짜로 잡는다
  worldsEnd(Y: number) {
    const w = this.tplEvent('worlds');
    if (!w) return `${Y}-11-15`;
    const shift = this.shiftFor(Y), last = w.slots.at(-1);
    const a = this.shiftDate(w.end, shift), b = last ? this.kst(last.t, shift).slice(0, 10) : a;
    return a > b ? a : b;
  },
  // 오늘이 속한 시즌: 아직 결승이 끝나지 않은 첫 시즌 (기준 연도는 실제 역사라 다음 해부터)
  season(this: any, today: string = this.today()) {
    if (!this.tpl) return $.Clock.year(today) + 1;
    let Y = this.BASE + 1;
    while (today > this.worldsEnd(Y)) Y++;
    return Y;
  },
  // 캘린더로 볼 수 있는 범위
  range() { return [$.Clock.START.slice(0, 7), this.worldsEnd(this.season() + 1).slice(0, 7)]; },

  rng(key: string) { return $.SoloQ.rng(key); },
  shuffle(arr: any, r: any) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  },

  build(seed: string, cur: number) {
    const tpl = this.tpl;
    this.events = [];
    this.all = [];
    // 기준 연도 대회 중 커리어 시작 시점에 아직 진행 중이던 것(예: 월즈)은 실제 기록으로 표시
    for (const e of tpl.events) {
      if (e.end >= $.Clock.START && e.start <= $.Clock.START) this.events.push({ ...this.meta(e, this.BASE, 0), slots: undefined, past: true, pub: e.start });
    }
    for (let Y = this.BASE + 1; Y <= cur + 1; Y++) this.buildSeason(seed, Y);
    this.events.sort((a: LeagueEvent, b: LeagueEvent) => a.start.localeCompare(b.start));
    this.byEvent = Object.fromEntries(this.events.map((e: LeagueEvent) => [e.id, e]));
    this.all.sort((a: ScheduledMatch, b: ScheduledMatch) => a.t.localeCompare(b.t));
    // 같은 날 같은 대회 안에서 1경기·2경기 …
    const byDay: Dict = {};
    this.all.forEach((m: ScheduledMatch) => { (byDay[m.event + m.t.slice(0, 10)] ||= []).push(m); });
    Object.values(byDay).forEach((list: ScheduledMatch[]) => list.forEach((m: ScheduledMatch, i: number) => { m.order = i + 1; m.ofDay = list.length; }));
    if (typeof $.Season !== 'undefined') { if ($.App.state && $.App.state.teamId) $.Season.repair(); $.Season.resolve(); }
  },

  meta(e: any, Y: number, shift: number) {
    const start = this.shiftDate(e.start, shift), end = this.shiftDate(e.end, shift);
    const pub = e.published ? this.shiftDate(e.published, shift) : this.addDays(start, -14);
    // 해외 리그 대회 이름은 한글로 (Spring → 스프링 등)
    const nm = e.name.replace('Spring', '스프링').replace('Summer', '서머').replace('Versus', '버서스').replace('Lock-In', '락인');
    const short = e.league === 'INTL' || nm.startsWith(e.league) || e.kind === 'event' ? nm : e.league + ' ' + nm;
    return {
      id: `${Y}:${e.id}`, base: e.id, year: Y, league: e.league, name: nm, kind: e.kind, start, end, pub,
      lead: $.Fmt.daysBetween(pub, start), dependsOn: e.dependsOn ? `${Y}:${e.dependsOn}` : null, short, label: `${Y} ${short}`,
    };
  },

  // 게임에서 치르지 않는 대회: 월즈 플레이-인 (4대 리그만 있어 실제 플레이-인 자리 대부분이 다른 지역 팀이다 → 본선 16팀을 리그별 4팀으로 바로 채운다)
  DROP: ['worlds-playin'],
  // 수집 데이터에 없는 대회 (맨 뒤에 붙여 기존 경기 id가 바뀌지 않게). Road to EWC: LCK의 EWC 한국 예선 (2026 실제 형식 · 일정)
  //   디펜딩 챔피언을 뺀 9팀 · 정규 시즌 1라운드 순위 시드 · 8 대 9 플레이-인 → 1번 시드, 2-7 · 3-6 · 4-5 · 더블 엘리미네이션 · 진출전 Bo5 · 상위 2팀 EWC
  EXTRA: [{ id: 'lck-ewcq', league: 'LCK', name: 'Road to EWC', kind: 'playoffs', start: '2026-05-04', end: '2026-05-26', published: '2026-04-20T00:00:00Z', dependsOn: null,
    slots: [{ t: '2026-05-04T07:00:00Z', bo: 3, tab: 'Play-In', a: null, b: null }, { t: '2026-05-04T09:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-04T11:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-05T08:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-05T10:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-12T08:00:00Z', bo: 3, tab: 'Round 2', a: null, b: null }, { t: '2026-05-12T10:00:00Z', bo: 3, tab: 'Round 2', a: null, b: null }, { t: '2026-05-18T08:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-18T10:00:00Z', bo: 3, tab: 'Round 1', a: null, b: null }, { t: '2026-05-19T08:00:00Z', bo: 3, tab: 'Round 2', a: null, b: null }, { t: '2026-05-19T10:00:00Z', bo: 3, tab: 'Round 2', a: null, b: null }, { t: '2026-05-25T07:00:00Z', bo: 5, tab: 'Round 4', a: null, b: null }, { t: '2026-05-25T10:00:00Z', bo: 3, tab: 'Round 3', a: null, b: null }, { t: '2026-05-26T07:00:00Z', bo: 5, tab: 'Round 4', a: null, b: null }] }],
  // 대회 안에서 치르지 않는 단계: MSI 플레이-인 (본선 8팀을 리그별 2팀으로 바로 채운다)
  DROPTAB: { msi: /^Play-In/, 'lpl-s1': /^Tiebreak/ },   // LPL 1스플릿 순위 결정전: 동률이 아니어도 매번 두 팀이 한 경기 더 치러 11경기가 되던 문제 (순위는 승 · 세트 득실 · 전력으로 가린다)
  buildSeason(seed: string, Y: number) {
    const shift = this.shiftFor(Y), tpl = this.tpl.events.filter((e: any) => !this.DROP.includes(e.id));
    const evs = tpl.map((e: any) => this.meta(e, Y, shift));
    // 스토브리그: 전 시즌 월즈 결승 다음 날 ~ 첫 공식 경기 전날
    const first = evs.filter((e: LeagueEvent) => e.kind !== 'event').map((e: LeagueEvent) => e.start).sort()[0];
    const sStart = this.addDays(this.worldsEnd(Y - 1), 1);
    evs.push({ id: `${Y}:stove`, base: 'stove', year: Y, league: 'ALL', name: '스토브리그', short: '스토브리그', label: `${Y} 스토브리그 · FA 시장`, kind: 'stove', start: sStart, end: this.addDays(first, -1), pub: sStart });
    this.events.push(...evs);

    let n = 0; const real = legacyYear() > 0 && Y === this.BASE + 1;   // 레거시 첫 시즌은 실제 대진 그대로
    for (const e of this.tpl.events) {
      const drop = this.DROPTAB[e.id] || (legacyYear() ? /^Tiebreak/ : null);   // 그해 순위 결정전은 치르지 않는다 (순위는 승 · 세트 득실 · 전력으로)
      if (this.DROP.includes(e.id)) { n += e.slots.length; continue; }   // 경기 번호는 건너뛴다 (뒤 대회의 경기 id가 바뀌면 저장된 결과가 엉뚱한 경기에 붙는다)
      // 이 단계의 팀 재배치 (리그별, 시즌·단계마다 새로 추첨)
      const ids = $.App.db.teams.filter((t) => t.league === e.league).map((t) => t.id).sort();
      const perm = real ? ids : this.shuffle(ids, this.rng(`perm:${seed}:${Y}:${e.id}`));
      // LCK컵: 전년도 시드 주장의 그룹 드래프트 결과로 (js/cupdraft.js)
      const cup = e.id === 'lck-cup' && typeof $.CupDraft !== 'undefined' && $.App.state.teamId ? $.CupDraft.map(e, Y)
        : e.id === 'lpl-s1' && typeof $.LPL !== 'undefined' && $.App.state.teamId ? $.LPL.mapS1(e, Y) : null;   // LPL 1스플릿: 전 시즌 성적 그룹 (js/lpl.js)
      const map = (tok: string | null) => {
        if (!tok) return null;
        if (cup && cup[tok]) return cup[tok];
        if (tok.startsWith('X:')) return false;           // 게임에 없는 팀 → 경기 제외
        if (tok.startsWith('S:')) return null;            // 앞 단계 순위 확정 전 → Season.resolve 가 순위로 채운다
        const i = ids.indexOf(tok.slice(2));
        return i < 0 ? null : perm[i];
      };
      for (const s of e.slots) {
        if (drop && drop.test(s.tab || '')) { n++; continue; }   // 경기 번호는 그대로 건너뛴다
        const t1 = map(s.a), t2 = map(s.b);
        if (t1 === false || t2 === false) continue;
        this.all.push({
          id: `${Y}-m${n++}`, event: `${Y}:${e.id}`, year: Y, league: e.league, kind: e.kind, t: this.kst(s.t, shift), bo: s.bo, tab: s.tab,
          t1, t2, group: s.g || null, seeds: s.a && s.a.startsWith('S:') ? [+s.a.slice(2), +s.b.slice(2)] : null, open: !t1 || !t2,
          ...(s.x && { x: s.x }),   // 그해 국제대회의 단계 · 자리 (legacy/intl.ts)
        });
      }
    }
  },

  // ---------- 공개 여부 ----------
  released(this: any, e: LeagueEvent, today: string = this.today()) { return !!e && (e.past || today >= e.pub); },
  // 공개된 경기만
  get matches() { const t = this.today(); return this.all.filter((m: ScheduledMatch) => this.released(this.byEvent[m.event], t)); },
  releaseText(this: any, e: LeagueEvent, today: string = this.today()) {
    if (e.kind === 'stove' || e.past) return '';
    const d = `${+e.pub.slice(5, 7)}월 ${+e.pub.slice(8, 10)}일`;
    return this.released(e, today) ? `일정 공개 ${d}` : `일정 발표 예정 ${d}경`;
  },
  // 다음에 일정이 공개될 리그 단계
  nextRelease(this: any, league: string, today: string = this.today()) {
    return this.eventsFor(league).filter((e: LeagueEvent) => !e.past && e.kind !== 'stove' && !this.released(e, today) && (e.league === league || e.league === 'INTL'))
      .sort((a: LeagueEvent, b: LeagueEvent) => a.pub.localeCompare(b.pub))[0] || null;
  },

  team(id?: string | null) { return id ? $.App.db.teams.find((t) => t.id === id) : null; },
  eventOf(m: ScheduledMatch) { return this.byEvent[m.event]; },
  forTeam(id: string) { return this.matches.filter((m: ScheduledMatch) => m.t1 === id || m.t2 === id); },
  forLeague(league: string) { return this.matches.filter((m: ScheduledMatch) => m.league === league); },
  next(id: string, from: string) { return this.forTeam(id).find((m: ScheduledMatch) => m.t.slice(0, 10) >= from); },
  // 화면에 보여 주는 '다음 경기': 오늘 이미 치른 경기는 빼고 (경기가 끝난 뒤 방금 경기가 다음 경기로 남던 문제)
  upcoming(id: string, from: string) { const done = $.App.state.season || {}; return this.forTeam(id).find((m: ScheduledMatch) => m.t.slice(0, 10) >= from && !done[m.id]); },
  opponent(m: ScheduledMatch, id: string) { return this.team(m.t1 === id ? m.t2 : m.t1); },
  orderLabel(m: ScheduledMatch) { return m.ofDay > 1 ? `${m.order}경기` : ''; },
  // 리그 + 국제대회 일정
  eventsFor(league: string) { return this.events.filter((e: LeagueEvent) => e.league === league || e.league === 'INTL' || e.league === 'ALL'); },
  eventsOn(league: string, ymd: string) { return this.eventsFor(league).filter((e: LeagueEvent) => e.start <= ymd && ymd <= e.end); },
  // 리그의 다음 공식 대회 (오늘 이후 시작)
  /** 우리 팀의 다음 대회: 리그 대회와, 진출이 확정된 국제대회 가운데 먼저 열리는 것 (스프링 우승 뒤 MSI를 건너뛰고 서머를 다음이라고 하던 것) */
  nextEvent(league: string, today: string = Schedule.today()) {
    const own = typeof $.Register !== 'undefined' ? $.Register.events().filter((e: LeagueEvent) => e.start >= today) : [], lg = Schedule.firstEvent(league, today);
    return [...own, ...(lg ? [lg] : [])].sort((a: LeagueEvent, b: LeagueEvent) => a.start.localeCompare(b.start))[0];
  },
  firstEvent(this: any, league: string, today: string = this.today()) { return this.events.filter((e: LeagueEvent) => e.league === league && e.kind !== 'event' && !e.past && e.start >= today).sort((a: LeagueEvent, b: LeagueEvent) => a.start.localeCompare(b.start))[0]; },
  // 시즌 Y의 단계들 (+ 지금 진행 중인 실제 기록)
  seasonEvents(this: any, league: string, Y: number = this.season()) { return this.eventsFor(league).filter((e: LeagueEvent) => e.year === Y || (e.past && e.end >= this.today())); },
};

// ---------- js/roster.js ----------
export const Roster: Dict = {
  view: 'general',
  filter: 'all',
  sort: { key: 'pos', dir: 1 },
  selId: null,

  team() { return $.App.db.teams.find((t) => t.id === $.App.state.teamId) || $.App.db.teams[0]; },
  today() { return $.Clock.today(); },

  // 선수 상태. 최근 폼 = 공식전 경기 평점(1~10, Season.rate) 최근 5경기. 기록이 없으면 선수마다 고정된 평범한 값.
  // 사기 = 성격(고정) + 최근 폼 + 사건(World.morale: 약속·면담·이적 등). 컨디션은 훈련 부하 몫이라 따로 간다.
  status(p: PlayerT) {
    const r = (k: string) => $.G.rand(p.id, k), rs = (($.App.state.ratings || {})[p.id] || []).slice(-5);
    const form = rs.length ? rs.map((v: number) => v.toFixed(1)) : Array.from({ length: 5 }, (_: any, i) => (5 + r('f' + i) * 2.2).toFixed(1));
    const avg = form.reduce((a: number, v: string) => a + +v, 0) / form.length, ev = (typeof $.World !== 'undefined' ? $.World.morale()[p.id] : 0) || 0;
    return {
      condition: typeof $.Cond !== 'undefined' ? $.Cond.pct(p) : Math.round(78 + r('cond') * 22),
      condWord: typeof $.Cond !== 'undefined' ? $.Cond.word(p) : '',
      morale: Math.max(0, Math.min(4, Math.round(1.2 + r('mor') * 1.6 + (avg - 6.1) * 1.3 + ev / 3))),
      form,
    };
  },
  formCls(v: string) { return +v >= 7.2 ? 'hi' : +v >= 5.8 ? 'mid' : 'lo'; },
  MORALE: [['낮음', 'bad'], ['보통', 'mid'], ['좋음', 'ok'], ['매우 좋음', 'good'], ['최상', 'best']],

  days(p: PlayerT) {
    return p.contractEnd ? $.Fmt.daysBetween(this.today(), p.contractEnd) : null;
  },

  months(p: PlayerT) {
    if (!p.contractEnd) return null;
    const a = $.Fmt.parse(this.today()), b = $.Fmt.parse(p.contractEnd);
    return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  },

  groupAvg(p: any, g: any) {
    const v = Object.values((p.attributes || {})[g] || {});
    return v.length ? Math.round((v.reduce((s: any, x: any) => s + x, 0) as any) / v.length) : null;
  },

  COLS: {
    general: [
      ['pos', '포지션'], ['name', '선수'], ['nation', '국적'], ['age', '나이', 'num'], ['ovr', 'OVR', 'num'],
      ['condition', '컨디션'], ['form', '최근 폼'], ['morale', '사기'],
    ],
    attrs: [
      ['pos', '포지션'], ['name', '선수'], ['physical', '피지컬', 'num'], ['macro', '운영', 'num'],
      ['mental', '멘탈', 'num'], ['role', '포지션 특화', 'num'], ['ovr', 'OVR', 'num'],
    ],
    contract: [
      ['pos', '포지션'], ['name', '선수'], ['age', '나이', 'num'], ['contractEnd', '계약 만료'], ['left', '남은 기간'], ['act', ''],
    ],
  },

  sortVal(p: PlayerT, key: string) {
    const s = this.status(p);
    switch (key) {
      case 'pos': return (p.sub ? 10 : 0) + Math.max(0, $.G.ROLES.indexOf(p.role));
      case 'name': return p.name.toLowerCase();
      case 'nation': return $.G.nationName(p.nation);
      case 'condition': return s.condition;
      case 'morale': return s.morale;
      case 'form': return s.form.reduce((a: any, x: any) => a + +x, 0);
      case 'contractEnd': case 'left': return this.months(p) ?? 999;
      case 'physical': case 'macro': case 'mental': case 'role': return this.groupAvg(p, key) ?? 0;
      default: return p[key] ?? 0;
    }
  },

  rows(t: Team) {
    let list = t.players.filter((p: PlayerT) => this.filter === 'all' || (this.filter === 'starters' ? !p.sub : p.sub));
    const { key, dir } = this.sort;
    return list.sort((a: PlayerT, b: PlayerT) => {
      const x = this.sortVal(a, key), y = this.sortVal(b, key);
      return (x > y ? 1 : x < y ? -1 : 0) * dir;
    });
  },

  // 화면: ui/react/screens/roster/Roster.tsx
  isImport(p: PlayerT) { const t = this.team(); return !!t && Res.capOn($.App.state) && Res.isImport(p, t.league); },
  summary(t: Team) {
    const ps: any[] = t.players, home = this.homeNation(t), F = typeof $.Fantasy !== 'undefined' && $.Fantasy.on();   // 판타지: 표에는 주전 5명만, 후보 · 코치는 카드로
    const avg = (arr: any[], k: string) => arr.length ? (arr.reduce((a: number, p: PlayerT) => a + p[k], 0) / arr.length).toFixed(1) : '-', subs = ps.filter((p: PlayerT) => p.sub).length;
    return { fantasy: F, count: ps.length, subs, starters: ps.length - subs, age: avg(ps.filter((p: PlayerT) => p.age), 'age'), ovr: avg(ps, 'ovr'),
      imports: !F && Res.capOn($.App.state) ? [Res.imports(ps.filter((p: any) => !p.sub), t.league), Res.maxOf(t.league)] : null,
      foreign: home ? ps.filter((p: PlayerT) => p.nation && p.nation !== home).length : '-', expiring: ps.filter((p: PlayerT) => { const d = this.days(p); return d != null && d <= 60; }).length };
  },
  render(el: HTMLElement) {
    const t = this.team();
    if (!t) { el.innerHTML = '<p class="placeholder-view">팀 정보가 없습니다.</p>'; return; }
    if (typeof $.Fantasy !== 'undefined' && $.Fantasy.on()) { if (this.view === 'contract') this.view = 'general'; this.filter = 'starters'; }
    if (!t.players.some((p: PlayerT) => p.id === this.selId)) this.selId = null;
    showRoster(el, this);
  },

  homeNation(t: Team) {
    return ({ LCK: 'South Korea', LPL: 'China', LCS: 'United States' } as Dict)[t.league] || null;
  },
};

// ---------- js/champions.js ----------
export const Champions: Dict = {
  all: null,
  get list() { return released(this.all); },   // 레거시: 출시 전 챔피언은 빠진다
  set list(v: any) { this.all = v; },
  meta: null,

  // 처음 열 때 한 번만 불러온다. 다른 화면(밴픽·숙련도)에서도 Champions.load()를 쓴다.
  // 겸용 포지션 (프로 경기 기록 + 잘 알려진 플렉스 픽). 베타 건의: 나피리 정글
  FLEX: {
    Naafiri: ['JGL'], Taliyah: ['JGL', 'MID'], Sylas: ['MID', 'JGL', 'TOP'], Gragas: ['TOP', 'JGL', 'MID', 'SUP'], Pantheon: ['TOP', 'JGL', 'MID', 'SUP'],
    Rumble: ['TOP', 'JGL', 'MID'], Sejuani: ['JGL', 'TOP'], Jayce: ['TOP', 'MID'], Yone: ['MID', 'TOP'], Yasuo: ['MID', 'TOP', 'BOT'], Akali: ['MID', 'TOP'],
    LeeSin: ['JGL', 'TOP'], Poppy: ['TOP', 'JGL', 'SUP'], Galio: ['MID', 'SUP', 'TOP'], Tristana: ['BOT', 'MID'], Ziggs: ['BOT', 'MID'], Seraphine: ['SUP', 'BOT', 'MID'],
    Lucian: ['BOT', 'MID'], Corki: ['MID', 'BOT'], Smolder: ['BOT', 'MID', 'TOP'], Kennen: ['TOP', 'MID'], Karma: ['SUP', 'MID', 'TOP'], Neeko: ['MID', 'SUP'],
    Maokai: ['SUP', 'JGL', 'TOP'], Rell: ['SUP', 'JGL'], Zac: ['JGL', 'TOP', 'SUP'], MonkeyKing: ['JGL', 'TOP'], Qiyana: ['MID', 'JGL'], Aurora: ['MID', 'TOP'],
    Hwei: ['MID', 'SUP'], Ambessa: ['TOP', 'JGL'], Skarner: ['JGL', 'TOP'], Nocturne: ['JGL', 'MID'], Diana: ['JGL', 'MID'], Ekko: ['JGL', 'MID'],
    Vladimir: ['MID', 'TOP', 'BOT'], Swain: ['SUP', 'MID', 'BOT', 'TOP'], Brand: ['SUP', 'MID', 'JGL', 'TOP'], Senna: ['SUP', 'BOT'], Varus: ['BOT', 'MID', 'TOP'],
    Heimerdinger: ['MID', 'TOP', 'SUP'], Mel: ['MID', 'SUP', 'BOT'], Nidalee: ['JGL', 'TOP'], Nasus: ['TOP', 'JGL'], Darius: ['TOP', 'JGL'], Malphite: ['TOP', 'JGL', 'SUP', 'MID'],
    Aatrox: ['TOP', 'JGL'], Elise: ['JGL', 'SUP'], Zyra: ['SUP', 'MID'], Xerath: ['MID', 'SUP', 'BOT'], Shyvana: ['JGL', 'TOP'], Anivia: ['MID', 'TOP', 'SUP'], Kaisa: ['BOT', 'MID'],
  },
  load() {
    if (!this._p) {
      this._p = dataFetch('data/champions.json').then((r) => r.json()).then((d: any) => {
        this.meta = d.meta;
        this.list = d.champions;
        this.byId = Object.fromEntries(d.champions.map((c: any) => [c.id, c]));
        // 겸용 챔피언: 프로 경기에서 여러 포지션으로 나오는 챔피언은 그 포지션 모두에 넣는다 (원래 주 포지션이 맨 앞)
        Object.entries(this.FLEX).forEach(([id, ps]: any) => { const c = this.byId[id]; if (c) c.positions = [...new Set([...c.positions, ...ps])]; });
        return this.list;
      });
    }
    return this._p;
  },
};

// ---------- js/traits.js ----------
export const Traits: Dict = {
  defs: [],
  byId: {},
  cfg: null,
  cache: null,
  gained: [] as [string, string][],   // 새로 얻은 특성 (다음 날 메시지로)

  load() {
    if (!this._p) {
      this._p = Promise.all([
        $.Mastery.load(),
        dataFetch('data/traits.json').then((r) => r.ok ? r.json() : { traits: [] }).catch(() => ({ traits: [] })),
      ]).then(([, d]) => {
        this.cfg = d;
        this.defs = d.traits || [];
        this.byId = Object.fromEntries(this.defs.map((t: any) => [t.id, t]));
        this.cache = null;
        if ($.Mastery.pools) $.Mastery.recalc();     // 특성이 숙련 경험치에 닿는다
      });
    }
    return this._p;
  },

  // 최근 3시즌 프로 기록 요약 (40판 미만은 표본 부족으로 제외)
  summary(pid: string) {
    const pool = ($.Mastery.pools && $.Mastery.pools[pid]) || [];
    const g = pool.reduce((s: number, e: any) => s + e.g, 0);
    if (g < 40) return null;
    let k = 0, d = 0, a = 0, wide = 0, top = -Infinity;
    for (const e of pool) { k += e.k; d += e.d; a += e.a; if (e.g >= 3) wide++; if (e.g > top) top = e.g; }
    return { deathsLow: -(d / g), killsHigh: k / g, assistsHigh: a / g, poolWide: wide, oneTrick: top / g };
  },

  // 자동 부여 후보: 포지션 안에서 기준 값 상위 top 비율 (능력치 attr · 프로 기록 stat · 숨은 능력치 hidden)
  val(p: any, a: any, sum: any) {
    if (a.stat) return sum ? sum[a.stat] : null;
    if (a.attr) { const A = p.attributes || {}; for (const g of ['physical', 'macro', 'mental', 'role']) if (A[g] && A[g][a.attr] != null) return A[g][a.attr]; return null; }
    return null;
  },
  ranked() {
    const players = Player.all().map((x: PlayerHit) => x.p).filter((p: PlayerT) => p.role !== 'COACH');
    const sums = players.map((p: PlayerT) => this.summary(p.id));
    const out: Dict = {};
    this.defs.filter((t: any) => t.auto && (t.auto.attr || t.auto.stat)).forEach((t: any) => {
      const a = t.auto, byRole: Dict = {};
      players.forEach((p: PlayerT, i: number) => { if (a.roles && !a.roles.includes(p.role)) return; const v = this.val(p, a, sums[i]); if (v == null) return; (byRole[p.role] ||= []).push([p.id, v]); });
      Object.entries(byRole).forEach(([role, l]) => {
        l.sort((x: any, y: any) => y[1] - x[1]);
        const top = a.top * ((a.roleBoost || {})[role] || 1);
        l.slice(0, Math.max(1, Math.round(l.length * top))).forEach(([id]: any) => { if ($.G.rand(id, 'tr:' + t.id) < (a.chance ?? 1)) (out[id] ||= []).push(t.id); });
      });
    });
    return out;
  },

  // 부여: 지정(give) 먼저, 그다음 자동 규칙. 한 사람당 최대 max(3)개. 특성이 없는 선수도 있다
  build() {
    const c = this.cfg || {}, give = c.give || {}, max = c.max || 3, ranked = this.ranked(), map: Dict = {}, rest = this.defs.filter((t: any) => t.auto && !t.auto.attr && !t.auto.stat);
    // 한번 얻은 특성은 남는다 (예전: 볼 때마다 지금 능력치 순위로 다시 정해 시즌 중에 특성이 소리 없이 바뀌고, OVR이 조금 떨어지면 전용 특성까지 사라졌다)
    const keep: Record<string, string> | null = $.App.state.teamId && !$.App.state.fantasy ? ($.App.state.tr ||= {}) : null;
    Player.all().forEach(({ p }: any) => {
      if (p.role === 'COACH') return;
      const got = [...(give[p.id] || [])];
      const auto = [...(ranked[p.id] || [])];
      rest.forEach((t: any) => {
        const a = t.auto;
        if (a.hidden) { const v = ((p.attributes || {}).hidden || {})[a.hidden]; if (v == null || (a.min != null && v < a.min) || (a.max != null && v > a.max)) return; if ($.G.rand(p.id, 'tr:' + t.id) < (a.chance ?? 1)) auto.push(t.id); return; }
        if (a.age) { if (!p.age || (a.age.max && p.age > a.age.max) || (a.age.min && p.age < a.age.min)) return; if ($.G.rand(p.id, 'tr:' + t.id) < (a.chance ?? 1)) auto.push(t.id); return; }
        const pr = typeof a.rand === 'number' ? a.rand : (a.rand || {})[p.role] || 0;
        if ($.G.rand(p.id, 'tr:' + t.id) < pr) auto.push(t.id);
      });
      // 자동 특성은 무작위 순서로 (같은 선수는 항상 같은 순서)
      if (auto.length > 1) { const ord: Dict = {}; for (const x of auto) ord[x] = $.G.rand(p.id, 'ord:' + x); auto.sort((x: string, y: string) => ord[x] - ord[y]); }
      // 몇 개를 가질지: 3개는 리그 최상위(OVR 94+)만. 보통은 1~2개, 없는 선수도 많다
      const o = p.ovr || 60, r = $.G.rand(p.id, 'trn');
      const want = o >= 94 ? (r < .35 ? 3 : r < .8 ? 2 : 1) : o >= 88 ? (r < .05 ? 0 : r < .55 ? 1 : 2) : o >= 78 ? (r < .15 ? 0 : r < .75 ? 1 : 2) : (r < .35 ? 0 : r < .85 ? 1 : 2);
      const cap = Math.min(max, Math.max(o >= 94 ? 3 : 2, c.giveAll ? got.length : 0)), n =   // giveAll(레거시 자료): 지정한 특성은 OVR과 상관없이 모두
        Math.min(cap, Math.max(want, Math.min(got.length, cap)));
      // 후보가 모자라면: 이 선수가 가장 잘하는 능력치에 맞는 범용 특성으로 채운다
      if (new Set([...got, ...auto]).size < n) {
        const extra = this.defs.filter((t: any) => t.auto && t.auto.attr && !['clutch'].includes(t.id) && (!t.auto.roles || t.auto.roles.includes(p.role)) && !got.includes(t.id) && !auto.includes(t.id))
          .map((t: any) => [t.id, this.val(p, t.auto, null) || 0]).sort((x: any, y: any) => y[1] - x[1]).map((x: (number | string)[]) => x[0]);
        auto.push(...extra);
      }
      const old = keep && keep[p.id] ? keep[p.id]!.split(',').filter((id: string) => this.byId[id]) : [];
      const ids = [...new Set([...got, ...old, ...auto])].filter((id: string) => this.byId[id]).slice(0, Math.max(n, old.length));
      map[p.id] = ids;
      if (keep && ids.length && ids.join() !== keep[p.id]) { if (keep[p.id]) ids.filter((id: string) => !old.includes(id)).forEach((id: string) => this.gained.push([p.id, id])); keep[p.id] = ids.join(); }
    });
    if (keep) { const R = ($.App.state.life || {}).retired || {}; Object.keys(keep).forEach((id) => { if (R[id]) delete keep[id]; }); }
    // 판타지 카드 선수(fz-): 자동 특성 대신 카드의 특성 — 라이브 카드는 원래 선수 특성, ICON은 지정 특성 + 전용 특성
    [...Player.all(), ...(typeof $.Fantasy !== 'undefined' && $.Fantasy.santa ? $.Fantasy.santa() : [])].forEach(({ p }: any) => {   // 산타 팀은 게임 속 팀 명단에 없다 (fantasy/xmas.ts)
      if (!p.fz || typeof $.Fantasy === 'undefined' || !$.App.state.fantasy) return;
      const fc = $.Fantasy.card(p.fz); if (!fc) { map[p.id] = []; return; }
      if (!fc.icon) { map[p.id] = (map[fc.pid || fc.id] || []).slice(); return; }   // RS 카드: 원래 선수(pid) 특성
      if (typeof $.Packs !== 'undefined' && !$.Packs.iconData) $.Packs.load().then(() => { this.cache = null; });   // ICON 데이터가 아직이면 읽은 뒤 다시
      const ib = (typeof $.Packs !== 'undefined' && $.Packs.iconData ? $.Packs.pool().icon.find((x: any) => x.id === fc.id) : null) || {}, ids = (ib.traits || []).filter((id: any) => this.byId[id]), it = ib.trait || fc.trait;
      if (it && it.name) { const k = 'ic:' + fc.id; this.byId[k] = { id: k, icon: it.icon || '✦', name: it.name, desc: it.desc || '', fx: it.fx || {}, exclusive: true }; ids.push(k); }
      map[p.id] = ids;
    });
    return map;
  },
  has(pid: string, id: string) { if (!this.cfg) return false; if (!this.cache) this.cache = this.build(); return (this.cache[pid] || []).includes(id); },
  // 이 선수 특성들의 효과 값 (없으면 dflt)
  fx(pid: string, key: string, dflt: number | null) { if (!this.cfg) return dflt; for (const t of this.of(pid)) if (t.fx && t.fx[key] != null) return t.fx[key]; return dflt; },

  of(pid: string) {
    if (!this.cfg) return [];
    if (!this.cache) this.cache = this.build();
    return (this.cache[pid] || []).map((id: string) => this.byId[id]);
  },

  // 화면 표시: 아이콘만(목록) / 아이콘+이름(프로필)
  chips(pid: any, empty: any = '') {
    const list = this.of(pid);
    if (!list.length) return empty;
    return `<div class="tr-chips">${list.map((t: any) => `<span class="tr-chip" title="${$.UI.esc(t.desc)}"><i>${t.icon}</i>${$.UI.esc(t.name)}</span>`).join('')}</div>`;
  },
};

// ---------- js/fixtures.js ----------
export const Fixtures: Dict = {
  scope: 'mine',   // mine | league
  eventId: 'all',
  month: null,     // 캘린더: 'YYYY-MM'
  selDay: null,

  team() { return Roster.team(); },
  today() { return $.Clock.today(); },

  // ---------- 경기 일정 ----------
  async renderFixtures(el: HTMLElement) {
    el.innerHTML = '<div class="placeholder-view"><p>일정을 불러오는 중…</p></div>';
    await $.Portal.ready;
    await Schedule.load();
    showFixtures(el, this);
  },
  // 고른 범위 · 대회의 경기 (시간순)
  list() {
    const t = this.team();
    let list = this.scope === 'mine' ? Schedule.forTeam(t.id) : [...Schedule.forLeague(t.league), ...Schedule.matches.filter((m: ScheduledMatch) => m.league === 'INTL')];
    if (this.eventId === 'all') { const y = String(Schedule.season()); list = list.filter((m: ScheduledMatch) => String(m.event).slice(0, 4) === y); }   // 이번 시즌만 (몇 년 지난 저장에서 첫 시즌 경기부터 나오던 것). 지난 시즌은 대회를 골라 본다
    if (this.eventId !== 'all') list = list.filter((m: ScheduledMatch) => m.event === this.eventId);
    return list.sort((a: ScheduledMatch, b: ScheduledMatch) => a.t.localeCompare(b.t));
  },

  // ---------- 캘린더 ----------
  async renderCalendar(el: HTMLElement) {
    el.innerHTML = '<div class="placeholder-view"><p>캘린더를 불러오는 중…</p></div>';
    await $.Portal.ready;
    await Schedule.load();
    if (this.calDay !== this.today()) { this.calDay = this.today(); this.month = this.selDay = null; }   // 날짜가 지났으면 오늘 달부터 (마지막에 본 달이 계속 열리던 문제)
    this.month = this.month || this.today().slice(0, 7);
    this.selDay = this.selDay || this.today();
    showCalendar(el, this);
  },

  shiftMonth(ym: string, n: number) {
    ym = ym || this.today().slice(0, 7);
    const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1);
    const out = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const [lo, hi] = Schedule.range();
    return out < lo ? lo : out > hi ? hi : out;
  },
};

// ---------- js/career.js ----------
export const Career: Dict = {
  m() { return $.App.state.manager || this.guest(); },
  // 감독을 만들지 않고 들어온 경우(개발용) 기본값
  guest() {
    return {
      name: '감독', displayName: '감독', nation: 'South Korea', birthdate: '1992-06-15', age: 34, languages: ['ko'],
      background: { type: 'coach' }, coachYears: 3, reputation: 26, avatar: $.Avatar.defaults(), createdAt: $.Clock.START,
    };
  },
  team() { return Roster.team(); },
  today() { return $.Clock.today(); },
  apps() { return ($.App.state.applications ||= {}); },

  // 목업 계약·관계 수치. TODO: 기능 연결 — 계약 협상·이사회·여론 시스템
  contract(m: any, t: Team) {
    const mc = typeof $.Board !== 'undefined' && $.Board.contract();
    const pay = ({ LCK: ['원', [0, 1.2, 2, 3.5, 5.5, 8]], LPL: ['원', [0, 1.5, 2.5, 4, 6.5, 9]], LEC: ['원', [0, .8, 1.3, 2, 3, 4.5]], LCS: ['원', [0, .9, 1.4, 2.2, 3.2, 4.8]] } as Dict)[t.league];
    let v = pay[1][t.rep || 2] * (0.8 + m.reputation / 100);
    if (mc) { if (mc.payAt !== mc.from) { mc.payAt = mc.from; mc.pay = v; } v = mc.pay; }   // 연봉은 계약할 때 정한 대로 (계약 중에 평판이 오르내릴 때마다 바뀌어 보이던 것). 재계약하면 새로 정한다
    const from = m.createdAt || $.Clock.START;
    return { from: mc ? mc.from : from, to: mc ? mc.to : `${$.Clock.year(from) + 2}-11-30`, salary: `연 ${v.toFixed(1)}억 원` };
  },
  // 관계 수치: 배경·평판 기준 출발점. TODO: 기능 연결 — 성적·인터뷰·선수 면담으로 변동
  // 진행 중에는 저장된 관계 수치(World), 처음에는 배경·평판으로 정한 값
  relations(m: any) {
    const r = $.App.state.rel;
    if (r) return Object.entries($.World.KEYS).map(([k, l]: any) => [l, Math.round(r[k]!)]);
    return this.baseRelations(m);
  },
  baseRelations(m: any) {
    const bg = m.background.type;
    const c = (v: number) => Math.max(5, Math.min(95, Math.round(v)));
    return [
      ['이사회 신뢰', c(50 + m.reputation * .3)],
      ['선수단 신뢰', c(55 + m.reputation * .2 + (bg === 'ex-pro' ? 10 : bg === 'analyst' ? -6 : 0))],
      ['팬 지지', c(35 + m.reputation * .5 + (bg === 'caster' ? 12 : 0))],
      ['미디어 관계', c(45 + m.reputation * .2 + (bg === 'caster' ? 15 : 0))],
    ];
  },
  ymd(s: string) { return (s || '').replace(/-/g, '.'); },
  head(title: any, sub: any) {
    return `<div class="card rs-head"><div class="rs-title"><h2>${title}</h2>${sub ? `<span>${sub}</span>` : ''}</div></div>`;
  },

  // ---------- 감독 기록 (이 커리어에서 맡은 팀 · 치른 경기 · 우승) ----------
  // 우승 종류: 대회 단계 → 트로피 칸
  TROPHY_OF: { worlds: 'worlds', msi: 'msi', 'first-stand': 'fs', ewc: 'ewc', kespa: 'kespa', 'lck-po': 'league', 'lpl-gf': 'league', 'lec-summerpo': 'league', 'lcs-summerpo': 'league',
    'lck-cup': 'cup', 'lpl-s1po': 'cup', 'lec-versuspo': 'cup', 'lcs-lockin': 'cup', 'lck-rtm': 'other', 'lpl-s2po': 'other', 'lpl-rf': 'other', 'lec-springpo': 'other', 'lcs-springpo': 'other',
    'lck-springpo': 'league', 'lck-summerpo': 'league', 'lpl-springpo': 'league', 'lpl-summerpo': 'league', 'lcs-champ': 'league' },   // 레거시(2022): 스프링 · 서머 우승이 각각 리그 우승
  trophyOf(base: string) { return legacyYear() && /^(lec|lcs)-springpo$/.test(base) ? 'league' : this.TROPHY_OF[base] || 'other'; },
  tenures() {
    const m = this.m(), start = m.createdAt ? m.createdAt.slice(0, 10) : $.Clock.START, out: any[] = [];
    let from = start;
    ($.App.state.jobs || []).forEach((j: any) => { out.push({ team: j.team, from, to: j.until }); from = j.next || j.until; });   // next: 다음 팀에 부임한 날 (무직이던 동안 그 팀이 치른 경기까지 내 기록이 되던 것)
    const un = $.App.state.unemployed;   // 무직이면 마지막 팀은 떠난 날까지 (예전에는 쉬는 동안 전 소속팀이 거둔 성적 · 우승도 내 기록이 됐다)
    out.push({ team: $.App.state.teamId, from, to: un ? un.since : null });
    return out;
  },
  stats() {
    const ten = this.tenures(), mine = (m: any) => ten.find((x: any) => (m.t1 === x.team || m.t2 === x.team) && m.kst.slice(0, 10) >= x.from && (!x.to || m.kst.slice(0, 10) <= x.to));
    const games = (Results.list || []).filter((m: any) => m.cur && mine(m)).map((m: any) => ({ m, team: mine(m).team }));
    const won = games.filter((x: any) => Results.won(x.m, x.team));
    const sets = games.reduce((s: any, x: any) => { const a = x.m.t1 === x.team; s.w += a ? x.m.s1 : x.m.s2; s.l += a ? x.m.s2 : x.m.s1; return s; }, { w: 0, l: 0 });
    const titles = Object.entries($.App.state.champs || {}).filter(([id, tid]) => { const e = Schedule.byEvent[id]; return e && ten.some((x: any) => x.team === tid && e.end >= x.from && (!x.to || e.end <= x.to)); }).filter(([id]) => !$.Awards.qual(Schedule.byEvent[id].base)).map(([id, tid]) => ({ e: Schedule.byEvent[id], team: tid, kind: this.trophyOf(Schedule.byEvent[id].base) }));   // 선발전 1위는 우승에서 뺀다
    const intl = Object.entries($.App.state.brk || {}).filter(([id, l]: any) => { const e = Schedule.byEvent[id]; return e && e.league === 'INTL' && ten.some((x: any) => l.includes(x.team) && e.start >= x.from && (!x.to || e.start <= x.to)); }).map(([id]: any) => Schedule.byEvent[id]);
    const years: Dict = {};
    games.forEach((x: any) => { const y = String(x.m.e).slice(0, 4), r = years[y + x.team] ||= { y, team: x.team, w: 0, l: 0, titles: [] }; Results.won(x.m, x.team) ? r.w++ : r.l++; });
    titles.forEach((t) => { (years[t.e.year + t.team] ||= { y: String(t.e.year), team: t.team, w: 0, l: 0, titles: [] }).titles.push(t.e.name); });
    return { ten, games, won, sets, titles, intl, years: Object.values(years).sort((a: any, b: any) => b.y.localeCompare(a.y)), seasons: new Set(Object.values(years).map((r: Dict) => r.y)).size };
  },

  async profile(el: HTMLElement) {
    await Promise.all([$.Portal.ready, Results.load()]);
    showProfile(el, this);
  },
  async reputation(el: HTMLElement) {
    await $.Portal.ready;
    showReputation(el, this);
  },
  // 평판 변화 기록 [날짜, 이유, 변화]: 최근 것부터 (App.state.repLog — 우승 · 수상 · 이벤트 · 해임), 맨 아래는 시작 경력
  repLog() {
    const m = this.m(), bg = Manager.BACKGROUNDS[m.background.type], peak = Manager.PRO_PEAK[m.background.peak];
    const log = [...($.App.state.repLog || []).slice(-30).reverse(), [m.createdAt || $.Clock.START, `${this.team().name} 감독 부임`, 2]];
    if (m.background.type === 'ex-pro') log.push(['경력', `선수 시절 ${peak ? peak[0] : '선수 출신'}`, peak ? peak[1] : 0]);
    if (m.coachYears) log.push(['경력', `지도자 경력 ${m.coachYears}년`, Math.min(10, m.coachYears * 2)]);
    log.push(['경력', bg.label, bg.rep]);
    return log;
  },

  // ---------- 커리어 기록 ----------
  async record(el: HTMLElement) {
    await Promise.all([$.Portal.ready, Results.load()]);
    showRecord(el, this, $.Play);
  },
  // 경력 이력 [기간, 소속, 역할, 길이, 성과]. S: stats()
  historyRows(S: any) {
    const m = this.m(), y = +(m.createdAt || $.Clock.START).slice(0, 4);   // 커리어를 시작한 해 기준 (오늘로 재서 해마다 밀리던 문제)
    const rows = S.ten.slice().reverse().map((x: any) => { const g = S.games.filter((q: any) => q.team === x.team), w = g.filter((q: any) => Results.won(q.m, q.team)).length, ti = S.titles.filter((q: any) => q.team === x.team);
      return [`${this.ymd(x.from)} – ${x.to ? this.ymd(x.to) : ''}`, Schedule.team(x.team), '감독', x.to ? `${Math.max(1, Math.round($.Fmt.daysBetween(x.from, x.to) / 30))}개월` : '현재', `${w}승 ${g.length - w}패${ti.length ? ' · ' + ti.map((q: any) => q.e.name).join(', ') + ' 우승' : ''}`]; });
    if (m.coachYears) rows.push([`${y - m.coachYears} – ${y}`, null, '코칭스태프', `${m.coachYears}년`, '-']);
    if (m.background.type === 'ex-pro') {
      const end = y - (m.coachYears || 0) - 1, start = end - (m.background.years || 1) + 1;
      rows.push([`${start} – ${end}`, Schedule.team(m.background.formerTeam), `프로게이머 (${$.G.ROLE_KO[m.background.role]})`, `${m.background.years || '-'}년`, (Manager.PRO_PEAK[m.background.peak] || ['선수 출신'])[0]]);
    }
    return rows;
  },
  // 트로피 칸 [종류, 이름] (TROPHY_OF의 종류)
  trophyNames(league: string) { const past = legacyYear() ? ['fs', 'ewc', 'kespa', ...(league === 'LCS' ? [] : ['cup'])] : [];   // 2022에는 없던 대회
    return [['worlds', '월드 챔피언십'], ['msi', 'MSI'], ['fs', '퍼스트 스탠드'], ['ewc', 'e스포츠 월드컵'], ['league', `${league} 우승`], ['cup', ({ LCK: 'LCK컵', LPL: '스플릿 우승', LEC: 'Versus 우승', LCS: 'Lock-In 우승' } as Dict)[league]], ['kespa', 'KeSPA컵']].filter(([k]) => !past.includes(k!)); },

  // ---------- 다른 팀 보기 ----------
  filter: 'all',
  league: 'ALL',
  selTeam: null,

  async otherTeams(el: HTMLElement) {
    await $.Portal.ready;
    const today = this.today();
    const list = $.App.db.teams.map((t) => ({ t, st: Manager.jobStatus(t, today) }));
    if (!this.selTeam) this.selTeam = (list.find((x) => Manager.canApply(x.st)) || list[0])!.t.id;
    showOtherTeams(el, this, list);
  },
  applyModal(t: Team, redraw: any) {
    openResume(this, t, (cv: any) => {
      this.apps()[t.id] = { date: this.today(), status: '서류 검토 중', ...cv };   // 답은 메시지로 온다
      $.UI.toast(`${t.name}에 이력서를 보냈습니다`);
      redraw();
    });
  },

  // ---------- 저장 ----------
  async saves(el: HTMLElement) {
    await $.Portal.ready;
    showSaves(el, this);
  },
};

// ---------- js/player.js ----------
export const Player: Dict = {
  all() { if (!$.App.db) return []; return [...$.App.db.teams, ...($.App.db.free ? [$.App.db.free] : [])].flatMap((t) => [...t.players, ...(t.cl || []), ...(t.academy || []), ...(t.staff || [])].map((p: PlayerT) => ({ p, t }))); },
  MILITARY: { exempt: ['병역 혜택', 'ok'], served: ['군필', 'ok'], none: ['미필', 'soon'] },
  MIL_WHY: { ag2022: '2022 아시안게임', ag2026: '2026 아시안게임', special: '특수 사유', abroad: '해외 리그 5년 이상' },
  // [글자, 색 class]. 정보가 없으면 null
  military(p: PlayerT) {
    const m = this.MILITARY[p.military!], D = $.Life.deadline(p); if (!m) return null;
    return [p.military === 'exempt' && this.MIL_WHY[p.militaryWhy!] ? `면제 · ${this.MIL_WHY[p.militaryWhy!]}` : D ? `미필 · ${D} 시즌 뒤 입대${($.Life.st().mil[p.id] || {}).ext ? ' (연기)' : ''}` : m[0], m[1]];
  },
  // id → {p,t} 지도: 매번 전체 선수를 펼쳐 찾던 것(하루 진행 때 수천 번)을 지도로. 이적·승격으로 바뀌었으면 그 자리에서 다시 만듦
  _fm: null, _fdb: null,
  _hit(x: PlayerHit) { const t = x.t; return t && (t.players.includes(x.p) || (t.cl || []).includes(x.p) || (t.academy || []).includes(x.p) || (t.staff || []).includes(x.p)); },
  find(id: string | null) {
    if (this._fdb !== $.App.db) { this._fm = null; this._fdb = $.App.db; }
    let x = this._fm && this._fm.get(id);
    if (x && this._hit(x) && ($.App.db.teams.includes(x.t) || x.t === $.App.db.free)) return x;
    // 판타지 카드는 같은 날 주전을 바꾸면 인원수 · 날짜가 그대로라 지도가 옛 명단으로 남는다 → 우리 팀에 있으면 다시 만든다 (경기에서 '공석'으로 나오던 원인)
    const swap = typeof id === 'string' && id.startsWith('fz-') && $.App.db.teams.some((t) => t.id === $.App.state.teamId && t.players.some((p) => p.id === id));
    if (x === undefined && this._fm && !swap && this._fmAt === this._ver()) return null;
    this._fm = new Map(this.all().map((e: PlayerHit) => [e.p.id, e])); this._fmAt = this._ver();
    return this._fm.get(id) || null;
  },
  _ver() { return $.App.db ? $.App.db.teams.reduce((s: number, t) => s + t.players.length + (t.cl || []).length * 7 + (t.academy || []).length * 13 + (t.staff || []).length * 17, 0) + ($.App.db.free ? $.App.db.free.players.length * 31 : 0) + '|' + $.Clock.today() : ''; },
  team() { return Roster.team(); },
  today() { return $.Clock.today(); },
  isMine(t: Team) { return t && t.id === $.App.state.teamId; },
  shortlist() { return ($.App.state.shortlist ||= []); },

  // 연봉·시장가치(억 원)는 js/contract.js
  salary(p: PlayerT, t: Team) { return $.Contract.of(p, t).salary; },
  value(p: PlayerT, t: Team) { return $.Contract.value(p, t); },
  money(v: number) { return v >= 100 ? `${Math.round(v)}억` : `${(+v.toFixed(1)).toString()}억`; },
  days(p: PlayerT) { return p.contractEnd ? $.Fmt.daysBetween(this.today(), p.contractEnd) : null; },
  contractState(p: PlayerT) {
    if (p.free) return ['무소속', 'fa'];
    const d = this.days(p);
    if (d == null) return ['정보 없음', 'na'];
    if (d < 0) return ['계약 만료 (FA)', 'fa'];
    if (d <= 60) return [`D-${d} · 만료 임박`, 'soon'];
    if (d <= 365) return ['1년 이내 만료', 'mid'];
    return [d <= 700 ? '1년 이상 남음' : '장기 계약', 'ok'];
  },

  // ---------- 프로필 창 ----------
  // 화면: ui/react/screens/roster/PlayerProfile.tsx. 은퇴해 명단에 없는 선수(뉴스 · 기록)는 은퇴 선수 창으로
  async open(id: string) {
    if (id && $.Life.st().retired[id] && !this.find(id)) return $.Retired.open(id);
    if (/^fz-/.test(id || '') && $.App.state.fantasy) { const c = $.Fantasy.card(id.slice(3)); if (c) { await $.Packs.load(); return $.Fantasy.show(c); } }   // 판타지 카드 선수 → 카드 프로필
    await Promise.all([$.Portal.ready, $.Mastery.load(), Traits.load()]);
    const hit = this.find(id);
    if (!hit) return;
    const { p, t } = hit;
    if (p.pa == null && p.attributes && p.role !== 'COACH') $.Squad.rate(p);   // FA · 무소속 선수도 잠재력 (팀 선수만 계산해서 FA는 평가 칸이 비었다)
    openProfile(this, p, t, ($.SoloQ.cache || $.SoloQ.build()).ladder.find((a: any) => a.player && a.player.id === p.id));
  },
  changePhoto(p: PlayerT, close: any) { $.Faces.pick(`${p.name} 사진`, $.Faces.st()[p.id] || '', (url: any) => { $.Faces.set(p.id, url); close(); this.open(p.id); }); },

  toggleShortlist(id: string) {
    const L = this.shortlist(), i = L.indexOf(id);
    if (i >= 0) L.splice(i, 1); else L.push(id);
    $.UI.toast(i >= 0 ? '관심 목록에서 뺐습니다' : '관심 목록에 추가했습니다');
  },

  // 재계약 협상 → js/negotiate.js (1군급은 에이전트 채팅, 2군·아카데미는 계약서)
  contractModal(id: string) { $.Neg.open(id, 'renew'); },
  // 영입 문의: FA는 바로 협상, 계약 중이면 바이아웃이 있을 때만 (선수와 합의 → 바이아웃 지급, js/transfer.js)
  inquiryModal(id: string) { $.Transfer.open(id); },

  // ---------- 로스터 > 선수 비교 ----------
  cmp: [null, null], cmpLv: [0, 0],
  // 강화 단계(+0~+10)를 반영한 능력치 · OVR (판타지 강화와 같은 식: 모든 능력치를 같은 비율로 — js/fantasy.js attrOf)
  cmpUP: [0, 1, 2, 4, 6, 8, 11, 14, 17, 21, 25],
  cmpAttr(p: PlayerT, lv: number) {
    const a = JSON.parse(JSON.stringify(p.attributes || {})); if (!lv || p.role === 'COACH') return a;
    const b = Attributes.ovrFree(a, p.role), k = (b + this.cmpUP[lv]) / (b || 1);
    ['physical', 'macro', 'mental', 'role'].forEach((g) => Object.keys(a[g] || {}).forEach((q) => { a[g][q] = a[g][q] * k; }));
    return a;
  },
  // 선수 비교: 그 선수의 이번 시즌 카드 (판타지 LIVE 카드 · 강화 단계 반영). 카드 풀에 없으면 선수 정보로 그린다
  cmpCard(p: PlayerT, t: Team, lv: number) {
    let x: any = null; try { x = ($.Packs.pool().live || []).find((y: any) => y.id === p.id); } catch (e: any) {}
    x = x ? { ...x } : { id: p.id, name: p.name, role: p.role, nation: p.nation, photo: p.photo, team: t, league: t && t.league };
    x.ovr = (x.ovr || p.ovr || 0) + this.cmpUP[lv || 0]; x.lv = lv || 0;
    return x;
  },
  cmpOvr(p: PlayerT, lv: number) { return (p.ovr || 0) + this.cmpUP[lv || 0]; },
  // 화면: ui/react/screens/roster/Compare.tsx (처음에는 아무도 고르지 않은 상태)
  async compare(el: HTMLElement) { await Promise.all([$.Portal.ready, $.Mastery.load(), Traits.load()]); showCompare(el, this); },

  // ---------- 로스터 > 컨디션·폼 ----------
  // 피로도: 팀 훈련 피로(Training) + 개인 훈련 강도 · 훈련 부하는 개인 강도
  load(p: PlayerT) {
    const team = typeof $.Training !== 'undefined' ? $.Training.st().fat : 30, it = (($.App.state.individual || {})[p.id] || {}).int;
    return { fatigue: Math.max(0, Math.min(100, Math.round(team + (it === 'high' ? 12 : it === 'low' ? -10 : 0) + ($.G.rand(p.id, 'fat') - .5) * 10))), load: it === 'high' ? '높음' : it === 'low' ? '낮음' : '보통', sleep: (6 + $.G.rand(p.id, 'slp') * 2.5).toFixed(1) };
  },
  async condition(el: HTMLElement) { await $.Portal.ready; showCondition(el, this); },
};

// ---------- js/match.js ----------
export const Results: Dict = {
  list: [], meta: {},
  load() {
    if (!this._p) this._p = Schedule.load().then(() => dataFetch(`data/results-${Schedule.BASE}.json`)).then((r: any) => r.ok ? r.json() : { matches: [], meta: {} })
      .then((d: any) => { this.list = d.matches.map((m: any) => ({ ...m, kst: Schedule.kst(m.t, 0) })); this.meta = d.meta; })
      .catch(() => { this.list = []; });
    return this._p;
  },
  ev(id: string) { return (this.meta.events || {})[id] || { name: id, league: '', kind: '' }; },
  forTeam(id: string) { return this.list.filter((m: any) => m.t1 === id || m.t2 === id); },
  won(m: any, id: string) { return (m.w === 1 && m.t1 === id) || (m.w === 2 && m.t2 === id); },
  h2h(a: string, b: string) { return this.list.filter((m: any) => (m.t1 === a && m.t2 === b) || (m.t1 === b && m.t2 === a)); },
  // 순위: 경기 승 → 세트 득실
  table(league: string, eventIds: string[]) {
    const rows: Dict = {};
    $.App.db.teams.filter((t) => t.league === league).forEach((t) => { rows[t.id] = { t, w: 0, l: 0, sw: 0, sl: 0 }; });
    this.list.filter((m: any) => m.league === league && eventIds.includes(m.e) && !/playoff|final|knockout|play-?in|tiebreak|qualif|last chance/i.test(m.tab)).forEach((m: any) => {
      for (const [id, my, op, win] of [[m.t1, m.s1, m.s2, m.w === 1], [m.t2, m.s2, m.s1, m.w === 2]]) {
        const r = rows[id]; if (!r) continue;
        win ? r.w++ : r.l++; r.sw += my; r.sl += op;
      }
    });
    return Object.values(rows).filter((r: any) => r.w + r.l).sort((a: any, b: any) => b.w - a.w || (b.sw - b.sl) - (a.sw - a.sl) || b.sw - a.sw);
  },
  regularEvents(league: any) { return Object.entries(this.meta.events || {}).filter(([, e]: any) => e.league === league && e.kind === 'regular').map(([id]: any) => id); },
  // 정규 시즌 종합: 컵 대회(LCK컵 · LCS 락인)는 빼고 합산
  mainEvents(league: string) { const l = this.regularEvents(league), m = l.filter((id: string) => !/컵|Cup|Lock-?In|락인/i.test(this.ev(id).name || '')); return m.length ? m : l; },
  // 지금 순위표: 경기가 열린 가장 최근 정규 단계
  current(league: string) {
    const evs = this.regularEvents(league), last = [...this.list].reverse().find((m: any) => m.league === league && evs.includes(m.e));
    const id = last ? last.e : evs[0];
    return { ids: id ? [id] : [], name: id ? this.ev(id).name : '' };
  },
};

// ---------- js/match.js ----------
export const Match: Dict = {
  team() { return Roster.team(); },
  today() { return $.Clock.today(); },
  ready() { return Promise.all([$.Portal.ready, $.Mastery.load(), Results.load()]); },
  score(m: any, id: string) { const mine = m.t1 === id; return `${mine ? m.s1 : m.s2} : ${mine ? m.s2 : m.s1}`; },
  oppOf(m: any, id: string) { return Schedule.team(m.t1 === id ? m.t2 : m.t1) || { name: m.t1 === id ? m.n2 : m.n1, short: (m.t1 === id ? m.n2 : m.n1) || '?' }; },
  form(id: string, n: number = 5) { return Results.forTeam(id).slice(-n).map((m: any) => Results.won(m, id) ? 'W' : 'L'); },
  // 이번 시즌 전적 (예전에는 지난 시즌까지 다 더해 '6승 43패'처럼 나왔다)
  record(id: string) { const y = String(Schedule.season()), l = Results.forTeam(id).filter((m: any) => String(m.e).slice(0, 4) === y); const w = l.filter((m: any) => Results.won(m, id)).length; return { w, l: l.length - w }; },

  // 팀 전체 챔피언 경향: 선수 풀 합산
  teamChamps(t: Team, n: number = 8) {
    const agg: Dict = {};
    t.players.filter((p: PlayerT) => !p.sub).forEach((p: PlayerT) => $.Mastery.pool(p.id).forEach((e: any) => { const x = agg[e.c] ||= { c: e.c, g: 0, sig: 0, m: 0, w: 0, k: 0, d: 0, a: 0, by: [] }; x.g += e.g26 || 0; x.m = Math.max(x.m, e.m || 0); x.w += e.w || 0; x.k += e.k || 0; x.d += e.d || 0; x.a += e.a || 0; if (e.sig) { x.sig++; x.by.push(p.name); } }));
    return Object.values(agg).sort((a: any, b: any) => b.sig - a.sig || b.g - a.g).slice(0, n);
  },
  // ---------- 다음 경기 ----------
  async next(el: HTMLElement) { await this.ready(); showNextMatch(el, this); },

  // ---------- 상대 분석 ----------
  oppId: null, oppSq: 'first',   // 고른 팀 · 스쿼드 칸 (first · cl · academy)
  opponentData() {
    const t = this.team(), nm = Schedule.upcoming(t.id, this.today());
    const league = $.App.db.teams.filter((x) => x.league === t.league && x.id !== t.id);
    // 상대를 못 찾으면(같은 리그 팀이 없거나 · 일정의 상대가 미정) 다른 아무 팀으로. 예전에는 여기서 undefined.id 오류로 화면이 깨졌다 (디스코드 제보)
    if (!this.oppId || !$.App.db.teams.some((x) => x.id === this.oppId)) { const c = (nm && Schedule.opponent(nm, t.id)) || Results.table(t.league, Results.regularEvents(t.league)).map((r: any) => r.t).find((x: any) => x && x.id !== t.id) || league[0] || $.App.db.teams.find((x) => x.id !== t.id); this.oppId = c ? c.id : null; }
    const o0 = $.App.db.teams.find((x) => x.id === this.oppId);
    if (!o0) return null;
    const ok = (p: PlayerT) => p && p.id, o: Dict = { ...o0, players: (o0.players || []).filter(ok), cl: (o0.cl || []).filter(ok), academy: (o0.academy || []).filter(ok) };   // 명단에 빈 칸이 있어도 화면은 그린다
    const rec = this.record(o.id), h = Results.h2h(t.id, o.id), wins = h.filter((m: any) => Results.won(m, t.id)).length;
    const rank = Results.officialTable(o.league, Results.current(o.league).ids).findIndex((r: any) => r && r.t && r.t.id === o.id) + 1;
    const soloq = ($.SoloQ.cache || $.SoloQ.build()).ladder.filter((a: any) => a.team && a.team.id === o.id);
    const lanes = $.G.ROLES.map((r) => { const p = o.players.find((x: PlayerT) => !x.sub && x.role === r); return [r, p ? $.Mastery.pool(p.id).filter((e: any) => e.m >= 15).length : 0]; }).sort((a, b) => b[1] - a[1]);
    return { t, o, rec, h, wins, rank, soloq, lanes };
  },
  async opponent(el: HTMLElement) { await this.ready(); showOpponent(el, this); },

  // ---------- 경기 기록 ----------
  hSeason: null,
  // 우리 팀이 치른 경기: 시즌별(이 커리어에서 치른 시즌) · 대회별
  historyData() {
    const t = this.team(), all = Results.forTeam(t.id), yr = (m: any) => String(m.e).slice(0, 4);
    const years = [...new Set([String(Schedule.season()), ...all.map(yr)])].sort().reverse();
    const season = years.includes(this.hSeason) ? this.hSeason : years[0], list = all.filter((m: any) => yr(m) === season), byEvent: Dict = {};
    list.forEach((m: any) => (byEvent[m.e] ||= []).push(m));
    const w = list.filter((m: any) => Results.won(m, t.id)).length;
    const sets = list.reduce((s: any, m: any) => { const mine = m.t1 === t.id; s.w += mine ? m.s1 : m.s2; s.l += mine ? m.s2 : m.s1; return s; }, { w: 0, l: 0 });
    return { years, season, list, byEvent, rec: { w, l: list.length - w }, sets };
  },
  async history(el: HTMLElement) { await this.ready(); showMatchHistory(el, this);
  },

  // ---------- 순위표 ----------
  stLeague: null, stEvent: 'all',
  standingsData() {
    const events = Results.regularEvents(this.stLeague);
    const ids = this.stEvent === 'all' || !events.includes(this.stEvent) ? Results.mainEvents(this.stLeague) : [this.stEvent];
    return { events, rows: Results.officialTable(this.stLeague, ids) };   // 그룹 단계는 위 그룹 먼저 (레전드 · 라이즈, LPL 상위 · 하위)
  },
  async standings(el: HTMLElement) { await this.ready(); this.stLeague ||= this.team().league; showStandings(el, this);
  },
};

// ---------- js/stats.js ----------
export const Stats: Dict = {
  champs: {}, mu: {}, syn: {}, items: {}, meta: {}, made: {},
  K: 12,   // 수축 강도: 12판 분량의 50%를 섞는다
  load() {
    if (!this._p) this._p = Promise.all([
      dataFetch('data/champ-stats.json').then((r) => r.ok ? r.json() : null).catch(() => null),
      dataFetch('data/items.json').then((r) => r.ok ? r.json() : null).catch(() => null),
      Champions.load().then(() => typeof Traits !== 'undefined' ? Traits.load() : null),
      dataFetch('data/draft-model.json').then((r) => r.ok ? r.json() : null).catch(() => null),
      dataFetch('data/soloq-meta.json').then((r) => r.ok ? r.json() : null).catch(() => null),
      dataFetch('data/item-builds.json').then((r) => r.ok ? r.json() : null).catch(() => null),
      typeof $.CStats !== 'undefined' ? $.CStats.load() : null,   // 전역 이름으로: 새 엔진을 붙이면 엔진의 CStats (관리자 빌드 next.html)
    ]).then(([s, it, , dm, sq, ib]) => {
      if (ib) this.made = ib.builds; this._kin = null;
      this.soloq = sq;
      if (typeof $.Draft !== 'undefined') $.Draft._meta = null;
      if (dm && typeof $.Draft !== 'undefined') $.Draft.M = dm;
      if (s) { this.champs = s.champs; this.mu = s.matchups; this.syn = s.synergy; this.meta = s.meta; }
      if (it) this.items = it.items;
      if (typeof $.Style !== 'undefined') $.Style.cache = {};
    });
    return this._p;
  },
  name(c: string) { const M = this._nm || (this._nm = new Map()); let n = M.get(c); if (n !== undefined) return n; const ch = Champions.byId[c]; n = ch ? ch.nameEn : c; if (ch) M.set(c, n); return n; },   // 챔피언 이름은 바뀌지 않으니 기억해 둔다
  of(c: string) { return this.champs[this.name(c)] || null; },
  shrink(this: any, w: number, g: number, k: number = this.K) { return (w + k * .5) / (g + k); },
  wr(c: string) { const x = this.of(c); return x ? this.shrink(x.w, x.g) : .5; },
  // 시간대별 승률 [27분 미만, 27~33분, 33분 이상] (수축)
  curve(c: string) { const x = this.of(c); return x ? x.len.map(([g, w]: any) => this.shrink(w, g)) : [.5, .5, .5]; },
  // 라인 매치업: a가 b를 상대로 (같은 포지션)
  matchup(role: string, a: string, b: string) {
    const x = this.mu[`${role}|${this.name(a)}|${this.name(b)}`];
    if (!x) return { g: 0, wr: .5, cs: 0, gd: 0 };
    const [g, w, cs, gd] = x, f = g / (g + 8);
    return { g, wr: this.shrink(w, g, 8), cs: cs * f, gd: gd * f };
  },
  PAIRS: [['BOT', 'SUP'], ['JGL', 'MID'], ['JGL', 'TOP'], ['MID', 'SUP']],
  synergy(r1: string, c1: string, r2: string, c2: string) {
    for (const [a, b] of this.PAIRS) {
      let x: any = null;
      if (r1 === a && r2 === b) x = this.syn[`${a}-${b}|${this.name(c1)}|${this.name(c2)}`];
      if (r1 === b && r2 === a) x = this.syn[`${a}-${b}|${this.name(c2)}|${this.name(c1)}`];
      if (x) return { g: x[0], wr: this.shrink(x[1], x[0], 8) };
    }
    return null;
  },
  // 텔레포트를 드는 챔피언인지 (실제 경기 30% 이상)
  tp(c: string) { const x = this.of(c); if (!x) return false; const t = (x.spells.find(([s]: any) => /Teleport/.test(s)) || [, 0])[1]; return t / x.g >= .3; },
  SHIELD: ['KSante', 'Sion', 'Ornn', 'Shen', 'Malphite', 'Poppy', 'Chogath', 'Gragas', 'Zac', 'Maokai', 'TahmKench', 'DrMundo', 'Galio'],
  it(n: string) { const x = this.items[n]; return x ? { n, ...x } : null; },
  // ---------- 빌드 채우기: 기록이 적거나 다른 포지션에서 쓰는 챔피언도 끝까지 산다 (2026-12-24) ----------
  // 같은 종류는 하나만 (주문 검 · 히드라 · 생명선 · 방어구 관통 · 불타는 갑옷 · 주문 보호막 · 마법 관통)
  ONE: [['Trinity Force', 'Iceborn Gauntlet', 'Lich Bane', 'Essence Reaver', 'Dusk and Dawn'], ['Ravenous Hydra', 'Titanic Hydra', 'Profane Hydra', 'Stridebreaker'], ["Sterak's Gage", 'Immortal Shieldbow', 'Maw of Malmortius', "Seraph's Embrace", 'Protoplasm Harness'],
    ["Lord Dominik's Regards", 'Mortal Reminder', "Serylda's Grudge", 'Black Cleaver', 'Terminus'], ['Sunfire Aegis', 'Hollow Radiance'], ['Edge of Night', "Banshee's Veil"], ['Void Staff', 'Cryptbloom'], ["Luden's Echo", "Luden's Companion"], ["Seraph's Embrace", 'Muramana', 'Fimbulwinter', 'Rod of Ages']],
  // 아군을 돕는 아이템: 서폿이 아닌 자리에서는 사지 않는다
  ALLY: ['Locket of the Iron Solari', 'Redemption', "Mikael's Blessing", "Zeke's Convergence", "Knight's Vow", "Shurelya's Battlesong", 'Imperial Mandate', 'Moonstone Renewer', 'Ardent Censer', 'Staff of Flowing Water', 'Echoes of Helia', 'Dawncore', 'Diadem of Songs', 'Trailblazer', 'Bandlepipes', 'Whispering Circlet'],
  clash(a: string, L: Dict[]) { return L.some((x: Dict) => x.n === a || this.ONE.some((g: Dict) => g.includes(a) && g.includes(x.n))); },
  // 그 포지션에서 비슷한 챔피언들이 많이 간 핵심 아이템 순서 (피해 종류 → 역할군 → 근접/원거리)
  kin(c: string, role: string): string[] {
    const k = c + '@' + role, M = (this._kin ||= {}); if (M[k]) return M[k];
    const ch = Champions.byId[c] || {}, R = ch.roles || [], W: Dict = {};
    (Champions.list || []).map((o: Dict) => { const x = o.id !== c && this.champs[this.name(o.id)], g = x && x.roles && x.roles[role] ? x.roles[role].g : 0;
      return g < 20 ? null : { x, s: (o.damageType === ch.damageType ? 3 : 0) + (o.roles || []).filter((r: string) => R.includes(r)).length * 1.5 + (o.attackType === ch.attackType ? 1 : 0) + Math.min(g, 300) / 1000 }; })
      .filter((o: Dict | null) => !!o).sort((a: Dict, b: Dict) => b.s - a.s).slice(0, 5).forEach(({ x }: Dict) => x.items.forEach(([n, cnt]: [string, number]) => { const i = this.items[n]; if (i && i.gold >= 2000 && !i.boots) W[n] = (W[n] || 0) + cnt / x.g; }));
    return (M[k] = Object.keys(W).sort((a, b) => W[b] - W[a]));
  },
  // 핵심 아이템 5개 + 신발: 기록이 20판 미만이면 정리해 둔 빌드 → 실제 기록 → 비슷한 챔피언 기록으로 빈칸을 채운다
  full(c: string, role: string, x: Dict | null, legend: Dict[], boots: Dict) {
    const g = x && x.roles && x.roles[role] ? x.roles[role].g : 0, T = !legacyYear() && g < 20 ? this.made[c + '@' + role] || this.made[c] : null, own = new Set(legend.map((i: Dict) => i.n));
    // 실제 기록에는 경기마다 다르게 간 아이템이 섞여 있다: 함께 살 수 없는 것끼리는 더 많이 간 쪽만 (영겁의 지팡이는 실제로 함께 간다). 레거시는 그해 규칙이 달라 그대로 둔다
    let L: Dict[] = []; for (const i of legend) { if (L.length >= 5) break; if (legacyYear() || i.n === 'Rod of Ages' || !this.clash(i.n, L.filter((o: Dict) => o.n !== 'Rod of Ages'))) L.push(i); }
    if (T) { L = T.slice(1).map((n: string) => this.it(n)).filter(Boolean); boots = this.it(T[0]) || boots; }
    else if (role !== 'SUP' && g < 10) L = L.filter((i: Dict) => !this.ALLY.includes(i.n));
    const more: string[] = [...own, ...this.kin(c, role)];
    for (const n of more) { if (L.length >= 5) break; if (this.clash(n, L) || (role !== 'SUP' && this.ALLY.includes(n))) continue; const i = this.it(n); if (i) L.push(i); }
    return { L, boots };
  },
  // 아이템 빌드 (실제로 많이 간 순서)
  // start: 시작 아이템 (라이너 도란 · 정글 펫 · 서폿 세계 지도집), sup: 서폿 퀘스트 완성 아이템, core: 핵심 아이템(신발 포함) 최대 6개
  build(c: string, role: string) {
    const alt = legacyYear() && !this.of(c) ? likeChamp(this, Champions, c, role) : null, B = this.build0(alt || c, role);   // 레거시: 그해 기록이 없는 챔피언은 비슷한 챔피언의 빌드
    return rulesAt($.Clock.today()).startItems === 's12' ? startS12(this, B, Champions.byId[c], this.of(alt || c), role) : B;
  },
  build0(c: string, role: string) {
    const x = this.of(c), ch = Champions.byId[c] || { roles: [] };
    const list = x ? x.items.map(([n, cnt]: any) => ({ n, cnt, ...(this.items[n] || {}) })).filter((i: any) => i.id) : [];
    let start: any = null, sup: any = null;
    if (role === 'JGL') start = this.it((ch.roles || []).some((r: string) => ['TANK', 'VANGUARD', 'WARDEN', 'JUGGERNAUT'].includes(r)) ? 'Mosstomper Seedling' : (ch.roles || []).some((r: string) => ['ASSASSIN', 'SKIRMISHER', 'DIVER'].includes(r)) ? 'Gustwalker Hatchling' : 'Scorchclaw Pup');
    else if (role === 'SUP') { start = this.it('World Atlas'); sup = list.find((i: any) => (i.tags || []).includes('GoldPer') && i.depth >= 2) || this.it('Celestial Opposition'); }
    else start = list.find((i: any) => /^Doran|Dark Seal|Cull|Tear/.test(i.n) && i.gold <= 500) || this.it(ch.damageType === 'MAGIC_DAMAGE' ? "Doran's Ring" : (ch.roles || []).includes('MARKSMAN') ? "Doran's Blade" : "Doran's Blade");
    // 탱커 탑(선봉 · 수호자 · 크산테 · 사이온 · 오른 · 쉔 · 말파이트 등)은 도란의 방패로 시작 (베타 제보: 크산테 · 사이온이 도란의 검으로 시작했다)
    if (role === 'TOP' && start && /^Doran's (Blade|Ring)/.test(start.n) && ((ch.roles || []).some((r: string) => ['VANGUARD', 'WARDEN'].includes(r)) || this.SHIELD.includes(c))) start = this.it("Doran's Shield") || start;
    const legend = list.filter((i: any) => i.gold >= 2000 && !i.boots), { L: core, boots } = this.full(c, role, x, legend, list.find((i: Dict) => i.boots && i.gold >= 600) || this.it('Plated Steelcaps'));
    if (boots) core.splice(Math.min(1, core.length), 0, boots);
    return { start, sup, core: core.slice(0, 6), trinket: this.it(role === 'SUP' ? 'Oracle Lens' : 'Stealth Ward'), ward: this.it('Control Ward'), pot: this.it('Health Potion') };
  },
  icon(it: any) { return it ? `<img class="it-ic" src="assets/items/${it.id}.png" alt="" title="${$.UI.esc(it.ko || it.n)}">` : ''; },
};

// js/champstats.js(CStats)는 엔진 것 한 벌만 쓴다: engine/base/champstats.ts

// js/attributes.js 자리
export function install1() {

}
// js/identity.js 자리
export function install2() {

}
// js/manager.js 자리
export function install3() {

}
// js/schedule.js 자리
export function install4() {

}
// js/roster.js 자리
export function install5() {
$.Views['roster-first-team'] = async (el: HTMLElement) => { await $.Portal.ready; await Traits.load(); Roster.render(el); };
}
// js/champions.js 자리
export function install6() {
}
// js/traits.js 자리
export function install7() {
// 우리 선수가 성장해서 새 특성을 얻으면 다음 날 알려 준다
document.addEventListener('DOMContentLoaded', () => $.Engine.on(() => {
  const L = Traits.gained.splice(0), t = Roster.team(); if (!L.length || !t || $.App.state.unemployed) return;
  L.forEach(([pid, id]: [string, string]) => {
    const p = [...t.players, ...(t.cl || [])].find((q) => q.id === pid), x = Traits.byId[id]; if (!p || !x) return;
    $.Inbox.push({ from: { name: '코칭스태프', role: 'coach' }, subject: `${p.name}, 새 특성 — ${x.icon} ${x.name}`, link: 'roster-first-team', ctx: { pid }, body: `${$.Sim.josa(p.name, '이', '가')} 성장하면서 새 특성을 얻었습니다.\n\n${x.icon} ${x.name}\n${x.desc || ''}` });
  });
}));
}
// js/fixtures.js 자리
export function install8() {
$.Views['portal-fixtures'] = (el: HTMLElement) => Fixtures.renderFixtures(el);
$.Views['portal-calendar'] = (el: HTMLElement) => Fixtures.renderCalendar(el);
}
// js/career.js 자리
export function install9() {
$.Views['career-profile'] = (el: HTMLElement) => Career.profile(el);
$.Views['career-reputation'] = (el: HTMLElement) => Career.reputation(el);
$.Views['career-record'] = (el: HTMLElement) => Career.record(el);
$.Views['career-other-teams'] = (el: HTMLElement) => Career.otherTeams(el);
// 구단에서 나가기 (설정 › 저장): 커리어는 기본 저장 칸에 저장한 뒤, 판타지는 이미 저장돼 있으니 바로 메인 화면으로.
//   메인 화면 이동은 게임 설정의 '메인 화면으로'와 같은 방식(페이지를 새로 읽어 원본 데이터로)
Career.leave = function () {
  const go = () => { try { sessionStorage.removeItem($.SaveSystem.TAB); sessionStorage.removeItem($.SaveSystem.PENDING); sessionStorage.setItem('lm27.toTitle', '1'); } catch (e: any) {}
    $.App.careerActive = false; location.reload(); };
  if ($.SaveSystem.fz()) return $.UI.modal({ title: '구단에서 나가기', body: '메인 화면으로 나갑니다. 판타지는 이미 저장돼 있어 메인 화면 › 판타지 › 이어하기로 돌아올 수 있습니다.', actions: [{ label: '취소' }, { label: '나가기', primary: true, onClick: go }] });
  const can = $.SaveSystem.canSave();
  $.UI.modal({ title: '구단에서 나가기', body: can ? '지금 상태를 <b>기본 저장</b> 칸에 저장하고 메인 화면으로 나갑니다.' : '지금은 저장할 수 없는 때입니다(경기 중 등). 저장 없이 나가면 마지막 저장 이후 진행은 사라집니다.',
    actions: [{ label: '취소' }, ...(can ? [{ label: '저장 없이 나가기', onClick: go }, { label: '저장하고 나가기', primary: true, onClick: () => {
      const k = $.SaveSystem.ckey($.SaveSystem.cid(), 'main');
      if (!$.SaveSystem.put(k, $.SaveSystem.snapshot())) { $.UI.toast('저장하지 못해 나가지 않았습니다'); return; }
      go(); } }] : [{ label: '저장 없이 나가기', primary: true, onClick: go }])] });
};
$.Views['settings-save'] = (el: HTMLElement) => Career.saves(el);
// 게임 설정 · 플레이 기록 (1.0.0: 커리어 메뉴에서 따로 뺀 설정 메뉴)
$.Views['settings-game'] = (el: HTMLElement) => {
  const s = $.App.state.settings;
  // 메인 화면으로: 페이지를 새로 읽어 원본 데이터로 돌아간다 (예전에는 화면만 바꿔, 새 게임 팀 선택에 불러온 세이브의 로스터가 그대로 보였다 — 베타 제보)
  const toTitle = () => $.UI.modal({ title: '메인 화면으로', body: '저장하지 않은 진행은 사라집니다. 메인 화면으로 갈까요?', actions: [{ label: '취소' }, { label: '메인 화면으로', primary: true, onClick: () => {
    try { sessionStorage.removeItem($.SaveSystem.TAB); sessionStorage.removeItem($.SaveSystem.PENDING); sessionStorage.setItem('lm27.toTitle', '1'); } catch (e: any) {}
    $.App.careerActive = false; location.reload(); } }] });
  showSettings(el, s, toTitle);
};
$.Views['career-play'] = $.Views['settings-play'] = (el: any) => showPlayTime(el, $.Play);
}
// js/player.js 자리
export function install10() {
$.Views['roster-compare'] = (el: HTMLElement) => Player.compare(el);
$.Views['roster-condition'] = (el: HTMLElement) => Player.condition(el);
}
// js/match.js 자리
export function install11() {
$.Views['match-next'] = (el: HTMLElement) => Match.next(el);
$.Views['match-opponent'] = (el: HTMLElement) => Match.opponent(el);
$.Views['match-history'] = (el: HTMLElement) => Match.history(el);
$.Views['match-standings'] = (el: HTMLElement) => Match.standings(el);
}
// js/stats.js 자리
export function install12() {

}
