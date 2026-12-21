// @ts-nocheck
// 능력치 · 정체성 · 감독 · 일정 · 로스터 · 챔피언 · 특성 · 대진 · 커리어 · 선수 · 경기 결과 · 통계 (3.0.0 7단계): 옛 js/attributes.js + identity.js + manager.js + schedule.js + roster.js + champions.js + traits.js + fixtures.js + career.js + player.js + match.js + stats.js + champstats.js
//   게임의 바탕 객체들. 뒤 파일들이 감싸는 것은 그 파일 쪽에서 (옮긴 모듈은 flags로 한 벌). 화면(Views · render)은 10단계
//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다
let $: any = {};
export const ENV = ['$', '$$', 'App', 'Avatar', 'Awards', 'Board', 'Bonus', 'CStats', 'Clock', 'Coach', 'CompResults', 'Cond', 'Contract', 'CupDraft', 'Draft', 'Faces', 'Fame', 'Fantasy', 'Fmt', 'FzAI', 'G', 'GameStubs', 'Growth', 'Icons', 'Kits', 'LPL', 'Lapse', 'Life', 'Mastery', 'Meet', 'Mutual', 'Neg', 'Packs', 'Patch', 'Persona', 'Play', 'Portal', 'Rel', 'Rivalry', 'Router', 'SaveSystem', 'Season', 'SetUI', 'Settings', 'Sim', 'Sim3', 'Skills', 'SoloQ', 'Squad', 'Store', 'Style', 'Trade', 'Training', 'Transfer', 'UI', 'Views', 'World'] as const;
export function link(env) { $ = env; }

// ---------- js/attributes.js ----------
export const Attributes = {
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

  create(role) {
    const v = this.DEFAULT, pick = obj => Object.fromEntries(Object.keys(obj).map(k => [k, v]));
    return { physical: pick(this.groups.physical.keys), macro: pick(this.groups.macro.keys), mental: pick(this.groups.mental.keys), role: pick(this.role[role] || {}), hidden: pick(this.hidden) };
  },

  // 산정표 형식 {t:[피지컬,라인전,성장,반응], o:[맵리딩,합류,오브젝트,시야,한타], m:[침착,집중], s:[특화1,특화2]} → 능력치
  fromSheet(x, role) {
    const zip = (keys, vals) => Object.fromEntries(Object.keys(keys).map((k, i) => [k, vals[i] ?? this.DEFAULT]));
    const a = this.create(role);
    a.physical = zip(this.groups.physical.keys, x.t); a.macro = zip(this.groups.macro.keys, x.o);
    a.mental = zip(this.groups.mental.keys, x.m); a.role = zip(this.role[role] || {}, x.s);
    Object.assign(a.hidden, x.h || {});
    return a;
  },

  // 생성 선수: 현재 기량(ca, 1~20) 주변으로 능력치를 흩뿌린다. pa = 잠재력. r: 시드 고정 난수
  generate(role, ca, pa, r) {
    const near = () => Math.max(1, Math.min(20, Math.round((ca + (r() - .5) * 6) * 10) / 10));
    const pick = obj => Object.fromEntries(Object.keys(obj).map(k => [k, near()]));
    const hidden = Object.fromEntries(Object.keys(this.hidden).map(k => [k, Math.round(4 + r() * 14)]));
    hidden.potential = Math.round(pa);
    const a = { physical: pick(this.groups.physical.keys), macro: pick(this.groups.macro.keys), mental: pick(this.groups.mental.keys), role: pick(this.role[role] || {}), hidden };
    if (role === 'SUP') a.physical.farming = Math.max(1, Math.round(ca * .4)); // 서폿은 성장이 낮다
    if (role === 'JGL') a.physical.laning = Math.max(1, Math.round(ca * .5));
    return a;
  },

  // 예전 스키마 세이브 → 빠진 능력치는 같은 분류의 평균으로 채우고 없어진 키는 버린다
  fix(a, role) {
    if (!a) return this.create(role);
    const fill = (keys, vals = {}) => {
      const known = Object.values(vals).filter(v => typeof v === 'number'), avg = known.length ? known.reduce((s, v) => s + v, 0) / known.length : this.DEFAULT;
      return Object.fromEntries(Object.keys(keys).map(k => [k, vals[k] ?? Math.round(avg * 10) / 10]));
    };
    const rv = Object.values(a.role || {}), ravg = rv.length ? rv.reduce((s, v) => s + v, 0) / rv.length : this.DEFAULT;
    const role2 = Object.fromEntries(Object.keys(this.role[role] || {}).map(k => [k, (a.role || {})[k] ?? Math.round(ravg * 10) / 10]));
    const hid = Object.fromEntries(Object.keys(this.hidden).map(k => [k, (a.hidden || {})[k] ?? this.DEFAULT]));
    return { physical: fill(this.groups.physical.keys, a.physical), macro: fill(this.groups.macro.keys, a.macro), mental: fill(this.groups.mental.keys, a.mental), role: role2, hidden: hid };
  },

  // 원점수 = 0.4·기술평균 + 0.3·운영평균 + 0.1·멘탈평균 + 0.2·특화평균
  raw(a, role) {
    const skip = this.SKIP[role] || [];
    const avg = (vals, keys) => { let s = 0, n = 0; for (const k of keys) { if (skip.includes(k)) continue; s += vals?.[k] ?? this.DEFAULT; n++; } return s / (n || 1); };   // 배열을 만들지 않고 같은 순서로 더한다 (결과 같음)
    const g = this.groups;
    return g.physical.w * avg(a.physical, Object.keys(g.physical.keys)) + g.macro.w * avg(a.macro, Object.keys(g.macro.keys))
      + g.mental.w * avg(a.mental, Object.keys(g.mental.keys)) + this.ROLE_W * avg(a.role, Object.keys(this.role[role] || a.role || {}));
  },
  // OVR = 원점수 / 포지션 1위 원점수 × 99
  overall(a, role) {
    const ref = this.REF[role] || 19.5;
    return Math.max(1, Math.min(99, this.ovrFree(a, role)));
  },
  // 상한 없는 OVR (판타지 카드: 강화 · ICON으로 99를 넘을 수 있다)
  ovrFree(a, role) { return Math.max(1, Math.round(this.raw(a, role) / (this.REF[role] || 19.5) * 99)); },
  // OVR 목표값 → 그 근처 현재 기량(1~20). 기록이 없는 실명 선수 능력치를 만들 때 쓴다
  caFor(ovr, role) { return (this.REF[role] || 19.5) * ovr / 99; },

  // ---------- 나이 (시즌이 바뀔 때 1년에 한 번). TODO: 시즌 전환에서 호출 ----------
  // 깎이는 폭이 나이와 함께 빨라져, 운영이 오르는 것보다 OVR이 더 떨어진다 → 결국 은퇴
  ageYear(a, age) {
    const down = age >= 24 ? .2 + .08 * Math.pow(age - 24, 1.6) : 0;
    const up = age >= 22 ? (age <= 30 ? .2 : .1) : 0;
    this.AGE_DOWN.forEach(k => { if (a.physical[k] != null) a.physical[k] = Math.max(1, a.physical[k] - down); });
    this.AGE_UP.forEach(k => { if (a.macro[k] != null) a.macro[k] = Math.min(20, a.macro[k] + up); });
    return a;
  },

  // ---------- 컨디션 (경기 날 OVR). TODO: 경기 엔진에서 호출 ----------
  // cond 0~100(50 = 보통): 폭은 모두 같고, 특성으로 swing 배율을 바꾼다. 꾸준함이 낮을수록 기복이 크다
  matchOvr(ovr, cond, a, r = Math.random, swing = 1) {
    const base = (cond - 50) / 50 * 3 * swing;
    const cons = a?.hidden?.consistency ?? this.DEFAULT, noise = (r() - .5) * 2 * (21 - cons) / 20 * 4;
    return Math.max(1, Math.min(99, Math.round(ovr + base + noise)));
  },

  // 현재 기량·잠재력을 별 5개로 (1~20 → ★1~5)
  stars(v) { return Math.max(1, Math.min(5, Math.round(v / 4))); },
  starText(v) { const n = this.stars(v); return '★'.repeat(n) + '☆'.repeat(5 - n); },

  // 능력치 표 (보이는 능력치만). 계산에서 빠지는 능력치는 흐리게
  table(a, role) {
    const skip = this.SKIP[role] || [];
    const cell = (v, k) => { const n = Math.round(v); return `<b class="at-v ${skip.includes(k) ? 'off' : n >= 15 ? 'hi' : n >= 10 ? 'mid' : 'lo'}">${n}</b>`; };
    const grp = (label, keys, vals = {}) => `<div class="at-grp"><h5>${label}</h5>${Object.entries(keys).map(([k, l]) => `<div class="at-row${skip.includes(k) ? ' off' : ''}"><span>${l}</span>${cell(vals[k] ?? this.DEFAULT, k)}</div>`).join('')}</div>`;
    return `<div class="at-grid">${Object.entries(this.groups).map(([g, d]) => grp(d.label, d.keys, a[g])).join('')}${grp($.G.ROLE_KO[role] || '포지션', this.role[role] || {}, a.role)}</div>`;
  },
};

// ---------- js/identity.js ----------
export const Ident = {
  rng(seed) {
    let h = 2166136261 >>> 0; for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    let a = h;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  },
  pick(r, a) { return a[Math.floor(r() * a.length)]; },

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
  name(nation, r) {
    if (nation === 'South Korea') { const f = this.pick(r, this.KO.fam), g = this.pick(r, this.KO.given); return { realName: `${f[0]} ${g[0]}`, nativeName: f[1] + g[1] }; }
    if (['China', 'Taiwan', 'Hong Kong', 'Macau'].includes(nation)) { const f = this.pick(r, this.CN.fam), g = this.pick(r, this.CN.given); return { realName: `${f[0]} ${g[0]}`, nativeName: f[1] + g[1] }; }
    const [first, last] = this.WEST[this.LANG[nation] || 'en'];
    if (this.LANG[nation] === 'vn') return { realName: `${this.pick(r, last)} ${this.pick(r, ['Van', 'Duc', 'Minh', 'Quoc', 'Thanh'])} ${this.pick(r, first)}`, nativeName: '' };
    return { realName: `${this.pick(r, first)} ${this.pick(r, last)}`, nativeName: '' };
  },
  // ref 날짜에 age살이 되는 생년월일 (그 해 안에서 날짜는 난수)
  birth(age, ref, r) {
    const [y, m, d] = ref.split('-').map(Number), base = Date.UTC(y - age - 1, m - 1, d) + 86400000;   // ref에 정확히 age살 (다음 생일 전)
    const t = new Date(base + Math.floor(r() * 364) * 86400000);
    return t.toISOString().slice(0, 10);
  },
  // 국적이 빈 선수: Leaguepedia 문서 이름의 본명 "Lime (Zhang Xing-Che)" → 본명 · 성으로 국적, 없으면 소속 리그(LPL 중국 · LCK 한국)
  //   (예전에는 국적이 비면 영어 가상 이름이 붙었다 — 베타 제보: AL 2군 Lime이 'Ethan Mitchell')
  guess(p, league) {
    if (p.nation) return;
    const m = /\(([^)]+)\)\s*$/.exec(p.sourcePage || '');
    if (m && /^[A-Z][a-z]+ [A-Z][a-z]+(-[A-Za-z]+)?$/.test(m[1])) {
      const fam = m[1].split(' ')[0];
      if (!p.realName) p.realName = m[1];
      if (this.KO.fam.some(f => f[0] === fam)) p.nation = 'South Korea'; else if (this.CN.fam.some(f => f[0] === fam)) p.nation = 'China';
    }
    if (!p.nation) {
      const tid = p.team || '', t = (typeof $.App !== 'undefined' && $.App.db && $.App.db.teams || []).find(x => x.id === tid || tid.startsWith(x.id + '-') || tid.replace(/-(young|youth-team|academy)$/, '') === x.id);
      const lg = league || (t ? t.league : /young|youth/.test(tid) ? 'LPL' : '');
      if (lg === 'LPL') p.nation = 'China'; else if (lg === 'LCK') p.nation = 'South Korea';
    }
    if (p.nation) p.nationGuess = true;
  },
  // 빈 칸만 채운다. opt: { ref: 기준일, age: 기준일 나이, level: 'first' | 'cl' }. 실명 선수는 Clock.START 기준으로 고정
  fill(p, opt = {}) {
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
export const Manager = {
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
  repLabel(v) { return [...this.REP_LEVELS].reverse().find(([min]) => v >= min)[1]; },
  repStars(v) { return Math.max(1, Math.min(5, Math.round(v / 20 + .3))); },

  // 생성 정보로 시작 평판 계산
  startRep(m) {
    const bg = this.BACKGROUNDS[m.background.type];
    let v = bg.rep;
    if (m.background.type === 'ex-pro') v += this.PRO_PEAK[m.background.peak || 'first'][1] + Math.min(8, (m.background.years || 0));
    v += Math.min(10, (m.coachYears || 0) * 2);
    return Math.max(1, Math.min(60, Math.round(v))); // 시작 평판은 '리그 정상급'까지
  },
  // 리그별 평판: 출신 리그가 가장 높고 다른 리그는 낮다
  regionRep(m) {
    const home = this.HOME_LEAGUE[m.nation] || (['Germany', 'France', 'Spain', 'Denmark', 'Sweden', 'Poland', 'Turkey', 'United Kingdom'].includes(m.nation) ? 'LEC' : null);
    const base = m.reputation;
    return Object.fromEntries(['LCK', 'LPL', 'LEC', 'LCS'].map(l => [l, Math.round(l === home ? base : l === $.App.state.leagueId ? base * .85 : base * .55)]));
  },
  age(m, today) { return m.birthdate ? $.Store.ageOn(m.birthdate, today) : m.age; },
  langs(m) { return (m.languages || []).map(l => this.LANGS[l] || l); },

  // ---------- 구인 시장 (다른 팀 보기) ----------
  // 감독 = 코칭스태프 첫 번째 (수집 데이터에 직책 구분이 없어 근사)
  headCoach(t) { return (t.staff || [])[0] || null; },
  // 상태: mine | vacant(공석) | seeking(감독 구함) | unstable(경질설) | stable(재임)
  jobStatus(t, today) {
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
  canApply(status) { return status === 'vacant' || status === 'seeking'; },
  // 구단 평판(1~5) 대비 내 평판으로 가능성
  chance(m, t) {
    const need = [0, 8, 20, 35, 52, 68][t.rep || 2];
    const mine = this.regionRep(m)[t.league];
    const d = mine - need;
    return d >= 12 ? ['높음', 'hi'] : d >= 0 ? ['보통', 'mid'] : d >= -12 ? ['낮음', 'lo'] : ['희박', 'no'];
  },
};

// ---------- js/schedule.js ----------
export const Schedule = {
  events: [],
  all: [],
  key: null,

  KIND: {
    stove: ['스토브리그', 'stove'], regular: ['정규 시즌', 'reg'], playoffs: ['플레이오프', 'po'],
    intl: ['국제대회', 'intl'], event: ['이벤트 대회', 'evt'],
  },

  load() {
    if (!this._p) this._p = fetch('data/season-template.json').then(r => r.json()).then(d => { d.events.push(...this.EXTRA.filter(x => !d.events.some(e => e.id === x.id))); this.tpl = d; }).catch(e => console.warn('[schedule] 일정 없음', e));
    return this._p.then(() => this.ensure());
  },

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
  dayNum(ymd) { const k = ymd.slice(0, 10); let v = this._dn.get(k); if (v === undefined) { const [y, m, d] = k.split('-').map(Number); v = Date.UTC(y, m - 1, d) / 864e5; if (this._dn.size > 20000) this._dn.clear(); this._dn.set(k, v); } return v; },
  // 시즌 Y의 이동 폭: 1월 1일 차이를 가장 가까운 주 단위로
  shiftFor(Y) { return Math.round((this.dayNum(`${Y}-01-01`) - this.dayNum(`${this.BASE}-01-01`)) / 7) * 7; },
  // UTC ISO → KST "YYYY-MM-DDTHH:MM" (+shift일)
  kst(iso, shift) { const k = iso + '|' + shift; let v = this._kc.get(k); if (v === undefined) { v = new Date(new Date(iso).getTime() + 9 * 36e5 + shift * 864e5).toISOString().slice(0, 16); if (this._kc.size > 20000) this._kc.clear(); this._kc.set(k, v); } return v; },
  shiftDate(ymd, shift) { return ymd ? this.kst(ymd.slice(0, 10) + 'T00:00:00Z', shift).slice(0, 10) : null; },
  addDays(ymd, n) { return $.Store.addDays(ymd, n); },
  tplEvent(id) { return this.tpl.events.find(e => e.id === id); },
  // Y년 월즈 결승일 (기준 연도는 실제 날짜)
  // 결승은 유럽·미국 저녁 = 한국 새벽이라, 마지막 경기의 한국 날짜로 잡는다
  worldsEnd(Y) {
    const w = this.tplEvent('worlds');
    if (!w) return `${Y}-11-15`;
    const shift = this.shiftFor(Y), last = w.slots.at(-1);
    const a = this.shiftDate(w.end, shift), b = last ? this.kst(last.t, shift).slice(0, 10) : a;
    return a > b ? a : b;
  },
  // 오늘이 속한 시즌: 아직 결승이 끝나지 않은 첫 시즌 (기준 연도는 실제 역사라 다음 해부터)
  season(today = this.today()) {
    if (!this.tpl) return $.Clock.year(today) + 1;
    let Y = this.BASE + 1;
    while (today > this.worldsEnd(Y)) Y++;
    return Y;
  },
  // 캘린더로 볼 수 있는 범위
  range() { return [$.Clock.START.slice(0, 7), this.worldsEnd(this.season() + 1).slice(0, 7)]; },

  rng(key) { return $.SoloQ.rng(key); },
  shuffle(arr, r) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  },

  build(seed, cur) {
    const tpl = this.tpl;
    this.events = [];
    this.all = [];
    // 기준 연도 대회 중 커리어 시작 시점에 아직 진행 중이던 것(예: 월즈)은 실제 기록으로 표시
    for (const e of tpl.events) {
      if (e.end >= $.Clock.START && e.start <= $.Clock.START) this.events.push({ ...this.meta(e, this.BASE, 0), slots: undefined, past: true, pub: e.start });
    }
    for (let Y = this.BASE + 1; Y <= cur + 1; Y++) this.buildSeason(seed, Y);
    this.events.sort((a, b) => a.start.localeCompare(b.start));
    this.byEvent = Object.fromEntries(this.events.map(e => [e.id, e]));
    this.all.sort((a, b) => a.t.localeCompare(b.t));
    // 같은 날 같은 대회 안에서 1경기·2경기 …
    const byDay = {};
    this.all.forEach(m => { (byDay[m.event + m.t.slice(0, 10)] ||= []).push(m); });
    Object.values(byDay).forEach(list => list.forEach((m, i) => { m.order = i + 1; m.ofDay = list.length; }));
    if (typeof $.Season !== 'undefined') { if ($.App.state && $.App.state.teamId) $.Season.repair(); $.Season.resolve(); }
  },

  meta(e, Y, shift) {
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
  buildSeason(seed, Y) {
    const shift = this.shiftFor(Y), tpl = this.tpl.events.filter(e => !this.DROP.includes(e.id));
    const evs = tpl.map(e => this.meta(e, Y, shift));
    // 스토브리그: 전 시즌 월즈 결승 다음 날 ~ 첫 공식 경기 전날
    const first = evs.filter(e => e.kind !== 'event').map(e => e.start).sort()[0];
    const sStart = this.addDays(this.worldsEnd(Y - 1), 1);
    evs.push({ id: `${Y}:stove`, base: 'stove', year: Y, league: 'ALL', name: '스토브리그', short: '스토브리그', label: `${Y} 스토브리그 · FA 시장`, kind: 'stove', start: sStart, end: this.addDays(first, -1), pub: sStart });
    this.events.push(...evs);

    let n = 0;
    for (const e of this.tpl.events) {
      if (this.DROP.includes(e.id)) { n += e.slots.length; continue; }   // 경기 번호는 건너뛴다 (뒤 대회의 경기 id가 바뀌면 저장된 결과가 엉뚱한 경기에 붙는다)
      // 이 단계의 팀 재배치 (리그별, 시즌·단계마다 새로 추첨)
      const ids = $.App.db.teams.filter(t => t.league === e.league).map(t => t.id).sort();
      const perm = this.shuffle(ids, this.rng(`perm:${seed}:${Y}:${e.id}`));
      // LCK컵: 전년도 시드 주장의 그룹 드래프트 결과로 (js/cupdraft.js)
      const cup = e.id === 'lck-cup' && typeof $.CupDraft !== 'undefined' && $.App.state.teamId ? $.CupDraft.map(e, Y)
        : e.id === 'lpl-s1' && typeof $.LPL !== 'undefined' && $.App.state.teamId ? $.LPL.mapS1(e, Y) : null;   // LPL 1스플릿: 전 시즌 성적 그룹 (js/lpl.js)
      const map = tok => {
        if (!tok) return null;
        if (cup && cup[tok]) return cup[tok];
        if (tok.startsWith('X:')) return false;           // 게임에 없는 팀 → 경기 제외
        if (tok.startsWith('S:')) return null;            // 앞 단계 순위 확정 전 → Season.resolve 가 순위로 채운다
        const i = ids.indexOf(tok.slice(2));
        return i < 0 ? null : perm[i];
      };
      for (const s of e.slots) {
        if (this.DROPTAB[e.id] && this.DROPTAB[e.id].test(s.tab || '')) { n++; continue; }   // 경기 번호는 그대로 건너뛴다
        const t1 = map(s.a), t2 = map(s.b);
        if (t1 === false || t2 === false) continue;
        this.all.push({
          id: `${Y}-m${n++}`, event: `${Y}:${e.id}`, year: Y, league: e.league, kind: e.kind, t: this.kst(s.t, shift), bo: s.bo, tab: s.tab,
          t1, t2, group: s.g || null, seeds: s.a && s.a.startsWith('S:') ? [+s.a.slice(2), +s.b.slice(2)] : null, open: !t1 || !t2,
        });
      }
    }
  },

  // ---------- 공개 여부 ----------
  released(e, today = this.today()) { return !!e && (e.past || today >= e.pub); },
  // 공개된 경기만
  get matches() { const t = this.today(); return this.all.filter(m => this.released(this.byEvent[m.event], t)); },
  releaseText(e, today = this.today()) {
    if (e.kind === 'stove' || e.past) return '';
    const d = `${+e.pub.slice(5, 7)}월 ${+e.pub.slice(8, 10)}일`;
    return this.released(e, today) ? `일정 공개 ${d}` : `일정 발표 예정 ${d}경`;
  },
  // 다음에 일정이 공개될 리그 단계
  nextRelease(league, today = this.today()) {
    return this.eventsFor(league).filter(e => !e.past && e.kind !== 'stove' && !this.released(e, today) && (e.league === league || e.league === 'INTL'))
      .sort((a, b) => a.pub.localeCompare(b.pub))[0] || null;
  },

  team(id) { return id ? $.App.db.teams.find(t => t.id === id) : null; },
  eventOf(m) { return this.byEvent[m.event]; },
  forTeam(id) { return this.matches.filter(m => m.t1 === id || m.t2 === id); },
  forLeague(league) { return this.matches.filter(m => m.league === league); },
  next(id, from) { return this.forTeam(id).find(m => m.t.slice(0, 10) >= from); },
  opponent(m, id) { return this.team(m.t1 === id ? m.t2 : m.t1); },
  orderLabel(m) { return m.ofDay > 1 ? `${m.order}경기` : ''; },
  // 리그 + 국제대회 일정
  eventsFor(league) { return this.events.filter(e => e.league === league || e.league === 'INTL' || e.league === 'ALL'); },
  eventsOn(league, ymd) { return this.eventsFor(league).filter(e => e.start <= ymd && ymd <= e.end); },
  // 리그의 다음 공식 대회 (오늘 이후 시작)
  firstEvent(league, today = this.today()) { return this.events.filter(e => e.league === league && e.kind !== 'event' && !e.past && e.start >= today).sort((a, b) => a.start.localeCompare(b.start))[0]; },
  // 시즌 Y의 단계들 (+ 지금 진행 중인 실제 기록)
  seasonEvents(league, Y = this.season()) { return this.eventsFor(league).filter(e => e.year === Y || (e.past && e.end >= this.today())); },
};

// ---------- js/roster.js ----------
export const Roster = {
  view: 'general',
  filter: 'all',
  sort: { key: 'pos', dir: 1 },
  selId: null,

  team() { return $.App.db.teams.find(t => t.id === $.App.state.teamId) || $.App.db.teams[0]; },
  today() { return $.Clock.today(); },

  // 선수 상태. 최근 폼 = 공식전 경기 평점(1~10, Season.rate) 최근 5경기. 기록이 없으면 선수마다 고정된 평범한 값.
  // 사기 = 성격(고정) + 최근 폼 + 사건(World.morale: 약속·면담·이적 등). 컨디션은 훈련 부하 몫이라 따로 간다.
  status(p) {
    const r = k => $.G.rand(p.id, k), rs = (($.App.state.ratings || {})[p.id] || []).slice(-5);
    const form = rs.length ? rs.map(v => v.toFixed(1)) : Array.from({ length: 5 }, (_, i) => (5 + r('f' + i) * 2.2).toFixed(1));
    const avg = form.reduce((a, v) => a + +v, 0) / form.length, ev = (typeof $.World !== 'undefined' ? $.World.morale()[p.id] : 0) || 0;
    return {
      condition: typeof $.Cond !== 'undefined' ? $.Cond.pct(p) : Math.round(78 + r('cond') * 22),
      condWord: typeof $.Cond !== 'undefined' ? $.Cond.word(p) : '',
      morale: Math.max(0, Math.min(4, Math.round(1.2 + r('mor') * 1.6 + (avg - 6.1) * 1.3 + ev / 3))),
      form,
    };
  },
  formCls(v) { return +v >= 7.2 ? 'hi' : +v >= 5.8 ? 'mid' : 'lo'; },
  MORALE: [['낮음', 'bad'], ['보통', 'mid'], ['좋음', 'ok'], ['매우 좋음', 'good'], ['최상', 'best']],

  days(p) {
    return p.contractEnd ? $.Fmt.daysBetween(this.today(), p.contractEnd) : null;
  },

  months(p) {
    if (!p.contractEnd) return null;
    const a = $.Fmt.parse(this.today()), b = $.Fmt.parse(p.contractEnd);
    return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  },

  groupAvg(p, g) {
    const v = Object.values((p.attributes || {})[g] || {});
    return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null;
  },

  attrCell(v) {
    if (v == null) return '<span class="attr-v">-</span>';
    const c = v >= 16 ? 'a4' : v >= 11 ? 'a3' : v >= 6 ? 'a2' : 'a1';
    return `<span class="attr-v ${c}">${Number.isInteger(+v) ? v : (+v).toFixed(1)}</span>`;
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

  sortVal(p, key) {
    const s = this.status(p);
    switch (key) {
      case 'pos': return (p.sub ? 10 : 0) + Math.max(0, $.G.ROLES.indexOf(p.role));
      case 'name': return p.name.toLowerCase();
      case 'nation': return $.G.nationName(p.nation);
      case 'condition': return s.condition;
      case 'morale': return s.morale;
      case 'form': return s.form.reduce((a, x) => a + +x, 0);
      case 'contractEnd': case 'left': return this.months(p) ?? 999;
      case 'physical': case 'macro': case 'mental': case 'role': return this.groupAvg(p, key) ?? 0;
      default: return p[key] ?? 0;
    }
  },

  rows(t) {
    let list = t.players.filter(p => this.filter === 'all' || (this.filter === 'starters' ? !p.sub : p.sub));
    const { key, dir } = this.sort;
    return list.sort((a, b) => {
      const x = this.sortVal(a, key), y = this.sortVal(b, key);
      return (x > y ? 1 : x < y ? -1 : 0) * dir;
    });
  },

  cell(p, key) {
    const s = this.status(p);
    switch (key) {
      case 'pos': return $.G.pos(p.role, true);
      case 'name': return `<div class="pl-cell">${$.G.face(p)}<div>${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b>${Traits.icons(p.id)}${p.sub ? '<i class="sub-tag">후보</i>' : ''}<small class="pl-real">${$.UI.esc(p.nativeName || p.realName || '')}</small></div></div>`;
      case 'nation': return `<span class="nat">${$.G.flag(p.nation)}${$.UI.esc($.G.nationName(p.nation))}</span>`;
      case 'age': return p.age ?? '-';
      case 'ovr': return `<b class="ovr-v">${p.ovr}</b>`;
      case 'condition': return `<span class="cond"><span class="cond-bar"><i style="width:${s.condition}%" class="${s.condition < 85 ? 'warn' : ''}"></i></span><span class="num">${s.condition}%</span></span>`;
      case 'form': return `<span class="form-pts">${s.form.map(f => `<i class="${this.formCls(f).replace('mid', 'md')}" title="평점 ${f} / 10">${f}</i>`).join('')}</span>`;
      case 'morale': { const [l, c] = this.MORALE[s.morale]; return `<span class="morale ${c}">${$.Icons.morale}${l}</span>`; }
      case 'physical': case 'macro': case 'mental': case 'role': return this.attrCell(this.groupAvg(p, key));
      case 'contractEnd': return p.contractEnd ? `<span class="num">${p.contractEnd.replace(/-/g, '.')}</span>` : '-';
      case 'left': {
        const m = this.months(p);
        if (m == null) return '<span class="ct none">정보 없음</span>';
        const dd = this.days(p);
        if (dd < 0) return '<span class="ct exp">만료 (FA)</span>';
        if (dd <= 60) return `<span class="ct exp">D-${dd} · FA 예정</span>`;
        return `<span class="ct ${m <= 12 ? 'soon' : ''}">${m >= 12 ? Math.floor(m / 12) + '년 ' : ''}${m % 12 ? (m % 12) + '개월' : ''}</span>`;
      }
      case 'act': return `<button class="btn-ghost btn-xs" data-renew="${p.id}">재계약</button>`;
      default: return '';
    }
  },

  render(el) {
    const FZ = typeof $.Fantasy !== 'undefined' && $.Fantasy.on();   // 판타지: 표에는 주전 5명만, 후보 · 코치는 카드로
    if (FZ) { if (this.view === 'contract') this.view = 'general'; this.filter = 'starters'; }
    const t = this.team();
    if (!t) { el.innerHTML = '<p class="placeholder-view">팀 정보가 없습니다.</p>'; return; }
    if (!t.players.some(p => p.id === this.selId)) this.selId = null;

    const ps = t.players;
    const ages = ps.filter(p => p.age);
    const home = this.homeNation(t);
    const foreign = home ? ps.filter(p => p.nation && p.nation !== home).length : '-';
    const expiring = ps.filter(p => { const dd = this.days(p); return dd != null && dd <= 60; }).length;
    const avg = (arr, f) => arr.length ? (arr.reduce((a, p) => a + f(p), 0) / arr.length).toFixed(1) : '-';
    const cols = this.COLS[this.view];

    el.innerHTML = `
      <div class="roster-page ${this.selId ? 'has-sel' : ''}">
        <div class="rs-main">
          <div class="rs-head panel">
            ${$.G.team(t, 'lg')}
            <div class="rs-title"><h2>${$.UI.esc(t.name)} <small>1군</small></h2><span>${t.league} · ${$.UI.esc($.G.country(t))}</span></div>
            <div class="rs-stats">
              <div><span class="k">선수</span><b class="num">${ps.length}</b></div>
              <div><span class="k">평균 나이</span><b class="num">${avg(ages, p => p.age)}</b></div>
              <div><span class="k">평균 OVR</span><b class="num">${avg(ps, p => p.ovr)}</b></div>
              <div><span class="k">외국인</span><b class="num">${foreign}</b></div>
              ${FZ ? `<div><span class="k">카드</span><b class="num">${$.Fantasy.F().cards.length}</b></div>` : `<div><span class="k">FA 예정 (60일 내)</span><b class="num ${expiring ? 'warn' : ''}">${expiring}</b></div>`}
            </div>
          </div>

          <div class="rs-bar">
            <div class="seg">${[['general', '일반'], ['attrs', '능력치'], ...(typeof $.Fantasy !== 'undefined' && $.Fantasy.on() ? [] : [['contract', '계약']])].map(([k, l]) => `<button class="${this.view === k ? 'on' : ''}" data-view="${k}">${l}</button>`).join('')}</div>
            ${FZ ? '<div class="chips"><span class="chip on">주전 5</span></div>' : ''}<div class="chips"${FZ ? ' style="display:none"' : ''}>${[['all', `전체 ${ps.length}`], ['starters', `주전 ${ps.filter(p => !p.sub).length}`], ['subs', `후보 ${ps.filter(p => p.sub).length}`]].map(([k, l]) => `<button class="chip ${this.filter === k ? 'on' : ''}" data-filter="${k}">${l}</button>`).join('')}</div>
            
          </div>

          <div class="panel rs-table-wrap">
            <table class="rs-table view-${this.view}">
              <thead><tr>${cols.map(([k, l, c]) => `<th class="c-${k} ${c || ''} ${k === 'act' ? '' : 'sortable'} ${this.sort.key === k ? (this.sort.dir > 0 ? 'asc' : 'desc') : ''}" data-sort="${k}">${l}</th>`).join('')}</tr></thead>
              <tbody>${this.rows(t).map(p => `
                <tr class="${p.sub ? 'sub' : ''} ${p.id === this.selId ? 'sel' : ''}" data-id="${p.id}">
                  ${cols.map(([k, , c]) => `<td class="c-${k} ${c || ''}">${this.cell(p, k)}</td>`).join('')}
                </tr>`).join('')}</tbody>
            </table>
          </div>

          ${FZ ? $.Fantasy.bench() : ''}
          ${!FZ && (t.staff || []).length ? `
          <div class="panel rs-staff">
            <div class="panel-title">코칭스태프</div>
            <div class="staff-grid">${t.staff.map(s => `
              <div class="staff-card">${$.G.face(s, 'pl-ph md')}<div><b>${$.UI.esc(s.name)}</b><small>${$.UI.esc(s.nativeName || s.realName || '')}</small><span class="nat">${$.G.flag(s.nation)}${$.UI.esc($.G.nationName(s.nation))}</span></div></div>`).join('')}</div>
          </div>` : ''}
        </div>
        <aside class="rs-side" id="rs-side">${this.side(t)}</aside>
      </div>`;

    $.$$('.seg button', el).forEach(b => b.onclick = () => { this.view = b.dataset.view; this.render(el); });
    $.$$('.rs-bar .chip', el).forEach(b => b.onclick = () => { this.filter = b.dataset.filter; this.render(el); });
    $.$$('th.sortable', el).forEach(th => th.onclick = () => {
      const k = th.dataset.sort;
      this.sort = { key: k, dir: this.sort.key === k ? -this.sort.dir : 1 };
      this.render(el);
    });
    $.$$('.rs-table tbody tr', el).forEach(tr => tr.onclick = e => {
      if (e.target.closest('[data-renew]')) return;
      this.selId = this.selId === tr.dataset.id ? null : tr.dataset.id;
      this.render(el);
      // 좁은 화면에서는 요약 패널이 표 위에 붙으므로 그쪽으로 스크롤
      if (this.selId && matchMedia('(max-width: 1023px)').matches) $.$('#rs-side', el).scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    $.$$('[data-renew]', el).forEach(b => b.onclick = () => $.GameStubs.openContractTalks(b.dataset.renew));
    const close = $.$('#rs-close', el);
    if (close) close.onclick = () => { this.selId = null; this.render(el); };
    const prof = $.$('#rs-profile', el);
    if (prof) prof.onclick = () => $.GameStubs.openPlayerProfile(this.selId);
  },

  homeNation(t) {
    return { LCK: 'South Korea', LPL: 'China', LCS: 'United States' }[t.league] || null;
  },

  side(t) {
    const p = t.players.find(x => x.id === this.selId);
    if (!p) return `<div class="rs-side-empty">${$.Icons.role.player}<p>선수를 선택하면<br>요약 정보가 여기에 표시됩니다.</p></div>`;
    const s = this.status(p);
    const a = p.attributes || {};
    const grp = (label, obj, names) => `
      <div class="attr-grp"><h4>${label}</h4>${Object.entries(obj || {}).map(([k, v]) => `<div class="attr-row"><span>${names[k] || k}</span>${this.attrCell(v)}</div>`).join('')}</div>`;
    const [ml, mc] = this.MORALE[s.morale];
    return `
      <div class="rs-card" style="--c:${t.color}">
        <button class="icon-btn rs-x" id="rs-close" title="닫기">✕</button>
        <div class="rs-hero">
          ${$.G.face(p, 'rs-photo')}
          <div class="rs-id">
            <div class="rs-pos">${$.G.pos(p.role, true)}${p.sub ? '<i class="sub-tag">후보</i>' : ''}</div>
            <h3>${$.G.ovr(p, 'xl')}${$.UI.esc(p.name)}</h3>
            <small>${$.UI.esc(p.nativeName || '')} ${p.realName ? '· ' + $.UI.esc(p.realName) : ''}</small>
            <span class="nat">${$.G.flag(p.nation)}${$.UI.esc($.G.nationName(p.nation))}</span>
          </div>
        </div>
        <div class="rs-facts">
          <div><span class="k">나이</span><b>${p.age ?? '-'}</b><small>${p.birthdate ? p.birthdate.replace(/-/g, '.') : ''}</small></div>
          <div><span class="k">OVR</span><b>${p.ovr}</b><small>1–99</small></div>
          <div><span class="k">컨디션</span><b>${s.condition}%</b></div>
          <div><span class="k">사기</span><b class="morale ${mc}">${ml}</b></div>
          <div class="wide"><span class="k">계약 만료</span><b>${p.contractEnd ? p.contractEnd.replace(/-/g, '.') : '정보 없음'}</b><small>${this.cell(p, 'left')}</small></div>
        </div>
        <div class="rs-attrs">
          ${grp(Attributes.groups.physical.label, a.physical, Attributes.groups.physical.keys)}
          ${grp(Attributes.groups.macro.label, a.macro, Attributes.groups.macro.keys)}
          ${grp(Attributes.groups.mental.label, a.mental, Attributes.groups.mental.keys)}
          ${grp('포지션 특화', a.role, Attributes.role[p.role] || {})}
        </div>
        <div class="rs-actions">
          <button class="btn-primary btn-sm" id="rs-profile">선수 프로필</button>
          <button class="btn-ghost btn-sm" data-renew="${p.id}">재계약 협상</button>
        </div>
      </div>`;
  },
};

// ---------- js/champions.js ----------
export const Champions = {
  list: null,
  meta: null,
  q: '',
  pos: 'ALL',
  tag: 'ALL',
  sort: 'name',
  selId: null,

  TAGS: [['Fighter', '전사'], ['Tank', '탱커'], ['Mage', '마법사'], ['Assassin', '암살자'], ['Marksman', '원거리 딜러'], ['Support', '서포터']],
  INFO: [['attack', '공격'], ['defense', '방어'], ['magic', '마법'], ['difficulty', '난이도']],
  DMG: { PHYSICAL_DAMAGE: '물리', MAGIC_DAMAGE: '마법' },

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
      this._p = fetch('data/champions.json').then(r => r.json()).then(d => {
        this.meta = d.meta;
        this.list = d.champions;
        this.byId = Object.fromEntries(d.champions.map(c => [c.id, c]));
        // 겸용 챔피언: 프로 경기에서 여러 포지션으로 나오는 챔피언은 그 포지션 모두에 넣는다 (원래 주 포지션이 맨 앞)
        Object.entries(this.FLEX).forEach(([id, ps]) => { const c = this.byId[id]; if (c) c.positions = [...new Set([...c.positions, ...ps])]; });
        return this.list;
      });
    }
    return this._p;
  },

  filtered() {
    const q = this.q.trim().toLowerCase();
    const out = this.list.filter(c =>
      (this.pos === 'ALL' || c.positions.includes(this.pos)) &&
      (this.tag === 'ALL' || c.tags.includes(this.tag)) &&
      (!q || c.name.includes(q) || c.nameEn.toLowerCase().includes(q) || c.title.includes(q)));
    const by = {
      name: (a, b) => a.name.localeCompare(b.name, 'ko'),
      diff: (a, b) => b.info.difficulty - a.info.difficulty || a.name.localeCompare(b.name, 'ko'),
      new: (a, b) => (b.releaseDate || '9999').localeCompare(a.releaseDate || '9999'),
    }[this.sort];
    return out.sort(by);
  },

  async render(el) {
    el.innerHTML = '<div class="placeholder-view"><p>챔피언 정보를 불러오는 중…</p></div>';
    await this.load();
    if (!this.selId) this.selId = this.list[0].id;
    const chip = (group, val, label, cur) =>
      `<button class="${val === cur ? 'on' : ''}" data-${group}="${val}">${label}</button>`;
    el.innerHTML = `
      <div class="champ-page">
        <div class="ch-main">
          <div class="card ch-head">
            <div class="rs-title">
              <h2>챔피언 <small>${this.list.length}명</small></h2>
              <span>챔피언을 누르면 기본 능력치와 스킬을 볼 수 있습니다 · 포지션은 프로 경기에서 주로 가는 라인</span>
            </div>
            <input class="ch-search" type="search" placeholder="이름·영문명·칭호 검색" value="${$.UI.esc(this.q)}">
          </div>
          <div class="ch-bar">
            <div class="seg ch-pos">${chip('pos', 'ALL', '전체', this.pos)}${['TOP', 'JGL', 'MID', 'BOT', 'SUP'].map(r =>
              chip('pos', r, $.G.pos(r) + $.G.ROLE_KO[r], this.pos)).join('')}</div>
            <div class="seg ch-tag">${chip('tag', 'ALL', '모든 역할군', this.tag)}${this.TAGS.map(([t, k]) => chip('tag', t, k, this.tag)).join('')}</div>
            <select class="ch-sort">
              <option value="name">가나다순</option><option value="diff">난이도 높은 순</option><option value="new">최신 출시 순</option>
            </select>
            <span class="ch-count"></span>
          </div>
          <div class="ch-grid"></div>
        </div>
        <aside class="card ch-detail"></aside>
      </div>`;
    $.$('.ch-sort', el).value = this.sort;

    $.$('.ch-search', el).addEventListener('input', e => { this.q = e.target.value; this.drawGrid(el); });
    $.$('.ch-sort', el).addEventListener('change', e => { this.sort = e.target.value; this.drawGrid(el); });
    $.$$('.ch-bar .seg', el).forEach(seg => seg.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.pos) this.pos = b.dataset.pos;
      if (b.dataset.tag) this.tag = b.dataset.tag;
      $.$$('button', seg).forEach(x => x.classList.toggle('on', x === b));
      this.drawGrid(el);
    }));
    $.$('.ch-grid', el).addEventListener('click', e => {
      const card = e.target.closest('.ch-card');
      if (!card) return;
      this.selId = card.dataset.id;
      $.$$('.ch-card', el).forEach(c => c.classList.toggle('sel', c === card));
      this.drawDetail(el);
      if (matchMedia('(max-width: 1023px)').matches) $.$('.ch-detail', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    this.drawGrid(el);
    this.drawDetail(el);
  },

  drawGrid(el) {
    const list = this.filtered();
    $.$('.ch-count', el).textContent = `${list.length}명`;
    $.$('.ch-grid', el).innerHTML = list.length ? list.map(c => `
      <button class="ch-card ${c.id === this.selId ? 'sel' : ''}" data-id="${c.id}" title="${$.UI.esc(c.name)} — ${$.UI.esc(c.title)}">
        <img src="${c.icon}" alt="" loading="lazy">
        <b>${$.UI.esc(c.name)}</b>
        <span class="ch-card-pos">${c.positions.map(p => $.G.pos(p)).join('')}</span>
      </button>`).join('') : '<p class="ch-empty">조건에 맞는 챔피언이 없습니다.</p>';
  },

  drawDetail(el) {
    const c = this.byId[this.selId];
    const s = c.stats;
    const stat = (k, v, per) => `<div><span>${k}</span><b class="num">${v}${per ? `<small>+${per}</small>` : ''}</b></div>`;
    const skill = (key, sk) => `
      <div class="ch-skill">
        <img src="${sk.icon}" alt="" loading="lazy">
        <div>
          <div class="ch-sk-head"><i>${key}</i><b>${$.UI.esc(sk.name)}</b>${sk.cooldown ? `<span>재사용 ${$.UI.esc(sk.cooldown)}초</span>` : ''}</div>
          <p>${$.UI.esc(sk.desc)}</p>
        </div>
      </div>`;
    $.$('.ch-detail', el).innerHTML = `
      <div class="ch-splash" style="background-image:url('${c.splash}')">
        <div class="ch-splash-txt">
          <span>${$.UI.esc(c.title)}</span>
          <h3>${$.UI.esc(c.name)} <small>${$.UI.esc(c.nameEn)}</small></h3>
        </div>
      </div>
      <div class="ch-tags">
        ${c.positions.map(p => `<span class="ch-tag pos">${$.G.pos(p)}${$.G.ROLE_KO[p]}</span>`).join('')}
        ${c.tagsKo.map(t => `<span class="ch-tag">${t}</span>`).join('')}
        <span class="ch-tag dim">${c.attackType === 'RANGED' ? '원거리' : '근거리'}</span>
        ${c.damageType ? `<span class="ch-tag dim">${this.DMG[c.damageType] || ''} 피해</span>` : ''}
        ${c.positionsGuessed ? '<span class="ch-tag warn" title="프로 경기 데이터가 아직 없어 역할군으로 추정">포지션 추정</span>' : ''}
      </div>
      <div class="ch-info">${this.INFO.map(([k, label]) => `
        <div><span>${label}</span><div class="ch-info-bar"><i class="${k}" style="width:${c.info[k] * 10}%"></i></div><b class="num">${c.info[k]}</b></div>`).join('')}
      </div>
      <h4>기본 능력치 <small>1레벨 · +레벨당</small></h4>
      <div class="ch-stats">
        ${stat('체력', s.hp, s.hpPerLevel)}
        ${stat(!c.resource || c.resource === '없음' ? '자원' : $.UI.esc(c.resource), !c.resource || c.resource === '없음' ? '없음' : s.mp || '-', s.mpPerLevel || 0)}
        ${stat('공격력', s.ad, s.adPerLevel)}
        ${stat('공격 속도', s.as.toFixed(3), s.asPerLevel + '%')}
        ${stat('방어력', s.armor, s.armorPerLevel)}
        ${stat('마법 저항력', s.mr, s.mrPerLevel)}
        ${stat('사거리', s.range)}
        ${stat('이동 속도', s.ms)}
      </div>
      <h4>스킬</h4>
      <div class="ch-skills">
        ${skill('P', c.passive)}
        ${c.spells.map(sp => skill(sp.key, sp)).join('')}
      </div>
      <h4>소개 ${c.releaseDate ? `<small>출시 ${c.releaseDate.replace(/-/g, '.')}</small>` : ''}</h4>
      <p class="ch-lore">${$.UI.esc(c.lore)}</p>
      <!-- TODO: 기능 연결 — 메타 티어·프로 픽밴률·선수별 숙련도 -->`;
  },
};

// ---------- js/traits.js ----------
export const Traits = {
  defs: [],
  byId: {},
  cfg: null,
  cache: null,

  load() {
    if (!this._p) {
      this._p = Promise.all([
        $.Mastery.load(),
        fetch('data/traits.json').then(r => r.ok ? r.json() : { traits: [] }).catch(() => ({ traits: [] })),
      ]).then(([, d]) => {
        this.cfg = d;
        this.defs = d.traits || [];
        this.byId = Object.fromEntries(this.defs.map(t => [t.id, t]));
        this.cache = null;
        if ($.Mastery.pools) $.Mastery.recalc();     // 특성이 숙련 경험치에 닿는다
      });
    }
    return this._p;
  },

  // 최근 3시즌 프로 기록 요약 (40판 미만은 표본 부족으로 제외)
  summary(pid) {
    const pool = ($.Mastery.pools && $.Mastery.pools[pid]) || [];
    const g = pool.reduce((s, e) => s + e.g, 0);
    if (g < 40) return null;
    const sum = k => pool.reduce((s, e) => s + e[k], 0) / g;
    return {
      deathsLow: -sum('d'),
      killsHigh: sum('k'),
      assistsHigh: sum('a'),
      poolWide: pool.filter(e => e.g >= 3).length,
      oneTrick: Math.max(...pool.map(e => e.g)) / g,
    };
  },

  // 자동 부여 후보: 포지션 안에서 기준 값 상위 top 비율 (능력치 attr · 프로 기록 stat · 숨은 능력치 hidden)
  val(p, a, sum) {
    if (a.stat) return sum ? sum[a.stat] : null;
    if (a.attr) { const A = p.attributes || {}; for (const g of ['physical', 'macro', 'mental', 'role']) if (A[g] && A[g][a.attr] != null) return A[g][a.attr]; return null; }
    return null;
  },
  ranked() {
    const players = Player.all().map(x => x.p).filter(p => p.role !== 'COACH');
    const sums = new Map(players.map(p => [p.id, this.summary(p.id)]));
    const out = {};
    this.defs.filter(t => t.auto && (t.auto.attr || t.auto.stat)).forEach(t => {
      const a = t.auto, byRole = {};
      players.forEach(p => { if (a.roles && !a.roles.includes(p.role)) return; const v = this.val(p, a, sums.get(p.id)); if (v == null) return; (byRole[p.role] ||= []).push([p.id, v]); });
      Object.entries(byRole).forEach(([role, l]) => {
        l.sort((x, y) => y[1] - x[1]);
        const top = a.top * ((a.roleBoost || {})[role] || 1);
        l.slice(0, Math.max(1, Math.round(l.length * top))).forEach(([id]) => { if ($.G.rand(id, 'tr:' + t.id) < (a.chance ?? 1)) (out[id] ||= []).push(t.id); });
      });
    });
    return out;
  },

  // 부여: 지정(give) 먼저, 그다음 자동 규칙. 한 사람당 최대 max(3)개. 특성이 없는 선수도 있다
  build() {
    const c = this.cfg || {}, give = c.give || {}, max = c.max || 3, ranked = this.ranked(), map = {};
    Player.all().forEach(({ p }) => {
      if (p.role === 'COACH') return;
      const got = [...(give[p.id] || [])];
      const auto = [...(ranked[p.id] || [])];
      this.defs.forEach(t => {
        const a = t.auto; if (!a || a.attr || a.stat) return;
        if (a.hidden) { const v = ((p.attributes || {}).hidden || {})[a.hidden]; if (v == null || (a.min != null && v < a.min) || (a.max != null && v > a.max)) return; if ($.G.rand(p.id, 'tr:' + t.id) < (a.chance ?? 1)) auto.push(t.id); return; }
        if (a.age) { if (!p.age || (a.age.max && p.age > a.age.max) || (a.age.min && p.age < a.age.min)) return; if ($.G.rand(p.id, 'tr:' + t.id) < (a.chance ?? 1)) auto.push(t.id); return; }
        const pr = typeof a.rand === 'number' ? a.rand : (a.rand || {})[p.role] || 0;
        if ($.G.rand(p.id, 'tr:' + t.id) < pr) auto.push(t.id);
      });
      // 자동 특성은 무작위 순서로 (같은 선수는 항상 같은 순서)
      auto.sort((x, y) => $.G.rand(p.id, 'ord:' + x) - $.G.rand(p.id, 'ord:' + y));
      // 몇 개를 가질지: 3개는 리그 최상위(OVR 94+)만. 보통은 1~2개, 없는 선수도 많다
      const o = p.ovr || 60, r = $.G.rand(p.id, 'trn');
      const want = o >= 94 ? (r < .35 ? 3 : r < .8 ? 2 : 1) : o >= 88 ? (r < .05 ? 0 : r < .55 ? 1 : 2) : o >= 78 ? (r < .15 ? 0 : r < .75 ? 1 : 2) : (r < .35 ? 0 : r < .85 ? 1 : 2);
      const cap = Math.min(max, o >= 94 ? 3 : 2), n = Math.min(cap, Math.max(want, Math.min(got.length, cap)));
      // 후보가 모자라면: 이 선수가 가장 잘하는 능력치에 맞는 범용 특성으로 채운다
      if (new Set([...got, ...auto]).size < n) {
        const extra = this.defs.filter(t => t.auto && t.auto.attr && !['clutch'].includes(t.id) && (!t.auto.roles || t.auto.roles.includes(p.role)) && !got.includes(t.id) && !auto.includes(t.id))
          .map(t => [t.id, this.val(p, t.auto, null) || 0]).sort((x, y) => y[1] - x[1]).map(x => x[0]);
        auto.push(...extra);
      }
      map[p.id] = [...new Set([...got, ...auto])].filter(id => this.byId[id]).slice(0, n);
    });
    // 판타지 카드 선수(fz-): 자동 특성 대신 카드의 특성 — 라이브 카드는 원래 선수 특성, ICON은 지정 특성 + 전용 특성
    Player.all().forEach(({ p }) => {
      if (!p.fz || typeof $.Fantasy === 'undefined' || !$.App.state.fantasy) return;
      const fc = $.Fantasy.card(p.fz); if (!fc) { map[p.id] = []; return; }
      if (!fc.icon) { map[p.id] = (map[fc.pid || fc.id] || []).slice(); return; }   // RS 카드: 원래 선수(pid) 특성
      if (typeof $.Packs !== 'undefined' && !$.Packs.iconData) $.Packs.load().then(() => { this.cache = null; });   // ICON 데이터가 아직이면 읽은 뒤 다시
      const ib = (typeof $.Packs !== 'undefined' && $.Packs.iconData ? $.Packs.pool().icon.find(x => x.id === fc.id) : null) || {}, ids = (ib.traits || []).filter(id => this.byId[id]), it = ib.trait || fc.trait;
      if (it && it.name) { const k = 'ic:' + fc.id; this.byId[k] = { id: k, icon: it.icon || '✦', name: it.name, desc: it.desc || '', fx: it.fx || {}, exclusive: true }; ids.push(k); }
      map[p.id] = ids;
    });
    return map;
  },
  has(pid, id) { if (!this.cfg) return false; if (!this.cache) this.cache = this.build(); return (this.cache[pid] || []).includes(id); },
  // 이 선수 특성들의 효과 값 (없으면 dflt)
  fx(pid, key, dflt) { if (!this.cfg) return dflt; for (const t of this.of(pid)) if (t.fx && t.fx[key] != null) return t.fx[key]; return dflt; },

  of(pid) {
    if (!this.cfg) return [];
    if (!this.cache) this.cache = this.build();
    return (this.cache[pid] || []).map(id => this.byId[id]);
  },

  // 화면 표시: 아이콘만(목록) / 아이콘+이름(프로필)
  icons(pid) {
    return this.of(pid).map(t => `<i class="tr-ic" title="${$.UI.esc(t.name)}: ${$.UI.esc(t.desc)}">${t.icon}</i>`).join('');
  },
  chips(pid, empty = '') {
    const list = this.of(pid);
    if (!list.length) return empty;
    return `<div class="tr-chips">${list.map(t => `<span class="tr-chip" title="${$.UI.esc(t.desc)}"><i>${t.icon}</i>${$.UI.esc(t.name)}</span>`).join('')}</div>`;
  },
  rows(pid) {
    const list = this.of(pid);
    if (!list.length) return '<p class="ms-none">특별한 특성이 없습니다.</p>';
    return `<ul class="tr-list">${list.map(t => `<li><i>${t.icon}</i><div><b>${$.UI.esc(t.name)}</b><span>${$.UI.esc(t.desc)}</span></div></li>`).join('')}</ul>`;
  },
};

// ---------- js/fixtures.js ----------
export const Fixtures = {
  scope: 'mine',   // mine | league
  eventId: 'all',
  month: null,     // 캘린더: 'YYYY-MM'
  selDay: null,

  team() { return Roster.team(); },
  today() { return $.Clock.today(); },

  side(id, cls = '', m = null) {
    const t = Schedule.team(id);
    if (t) return `<span class="fx-team ${cls}">${$.G.team(t, 'xs')}<b>${$.UI.esc(t.short)}</b></span>`;
    const label = m && m.group ? m.group : '미정';
    return `<span class="fx-team tbd ${cls}" title="${m && m.group ? '앞 단계 순위가 정해지면 배정' : '진출팀 확정 후 배정'}"><i class="fx-tbd">?</i><b>${$.UI.esc(label)}</b></span>`;
  },
  ord(m) { const o = Schedule.orderLabel(m); return o ? `<span class="fx-ord">${o}</span>` : ''; },
  evBadge(ev) {
    const [, cls] = Schedule.KIND[ev.kind];
    return `<span class="fx-ev ${cls} ev-link" data-ev="${ev.id}" title="대회 페이지">${$.UI.esc(ev.short)}</span>`;
  },
  time(m) { return m.t.slice(11, 16); },

  // ---------- 경기 일정 ----------
  async renderFixtures(el) {
    el.innerHTML = '<div class="placeholder-view"><p>일정을 불러오는 중…</p></div>';
    await $.Portal.ready;
    await Schedule.load();
    const t = this.team();
    const mine = Schedule.forTeam(t.id);
    const next = Schedule.next(t.id, this.today());
    const evs = Schedule.eventsFor(t.league).filter(e => e.league !== 'ALL' && !e.past && Schedule.released(e));
    const rel = Schedule.nextRelease(t.league, this.today());

    el.innerHTML = `
      <div class="fx-page">
        <div class="fx-main">
          <div class="card rs-head">
            <div class="rs-title">
              <h2>경기 일정 <small>${$.UI.esc(t.name)} · ${Schedule.season()} 시즌</small></h2>
              <span>${Schedule.BASE} 실제 ${t.league} 일정 틀 · 한국 시간 · 일정은 실제와 비슷한 시기에 단계별로 발표됩니다</span>
            </div>
            <div class="rs-stats">
              <div><span class="k">확정 경기</span><b>${mine.length}</b></div>
              <div><span class="k">다음 경기</span><b>${next ? 'D-' + $.Fmt.daysBetween(this.today(), next.t) : '-'}</b></div>
              <div><span class="k">다음 일정 발표</span><b>${rel ? rel.pub.slice(5).replace('-', '.') : '-'}</b></div>
            </div>
          </div>
          <div class="ch-bar">
            <div class="seg fx-scope">
              <button class="${this.scope === 'mine' ? 'on' : ''}" data-s="mine">우리 팀</button>
              <button class="${this.scope === 'league' ? 'on' : ''}" data-s="league">${t.league} 전체</button>
            </div>
            <select class="ch-sort fx-ev-sel">
              <option value="all">모든 대회</option>
              ${evs.map(e => `<option value="${e.id}" ${this.eventId === e.id ? 'selected' : ''}>${$.UI.esc(e.label)}</option>`).join('')}
            </select>
            <span class="ch-count fx-count"></span>
          </div>
          <div class="fx-list"></div>
        </div>
        <aside class="card fx-side">${this.timeline(t.league)}</aside>
      </div>`;

    $.$('.fx-scope', el).onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      this.scope = b.dataset.s;
      $.$$('.fx-scope button', el).forEach(x => x.classList.toggle('on', x === b));
      this.drawList(el);
    };
    $.$('.fx-ev-sel', el).onchange = e => { this.eventId = e.target.value; this.drawList(el); };
    $.$('.fx-list', el).onclick = e => { const r = e.target.closest('[data-mid]'); if (r && typeof $.CompResults !== 'undefined') { e.stopPropagation(); $.CompResults.report(r.dataset.mid); } };
    this.drawList(el);
  },

  drawList(el) {
    const t = this.team();
    let list = this.scope === 'mine' ? Schedule.forTeam(t.id) : [...Schedule.forLeague(t.league), ...Schedule.matches.filter(m => m.league === 'INTL')];
    if (this.eventId !== 'all') list = list.filter(m => m.event === this.eventId);
    list.sort((a, b) => a.t.localeCompare(b.t));
    $.$('.fx-count', el).textContent = `${list.length}경기`;
    const next = Schedule.next(t.id, this.today());
    let lastMonth = '', lastDay = '';
    $.$('.fx-list', el).innerHTML = list.length ? list.map(m => {
      const ev = Schedule.eventOf(m);
      const ym = m.t.slice(0, 7), day = m.t.slice(0, 10);
      const head = ym !== lastMonth ? `<h3 class="fx-month">${+ym.slice(0, 4)}년 ${+ym.slice(5, 7)}월</h3>` : '';
      const dayCell = day !== lastDay ? `<div class="fx-day"><b>${+day.slice(8)}</b><span>${$.Fmt.dow(day)}</span></div>` : '<div class="fx-day"></div>';
      lastMonth = ym; lastDay = day;
      const isMine = m.t1 === t.id || m.t2 === t.id;
      return `${head}
        <div class="fx-row ${isMine ? 'mine' : ''} ${next && next.id === m.id ? 'next' : ''} ${($.App.state.season || {})[m.id] ? 'cr-row played' : ''}" ${($.App.state.season || {})[m.id] ? `data-mid="${m.id}"` : ''}>
          ${dayCell}
          <span class="fx-time num">${this.time(m)}${this.ord(m)}</span>
          ${this.evBadge(ev)}
          <div class="fx-vs">${this.side(m.t1, 'l', m)}${($.App.state.season || {})[m.id] ? `<b class="fx-score">${$.App.state.season[m.id].s1} : ${$.App.state.season[m.id].s2}</b>` : '<i>vs</i>'}${this.side(m.t2, 'r', m)}</div>
          <span class="fx-tab">${$.UI.esc($.G.tab(m.tab))}</span>
          <span class="fx-bo">Bo${m.bo}</span>
          ${next && next.id === m.id ? '<span class="fx-next">다음 경기</span>' : ''}
        </div>`;
    }).join('') : this.emptyNote(t.league);
  },

  emptyNote(league) {
    const rel = Schedule.nextRelease(league, this.today());
    const first = Schedule.firstEvent(league);
    return `<div class="card fx-empty">
      <b>아직 발표된 경기 일정이 없습니다</b>
      ${first ? `<span>${$.Sim.josa($.UI.esc(first.label), '은', '는')} ${$.Fmt.dayLabel(first.start)} 개막합니다.</span>` : ''}
      ${rel ? `<span>${$.UI.esc(rel.short)} 대진·일정은 <em>${$.Fmt.dayLabel(rel.pub)}경</em> 발표 예정입니다. (실제 ${Schedule.BASE}년에는 개막 ${rel.lead}일 전에 공개)</span>` : ''}
      <small>멀리 있는 대회는 기간만 정해져 있고, 대진은 발표일이 되어야 나옵니다.</small>
    </div>`;
  },

  // 시즌 흐름: 리그 단계 + 국제대회
  timeline(league) {
    const today = this.today();
    const evs = Schedule.seasonEvents(league).filter(e => e.kind !== 'event' || e.league === league).sort((a, b) => a.start.localeCompare(b.start));
    return `
      <h3 class="fx-side-h">${Schedule.season()} 시즌 흐름</h3>
      <div class="fx-tl">${evs.map(e => {
        const state = e.end < today ? 'done' : e.start <= today ? 'now' : '';
        const [kind, cls] = Schedule.KIND[e.kind];
        return `
          <div class="fx-tl-row ${state}">
            <i class="fx-dot ${cls}"></i>
            <div>
              <b class="ev-link" data-ev="${e.id}">${$.UI.esc(e.label)}</b>
              <span>${e.start.slice(5).replace('-', '.')} – ${e.end.slice(5).replace('-', '.')} · ${kind}${state === 'now' ? ' · <em>진행 중</em>' : ''}</span>
              ${Schedule.releaseText(e) ? `<small class="${Schedule.released(e) ? 'rel' : 'unrel'}">${Schedule.releaseText(e)}</small>` : ''}
            </div>
          </div>`;
      }).join('')}</div>`;
  },

  // ---------- 캘린더 ----------
  async renderCalendar(el) {
    el.innerHTML = '<div class="placeholder-view"><p>캘린더를 불러오는 중…</p></div>';
    await $.Portal.ready;
    await Schedule.load();
    const t = this.team();
    this.month = this.month || this.today().slice(0, 7);
    this.selDay = this.selDay || this.today();
    el.innerHTML = `
      <div class="fx-page cal-page">
        <div class="fx-main">
          <div class="card cal-head">
            <button class="cal-nav" data-d="-1" aria-label="이전 달">‹</button>
            <h2 class="cal-title"></h2>
            <button class="cal-nav" data-d="1" aria-label="다음 달">›</button>
            <button class="btn-ghost cal-today">오늘</button>
            <div class="cal-legend">
              ${['stove', 'regular', 'playoffs', 'intl'].map(k => `<span><i class="fx-dot ${Schedule.KIND[k][1]}"></i>${Schedule.KIND[k][0]}</span>`).join('')}
              <span><i class="cal-my-dot"></i>우리 팀 경기</span>
            </div>
          </div>
          <div class="card cal-grid-wrap"><div class="cal-grid"></div></div>
        </div>
        <aside class="card fx-side cal-side"></aside>
      </div>`;
    $.$$('.cal-nav', el).forEach(b => b.onclick = () => { this.month = this.shiftMonth(this.month, +b.dataset.d); this.drawMonth(el); });
    $.$('.cal-today', el).onclick = () => { this.month = this.today().slice(0, 7); this.selDay = this.today(); this.drawMonth(el); this.drawDay(el); };
    $.$('.cal-grid', el).onclick = e => {
      const c = e.target.closest('[data-day]'); if (!c) return;
      this.selDay = c.dataset.day;
      $.$$('.cal-cell', el).forEach(x => x.classList.toggle('sel', x === c));
      this.drawDay(el);
      if (matchMedia('(max-width: 1023px)').matches) $.$('.cal-side', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    $.$('.cal-side', el).onclick = e => { const r = e.target.closest('[data-mid]'); if (r && typeof $.CompResults !== 'undefined') { e.stopPropagation(); $.CompResults.report(r.dataset.mid); } };
    this.drawMonth(el);
    this.drawDay(el);
  },

  shiftMonth(ym, n) {
    ym = ym || this.today().slice(0, 7);
    const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1);
    const out = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const [lo, hi] = Schedule.range();
    return out < lo ? lo : out > hi ? hi : out;
  },

  drawMonth(el) {
    const t = this.team();
    const [y, m] = this.month.split('-').map(Number);
    $.$('.cal-title', el).textContent = `${y}년 ${m}월`;
    const first = new Date(y, m - 1, 1);
    const lead = (first.getDay() + 6) % 7; // 월요일 시작
    const days = new Date(y, m, 0).getDate();
    const ymd = d => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const mine = Schedule.forTeam(t.id);
    const league = Schedule.forLeague(t.league);
    const today = this.today();
    const pubs = day => Schedule.eventsFor(t.league).filter(e => e.pub === day && e.kind !== 'stove' && !e.past && (e.league === t.league || e.league === 'INTL'));
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<div class="cal-cell empty"></div>');
    for (let d = 1; d <= days; d++) {
      const day = ymd(d);
      const evs = Schedule.eventsOn(t.league, day).filter(e => e.kind !== 'event' || e.league === t.league);
      const my = mine.filter(x => x.t.startsWith(day));
      const lg = league.filter(x => x.t.startsWith(day)).length + Schedule.matches.filter(x => x.league === 'INTL' && x.t.startsWith(day)).length;
      cells.push(`
        <div class="cal-cell ${day === today ? 'today' : ''} ${day === this.selDay ? 'sel' : ''} ${day < today ? 'past' : ''}" data-day="${day}">
          <span class="cal-d">${d}</span>
          <div class="cal-bars">${evs.map(e => `<i class="fx-bar ${Schedule.KIND[e.kind][1]} ${Schedule.released(e) ? '' : 'unrel'}" title="${$.UI.esc(e.label)}${Schedule.released(e) ? '' : ' · 일정 미발표'}"></i>`).join('')}</div>
          ${pubs(day).map(e => `<span class="cal-pub" title="${$.UI.esc(e.label)} 일정 발표">📢 ${$.UI.esc(e.short)}</span>`).join('')}
          ${my.map(x => { const o = Schedule.opponent(x, t.id); return `<div class="cal-my">${o ? $.G.team(o, 'xs') : ''}<span>${o ? $.UI.esc(o.short) : '미정'}</span><small>${this.time(x)}</small></div>`; }).join('')}
          ${!my.length && lg ? `<span class="cal-lg">경기 ${lg}</span>` : ''}
        </div>`);
    }
    $.$('.cal-grid', el).innerHTML = ['월', '화', '수', '목', '금', '토', '일'].map(d => `<div class="cal-dow">${d}</div>`).join('') + cells.join('');
  },

  drawDay(el) {
    const t = this.team();
    const day = this.selDay;
    const evs = Schedule.eventsOn(t.league, day);
    const ms = Schedule.matches.filter(m => m.t.startsWith(day) && (m.league === t.league || m.league === 'INTL'));
    // TODO: 기능 연결 — 훈련·스크림·면담 등 구단 일정
    $.$('.cal-side', el).innerHTML = `
      <h3 class="fx-side-h">${$.Fmt.date(day)}</h3>
      ${evs.length ? `<div class="cal-evs">${evs.map(e => `<div>${this.evBadge(e)}<span>${e.start.slice(5).replace('-', '.')} – ${e.end.slice(5).replace('-', '.')}${Schedule.released(e) ? '' : ' · 일정 미발표'}</span></div>`).join('')}</div>` : '<p class="ms-none">공식 일정 없음</p>'}
      ${(() => { const p = Schedule.eventsFor(t.league).filter(e => e.pub === day && e.kind !== 'stove' && !e.past); return p.length ? `<div class="cal-evs">${p.map(e => `<div>📢 <span>${$.UI.esc(e.label)} 대진·일정 발표</span></div>`).join('')}</div>` : ''; })()}
      <h4>경기 <small>${ms.length}</small></h4>
      ${ms.length ? ms.map(m => `
        <div class="fx-row compact ${m.t1 === t.id || m.t2 === t.id ? 'mine' : ''} ${($.App.state.season || {})[m.id] ? 'cr-row played' : ''}" ${($.App.state.season || {})[m.id] ? `data-mid="${m.id}"` : ''}>
          <span class="fx-time num">${this.time(m)}${this.ord(m)}</span>
          <div class="fx-vs">${this.side(m.t1, 'l', m)}${($.App.state.season || {})[m.id] ? `<b class="fx-score">${$.App.state.season[m.id].s1} : ${$.App.state.season[m.id].s2}</b>` : '<i>vs</i>'}${this.side(m.t2, 'r', m)}</div>
          <span class="fx-bo">Bo${m.bo}</span>
        </div>`).join('') : '<p class="ms-none">이 날은 경기가 없습니다.</p>'}`;
  },
};

// ---------- js/career.js ----------
export const Career = {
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
  contract(m, t) {
    const mc = typeof $.Board !== 'undefined' && $.Board.contract();
    const pay = { LCK: ['원', [0, 1.2, 2, 3.5, 5.5, 8]], LPL: ['원', [0, 1.5, 2.5, 4, 6.5, 9]], LEC: ['원', [0, .8, 1.3, 2, 3, 4.5]], LCS: ['원', [0, .9, 1.4, 2.2, 3.2, 4.8]] }[t.league];
    const v = pay[1][t.rep || 2] * (0.8 + m.reputation / 100);
    const from = m.createdAt || $.Clock.START;
    return { from: mc ? mc.from : from, to: mc ? mc.to : `${$.Clock.year(from) + 2}-11-30`, salary: `연 ${v.toFixed(1)}억 원` };
  },
  // 관계 수치: 배경·평판 기준 출발점. TODO: 기능 연결 — 성적·인터뷰·선수 면담으로 변동
  // 진행 중에는 저장된 관계 수치(World), 처음에는 배경·평판으로 정한 값
  relations(m) {
    const r = $.App.state.rel;
    if (r) return Object.entries($.World.KEYS).map(([k, l]) => [l, Math.round(r[k])]);
    return this.baseRelations(m);
  },
  baseRelations(m) {
    const bg = m.background.type;
    const c = v => Math.max(5, Math.min(95, Math.round(v)));
    return [
      ['이사회 신뢰', c(50 + m.reputation * .3)],
      ['선수단 신뢰', c(55 + m.reputation * .2 + (bg === 'ex-pro' ? 10 : bg === 'analyst' ? -6 : 0))],
      ['팬 지지', c(35 + m.reputation * .5 + (bg === 'caster' ? 12 : 0))],
      ['미디어 관계', c(45 + m.reputation * .2 + (bg === 'caster' ? 15 : 0))],
    ];
  },
  meter(label, v, cls = '') {
    // cls에 inv가 있으면 낮을수록 좋은 수치 (피로도 등)
    const g = cls.includes('inv') ? 100 - v : v;
    const tone = g >= 70 ? 'good' : g >= 45 ? 'mid' : 'bad';
    return `<div class="cr-meter ${cls}"><span>${label}</span><div class="cr-bar"><i class="${tone}" style="width:${v}%"></i></div><b class="num">${v}</b></div>`;
  },
  ymd(s) { return (s || '').replace(/-/g, '.'); },
  head(title, sub) {
    return `<div class="card rs-head"><div class="rs-title"><h2>${title}</h2>${sub ? `<span>${sub}</span>` : ''}</div></div>`;
  },

  // ---------- 감독 기록 (이 커리어에서 맡은 팀 · 치른 경기 · 우승) ----------
  // 우승 종류: 대회 단계 → 트로피 칸
  TROPHY_OF: { worlds: 'worlds', msi: 'msi', 'first-stand': 'fs', ewc: 'ewc', kespa: 'kespa', 'lck-po': 'league', 'lpl-gf': 'league', 'lec-summerpo': 'league', 'lcs-summerpo': 'league',
    'lck-cup': 'cup', 'lpl-s1po': 'cup', 'lec-versuspo': 'cup', 'lcs-lockin': 'cup', 'lck-rtm': 'other', 'lpl-s2po': 'other', 'lpl-rf': 'other', 'lec-springpo': 'other', 'lcs-springpo': 'other' },
  tenures() {
    const m = this.m(), start = m.createdAt ? m.createdAt.slice(0, 10) : $.Clock.START, out = [];
    let from = start;
    ($.App.state.jobs || []).forEach(j => { out.push({ team: j.team, from, to: j.until }); from = j.until; });
    out.push({ team: $.App.state.teamId, from, to: null });
    return out;
  },
  stats() {
    const ten = this.tenures(), mine = m => ten.find(x => (m.t1 === x.team || m.t2 === x.team) && m.kst.slice(0, 10) >= x.from && (!x.to || m.kst.slice(0, 10) <= x.to));
    const games = (Results.list || []).filter(m => m.cur && mine(m)).map(m => ({ m, team: mine(m).team }));
    const won = games.filter(x => Results.won(x.m, x.team));
    const sets = games.reduce((s, x) => { const a = x.m.t1 === x.team; s.w += a ? x.m.s1 : x.m.s2; s.l += a ? x.m.s2 : x.m.s1; return s; }, { w: 0, l: 0 });
    const titles = Object.entries($.App.state.champs || {}).filter(([id, tid]) => { const e = Schedule.byEvent[id]; return e && ten.some(x => x.team === tid && e.end >= x.from && (!x.to || e.end <= x.to)); }).filter(([id]) => !$.Awards.qual(Schedule.byEvent[id].base)).map(([id, tid]) => ({ e: Schedule.byEvent[id], team: tid, kind: this.TROPHY_OF[Schedule.byEvent[id].base] || 'other' }));   // 선발전 1위는 우승에서 뺀다
    const intl = Object.entries($.App.state.brk || {}).filter(([id, l]) => { const e = Schedule.byEvent[id]; return e && e.league === 'INTL' && ten.some(x => l.includes(x.team) && e.start >= x.from && (!x.to || e.start <= x.to)); }).map(([id]) => Schedule.byEvent[id]);
    const years = {};
    games.forEach(x => { const y = String(x.m.e).slice(0, 4), r = years[y] ||= { y, team: x.team, w: 0, l: 0, titles: [] }; Results.won(x.m, x.team) ? r.w++ : r.l++; });
    titles.forEach(t => { (years[t.e.year] ||= { y: String(t.e.year), team: t.team, w: 0, l: 0, titles: [] }).titles.push(t.e.name); });
    return { ten, games, won, sets, titles, intl, years: Object.values(years).sort((a, b) => b.y.localeCompare(a.y)), seasons: Object.keys(years).length };
  },

  // ---------- 감독 프로필 ----------
  async profile(el) {
    await Promise.all([$.Portal.ready, Results.load()]);
    const S = this.stats(), Y = String(Schedule.season()), cur = S.years.find(r => r.y === Y) || { w: 0, l: 0, titles: [] };
    const tac = Object.entries($.App.state.tacUse || {}).sort((a, b) => b[1] - a[1])[0];
    const m = this.m(), t = this.team(), c = this.contract(m, t);
    const bg = Manager.BACKGROUNDS[m.background.type];
    const age = Manager.age(m, this.today());
    el.innerHTML = `
      <div class="cr-page">
        <div class="card cr-id">
          <div class="cr-av" title="눌러서 사진 바꾸기">${$.Faces.manager(m)}<button class="cr-av-edit">사진 바꾸기</button></div>
          <div class="cr-id-main">
            <h2>${$.UI.esc(m.displayName || m.name)}</h2>
            ${m.nick && m.display === 'name' ? `<span class="cr-nick">'${$.UI.esc(m.nick)}'</span>` : ''}
            <div class="cr-id-meta">${$.G.flag(m.nation)} ${$.G.nationName(m.nation)} · ${age != null ? age + "세" : "나이 미상"} · ${bg.label}</div>
            ${$.App.state.unemployed ? `<div class="cr-job"><div><b>무직 — 구직 중</b><small>전 ${$.UI.esc(t.name)} 감독 · ${this.ymd($.App.state.unemployed.since)} 해임</small></div></div>` : `<div class="cr-job">${$.G.team(t, 'sm')}<div><b>${$.UI.esc(t.name)} 감독</b><small>${t.league} · ${this.ymd(c.from)} 부임</small></div></div>`}
          </div>
          <div class="cr-id-rep"><span>평판</span><b>${Manager.repLabel(m.reputation)}</b>${$.UI.stars(Manager.repStars(m.reputation))}</div>
        </div>

        <div class="cr-grid">
          <div class="card">
            <div class="card-head"><h3>개인 정보</h3></div>
            <dl class="cr-dl">
              <dt>이름</dt><dd>${$.UI.esc(m.name)}${m.nick ? ` <small>(${$.UI.esc(m.nick)})</small>` : ''}</dd>
              <dt>생년월일</dt><dd>${this.ymd(m.birthdate)} (${age != null ? age + "세" : "나이 미상"})</dd>
              <dt>국적</dt><dd>${$.G.flag(m.nation)} ${$.G.nationName(m.nation)}</dd>
              <dt>출생지</dt><dd>${$.UI.esc(m.birthplace || '-')}</dd>
              <dt>사용 언어</dt><dd>${Manager.langs(m).join(', ')}</dd>
            </dl>
            <div class="card-head" style="margin-top:16px"><h3>계약</h3></div>
            <dl class="cr-dl">
              ${$.App.state.unemployed ? `<dt>소속</dt><dd>없음 (무직)</dd><dt>이전 소속</dt><dd>${$.UI.esc(t.name)} · ${this.ymd($.App.state.unemployed.since)} 해임</dd>` : `<dt>소속</dt><dd>${$.UI.esc(t.name)}</dd>
              <dt>직책</dt><dd>감독 (Head Coach)</dd>
              <dt>계약 기간</dt><dd>${this.ymd(c.from)} – ${this.ymd(c.to)}</dd>
              <dt>연봉</dt><dd>${c.salary}</dd>
              <dt>이사회 기대</dt><dd>${$.UI.esc(t.boardGoal || '-')}</dd>`}
            </dl>
          </div>

          <div class="card">
            <div class="card-head"><h3>경력 배경</h3></div>
            <p class="cr-bg"><b>${bg.label}</b> — ${bg.desc}</p>
            ${m.background.type === 'ex-pro' ? `<p class="cr-bg">선수 시절 ${[$.G.ROLE_KO[m.background.role], m.background.years ? m.background.years + '년' : ''].filter(Boolean).map(x => x + ' · ').join('')}${(Manager.PRO_PEAK[m.background.peak] || ['선수 출신'])[0]}${m.background.formerTeam ? ' · ' + $.UI.esc((Schedule.team(m.background.formerTeam) || {}).name || '') : ''}</p>` : ''}
            <p class="cr-bg">지도자 경력 ${m.coachYears ? m.coachYears + '년' : '없음'}</p>
            ${tac ? `<p class="cr-bg">즐겨 쓰는 전술: <b>${$.UI.esc(($.Draft.TEAM_TAC[tac[0]] || {}).n || tac[0])}</b> (${tac[1]}경기)</p>` : ''}
          </div>

          <div class="card">
            <div class="card-head"><h3>감독 성적</h3><a href="#career-record">커리어 기록</a></div>
            <dl class="cr-dl">
              <dt>${Y} 시즌</dt><dd>${cur.w}승 ${cur.l}패${cur.w + cur.l ? ` (${Math.round(cur.w / (cur.w + cur.l) * 100)}%)` : ''}</dd>
              <dt>통산</dt><dd>${S.won.length}승 ${S.games.length - S.won.length}패 · 세트 ${S.sets.w}-${S.sets.l}</dd>
              <dt>우승</dt><dd>${S.titles.length ? S.titles.map(t => $.UI.esc(t.e.label)).join(', ') : '아직 없음'}</dd>
              <dt>국제대회</dt><dd>${S.intl.length ? [...new Set(S.intl.map(e => e.label))].map($.UI.esc).join(', ') : '출전 기록 없음'}</dd>
              <dt>맡은 팀</dt><dd>${S.ten.map(x => $.UI.esc((Schedule.team(x.team) || {}).short || x.team)).join(' → ')}</dd>
            </dl>
          </div>

          <div class="card">
            <div class="card-head"><h3>관계</h3><a href="#career-reputation">평판 자세히</a></div>
            ${this.relations(m).map(([l, v]) => this.meter(l, v)).join('')}
          </div>
        </div>
      </div>`;
    const av = el.querySelector('.cr-av'); if (av && typeof $.Faces !== 'undefined' && $.App.state.manager) av.onclick = () => $.Faces.pick('감독 사진', $.App.state.manager.photo || '', url => { if (url) $.App.state.manager.photo = url; else delete $.App.state.manager.photo; this.profile(el); });   // 감독 사진 바꾸기
  },

  // ---------- 평판 ----------
  async reputation(el) {
    await $.Portal.ready;
    const m = this.m(), t = this.team();
    const reg = Manager.regionRep(m);
    const lv = Manager.REP_LEVELS;
    const next = lv.find(([min]) => min > m.reputation);
    // 평판 변화 기록: 시작 경력 + 커리어 중 바뀐 기록(App.state.repLog — 우승 · 수상 · 이벤트 · 해임)
    const log = [[m.createdAt || $.Clock.START, `${t.name} 감독 부임`, +2]];
    if (m.background.type === 'ex-pro') log.push(['경력', `선수 시절 ${(Manager.PRO_PEAK[m.background.peak] || ['선수 출신'])[0]}`, (Manager.PRO_PEAK[m.background.peak] || [0, 0])[1]]);
    if (m.coachYears) log.push(['경력', `지도자 경력 ${m.coachYears}년`, Math.min(10, m.coachYears * 2)]);
    log.push(['경력', Manager.BACKGROUNDS[m.background.type].label, Manager.BACKGROUNDS[m.background.type].rep]);
    log.unshift(...($.App.state.repLog || []).slice(-30).reverse());   // 최근 변화가 맨 위

    el.innerHTML = `
      <div class="cr-page">
        ${this.head('평판', '구단·선수·미디어가 보는 감독의 이름값. 구인 시장에서 지원할 수 있는 팀의 수준이 달라집니다.')}
        <div class="cr-grid">
          <div class="card cr-rep-main">
            <span class="cr-rep-k">현재 평판</span>
            <b class="cr-rep-l">${Manager.repLabel(m.reputation)}</b>
            ${$.UI.stars(Manager.repStars(m.reputation))}
            <div class="cr-ladder">
              <div class="cr-ladder-bar"><i style="width:${m.reputation}%"></i></div>
              <div class="cr-ladder-ticks">${lv.slice(1).map(([min, l]) => `<span style="left:${min}%" class="${m.reputation >= min ? 'on' : ''}" title="${l}"></span>`).join('')}</div>
            </div>
            <small>${next ? `다음 단계 <b>${next[1]}</b>까지 ${next[0] - m.reputation}` : '최고 단계'}</small>
          </div>

          <div class="card">
            <div class="card-head"><h3>지역별 평판</h3></div>
            ${['LCK', 'LPL', 'LEC', 'LCS'].map(l => this.meter(l, reg[l], l === t.league ? 'cur' : '')).join('')}
            <p class="cr-note">출신 지역과 현재 리그에서 가장 높습니다. 국제대회 성적이 오르면 다른 지역 평판도 함께 오릅니다.</p>
          </div>

          <div class="card">
            <div class="card-head"><h3>관계</h3></div>
            ${this.relations(m).map(([l, v]) => this.meter(l, v)).join('')}
          </div>

          <div class="card">
            <div class="card-head"><h3>평판 기록</h3></div>
            <div class="cr-log">${log.map(([d, txt, v]) => `<div><span>${d.includes('-') ? this.ymd(d) : d}</span><b>${$.UI.esc(txt)}</b><i class="${v >= 0 ? 'up' : 'down'}">${v >= 0 ? '+' : ''}${v}</i></div>`).join('')}</div>
          </div>
        </div>
      </div>`;
  },

  // ---------- 커리어 기록 ----------
  async record(el) {
    await Promise.all([$.Portal.ready, Results.load()]);
    const m = this.m(), t = this.team(), S = this.stats();
    const y = +this.today().slice(0, 4);
    const rows = S.ten.slice().reverse().map(x => { const tm = Schedule.team(x.team), g = S.games.filter(q => q.team === x.team), w = g.filter(q => Results.won(q.m, q.team)).length, ti = S.titles.filter(q => q.team === x.team);
      return [`${this.ymd(x.from)} – ${x.to ? this.ymd(x.to) : ''}`, tm, '감독', x.to ? `${Math.max(1, Math.round($.Fmt.daysBetween(x.from, x.to) / 30))}개월` : '현재', `${w}승 ${g.length - w}패${ti.length ? ' · ' + ti.map(q => q.e.name).join(', ') + ' 우승' : ''}`]; });
    if (m.coachYears) rows.push([`${y - m.coachYears} – ${y}`, null, '코칭스태프', `${m.coachYears}년`, '-']);
    if (m.background.type === 'ex-pro') {
      const end = y - (m.coachYears || 0) - 1, start = end - (m.background.years || 1) + 1;
      rows.push([`${start} – ${end}`, Schedule.team(m.background.formerTeam), `프로게이머 (${$.G.ROLE_KO[m.background.role]})`, `${m.background.years || '-'}년`, (Manager.PRO_PEAK[m.background.peak] || ['선수 출신'])[0]]);
    }
    const TROPHIES = [['worlds', '월드 챔피언십'], ['msi', 'MSI'], ['fs', '퍼스트 스탠드'], ['ewc', 'e스포츠 월드컵'], ['league', `${t.league} 우승`], ['cup', { LCK: 'LCK컵', LPL: '스플릿 우승', LEC: 'Versus 우승', LCS: 'Lock-In 우승' }[t.league]], ['kespa', 'KeSPA컵']];
    const won = k => S.titles.filter(x => x.kind === k);
    el.innerHTML = `
      <div class="cr-page">
        ${this.head('커리어 기록', '감독으로서의 모든 기록. 경기마다 쌓이고, 시즌이 끝나면 시즌 기록으로 정리됩니다.')}
        <div class="cr-tiles">
          ${[['감독 경기', `${S.games.length}`], ['승률', S.games.length ? Math.round(S.won.length / S.games.length * 100) + '%' : '-'], ['우승', `${S.titles.length}`], ['국제대회 출전', `${new Set(S.intl.map(e => e.year + ':' + e.base.replace('-playin', ''))).size}`], ['감독 경력', `${S.seasons}시즌`]].map(([k, v]) => `<div class="card"><span>${k}</span><b>${v}</b></div>`).join('')}
        </div>
        <div class="card">
          <div class="card-head"><h3>트로피 진열장</h3></div>
          <div class="cr-trophies">${TROPHIES.map(([k, l]) => { const w = won(k); return `<div class="cr-trophy ${w.length ? '' : 'locked'}"><i>🏆</i><b>${l}</b><small>${w.length ? w.map(x => x.e.year).join(' · ') : '아직 없음'}</small></div>`; }).join('')}</div>
        </div>
        <div class="card">
          <div class="card-head"><h3>경력 이력</h3></div>
          <table class="rs-table cr-table">
            <thead><tr><th>기간</th><th>소속</th><th>역할</th><th>기간</th><th>주요 성과</th></tr></thead>
            <tbody>${rows.map(([p, tm, role, len, note]) => `<tr><td class="num">${p}</td><td>${tm ? `<span class="fx-team">${$.G.team(tm, 'xs')}<b>${$.UI.esc(tm.name)}</b></span>` : '<span class="cr-dim">-</span>'}</td><td>${role}</td><td>${len}</td><td>${note}</td></tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="card">
          <div class="card-head"><h3>시즌별 기록</h3></div>
          ${S.years.length ? `<table class="rs-table cr-table"><thead><tr><th>시즌</th><th>팀</th><th class="num">승</th><th class="num">패</th><th class="num">승률</th><th>우승</th></tr></thead><tbody>${S.years.map(r => { const tm = Schedule.team(r.team); return `<tr><td class="num">${r.y}</td><td><span class="fx-team">${tm ? $.G.team(tm, 'xs') : ''}<b>${$.UI.esc(tm ? tm.short : '-')}</b></span></td><td class="num">${r.w}</td><td class="num">${r.l}</td><td class="num">${r.w + r.l ? Math.round(r.w / (r.w + r.l) * 100) + '%' : '-'}</td><td>${r.titles.map($.UI.esc).join(', ') || '-'}</td></tr>`; }).join('')}</tbody></table>` : `<p class="ms-none">아직 치른 경기가 없습니다. ${Schedule.season()} 시즌 경기를 치르면 여기에 쌓입니다.</p>`}
        </div>
      </div>`;
  },

  // ---------- 다른 팀 보기 ----------
  filter: 'all',
  league: 'ALL',
  selTeam: null,

  async otherTeams(el) {
    await $.Portal.ready;
    const today = this.today();
    const list = $.App.db.teams.map(t => ({ t, st: Manager.jobStatus(t, today) }));
    if (!this.selTeam) this.selTeam = (list.find(x => Manager.canApply(x.st)) || list[0]).t.id;
    const openN = list.filter(x => Manager.canApply(x.st)).length;
    el.innerHTML = `
      <div class="fx-page">
        <div class="fx-main">
          <div class="card rs-head">
            <div class="rs-title"><h2>다른 팀 보기</h2><span>다른 팀 전력 · 감독 현황. 감독 자리가 빈 팀에는 이력서를 보낼 수 있습니다.</span></div>
            <div class="rs-stats">
              <div><span class="k">구인 중</span><b>${openN}</b></div>
              <div><span class="k">보낸 이력서</span><b>${Object.keys(this.apps()).length}</b></div>
            </div>
          </div>
          <div class="ch-bar">
            <div class="seg ot-filter">${[['all', '전체'], ['open', '구인 중'], ['unstable', '경질설'], ['applied', '지원함']].map(([k, l]) => `<button class="${this.filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
            <div class="seg ot-league">${['ALL', 'LCK', 'LPL', 'LEC', 'LCS'].map(l => `<button class="${this.league === l ? 'on' : ''}" data-l="${l}">${l === 'ALL' ? '모든 리그' : l}</button>`).join('')}</div>
          </div>
          <div class="card rs-table-wrap" style="padding:0">
            <table class="rs-table ot-table">
              <thead><tr><th>팀</th><th>리그</th><th>감독</th><th>상태</th><th>구단 평판</th><th>이사회 기대</th><th>내 가능성</th></tr></thead>
              <tbody></tbody>
            </table>
          </div>
        </div>
        <aside class="card fx-side ot-side"></aside>
      </div>`;
    $.$('.ot-filter', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.filter = b.dataset.f; $.$$('.ot-filter button', el).forEach(x => x.classList.toggle('on', x === b)); this.drawTeams(el, list); };
    $.$('.ot-league', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.league = b.dataset.l; $.$$('.ot-league button', el).forEach(x => x.classList.toggle('on', x === b)); this.drawTeams(el, list); };
    $.$('.ot-table tbody', el).onclick = e => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return;
      this.selTeam = tr.dataset.id;
      $.$$('.ot-table tbody tr', el).forEach(x => x.classList.toggle('sel', x === tr));
      this.drawTeam(el, list);
      if (matchMedia('(max-width: 1023px)').matches) $.$('.ot-side', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    this.drawTeams(el, list);
    this.drawTeam(el, list);
  },

  status(st) { const [l, c] = Manager.JOB[st]; return `<span class="ot-st ${c}">${l}</span>`; },

  drawTeams(el, list) {
    const m = this.m();
    const rows = list.filter(({ t, st }) =>
      (this.league === 'ALL' || t.league === this.league) &&
      (this.filter === 'all' || (this.filter === 'open' ? Manager.canApply(st) : this.filter === 'applied' ? this.apps()[t.id] : st === this.filter)));
    $.$('.ot-table tbody', el).innerHTML = rows.map(({ t, st }) => {
      const hc = Manager.headCoach(t);
      const [ch, cc] = Manager.chance(m, t);
      const app = this.apps()[t.id];
      return `
        <tr data-id="${t.id}" class="${t.id === this.selTeam ? 'sel' : ''} ${st === 'mine' ? 'mine' : ''}">
          <td><span class="fx-team">${$.G.team(t, 'xs')}<b>${$.UI.esc(t.name)}</b></span></td>
          <td>${t.league}</td>
          <td>${st === 'mine' ? '<b>나</b>' : hc ? `${$.UI.esc(hc.name)}${hc.contractEnd ? ` <small class="cr-dim">~${hc.contractEnd.slice(0, 7).replace('-', '.')}</small>` : ''}` : '<span class="cr-dim">공석</span>'}</td>
          <td>${this.status(st)}${app ? '<i class="sq-type offered">지원함</i>' : ''}</td>
          <td>${$.UI.stars(t.rep || 2)}</td>
          <td class="ot-goal">${$.UI.esc(t.boardGoal || '-')}</td>
          <td>${st === 'mine' ? '-' : `<span class="ot-ch ${cc}">${ch}</span>`}</td>
        </tr>`;
    }).join('') || '<tr><td colspan="7" class="ms-none" style="text-align:center;padding:30px">조건에 맞는 팀이 없습니다.</td></tr>';
  },

  drawTeam(el, list) {
    const hit = list.find(x => x.t.id === this.selTeam);
    const box = $.$('.ot-side', el);
    if (!hit) { box.innerHTML = ''; return; }
    const { t, st } = hit;
    const m = this.m();
    const hc = Manager.headCoach(t);
    const [ch, cc] = Manager.chance(m, t);
    const app = this.apps()[t.id];
    const why = {
      vacant: '감독 자리가 비어 있습니다. 구단이 새 감독을 찾고 있습니다.',
      seeking: hc && hc.contractEnd ? `현 감독 ${hc.name}의 계약이 ${this.ymd(hc.contractEnd)}에 끝납니다. 구단이 후임을 알아보고 있습니다.` : '구단이 새 감독 후보를 찾고 있습니다.',
      unstable: '성적 부진으로 감독 교체설이 돌고 있습니다. 아직 공식 구인은 없습니다.',
      stable: '현 감독 체제가 안정적입니다. 지금은 지원할 수 없습니다.',
      mine: '현재 지휘하고 있는 팀입니다.',
    }[st];
    const top = [...t.players].sort((a, b) => (a.sub - b.sub)).slice(0, 5);
    box.innerHTML = `
      <div class="ot-head">${$.G.team(t, 'lg')}<div><h3>${$.UI.esc(t.name)}</h3><span>${t.league} · ${$.UI.stars(t.rep || 2)}</span></div></div>
      <div class="ot-status">${this.status(st)}<p>${why}</p></div>
      <dl class="cr-dl">
        <dt>현 감독</dt><dd>${st === 'mine' ? '나' : hc ? $.UI.esc(hc.name) : '공석'}</dd>
        <dt>이사회 기대</dt><dd>${$.UI.esc(t.boardGoal || '-')}</dd>
        <dt>예산</dt><dd>${$.UI.esc(t.budget || '-')}</dd>
        <dt>내 가능성</dt><dd>${st === 'mine' ? '-' : `<span class="ot-ch ${cc}">${ch}</span> <small class="cr-dim">${t.league} 평판 ${Manager.regionRep(m)[t.league]}</small>`}</dd>
      </dl>
      <h4>주전 로스터</h4>
      <div class="ot-roster">${top.map(p => `<div>${$.G.face(p, 'pl-ph')}${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b>${$.G.pos(p.role)}</div>`).join('')}</div>
      ${st !== 'mine' ? `
        <div class="ot-apply">
          ${app ? `<div class="ot-applied"><b>이력서 제출 완료</b><span>${this.ymd(app.date)} 제출 · ${app.status}</span></div>`
            : `<button class="btn-primary ot-apply-btn" ${Manager.canApply(st) ? '' : 'disabled'}>이력서 보내기</button>
               ${Manager.canApply(st) ? '' : '<small class="cr-dim">구인 중인 팀에만 보낼 수 있습니다</small>'}`}
        </div>` : ''}`;
    const btn = $.$('.ot-apply-btn', box);
    if (btn && !btn.disabled) btn.onclick = () => this.applyModal(el, list, t);
  },

  applyModal(el, list, t) {
    const m = this.m();
    const [ch] = Manager.chance(m, t);
    $.UI.modal({
      title: `${t.name} — 이력서 보내기`,
      body: `
        <div class="ot-cv">
          <div class="ot-cv-head"><div class="mini-av">${$.Faces.manager(m)}</div><div><b>${$.UI.esc(m.displayName || m.name)}</b><small>${$.G.nationName(m.nation)} · ${Manager.age(m, this.today())}세 · ${Manager.BACKGROUNDS[m.background.type].label} · 평판 ${Manager.repLabel(m.reputation)}</small></div></div>
          <label class="field"><span>지원 동기</span>
            <select id="cv-motive"><option>우승에 도전하고 싶습니다</option><option>팀을 재건할 자신이 있습니다</option><option>유망주를 키워 강팀으로 만들겠습니다</option><option>이 리그에서 새로운 도전을 하고 싶습니다</option></select>
          </label>
          <label class="field"><span>강조할 점</span>
            <select id="cv-pitch"><option value="career">경력·이력</option><option value="rep">평판</option><option value="vision">팀 운영 비전</option><option value="youth">유망주 육성 계획</option></select>
          </label>
          <p class="cr-note">예상 가능성: <b>${ch}</b> · 답변은 메시지로 옵니다. 지원 사실은 현 구단에 알려질 수 있습니다.</p>
        </div>`,
      actions: [{ label: '취소' }, {
        label: '보내기', primary: true,
        onClick: back => {
          // TODO: 기능 연결 — 면접 제안·거절·현 구단 이사회 반응 메시지
          this.apps()[t.id] = { date: this.today(), status: '서류 검토 중', motive: $.$('#cv-motive', back).value, pitch: $.$('#cv-pitch', back).value };
          $.UI.toast(`${t.name}에 이력서를 보냈습니다`);
          this.drawTeams(el, list);
          this.drawTeam(el, list);
        },
      }],
    });
  },

  // ---------- 설정·저장 ----------
  async settings(el) {
    await $.Portal.ready;
    const s = $.App.state.settings;
    // 저장 칸 한 줄: k = 저장 키 (없으면 빈 칸), tag = main · auto · p1~p3 · s1~s3
    const slot = (data, k, tag) => `
      <div class="sv-slot ${data ? '' : 'empty'}" data-k="${k}" data-tag="${tag}">
        <div class="sv-slot-ic">${data && data.team && data.team.logo ? `<img src="${data.team.logo}" alt="" referrerpolicy="no-referrer">` : `<span>${tag === 'auto' ? 'A' : tag === 'main' ? 'S' : tag.slice(-1)}</span>`}</div>
        <div class="sv-slot-main">
          <b>${$.SaveSystem.TAG[tag] || tag}${data ? ` · ${$.UI.esc(data.label)}` : ''}</b>
          <small>${data ? `게임 날짜 ${this.ymd(data.date)} · 저장 ${$.SaveSystem.when(data.savedAt)}` : '비어 있음'}</small>
        </div>
        <div class="sv-slot-act">
          ${tag !== 'auto' && !/^s/.test(tag) ? `<button class="btn-ghost sv-save">${tag === 'main' ? '지금 저장' : '저장'}</button>` : ''}
          <button class="btn-ghost sv-load" ${data ? '' : 'disabled'}>불러오기</button>
          ${data && tag !== 'main' ? `<button class="btn-ghost sv-del" aria-label="삭제">삭제</button>` : ''}
        </div>
      </div>`;
    const saveCard = () => {
      if ($.SaveSystem.fz()) { const d = $.SaveSystem.fantasy();
        return `<div class="card-head"><h3>저장 <small>판타지</small></h3></div>
          <p class="sv-note">판타지는 저장 칸이 <b>하나</b>이고, 카드를 뽑거나 강화하는 순간 · 날짜가 넘어갈 때마다 <b>바로 저장</b>됩니다. 예전 시점으로 되돌리는 불러오기는 없습니다.</p>
          <div class="sv-slots"><div class="sv-slot"><div class="sv-slot-ic"><span>F</span></div><div class="sv-slot-main"><b>판타지${d ? ` · ${$.UI.esc(d.label)}` : ''}</b><small>${d ? `게임 날짜 ${this.ymd(d.date)} · 저장 ${$.SaveSystem.when(d.savedAt)}` : '아직 저장 전'}</small></div></div></div>`; }
      const mine = $.SaveSystem.mine(), by = Object.fromEntries(mine.saves.map(x => [x.tag, x])), cid = mine.cid;
      const row = tag => slot(by[tag] && by[tag].d, by[tag] ? by[tag].k : $.SaveSystem.ckey(cid, tag), tag);
      const extra = $.SaveSystem.EXTRA.filter(t => by[t]), next = $.SaveSystem.EXTRA.find(t => !by[t]), old = ['s1', 's2', 's3'].filter(t => by[t]);
      return `<div class="card-head"><h3>저장 <small>이 커리어 전용 — 다른 커리어의 저장과 섞이지 않습니다</small></h3></div>
        <div class="sv-slots">${row('main')}</div>
        <h4 class="sv-h">자동 저장</h4>
        <label class="sv-toggle"><input type="checkbox" id="sv-auto" ${s.autosave ? 'checked' : ''}><span></span><div><b>하루마다 자동 저장</b><small>날짜가 넘어갈 때마다 이 커리어의 자동 저장 칸에 덮어씁니다</small></div></label>
        <div class="sv-slots">${row('auto')}</div>
        <h4 class="sv-h">따로 남긴 시점 <small>중요한 순간을 최대 3개까지</small></h4>
        <div class="sv-slots">${extra.map(row).join('')}${old.map(row).join('')}</div>
        ${next ? `<button class="btn-ghost sv-add" data-tag="${next}">+ 지금 시점 따로 남기기</button>` : ''}`;
    };
    const draw = () => {
      el.innerHTML = `
        <div class="cr-page sv-page">
          ${this.head('저장', '기본 저장은 이 브라우저에 남습니다. 계정으로 로그인하면 클라우드에도 저장돼 다른 기기에서 이어 할 수 있습니다.')}
          <div class="card sv-card">
              ${saveCard()}
          </div>
          <div class="card sv-card sv-leave">
            <div class="sv-slot"><div class="sv-slot-ic"><span>⏏</span></div>
              <div class="sv-slot-main"><b>구단에서 나가기</b><small>${$.SaveSystem.fz() ? '판타지는 바로바로 저장돼 있습니다. 메인 화면으로 나갑니다' : '이 구단을 저장하고 메인 화면으로 나갑니다. 다시 하려면 메인 화면 › 이어하기 · 불러오기'}</small></div>
              <div class="sv-slot-act"><button class="btn-ghost sv-out">나가기</button></div></div>
          </div>
        </div>`;
      $.$('.sv-out', el).onclick = () => this.leave();
      const au = $.$('#sv-auto', el); if (au) au.onchange = e => { s.autosave = e.target.checked; $.Settings.save(s); $.UI.toast(s.autosave ? '자동 저장 켜짐' : '자동 저장 꺼짐'); };
      const name = tag => $.SaveSystem.TAG[tag] || tag;
      const doSave = (k, tag) => { if ($.SaveSystem.put(k, $.SaveSystem.snapshot())) { $.UI.toast(`${name(tag)}에 저장했습니다`); draw(); } else $.UI.toast('저장하지 못했습니다'); };
      const add = $.$('.sv-add', el); if (add) add.onclick = () => { if (!$.SaveSystem.canSave()) return $.UI.toast('지금은 저장할 수 없습니다'); doSave($.SaveSystem.ckey($.SaveSystem.cid(), add.dataset.tag), add.dataset.tag); };
      $.$$('.sv-slot[data-k]', el).forEach(row => {
        const k = row.dataset.k, tag = row.dataset.tag, data = $.SaveSystem.meta(k);
        const save = $.$('.sv-save', row), load = $.$('.sv-load', row), del = $.$('.sv-del', row);
        if (save) save.onclick = () => {
          if (!$.SaveSystem.canSave()) return $.UI.toast('지금은 저장할 수 없습니다');
          data ? $.UI.modal({ title: '덮어쓰기', body: `${$.Sim.josa(name(tag), '을', '를')} 지금 상태로 덮어씁니다.`, actions: [{ label: '취소' }, { label: '덮어쓰기', primary: true, onClick: () => doSave(k, tag) }] }) : doSave(k, tag);
        };
        if (load && data) load.onclick = () => $.UI.modal({
          title: '불러오기', body: `<b>${$.UI.esc(data.label)}</b> (${this.ymd(data.date)} · ${name(tag)})을 불러옵니다. 저장하지 않은 진행은 사라집니다.`,
          actions: [{ label: '취소' }, { label: '불러오기', primary: true, onClick: () => { $.SaveSystem.load(k); $.UI.toast('불러왔습니다'); } }],
        });
        if (del) del.onclick = () => $.UI.modal({
          title: '저장 삭제', body: `${$.Sim.josa(name(tag), '을', '를')} 삭제합니다. 되돌릴 수 없습니다.`,
          actions: [{ label: '취소' }, { label: '삭제', primary: true, onClick: () => { $.SaveSystem.remove(k); draw(); } }],
        });
      });
    };
    draw();
  },
};

// ---------- js/player.js ----------
export const Player = {
  all() { if (!$.App.db) return []; return [...$.App.db.teams, ...($.App.db.free ? [$.App.db.free] : [])].flatMap(t => [...t.players, ...(t.cl || []), ...(t.academy || []), ...(t.staff || [])].map(p => ({ p, t }))); },
  MILITARY: { exempt: ['병역 혜택', 'ok'], served: ['군필', 'ok'], none: ['미필', 'soon'] },
  MIL_WHY: { ag2022: '2022 아시안게임', ag2026: '2026 아시안게임', special: '특수 사유', abroad: '해외 리그 5년 이상' },
  military(p) { const m = this.MILITARY[p.military], D = typeof $.Life !== 'undefined' ? $.Life.deadline(p) : null; return m ? `<span class="ct-st ${m[1]}">${p.military === 'exempt' && this.MIL_WHY[p.militaryWhy] ? `면제 · ${this.MIL_WHY[p.militaryWhy]}` : D ? `미필 · ${D} 시즌 뒤 입대${($.Life.st().mil[p.id] || {}).ext ? ' (연기)' : ''}` : m[0]}</span>` : ''; },
  // id → {p,t} 지도: 매번 전체 선수를 펼쳐 찾던 것(하루 진행 때 수천 번)을 지도로. 이적·승격으로 바뀌었으면 그 자리에서 다시 만듦
  _fm: null, _fdb: null,
  _hit(x) { const t = x.t; return t && (t.players.includes(x.p) || (t.cl || []).includes(x.p) || (t.academy || []).includes(x.p) || (t.staff || []).includes(x.p)); },
  find(id) {
    if (this._fdb !== $.App.db) { this._fm = null; this._fdb = $.App.db; }
    let x = this._fm && this._fm.get(id);
    if (x && this._hit(x) && ($.App.db.teams.includes(x.t) || x.t === $.App.db.free)) return x;
    if (x === undefined && this._fm && this._fmAt === this._ver()) return null;
    this._fm = new Map(this.all().map(e => [e.p.id, e])); this._fmAt = this._ver();
    return this._fm.get(id) || null;
  },
  _ver() { return $.App.db ? $.App.db.teams.reduce((s, t) => s + t.players.length + (t.cl || []).length * 7 + (t.academy || []).length * 13 + (t.staff || []).length * 17, 0) + ($.App.db.free ? $.App.db.free.players.length * 31 : 0) + '|' + $.Clock.today() : ''; },
  team() { return Roster.team(); },
  today() { return $.Clock.today(); },
  isMine(t) { return t && t.id === $.App.state.teamId; },
  shortlist() { return ($.App.state.shortlist ||= []); },

  // 연봉·시장가치(억 원)는 js/contract.js
  salary(p, t) { return $.Contract.of(p, t).salary; },
  value(p, t) { return $.Contract.value(p, t); },
  money(v) { return v >= 100 ? `${Math.round(v)}억` : `${(+v.toFixed(1)).toString()}억`; },
  days(p) { return p.contractEnd ? $.Fmt.daysBetween(this.today(), p.contractEnd) : null; },
  contractState(p) {
    if (p.free) return ['무소속', 'fa'];
    const d = this.days(p);
    if (d == null) return ['정보 없음', 'na'];
    if (d < 0) return ['계약 만료 (FA)', 'fa'];
    if (d <= 60) return [`D-${d} · 만료 임박`, 'soon'];
    if (d <= 365) return ['1년 이내 만료', 'mid'];
    return ['장기 계약', 'ok'];
  },
  roleLabel(p) { return p.role === 'COACH' ? '코칭스태프' : $.G.ROLE_KO[p.role] || p.role; },

  // ---------- 프로필 창 ----------
  async open(id) {
    if (/^fz-/.test(id || '') && typeof $.Fantasy !== 'undefined' && $.App.state.fantasy) { const c = $.Fantasy.card(id.slice(3)); if (c) { await $.Packs.load(); return $.Fantasy.show(c); } }   // 판타지 카드 선수 → 카드 프로필
    await Promise.all([$.Portal.ready, $.Mastery.load(), Traits.load()]);
    const hit = this.find(id);
    if (!hit) return;
    const { p, t } = hit;
    if (p.pa == null && p.attributes && p.role !== 'COACH') $.Squad.rate(p);   // FA · 무소속 선수도 잠재력 (팀 선수만 계산해서 FA는 평가 칸이 비었다)
    const st = p.role !== 'COACH' ? Roster.status(p) : null;
    const pool = $.Mastery.pool(p.id);
    const sq = ($.SoloQ.cache || $.SoloQ.build()).ladder.find(a => a.player && a.player.id === p.id);
    const [cs, cc] = this.contractState(p);
    const listed = this.shortlist().includes(p.id);
    document.querySelectorAll('.pp-back').forEach(x => x.remove());
    const back = document.createElement('div');
    back.className = 'pp-back';
    back.innerHTML = `
      <div class="pp" role="dialog" aria-modal="true">
        <button class="pp-x" aria-label="닫기">×</button>
        <div class="pp-head" style="--c:${t.color || '#555'}">
          <div class="pp-photo-wrap">${$.G.face(p, 'pp-photo')}<button class="pp-photo-edit" title="사진 바꾸기 (이미지 주소 · 파일)">사진 바꾸기</button></div>
          <div class="pp-id">
            <div class="pp-team">${$.G.team(p.level === 'cl' && t.clTeam ? { ...t.clTeam, color: t.color } : t, 'xs')}<span>${$.UI.esc(p.level === 'cl' && t.clTeam ? t.clTeam.name : p.level === 'academy' ? t.name + ' 아카데미' : t.name)}</span>${p.sub ? '<i class="sub-tag">후보</i>' : ''}</div>
            <h2>${$.G.ovr(p, 'xl')}${$.UI.esc(p.name)}</h2>
            <div class="pp-sub">${p.made ? '<span class="pp-made" title="실제 2군 데이터가 없어 게임이 만든 선수입니다">가상 선수</span> ' : ''}${$.UI.esc(p.nativeName || p.realName || '')}${p.realName && p.nativeName ? ` · ${$.UI.esc(p.realName)}` : ''}</div>
            <div class="pp-tags">${p.role !== 'COACH' ? $.G.pos(p.role, true) : '<span class="ch-tag">코칭스태프</span>'}<span class="nat">${$.G.flag(p.nation)} ${$.G.nationName(p.nation)}</span>${p.age ? `<span>${p.age}세</span>` : ''}</div>
          </div>
          <div class="pp-val"><span>시장 가치</span><b>${this.money(this.value(p, t))}</b></div>
        </div>
        <div class="pp-body">
          <div class="pp-col">
            <h4>계약</h4>
            <dl class="cr-dl">
              <dt>소속</dt><dd>${$.UI.esc(t.name)}${t.league ? ` (${t.league})` : ''}</dd>
              <dt>계약 만료</dt><dd>${$.Contract.label($.Contract.of(p, t))} <span class="ct-st ${cc}">${cs}</span></dd>
              <dt>연봉</dt><dd>${this.money(this.salary(p, t))} 원</dd>
              ${!p.free && p.role !== 'COACH' ? `<dt>계약 종류</dt><dd>${$.UI.esc($.Contract.clauseText($.Contract.of(p, t)))}</dd>` : ''}
              ${!p.free && p.role !== 'COACH' && $.Persona.stance(p, t) && this.days(p) != null && this.days(p) <= 365 ? `<dt>재계약 입장</dt><dd>${$.UI.esc($.Persona.stanceText($.Persona.stance(p, t)))}</dd>` : ''}
              ${p.role !== 'COACH' ? `<dt>평판</dt><dd>${$.Fame.label(p)}${$.Fame.icon(p) ? ' <span class="ch-tag">종목 간판</span>' : ''}</dd>` : ''}
              <dt>생년월일</dt><dd>${p.birthdate ? p.birthdate.replace(/-/g, '.') : '-'}</dd>
              ${p.military ? `<dt>병역</dt><dd>${this.military(p)}</dd>` : ''}
            </dl>
            ${st ? `<h4>상태</h4>
              ${Career.meter('컨디션', st.condition)}
              <div class="pp-morale"><span>사기</span><b class="morale ${Roster.MORALE[st.morale][1]}">${Roster.MORALE[st.morale][0]}</b></div>
              ${this.isMine(t) && typeof $.Rel !== 'undefined' ? `<div class="pp-morale"><span>감독과의 관계</span><b>${$.Rel.word(p.id)}</b></div>` : ''}
              <div class="pp-morale"><span>최근 폼</span><span class="form-pts">${st.form.map(v => `<i class="${Roster.formCls(v)}">${v}</i>`).join('')}</span></div>` : ''}
            ${p.role !== 'COACH' && p.pa != null ? `<h4>평가 <small>${this.isMine(t) ? '코치진 평가' : '스카우트 추정'}</small></h4>
              <div class="pp-morale"><span>현재 기량</span><b>${$.UI.stars(Attributes.stars(p.ca))} <small>OVR ${p.ovr}</small></b></div>
              <div class="pp-morale"><span>잠재력</span><b>${$.UI.stars(Attributes.stars(p.pa))} <small>최고 OVR ${$.Squad.potRange(p, !this.isMine(t))} 예상</small></b></div>` : ''}
            ${p.role !== 'COACH' && typeof $.Persona !== 'undefined' ? `<h4>계약 성향 <small>${this.isMine(t) ? '코치진 평가' : '스카우트 보고'}</small></h4><p class="pp-line">${$.Persona.of(p).label ? `<b>${$.Persona.of(p).label}</b> — ` : ''}${$.UI.esc($.Persona.line(p))}</p>` : ''}
            ${sq ? `<h4>솔랭</h4><p class="pp-line">${$.SoloQ.SERVER[t.league]} 서버 <b>${sq.rank}위</b> · ${sq.lpNow.toLocaleString()} LP · 승률 ${$.SoloQ.wr(sq)}%</p>` : ''}
          </div>
          <div class="pp-col">
            ${typeof $.Awards !== 'undefined' ? $.Awards.html(p) : ''}
            ${p.role !== 'COACH' ? `<h4>특성</h4>${Traits.rows(p.id)}` : ''}
            ${p.role !== 'COACH' ? `<h4>챔피언 폭 <small>최근 3시즌 프로 경기</small></h4>
              ${pool.length ? `<div class="ms-sigs pp-pool">${pool.slice(0, 8).map(e => $.Mastery.chip(e, true)).join('')}</div>` : '<p class="ms-none">프로 경기 기록이 없습니다.</p>'}
              <a class="pp-link" href="#roster-mastery">숙련도 자세히 →</a>` : `<h4>코칭 정보</h4>${$.Coach.statsHtml(p, t, true)}`}
          </div>
        </div>
        ${p.attributes && p.role !== 'COACH' ? `<div class="pp-attrs"><h4>능력치 <small>OVR ${p.ovr} · 기술 40% 운영 30% 멘탈 10% 특화 20%</small></h4>${Attributes.table(p.attributes, p.role)}</div>` : ''}
        <div class="pp-foot">
          ${this.isMine(t) && p.role !== 'COACH' ? `<span class="pp-mv" data-pid="${p.id}">${$.Squad.buttons(p)}</span>` : ''}
          ${this.isMine(t) && p.role !== 'COACH' ? '<button class="btn-ghost pp-meet">면담</button><button class="btn-ghost pp-mutual" title="양쪽이 모두 동의해야 해지됩니다">상호 해지</button>' : ''}
          <button class="btn-ghost pp-list">${listed ? '관심 목록에서 빼기' : '관심 목록에 추가'}</button>
          ${typeof $.Fantasy !== 'undefined' && $.Fantasy.on() ? '' : !this.isMine(t) && p.gen && p.level === 'academy' ? '<button class="btn-primary pp-poach">유망주 영입 제안</button>' : this.isMine(t) ? '<button class="btn-primary pp-talk">재계약 협상</button>' : (p.free || this.days(p) < 0 ? '<button class="btn-primary pp-ask">계약 협상</button>' : `${p.role === 'COACH' ? '' : '<button class="btn-ghost pp-trade">트레이드 제안</button>'}${(c => c.buyout ? `<button class="btn-primary pp-ask">바이아웃 영입 (${this.money(c.buyout)})</button>` : '<button class="btn-ghost pp-ask" title="바이아웃 조항이 없는 선수입니다">영입 문의</button>')($.Contract.of(p, t))}`)}
        </div>
      </div>`;
    document.body.appendChild(back);
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', e => { if (e.target === back || e.target.closest('.pp-x') || e.target.closest('.pp-link')) close(); });
    $.Squad.bind(back, () => { close(); $.Router.go($.Router.current()); });
    $.$('.pp-list', back).onclick = () => { this.toggleShortlist(p.id); close(); this.open(id); };
    { const mu = $.$('.pp-mutual', back); if (mu) mu.onclick = () => { close(); $.Mutual.ask(p); }; }
    const talk = $.$('.pp-talk', back), ask = $.$('.pp-ask', back);
    // 협상 창을 열면 프로필은 닫는다 (사인 뒤 예전 정보가 뒤에 남지 않게)
    if (talk) talk.onclick = () => { close(); this.contractModal(p.id); };
    if (ask) ask.onclick = () => { close(); this.inquiryModal(p.id); };
    const trd = $.$('.pp-trade', back); if (trd) trd.onclick = () => { close(); $.Trade.propose(p.id); };
    const mt = $.$('.pp-meet', back); if (mt) mt.onclick = () => { close(); $.Meet.open(p.id); };
    const pc = $.$('.pp-poach', back); if (pc) pc.onclick = () => { close(); $.Squad.poach(p.id); };
    const pe = $.$('.pp-photo-edit', back); if (pe && typeof $.Faces !== 'undefined') pe.onclick = e => { e.stopPropagation(); $.Faces.pick(`${p.name} 사진`, ($.Faces.st()[p.id]) || '', url => { $.Faces.set(p.id, url); close(); this.open(p.id); }); };
  },

  toggleShortlist(id) {
    const L = this.shortlist(), i = L.indexOf(id);
    if (i >= 0) L.splice(i, 1); else L.push(id);
    $.UI.toast(i >= 0 ? '관심 목록에서 뺐습니다' : '관심 목록에 추가했습니다');
  },

  // 재계약 협상 → js/negotiate.js (1군급은 에이전트 채팅, 2군·아카데미는 계약서)
  contractModal(id) { $.Neg.open(id, 'renew'); },
  // 영입 문의: FA는 바로 협상, 계약 중이면 바이아웃이 있을 때만 (선수와 합의 → 바이아웃 지급, js/transfer.js)
  inquiryModal(id) { $.Transfer.open(id); },

  // ---------- 로스터 > 선수 비교 ----------
  cmp: [null, null], cmpLv: [0, 0],
  // 강화 단계(+0~+10)를 반영한 능력치 · OVR (판타지 강화와 같은 식: 모든 능력치를 같은 비율로 — js/fantasy.js attrOf)
  cmpUP: [0, 1, 2, 4, 6, 8, 11, 14, 17, 21, 25],
  cmpAttr(p, lv) {
    const a = JSON.parse(JSON.stringify(p.attributes || {})); if (!lv || p.role === 'COACH') return a;
    const b = Attributes.ovrFree(a, p.role), k = (b + this.cmpUP[lv]) / (b || 1);
    ['physical', 'macro', 'mental', 'role'].forEach(g => Object.keys(a[g] || {}).forEach(q => { a[g][q] = a[g][q] * k; }));
    return a;
  },
  // 선수 비교: 그 선수의 이번 시즌 카드 (판타지 LIVE 카드 · 강화 단계 반영). 카드 풀에 없으면 선수 정보로 그린다
  cmpCard(p, t, lv) {
    if (typeof $.Packs === 'undefined' || !$.Packs.card) return '';
    let x = null; try { x = ($.Packs.pool().live || []).find(y => y.id === p.id); } catch (e) {}
    x = x ? { ...x } : { id: p.id, name: p.name, role: p.role, nation: p.nation, photo: p.photo, team: t, league: t && t.league };
    x.ovr = (x.ovr || p.ovr || 0) + this.cmpUP[lv || 0]; x.lv = lv || 0;
    try { return `<div class="cmp-pc">${$.Packs.card(x)}</div>`; } catch (e) { return ''; }
  },
  cmpOvr(p, lv) { return (p.ovr || 0) + this.cmpUP[lv || 0]; },
  // 능력치 비교표: 가운데 이름, 양쪽 값, 높은 쪽에 ▲차이 (막대로 크기도)
  cmpTable(A, B, la, lb) {
    if (!A || !B) return '';
    const f = v => (Math.round(v * 10) / 10).toFixed(1);
    const row = (name, a, b, cls = '', fmt = f) => {
      const d = Math.round((a - b) * 10) / 10, w = v => Math.max(4, Math.min(100, v / (cls ? 120 : 20) * 100));
      const up = x => `<em class="cmp-up">▲ ${cls ? Math.abs(Math.round(d)) : f(Math.abs(d))}</em>`;
      return `<div class="cmp-tr ${cls}"><span class="cmp-dl">${d > 0 ? up() : ''}</span><b class="${d > 0 ? 'win' : d < 0 ? 'lose' : ''}">${fmt(a)}</b><i class="cmp-bar l"><u style="width:${w(a)}%"></u></i>`
        + `<span class="cmp-n">${name}</span><i class="cmp-bar r"><u style="width:${w(b)}%"></u></i><b class="${d < 0 ? 'win' : d > 0 ? 'lose' : ''}">${fmt(b)}</b><span class="cmp-dr">${d < 0 ? up() : ''}</span></div>`;
    };
    const pa = A.p, pb = B.p, aa = this.cmpAttr(pa, la), ab = this.cmpAttr(pb, lb);
    let h = row('OVR', this.cmpOvr(pa, la), this.cmpOvr(pb, lb), 'ovr', v => String(v));
    Object.entries(Attributes.groups).forEach(([g, G0]) => {
      h += `<div class="cmp-gh">${G0.label}</div>`;
      Object.entries(G0.keys).forEach(([k, n]) => { h += row(n, (aa[g] || {})[k] || 0, (ab[g] || {})[k] || 0); });
    });
    const ra = Attributes.role[pa.role] || {}, rb = Attributes.role[pb.role] || {};
    h += `<div class="cmp-gh">특화${pa.role !== pb.role ? ' <small>(포지션이 달라 항목이 다릅니다)</small>' : ''}</div>`;
    if (pa.role === pb.role) Object.entries(ra).forEach(([k, n]) => { h += row(n, (aa.role || {})[k] || 0, (ab.role || {})[k] || 0); });
    else { const ka = Object.entries(ra), kb = Object.entries(rb); for (let i = 0; i < Math.max(ka.length, kb.length); i++) { const x = ka[i], y = kb[i]; h += `<div class="cmp-tr"><span class="cmp-dl"></span><b>${x ? f((aa.role || {})[x[0]] || 0) : '-'}</b><i class="cmp-bar l"><u style="width:${x ? Math.min(100, ((aa.role || {})[x[0]] || 0) * 5) : 0}%"></u></i><span class="cmp-n">${x ? x[1] : ''} · ${y ? y[1] : ''}</span><i class="cmp-bar r"><u style="width:${y ? Math.min(100, ((ab.role || {})[y[0]] || 0) * 5) : 0}%"></u></i><b>${y ? f((ab.role || {})[y[0]] || 0) : '-'}</b><span class="cmp-dr"></span></div>`; } }
    return `<div class="cmp-table"><h3>능력치 비교 <small>강화 단계 반영 · 높은 쪽에 ▲ 차이</small></h3>${h}</div>`;
  },
  async compare(el) {
    await Promise.all([$.Portal.ready, $.Mastery.load(), Traits.load()]);
    // 처음에는 아무도 고르지 않은 상태 (예전에는 우리 팀 1 · 2번이 미리 골라져 있었다)
    const all = $.App.db.teams.flatMap(t => t.players.map(p => ({ p, t })));
    const label = x => `${x.p.name} · ${x.t.short} ${$.G.ROLE_KO[x.p.role] || x.p.role}`;
    const dl = `<datalist id="cmp-names">${all.map(x => `<option value="${$.UI.esc(label(x))}"></option>`).join('')}</datalist>`;
    // 선수 고르기: 팀별 목록(드롭다운) + 아직 안 골랐으면 이름 검색창도
    const opts = sel => `<option value=""${sel ? '' : ' selected'}>선수 선택 (목록)</option>` + $.App.db.teams.map(t => `<optgroup label="${$.UI.esc(t.name)}">${t.players.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${$.UI.esc(p.name)} (${$.G.ROLE_KO[p.role] || p.role})</option>`).join('')}</optgroup>`).join('');
    const picker = (id, i) => `<div class="cmp-pick">
        <select class="ch-sort cmp-sel" data-i="${i}">${opts(id)}</select>
        ${id ? `<select class="ch-sort cmp-lv" data-i="${i}" title="강화 단계">${this.cmpUP.map((_, n) => `<option value="${n}"${n === (this.cmpLv[i] || 0) ? ' selected' : ''}>+${n}</option>`).join('')}</select><button class="btn-ghost sm cmp-x" data-i="${i}" title="선택 지우기">✕</button>` : ''}
      </div>${id ? '' : `<input class="cmp-q" data-i="${i}" list="cmp-names" placeholder="또는 선수 이름 검색" autocomplete="off" spellcheck="false">`}`;
    const card = (id, i) => {
      const hit = this.find(id);
      if (!hit) return `<div class="cmp-card empty">${picker(null, i)}<p class="cmp-empty">비교할 선수를 목록에서 고르거나 이름으로 검색하세요.</p></div>`;
      const { p, t } = hit, lv = this.cmpLv[i] || 0;
      const st = Roster.status(p);
      const pool = $.Mastery.pool(p.id);
      const sq = ($.SoloQ.cache || $.SoloQ.build()).ladder.find(a => a.player && a.player.id === p.id);
      return `
        <div class="cmp-card">
          ${picker(id, i)}
          <div class="cmp-head">${$.G.face(p, 'pl-ph')}<div><span class="ovr-b">${$.G.ovr({ ...p, ovr: this.cmpOvr(p, lv) })}${lv ? `<small class="cmp-lvb">+${lv}강</small>` : ''}</span><b>${$.UI.esc(p.name)}</b><span>${$.G.team(t, 'xs')} ${$.UI.esc(t.short)} · ${$.G.pos(p.role, true)}</span></div></div>
          <div class="cmp-info"><dl class="cr-dl">
            <dt>나이</dt><dd>${p.age || '-'}세</dd>
            ${typeof $.Growth !== 'undefined' && $.Growth.spark(p.id) ? `<dt>OVR 추이</dt><dd>${$.Growth.spark(p.id)}</dd>` : ''}
            <dt>국적</dt><dd>${$.G.flag(p.nation)} ${$.G.nationName(p.nation)}</dd>
            ${p.military ? `<dt>병역</dt><dd>${this.military(p)}</dd>` : ''}
            <dt>계약 만료</dt><dd>${p.contractEnd ? p.contractEnd.replace(/-/g, '.') : '-'}</dd>
            <dt>연봉</dt><dd>${this.money(this.salary(p, t))}</dd>
            <dt>평판</dt><dd>${$.Fame.label(p)}</dd>
            <dt>시장 가치</dt><dd>${this.money(this.value(p, t))}</dd>
            <dt>솔랭</dt><dd>${sq ? `${sq.rank}위 · ${$.SoloQ.wr(sq)}%` : '100위 밖'}</dd>
          </dl>${this.cmpCard(p, t, lv)}</div>
          ${Career.meter('컨디션', st.condition)}
          <h4>특성</h4>${Traits.chips(p.id, '<span class="ms-none">없음</span>')}
          <h4>시그니처·주력 챔피언</h4>
          <div class="ms-chips">${pool.slice(0, 6).map(e => $.Mastery.chip(e)).join('') || '<span class="ms-none">기록 없음</span>'}</div>
          <div class="cmp-stats">
            <div><span>챔피언 폭 (9+)</span><b>${pool.filter(e => e.m >= 9).length}</b></div>
            <div><span>시그니처</span><b>${pool.filter(e => e.sig).length}</b></div>
            <div><span>3시즌 판수</span><b>${pool.reduce((s, e) => s + e.g, 0)}</b></div>
          </div>
        </div>`;
    };
    el.innerHTML = `
      <div class="cr-page">
        ${dl}
        <div class="card cmp-one">
          <div class="cmp-title"><h2>선수 비교</h2><span>리그 전체 선수 중 두 명을 골라 비교합니다. 강화 단계를 바꾸면 능력치 비교표에 바로 반영됩니다.</span></div>
          <div class="cmp-grid">${card(this.cmp[0], 0)}<div class="cmp-vs">VS</div>${card(this.cmp[1], 1)}</div>
          ${this.cmpTable(this.find(this.cmp[0]), this.find(this.cmp[1]), this.cmpLv[0], this.cmpLv[1])}
        </div>
      </div>`;
    $.$$('.cmp-sel', el).forEach(s => s.onchange = () => { this.cmp[+s.dataset.i] = s.value || null; this.compare(el); });
    $.$$('.cmp-x', el).forEach(b => b.onclick = () => { this.cmp[+b.dataset.i] = null; this.cmpLv[+b.dataset.i] = 0; this.compare(el); });
    // 이름 검색: 목록에서 고르거나 이름만 쳐도 (정확히 같은 이름 → 앞부분이 같은 이름 → 포함) 찾는다
    const pick = (i, v) => {
      const q = String(v || '').trim().toLowerCase(); if (!q) return;
      const n = x => x.p.name.toLowerCase();
      const hit = all.find(x => label(x).toLowerCase() === q) || all.find(x => n(x) === q) || all.find(x => n(x).startsWith(q)) || all.find(x => n(x).includes(q) || (x.p.realName || '').toLowerCase().includes(q));
      if (!hit) return $.UI.toast('그 이름의 선수를 찾지 못했습니다');
      this.cmp[i] = hit.p.id; this.compare(el);
    };
    $.$$('.cmp-q', el).forEach(s => { s.onchange = () => pick(+s.dataset.i, s.value); s.onkeydown = e => { if (e.key === 'Enter') pick(+s.dataset.i, s.value); }; s.onfocus = () => s.select(); });
    $.$$('.cmp-lv', el).forEach(s => s.onchange = () => { this.cmpLv[+s.dataset.i] = +s.value; this.compare(el); });
  },

  // ---------- 로스터 > 계약 현황 ----------
  //   선수 카드: 계약 종류(핵심 플랜 / 로테이션) · 바이아웃 · 만료 · 연봉 · 재계약 입장과 사유. 위험한 것부터 (주전인데 바이아웃 있음 → 만료 임박)
  async contracts(el) {
    await Promise.all([$.Portal.ready, $.Mastery.load(), Traits.load()]);
    const t = this.team(), ps = [...t.players, ...(t.cl || [])], staff = t.staff || [];
    const total = t.players.reduce((s, p) => s + this.salary(p, t), 0);
    const info = p => { const c = $.Contract.of(p, t), d = this.days(p), st = $.Persona.stance(p, t), risk = $.Contract.starter(p) && c.buyout ? 2 : c.buyout && (p.ovr || 0) >= 75 ? 1 : 0; return { p, c, d, st, risk }; };
    const L = ps.map(info).sort((a, b) => b.risk - a.risk || (a.d ?? 9999) - (b.d ?? 9999));
    const soon = L.filter(x => x.d != null && x.d <= 60).length, exposed = L.filter(x => x.risk === 2).length;
    const card = x => { const { p, c, d, st, risk } = x, pct = d == null ? 0 : Math.max(2, Math.min(100, d / 1095 * 100)), lvl = p.level === 'cl' ? '2군' : p.sub ? '1군 후보' : '1군 주전';
      return `<div class="ct2 ${risk === 2 ? 'risk' : ''}" data-id="${p.id}">
        <div class="ct2-h">${$.G.face(p, 'pl-ph')}<div class="ct2-n">${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b><small>${$.G.pos(p.role)} ${lvl}${p.age ? ` · ${p.age}세` : ''}</small></div><span class="ct2-type ${c.core ? 'core' : 'rot'}">${c.core ? '핵심 플랜' : '로테이션'}</span></div>
        <div class="ct2-row"><span>바이아웃</span><b class="${c.buyout ? (risk === 2 ? 'warn' : '') : 'ok'}">${c.core ? '없음 (핵심 플랜)' : c.buyout ? this.money(c.buyout) : '없음'}</b></div>
        <div class="ct2-row"><span>연봉</span><b>${this.money(this.salary(p, t))}</b><span>만료</span><b>${c.end ? c.end.replace(/-/g, '.') : '-'}${c.option ? ` <small>+1 ${$.Contract.OPT[c.option]}</small>` : ''}</b></div>
        ${(c.bonus || []).length ? `<div class="ct2-row"><span>성과 보너스</span><b>${c.bonus.map(k => typeof $.Bonus !== 'undefined' ? `${$.Contract.BONUS[k]} ${this.money($.Bonus.amount(c.salary, k))}` : $.Contract.BONUS[k]).join(' · ')}</b></div>` : ''}
        <div class="ct-bar"><i class="${d != null && d <= 60 ? 'warn' : ''}" style="width:${pct}%"></i></div>
        ${st ? `<div class="ct2-st"><i class="${st.cls}">${$.UI.esc(st.label)}</i><span>${$.UI.esc(st.why.join(' · ') || (st.k === 'early' ? '만족' : ''))}</span></div>${st.cond ? `<p class="ct2-cond">${$.UI.esc($.Persona.stanceText(st).split(' — ')[1] || '')}</p>` : ''}` : ''}
        ${risk === 2 ? '<p class="ct2-warn">주전인데 바이아웃 조항이 있습니다. 다른 구단이 바이아웃을 내면 막을 수 없습니다.</p>' : ''}
        <div class="ct2-act"><button class="btn-primary btn-sm" data-neg="${p.id}">${risk === 2 ? '재계약 (바이아웃 없애기)' : d != null && d < 0 ? '재계약 제안' : '재계약 협상'}</button><button class="btn-ghost btn-sm" data-prof="${p.id}">프로필</button></div>
      </div>`; };
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>계약 현황 <small>${$.UI.esc(t.name)}</small></h2><span>계약 중인 선수는 바이아웃 조항이 있을 때만 다른 구단이 데려갈 수 있습니다. 핵심 플랜 계약은 바이아웃이 없고, 로테이션 계약의 바이아웃은 재계약 전까지 그대로입니다.</span></div>
          <div class="rs-stats">
            <div><span class="k">선수 연봉 합계</span><b>${this.money(total)}</b></div>
            <div><span class="k">60일 내 만료</span><b class="${soon ? 'warn' : ''}">${soon}</b></div>
            <div><span class="k">바이아웃 노출 주전</span><b class="${exposed ? 'warn' : ''}">${exposed}</b></div>
            <div><span class="k">계약 인원</span><b>${ps.length + staff.length}</b></div>
          </div>
        </div>
        ${(LP => LP.length ? `<div class="card ct-lapsed"><div class="card-head"><h3>계약 만료 선수 <small>FA가 됐지만 아직 다른 팀과 계약하지 않았습니다</small></h3></div>
          ${LP.map(x => `<div class="ct-lp" data-id="${x.p.id}">${$.G.face(x.p, 'pl-ph')}<div class="ct-lp-n">${$.G.ovr(x.p)}<b>${$.UI.esc(x.p.name)}</b><small>${$.G.ROLE_KO[x.p.role] || ''} · ${$.Fmt.dayLabel(x.date)} 만료 · ${$.Lapse.waits(x.p) ? '우리 제안을 기다리는 중' : '다른 팀 제안도 듣는 중'}</small></div>
            <button class="btn-primary btn-sm" data-re="${x.p.id}">재계약 협상</button><button class="btn-ghost btn-sm" data-ty="${x.p.id}">Thank you</button></div>`).join('')}</div>` : '')($.Lapse.mine())}
        <div class="ct2-grid">${L.map(card).join('')}</div>
        ${staff.length ? `<div class="card" style="margin-top:14px"><div class="card-head"><h3>코칭스태프 <small>계약이 끝나면 사무국이 1년씩 연장합니다</small></h3></div>
          <div class="ct2-staff">${staff.map(p => { const c = $.Contract.of(p, t); return `<div class="ct2-sr" data-prof="${p.id}">${$.G.face(p, 'pl-ph')}<b>${$.UI.esc(p.name)}</b><span>${this.money(c.salary)}</span><span>${c.end ? c.end.replace(/-/g, '.') : '-'}</span><button class="btn-ghost btn-sm" data-neg="${p.id}">재계약</button></div>`; }).join('')}</div></div>` : ''}
      </div>`;
    el.querySelectorAll('[data-re]').forEach(b => b.onclick = () => $.Neg.open(b.dataset.re, 'fa'));
    el.querySelectorAll('[data-ty]').forEach(b => b.onclick = () => $.UI.modal({ title: 'Thank you', body: `${$.UI.esc((Player.find(b.dataset.ty) || { p: {} }).p.name)} 선수에게 작별 인사를 전하고 보냅니다. 이후에는 원 소속팀으로서 기다려 주지 않습니다.`,
      actions: [{ label: '취소' }, { label: '작별 인사', primary: true, onClick: () => { $.Lapse.thank(b.dataset.ty); this.contracts(el); } }] }));
    el.onclick = e => {
      const n = e.target.closest('[data-neg]'); if (n) { e.stopPropagation(); this.contractModal(n.dataset.neg); return; }
      const pr = e.target.closest('[data-prof]'); if (pr) { this.open(pr.dataset.prof); return; }
      const cd = e.target.closest('.ct2[data-id]'); if (cd && !e.target.closest('button')) this.open(cd.dataset.id);
    };
  },

  // ---------- 로스터 > 컨디션·폼 ----------
  async condition(el) {
    await $.Portal.ready;
    const t = this.team();
    // 피로도: 팀 훈련 피로(Training) + 개인 훈련 강도 · 훈련 부하는 개인 강도
    const F = typeof $.Training !== 'undefined' ? $.Training.st().fat : 30, IND = $.App.state.individual || {};
    const extra = p => { const it = (IND[p.id] || {}).int; return { fatigue: Math.max(0, Math.min(100, Math.round(F + (it === 'high' ? 12 : it === 'low' ? -10 : 0) + ($.G.rand(p.id, 'fat') - .5) * 10))), load: it === 'high' ? '높음' : it === 'low' ? '낮음' : '보통', sleep: (6 + $.G.rand(p.id, 'slp') * 2.5).toFixed(1) }; };
    el.innerHTML = `
      <div class="cr-page">
        ${Career.head('컨디션·폼', `${$.UI.esc(t.name)} 선수단 상태. 최근 폼은 공식전 최근 5경기 평점(10점 만점). 경기 오버롤 = 오버롤 + 컨디션 · 사기 · 감독 관계 보정 (오버롤 옆 ▲▼).`)}
        <div class="cd-grid">${t.players.map(p => {
          const st = Roster.status(p), x = extra(p);
          const avg = (st.form.reduce((s, v) => s + +v, 0) / st.form.length).toFixed(1);
          return `
          <div class="card cd-card" data-id="${p.id}">
            <div class="cd-head">${$.G.face(p, 'pl-ph')}<div>${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b>${$.G.pos(p.role, true)}${p.sub ? '<i class="sub-tag">후보</i>' : ''}</div><span class="morale ${Roster.MORALE[st.morale][1]}">${Roster.MORALE[st.morale][0]}</span></div>
            ${Career.meter('컨디션', st.condition)}
            ${(() => { const b = $.Cond.parts(p), e = Math.round(p.ovr + b.total), sg = v => (v >= 0 ? '+' : '') + v.toFixed(1), h = $.Cond.hist(p.id), a = $.Cond.amp(p);
              return `<div class="cd-eff"><span>경기 오버롤</span><b class="num">${p.ovr} → ${e}</b><small>컨디션 ${sg(b.form)} · 사기 ${sg(b.morale)} · 관계 ${sg(b.rel)}</small></div>
              <div class="cd-form"><span>컨디션 흐름</span>${h.length > 1 ? `<svg viewBox="0 0 100 30" preserveAspectRatio="none"><line x1="0" y1="15" x2="100" y2="15" stroke="#2a3550"/><polyline fill="none" stroke="#7fb0ff" stroke-width="2" points="${h.map((v, i) => `${(i / (h.length - 1) * 100).toFixed(1)},${(15 - v / a * 13).toFixed(1)}`).join(' ')}"/></svg>` : '<small class="cr-dim">경기를 치르면 쌓입니다</small>'}<b class="num">${$.Cond.word(p)}</b></div>`; })()}
            ${Career.meter('피로도', x.fatigue, 'inv')}
            <div class="cd-form"><span>최근 폼</span>
              <svg viewBox="0 0 100 30" preserveAspectRatio="none"><polyline fill="none" stroke="var(--gold)" stroke-width="2" points="${st.form.map((v, i) => `${i * 25},${30 - (+v - 3) * 4}`).join(' ')}"/></svg>
              <b class="num">${avg}</b></div>
            <div class="cd-meta"><span>훈련 부하 <b>${x.load}</b></span><span>평균 수면 <b>${x.sleep}h</b></span><span>부상 <b>없음</b></span></div>
          </div>`;
        }).join('')}</div>
      </div>`;
    $.$('.cd-grid', el).onclick = e => { const c = e.target.closest('.cd-card'); if (c) this.open(c.dataset.id); };
  },
};

// ---------- js/match.js ----------
export const Results = {
  list: [], meta: {},
  load() {
    if (!this._p) this._p = Schedule.load().then(() => fetch(`data/results-${Schedule.BASE}.json`)).then(r => r.ok ? r.json() : { matches: [], meta: {} })
      .then(d => { this.list = d.matches.map(m => ({ ...m, kst: Schedule.kst(m.t, 0) })); this.meta = d.meta; })
      .catch(() => { this.list = []; });
    return this._p;
  },
  ev(id) { return (this.meta.events || {})[id] || { name: id, league: '', kind: '' }; },
  forTeam(id) { return this.list.filter(m => m.t1 === id || m.t2 === id); },
  won(m, id) { return (m.w === 1 && m.t1 === id) || (m.w === 2 && m.t2 === id); },
  h2h(a, b) { return this.list.filter(m => (m.t1 === a && m.t2 === b) || (m.t1 === b && m.t2 === a)); },
  // 순위: 경기 승 → 세트 득실
  table(league, eventIds) {
    const rows = {};
    $.App.db.teams.filter(t => t.league === league).forEach(t => { rows[t.id] = { t, w: 0, l: 0, sw: 0, sl: 0 }; });
    this.list.filter(m => m.league === league && eventIds.includes(m.e) && !/playoff|final|knockout|play-?in|tiebreak|qualif|last chance/i.test(m.tab)).forEach(m => {
      for (const [id, my, op, win] of [[m.t1, m.s1, m.s2, m.w === 1], [m.t2, m.s2, m.s1, m.w === 2]]) {
        const r = rows[id]; if (!r) continue;
        win ? r.w++ : r.l++; r.sw += my; r.sl += op;
      }
    });
    return Object.values(rows).filter(r => r.w + r.l).sort((a, b) => b.w - a.w || (b.sw - b.sl) - (a.sw - a.sl) || b.sw - a.sw);
  },
  regularEvents(league) { return Object.entries(this.meta.events || {}).filter(([, e]) => e.league === league && e.kind === 'regular').map(([id]) => id); },
  // 정규 시즌 종합: 컵 대회(LCK컵 · LCS 락인)는 빼고 합산
  mainEvents(league) { const l = this.regularEvents(league), m = l.filter(id => !/컵|Cup|Lock-?In|락인/i.test(this.ev(id).name || '')); return m.length ? m : l; },
  // 지금 순위표: 경기가 열린 가장 최근 정규 단계
  current(league) {
    const evs = this.regularEvents(league), last = [...this.list].reverse().find(m => m.league === league && evs.includes(m.e));
    const id = last ? last.e : evs[0];
    return { ids: id ? [id] : [], name: id ? this.ev(id).name : '' };
  },
};

// ---------- js/match.js ----------
export const Match = {
  team() { return Roster.team(); },
  today() { return $.Clock.today(); },
  ready() { return Promise.all([$.Portal.ready, $.Mastery.load(), Results.load()]); },
  score(m, id) { const mine = m.t1 === id; return `${mine ? m.s1 : m.s2} : ${mine ? m.s2 : m.s1}`; },
  oppOf(m, id) { return Schedule.team(m.t1 === id ? m.t2 : m.t1) || { name: m.t1 === id ? m.n2 : m.n1, short: (m.t1 === id ? m.n2 : m.n1) || '?' }; },
  form(id, n = 5) { return Results.forTeam(id).slice(-n).map(m => Results.won(m, id) ? 'W' : 'L'); },
  formDots(f) { return `<span class="form">${f.map(r => `<i class="${r === 'W' ? 'w' : 'l'}"></i>`).join('')}</span>`; },
  // 이번 시즌 전적 (예전에는 지난 시즌까지 다 더해 '6승 43패'처럼 나왔다)
  record(id) { const y = String(Schedule.season()), l = Results.forTeam(id).filter(m => String(m.e).slice(0, 4) === y); const w = l.filter(m => Results.won(m, id)).length; return { w, l: l.length - w }; },

  // 팀 전체 챔피언 경향: 선수 풀 합산
  teamChamps(t, n = 8) {
    const agg = {};
    t.players.filter(p => !p.sub).forEach(p => $.Mastery.pool(p.id).forEach(e => { const x = agg[e.c] ||= { c: e.c, g: 0, sig: 0, m: 0, w: 0, k: 0, d: 0, a: 0, by: [] }; x.g += e.g26 || 0; x.m = Math.max(x.m, e.m || 0); x.w += e.w || 0; x.k += e.k || 0; x.d += e.d || 0; x.a += e.a || 0; if (e.sig) { x.sig++; x.by.push(p.name); } }));
    return Object.values(agg).sort((a, b) => b.sig - a.sig || b.g - a.g).slice(0, n);
  },
  rosterBlock(t) {
    return `<div class="op-roster">${t.players.filter(p => !p.sub).map(p => `
      <div class="op-pl" data-pid="${p.id}">${$.G.face(p, 'pl-ph')}<div>${$.G.ovr(p)}<b>${$.UI.esc(p.name)}</b>${$.G.pos(p.role)}</div>
        <div class="ms-chips">${$.Mastery.pool(p.id).slice(0, 4).map(e => $.Mastery.chip(e)).join('') || '<span class="ms-none">기록 없음</span>'}</div></div>`).join('')}</div>`;
  },
  // 다른 팀 스쿼드: 1군은 챔피언 폭까지, 2군 · 아카데미는 유망주를 훑어보는 표 (베타 건의)
  oppSq: 'first',
  squadBlock(t) {
    if (this.oppSq === 'first') return this.rosterBlock(t) + (t.players.some(p => p.sub) ? this.sqTable(t.players.filter(p => p.sub), '후보') : '');
    const list = (this.oppSq === 'cl' ? t.cl : t.academy) || [];
    return list.length ? this.sqTable(list) : `<p class="ms-none">${this.oppSq === 'cl' ? '2군' : '아카데미'} 선수가 없습니다.</p>`;
  },
  sqTable(list, cap) {
    const sl = Player.shortlist(), order = r => $.G.ROLES.indexOf(r);
    return `${cap ? `<h4 class="op-cap">${cap}</h4>` : ''}<div class="rs-table-wrap"><table class="rs-table op-sqt"><thead><tr><th></th><th>선수</th><th>포지션</th><th class="num">나이</th><th class="num">OVR</th><th>잠재력</th><th>계약</th></tr></thead><tbody>
      ${[...list].sort((a, b) => order(a.role) - order(b.role) || (b.ovr || 0) - (a.ovr || 0)).map(p => `<tr data-pid="${p.id}"><td><button class="op-star ${sl.includes(p.id) ? 'on' : ''}" data-id="${p.id}" title="관심 목록">${sl.includes(p.id) ? '★' : '☆'}</button></td>
        <td><b>${$.UI.esc(p.name)}</b>${p.gen ? ' <small class="cr-dim">가상</small>' : ''}</td><td>${$.G.pos(p.role)}</td><td class="num">${p.age || '-'}</td><td class="num">${p.ovr || '-'}</td>
        <td>${p.pa != null ? `<small>${$.Squad.potRange(p, true)}</small>` : '-'}</td><td><small>${p.contractEnd ? p.contractEnd.slice(0, 4) : '-'}</small></td></tr>`).join('')}</tbody></table></div>`;
  },
  bindPlayers(el) { el.addEventListener('click', e => { const r = e.target.closest('[data-pid]'); if (r) Player.open(r.dataset.pid); }); },

  // ---------- 다음 경기 ----------
  async next(el) {
    await this.ready();
    const t = this.team(), nm = Schedule.next(t.id, this.today());
    if (!nm) {
      const ev = Schedule.firstEvent(t.league), rel = Schedule.nextRelease(t.league);
      el.innerHTML = `
        <div class="cr-page">
          ${Career.head('다음 경기', '아직 발표된 공식 경기가 없습니다.')}
          <div class="cr-grid">
            <div class="card nx-count">
              <span>${ev ? $.UI.esc(ev.label) + ' 개막까지' : ''}</span>
              <b>${ev ? 'D-' + $.Fmt.daysBetween(this.today(), ev.start) : '-'}</b>
              <small>${ev ? $.Fmt.dayLabel(ev.start) + ' 개막' : ''}${rel ? ` · 대진 ${$.Fmt.dayLabel(rel.pub)}경 발표` : ''}</small>
            </div>
            <div class="card">
              <div class="card-head"><h3>개막 전 준비</h3></div>
              <ul class="nx-todo">
                <li><a href="#roster-contracts">계약 만료 선수 정리</a></li>
                <li><a href="#recruit-fa">FA 시장에서 빈자리 보강</a></li>
                <li><a href="#training-scrims">프리시즌 스크림 잡기</a></li>
                <li><a href="#match-meta">새 패치 메타 확인</a></li>
                <li><a href="#match-opponent">경쟁 팀 전력 분석</a></li>
              </ul>
            </div>
          </div>
        </div>`;
      return;
    }
    const opp = Schedule.opponent(nm, t.id), ev = Schedule.eventOf(nm);
    const h = Results.h2h(t.id, opp ? opp.id : '');
    const hw = h.filter(m => Results.won(m, t.id)).length;
    el.innerHTML = `
      <div class="cr-page">
        <div class="card nx-head">
          <div class="nx-side">${$.G.team(t, 'lg')}<b>${$.UI.esc(t.name)}</b>${this.formDots(this.form(t.id))}</div>
          <div class="nx-mid"><span class="ev-link" data-ev="${ev.id}">${$.UI.esc(ev.label)}${nm.tab ? ' · ' + $.UI.esc($.G.tab(nm.tab)) : ''}</span>${$.Rivalry.badge($.Rivalry.ofMatch(nm))}<b>VS</b><small>${$.Fmt.dateTime(nm.t)} · Bo${nm.bo}${Schedule.orderLabel(nm) ? ' · ' + Schedule.orderLabel(nm) : ''}</small><em>D-${$.Fmt.daysBetween(this.today(), nm.t)}</em></div>
          <div class="nx-side">${opp ? $.G.team(opp, 'lg') : ''}<b>${opp ? $.UI.esc(opp.name) : '미정'}</b>${opp ? this.formDots(this.form(opp.id)) : ''}</div>
        </div>
        ${opp && nm.t.slice(0, 10) === this.today() ? `<div class="nx-draft"><span>오늘 경기입니다. 위의 <b>경기로</b> 버튼을 누르면 밴픽이 시작됩니다.</span></div>` : ""}
        ${opp ? `<div class="cr-grid">
          <div class="card"><div class="card-head"><h3>상대 전적 <small>최근 2시즌</small></h3></div>
            <p class="pp-line">${h.length ? `<b>${hw}승 ${h.length - hw}패</b>` : '맞대결 기록 없음'}</p>
            ${h.slice(-5).reverse().map(m => `<div class="mh-row ${Results.won(m, t.id) ? 'w' : 'l'}"><span>${m.kst.slice(5, 10).replace('-', '.')}</span><span>${$.UI.esc(Results.ev(m.e).name)}</span><b>${this.score(m, t.id)}</b></div>`).join('')}
          </div>
          <div class="card"><div class="card-head"><h3>상대 주력 챔피언</h3><a href="#match-opponent">상대 분석</a></div>
            <div class="ms-chips">${this.teamChamps(opp).map(x => $.Mastery.chip({ c: x.c, m: x.m, g: x.g, w: x.w, k: x.k, d: x.d, a: x.a, sig: !!x.sig })).join('')}</div>
          </div>
        </div>
        ${typeof $.FzAI !== 'undefined' && $.Fantasy.on() ? `<div class="card"><div class="card-head"><h3>라인별 카드 비교</h3></div>${$.FzAI.vsHtml(t, opp)}</div>` : `<div class="card"><div class="card-head"><h3>상대 선발 예상</h3></div>${this.rosterBlock(opp)}</div>`}` : ''}
      </div>`;
    this.bindPlayers(el);
  },

  // ---------- 상대 분석 ----------
  oppId: null,
  async opponent(el) {
    await this.ready();
    const t = this.team(), nm = Schedule.next(t.id, this.today());
    const league = $.App.db.teams.filter(x => x.league === t.league && x.id !== t.id);
    // 상대를 못 찾으면(같은 리그 팀이 없거나 · 일정의 상대가 미정) 다른 아무 팀으로. 예전에는 여기서 undefined.id 오류로 화면이 깨졌다 (디스코드 제보)
    if (!this.oppId || !$.App.db.teams.some(x => x.id === this.oppId)) { const c = (nm && Schedule.opponent(nm, t.id)) || Results.table(t.league, Results.regularEvents(t.league)).map(r => r.t).find(x => x && x.id !== t.id) || league[0] || $.App.db.teams.find(x => x.id !== t.id); this.oppId = c ? c.id : null; }
    const o0 = $.App.db.teams.find(x => x.id === this.oppId);
    if (!o0) { el.innerHTML = `<div class="cr-page"><div class="card fx-empty"><b>볼 수 있는 상대 팀이 없습니다</b></div></div>`; return; }
    const ok = p => p && p.id, o = { ...o0, players: (o0.players || []).filter(ok), cl: (o0.cl || []).filter(ok), academy: (o0.academy || []).filter(ok) };   // 명단에 빈 칸이 있어도 화면은 그린다
    const rec = this.record(o.id), h = Results.h2h(t.id, o.id), hw = h.filter(m => Results.won(m, t.id)).length;
    const rank = Results.officialTable(o.league, Results.current(o.league).ids).findIndex(r => r && r.t && r.t.id === o.id) + 1;
    const sq = ($.SoloQ.cache || $.SoloQ.build()).ladder.filter(a => a.team && a.team.id === o.id);
    const roleScore = $.G.ROLES.map(r => { const p = o.players.find(x => !x.sub && x.role === r); return [r, p ? $.Mastery.pool(p.id).filter(e => e.m >= 15).length : 0]; }).sort((a, b) => b[1] - a[1]);
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="op-title">${$.G.team(o, 'lg')}<div class="rs-title"><h2>${$.UI.esc(o.name)} <small>${o.league}</small></h2><span>${Schedule.season()} 시즌 ${rec.w}승 ${rec.l}패${rank ? ` · 정규 시즌 종합 ${rank}위` : ''} · 우리와 ${h.length ? `${hw}승 ${h.length - hw}패` : '맞대결 없음'}</span></div></div>
          <select class="ch-sort op-sel">${$.App.db.teams.filter(x => x.id !== t.id).map(x => `<option value="${x.id}" ${x.id === o.id ? 'selected' : ''}>${$.UI.esc(x.name)} (${x.league})</option>`).join('')}</select>
        </div>
        <div class="cr-grid">
          <div class="card"><div class="card-head"><h3>전력 요약</h3></div>
            <ul class="op-notes">
              <li>가장 강한 라인: <b>${$.G.ROLE_KO[roleScore[0][0]]}</b> (숙련 15+ 챔피언 ${roleScore[0][1]}개)</li>
              <li>상대적으로 약한 라인: <b>${$.G.ROLE_KO[roleScore.at(-1)[0]]}</b></li>
              <li>시그니처 보유: <b>${o.players.reduce((s, p) => s + $.Mastery.signatures(p.id).length, 0)}개</b></li>
              <li>최근 폼 ${this.formDots(this.form(o.id))}</li>
              ${sq.length ? `<li>솔랭 100위 내 ${sq.length}명 (최고 ${sq[0].rank}위 ${$.UI.esc(sq[0].name)})</li>` : ''}
            </ul>
          </div>
          <div class="card"><div class="card-head"><h3>팀 주력 챔피언 <small>시그니처 우선 · ${($.Mastery.meta.recentFrom || '').slice(0, 4)} 판수</small></h3></div>
            <div class="op-champs">${this.teamChamps(o, 10).map(x => { const c = Champions.byId[x.c]; if (!c) return ''; return `<div>${$.SoloQ.ic(x.c)}<b>${$.UI.esc(c.name)}</b><span>${x.g}판</span>${x.sig ? `<i class="ms-sig static">SIG</i><small>${x.by.map($.UI.esc).join(', ')}</small>` : ''}</div>`; }).join('')}</div>
          </div>
        </div>
        <div class="card"><div class="card-head"><h3>스쿼드</h3><div class="seg op-sq">${[['first', `1군 ${o.players.length}`], ['cl', `2군 ${(o.cl || []).length}`], ['academy', `아카데미 ${(o.academy || []).length}`]].map(([k, l]) => `<button class="${this.oppSq === k ? 'on' : ''}" data-k="${k}">${l}</button>`).join('')}</div></div>
          <div class="op-sq-body">${this.squadBlock(o)}</div></div>
      </div>`;
    $.$('.op-sel', el).onchange = e => { this.oppId = e.target.value; this.opponent(el); };
    $.$('.op-sq', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.oppSq = b.dataset.k; $.$$('.op-sq button', el).forEach(x => x.classList.toggle('on', x === b)); $.$('.op-sq-body', el).innerHTML = this.squadBlock(o); };
    $.$('.op-sq-body', el).addEventListener('click', e => { const s = e.target.closest('.op-star'); if (!s) return; e.stopPropagation(); Player.toggleShortlist(s.dataset.id); s.classList.toggle('on'); s.textContent = s.classList.contains('on') ? '★' : '☆'; }, true);
    this.bindPlayers(el);
  },

  // ---------- 경기 기록 ----------
  hSeason: null,
  async history(el) {
    await this.ready();
    const t = this.team(), all = Results.forTeam(t.id), yr = m => String(m.e).slice(0, 4);
    // 시즌별 탭 (이 커리어에서 치른 시즌)
    const years = [...new Set([String(Schedule.season()), ...all.map(yr)])].sort().reverse();
    const which = years.includes(this.hSeason) ? this.hSeason : years[0], list = all.filter(m => yr(m) === which);
    const rec = { w: list.filter(m => Results.won(m, t.id)).length, l: list.filter(m => !Results.won(m, t.id)).length };
    const sets = list.reduce((s, m) => { const mine = m.t1 === t.id; s.w += mine ? m.s1 : m.s2; s.l += mine ? m.s2 : m.s1; return s; }, { w: 0, l: 0 });
    const byEv = {};
    list.forEach(m => (byEv[m.e] ||= []).push(m));
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>경기 기록 <small>${$.UI.esc(t.name)}</small></h2><span>${years.length > 1 ? (list.length ? '' : '경기를 치르면 여기에 쌓입니다') : `${which} 시즌${list.length ? '' : ' · 경기를 치르면 여기에 쌓입니다'}`}</span>
            ${years.length > 1 ? `<div class="seg mh-season" style="margin-top:8px">${years.map(y => `<button class="${which === y ? 'on' : ''}" data-s="${y}">${y} 시즌</button>`).join('')}</div>` : ''}</div>
          <div class="rs-stats"><div><span class="k">경기</span><b>${rec.w}승 ${rec.l}패</b></div><div><span class="k">세트</span><b>${sets.w}-${sets.l}</b></div><div><span class="k">승률</span><b>${list.length ? Math.round(rec.w / list.length * 100) + '%' : '-'}</b></div></div>
        </div>
        ${Object.entries(byEv).map(([id, ms]) => {
          const w = ms.filter(m => Results.won(m, t.id)).length;
          return `<div class="card mh-card"><div class="card-head"><h3>${$.UI.esc(Results.ev(id).name)} <small>${w}승 ${ms.length - w}패</small></h3></div>
            ${ms.map(m => { const o = this.oppOf(m, t.id), win = Results.won(m, t.id); return `<div class="mh-row ${win ? 'w' : 'l'} ${m.id ? 'cr-row played' : ''}" ${m.id ? `data-mid="${m.id}"` : ''}><span class="num">${m.kst.slice(5, 10).replace('-', '.')}</span><span class="fx-team">${o.logo ? $.G.team(o, 'xs') : ''}<b>${$.UI.esc(o.short || o.name || '?')}</b></span><span class="mh-tab">${$.UI.esc($.G.tab(m.tab))}</span><b class="mh-score">${this.score(m, t.id)}</b><i>${win ? '승' : '패'}</i></div>`; }).join('')}</div>`;
        }).join('') || '<div class="card fx-empty"><b>기록이 없습니다</b></div>'}
      </div>`;
    const hs = el.querySelector('.mh-season'); if (hs) hs.onclick = e => { const b = e.target.closest('button'); if (!b) return; this.hSeason = b.dataset.s; this.history(el); };
    el.onclick = e => { const r = e.target.closest('[data-mid]'); if (r && typeof $.CompResults !== 'undefined') $.CompResults.report(r.dataset.mid); };   // 경기를 누르면 세트별 리포트 (베타 건의)
  },

  // ---------- 메타·패치 노트 ----------
  async meta(el) {
    await this.ready();
    await Champions.load();
    await Stats.load();
    const sq = Stats.soloq, pro = ($.Draft.M && ($.Draft.M.meta_season || $.Draft.M.meta)) || {};
    const agg = {};
    Champions.list.forEach(ch => { const nm = ch.nameEn, p = pro[nm] || 0, s = sq ? ((sq.champs[nm] || {}).presence || 0) : 0; agg[ch.id] = { c: ch.id, pro: p, sq: s, base: $.Draft.blend(nm), v: $.Draft.metaNow(ch.id), g: 0, sig: [] }; });   /* 밴픽 AI가 쓰는 지금 값 (패치 반영). 예전에는 시즌 기본값이라 시즌 내내 같았다 */
    Object.entries($.Mastery.pools).forEach(([pid, l]) => l.forEach(e => { const x = agg[e.c]; if (!x) return; x.g += e.g26 || 0; if (e.sig) x.sig.push(pid); }));
    const ranked = Object.values(agg).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    const tier = i => $.Draft.tier(ranked[i].c);   /* 밴픽 화면과 같은 등급 */
    const role = x => { const sh = $.Draft.share(x.c); return Object.entries(sh).sort((a, b) => b[1] - a[1])[0]?.[0]; };
    const byRole = r => ranked.filter(x => role(x) === r).slice(0, 6);
    const pc = v => Math.round(v * 100) + '%';
    const mv = x => { const d = Math.round(x.v * 100) - Math.round(x.base * 100); return d ? `<small class="mt-mv ${d > 0 ? 'up' : 'dn'}" title="시즌 기본 ${pc(x.base)}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</small>` : ''; };
    const pl = typeof $.Patch !== 'undefined' && $.Patch.st().list.slice(-1)[0];
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head">
          <div class="rs-title"><h2>메타</h2><span>${sq ? `프로 경기 밴픽률(70%)과 한국 챌린저 · 그랜드마스터 솔로 랭크 ${sq.games}게임의 밴픽률(30%)을 합친 메타입니다` : '프로 경기 밴픽률로 정한 메타입니다'}${pl ? ` · 패치 ${$.UI.esc(pl.v || '')} 반영 (▲▼는 시즌 기본값과의 차이)` : ''}</span></div>
        </div>
        <div class="card"><div class="card-head"><h3>패치 노트</h3></div><div class="pt-notes">${typeof $.Patch !== 'undefined' ? $.Patch.notes() : ''}</div></div>
        <div class="mt-roles">${$.G.ROLES.map(r => `
          <div class="card"><div class="card-head"><h3>${$.G.pos(r, true)} ${$.G.ROLE_KO[r]}</h3></div>
            ${byRole(r).map(x => { const c = Champions.byId[x.c], i = ranked.indexOf(x); return `<div class="mt-row">${$.SoloQ.ic(x.c)}<b>${$.UI.esc(c.name)}</b><i class="mt-tier t${tier(i)}">${tier(i)}</i><span class="num" title="시즌 기본 ${pc(x.base)} (프로 ${pc(x.pro)}${sq ? ' · 솔랭 ' + pc(x.sq) : ''})">${pc(x.v)}${mv(x)}</span></div>`; }).join('') || '<p class="ms-none">데이터 없음</p>'}
          </div>`).join('')}
        </div>
        <div class="card"><div class="card-head"><h3>전체 픽 순위 <small>상위 30</small></h3></div>
          <div class="rs-table-wrap"><table class="rs-table"><thead><tr><th class="num">#</th><th>챔피언</th><th>주 포지션</th><th>티어</th><th class="num">밴픽률</th><th>시그니처 선수</th></tr></thead>
          <tbody>${ranked.slice(0, 30).map((x, i) => { const c = Champions.byId[x.c]; return `<tr><td class="num">${i + 1}</td><td><div class="ms-c">${$.SoloQ.ic(x.c)}${$.UI.esc(c.name)}</div></td><td>${(c.positions || []).map(p => $.G.pos(p)).join('')}</td><td><i class="mt-tier t${tier(i)}">${tier(i)}</i></td><td class="num">${pc(x.v)}${mv(x)}</td><td class="mt-sig">${x.sig.map(id => (Player.find(id) || { p: { name: id } }).p.name).join(', ') || '-'}</td></tr>`; }).join('')}</tbody></table></div>
        </div>
      </div>`;
  },

  // ---------- 순위표 ----------
  stLeague: null, stEvent: 'all',
  async standings(el) {
    await this.ready();
    const t = this.team();
    this.stLeague ||= t.league;
    const evs = Results.regularEvents(this.stLeague);
    const ids = this.stEvent === 'all' || !evs.includes(this.stEvent) ? Results.mainEvents(this.stLeague) : [this.stEvent];
    const rows = Results.officialTable(this.stLeague, ids);   // 그룹 단계는 위 그룹 먼저 (레전드 · 라이즈, LPL 상위 · 하위)
    const first = Schedule.firstEvent(this.stLeague);
    el.innerHTML = `
      <div class="cr-page">
        <div class="card rs-head"><div class="rs-title"><h2>순위표</h2><span>${rows.length ? `${Schedule.season()} 시즌` : `${Schedule.season()} 시즌은 ${first ? `${$.Fmt.dayLabel(first.start)} ${$.UI.esc(first.short)} 개막 후` : '개막 후'} 집계됩니다`}</span></div></div>
        <div class="ch-bar">
          <div class="seg st-lg">${['LCK', 'LPL', 'LEC', 'LCS'].map(l => `<button class="${this.stLeague === l ? 'on' : ''}" data-l="${l}">${l}</button>`).join('')}</div>
          <select class="ch-sort st-ev"><option value="all">정규 시즌 종합</option>${evs.map(id => `<option value="${id}" ${this.stEvent === id ? 'selected' : ''}>${$.UI.esc(Results.ev(id).name)}</option>`).join('')}</select>
        </div>
        <div class="card rs-table-wrap" style="padding:0">
          <table class="rs-table st-table"><thead><tr><th class="num">#</th><th>팀</th><th class="num">승</th><th class="num">패</th><th class="num">승률</th><th class="num">세트 득실</th><th>최근 5경기</th></tr></thead>
          <tbody>${rows.map((r, i) => `${r.g && (i === 0 || rows[i - 1].g !== r.g) ? `<tr class="st-grp"><td colspan="7">${$.UI.esc(r.g)}</td></tr>` : ''}<tr class="${r.t.id === t.id ? 'mine' : ''}"><td class="num"><b>${i + 1}</b></td><td><span class="fx-team">${$.G.team(r.t, 'xs')}<b>${$.UI.esc(r.t.name)}</b></span></td><td class="num">${r.w}</td><td class="num">${r.l}</td><td class="num">${Math.round(r.w / (r.w + r.l) * 100)}%</td><td class="num ${r.sw - r.sl > 0 ? 'good' : r.sw - r.sl < 0 ? 'bad' : ''}">${r.sw - r.sl > 0 ? '+' : ''}${r.sw - r.sl}</td><td>${this.formDots(this.form(r.t.id))}</td></tr>`).join('') || '<tr><td colspan="7" class="ms-none" style="text-align:center;padding:30px">기록 없음</td></tr>'}</tbody></table>
        </div>
      </div>`;
    $.$('.st-lg', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; this.stLeague = b.dataset.l; this.stEvent = 'all'; this.standings(el); };
    $.$('.st-ev', el).onchange = e => { this.stEvent = e.target.value; this.standings(el); };
  },
};

// ---------- js/stats.js ----------
export const Stats = {
  champs: {}, mu: {}, syn: {}, items: {}, meta: {},
  K: 12,   // 수축 강도: 12판 분량의 50%를 섞는다
  load() {
    if (!this._p) this._p = Promise.all([
      fetch('data/champ-stats.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/items.json').then(r => r.ok ? r.json() : null).catch(() => null),
      Champions.load().then(() => typeof Traits !== 'undefined' ? Traits.load() : null),
      fetch('data/draft-model.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/soloq-meta.json').then(r => r.ok ? r.json() : null).catch(() => null),
      typeof $.CStats !== 'undefined' ? $.CStats.load() : null,   // 전역 이름으로: 새 엔진을 붙이면 엔진의 CStats (관리자 빌드 next.html)
    ]).then(([s, it, , dm, sq]) => {
      this.soloq = sq;
      if (typeof $.Draft !== 'undefined') $.Draft._meta = null;
      if (dm && typeof $.Draft !== 'undefined') $.Draft.M = dm;
      if (s) { this.champs = s.champs; this.mu = s.matchups; this.syn = s.synergy; this.meta = s.meta; }
      if (it) this.items = it.items;
      if (typeof $.Style !== 'undefined') $.Style.cache = {};
    });
    return this._p;
  },
  name(c) { const M = this._nm || (this._nm = new Map()); let n = M.get(c); if (n !== undefined) return n; const ch = Champions.byId[c]; n = ch ? ch.nameEn : c; if (ch) M.set(c, n); return n; },   // 챔피언 이름은 바뀌지 않으니 기억해 둔다
  of(c) { return this.champs[this.name(c)] || null; },
  shrink(w, g, k = this.K) { return (w + k * .5) / (g + k); },
  wr(c) { const x = this.of(c); return x ? this.shrink(x.w, x.g) : .5; },
  // 시간대별 승률 [27분 미만, 27~33분, 33분 이상] (수축)
  curve(c) { const x = this.of(c); return x ? x.len.map(([g, w]) => this.shrink(w, g)) : [.5, .5, .5]; },
  // 라인 매치업: a가 b를 상대로 (같은 포지션)
  matchup(role, a, b) {
    const x = this.mu[`${role}|${this.name(a)}|${this.name(b)}`];
    if (!x) return { g: 0, wr: .5, cs: 0, gd: 0 };
    const [g, w, cs, gd] = x, f = g / (g + 8);
    return { g, wr: this.shrink(w, g, 8), cs: cs * f, gd: gd * f };
  },
  PAIRS: [['BOT', 'SUP'], ['JGL', 'MID'], ['JGL', 'TOP'], ['MID', 'SUP']],
  synergy(r1, c1, r2, c2) {
    for (const [a, b] of this.PAIRS) {
      let x = null;
      if (r1 === a && r2 === b) x = this.syn[`${a}-${b}|${this.name(c1)}|${this.name(c2)}`];
      if (r1 === b && r2 === a) x = this.syn[`${a}-${b}|${this.name(c2)}|${this.name(c1)}`];
      if (x) return { g: x[0], wr: this.shrink(x[1], x[0], 8) };
    }
    return null;
  },
  // 텔레포트를 드는 챔피언인지 (실제 경기 30% 이상)
  tp(c) { const x = this.of(c); if (!x) return false; const t = (x.spells.find(([s]) => /Teleport/.test(s)) || [, 0])[1]; return t / x.g >= .3; },
  SHIELD: ['KSante', 'Sion', 'Ornn', 'Shen', 'Malphite', 'Poppy', 'Chogath', 'Gragas', 'Zac', 'Maokai', 'TahmKench', 'DrMundo', 'Galio'],
  it(n) { const x = this.items[n]; return x ? { n, ...x } : null; },
  // 아이템 빌드 (실제로 많이 간 순서)
  // start: 시작 아이템 (라이너 도란 · 정글 펫 · 서폿 세계 지도집), sup: 서폿 퀘스트 완성 아이템, core: 핵심 아이템(신발 포함) 최대 6개
  build(c, role) {
    const x = this.of(c), ch = Champions.byId[c] || { roles: [] };
    const list = x ? x.items.map(([n, cnt]) => ({ n, cnt, ...(this.items[n] || {}) })).filter(i => i.id) : [];
    let start = null, sup = null;
    if (role === 'JGL') start = this.it((ch.roles || []).some(r => ['TANK', 'VANGUARD', 'WARDEN', 'JUGGERNAUT'].includes(r)) ? 'Mosstomper Seedling' : (ch.roles || []).some(r => ['ASSASSIN', 'SKIRMISHER', 'DIVER'].includes(r)) ? 'Gustwalker Hatchling' : 'Scorchclaw Pup');
    else if (role === 'SUP') { start = this.it('World Atlas'); sup = list.find(i => (i.tags || []).includes('GoldPer') && i.depth >= 2) || this.it('Celestial Opposition'); }
    else start = list.find(i => /^Doran|Dark Seal|Cull|Tear/.test(i.n) && i.gold <= 500) || this.it(ch.damageType === 'MAGIC_DAMAGE' ? "Doran's Ring" : (ch.roles || []).includes('MARKSMAN') ? "Doran's Blade" : "Doran's Blade");
    // 탱커 탑(선봉 · 수호자 · 크산테 · 사이온 · 오른 · 쉔 · 말파이트 등)은 도란의 방패로 시작 (베타 제보: 크산테 · 사이온이 도란의 검으로 시작했다)
    if (role === 'TOP' && start && /^Doran's (Blade|Ring)/.test(start.n) && ((ch.roles || []).some(r => ['VANGUARD', 'WARDEN'].includes(r)) || this.SHIELD.includes(c))) start = this.it("Doran's Shield") || start;
    const legend = list.filter(i => i.gold >= 2000 && !i.boots), boots = list.find(i => i.boots && i.gold >= 600) || this.it("Plated Steelcaps");
    const core = legend.slice(0, 5);
    if (boots) core.splice(Math.min(1, core.length), 0, boots);
    return { start, sup, core: core.slice(0, 6), trinket: this.it(role === 'SUP' ? 'Oracle Lens' : 'Stealth Ward'), ward: this.it('Control Ward'), pot: this.it('Health Potion') };
  },
  icon(it) { return it ? `<img class="it-ic" src="assets/items/${it.id}.png" alt="" title="${$.UI.esc(it.ko || it.n)}">` : ''; },
};

// ---------- js/champstats.js ----------
export const CStats = {
  base: {}, items: {},
  load() {
    if (!this._p) this._p = Promise.all([
      fetch('data/champ-base.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/item-stats.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/champ-shields.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/skill-fx.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/skill-dmg.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('data/champ-clear.json').then(r => r.ok ? r.json() : null).catch(() => null),   // 챔피언별 라인 클리어 계수 (tools/clear-auto.py) → Kits.clearOf
    ]).then(([b, i, sh, fx, dm, cl]) => { if (cl) this.clear = cl.clear; if (dm) this.dmg = dm.champs; if (b) this.base = b.champs; if (i) this.items = i.items; if (sh) this.shields = sh.champs; if (fx) { this.fx = fx.champs; if (typeof $.Skills !== 'undefined') $.Skills.cache = {}; } });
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
    const AO = typeof $.Kits !== 'undefined' && $.Kits.allout(p), X = p.k3x;   // k3x: v3 영구 스탯 (Kit3.addX)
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
    if (typeof $.Sim3 !== 'undefined' && typeof $.Sim !== 'undefined' && $.Sim.cur3) return $.Sim3.rank(p, key);
    return key === 'R' ? Math.min(3, Math.max(1, Math.floor((p.lvl - 1) / 5))) : Math.min(5, Math.max(1, Math.ceil(p.lvl / 3.6)));
  },
  OH: { Azir: { W: { d: 5, e: 1, rep: 1 } }, Zeri: { Q: { always: 1, e: 1, rep: 1 } }, KogMaw: { W: { d: 4, e: 1 } }, MasterYi: { E: { d: 2.5, e: 1 } },
    Varus: { W: { always: 1, e: .33 } }, Vayne: { W: { always: 1, e: 1 / 3 } }, Vi: { W: { always: 1, e: 1 / 3 } }, Teemo: { E: { always: 1, e: 1 } },
    Gwen: { E: { d: 2, e: 1 } }, Shen: { Q: { d: 4, e: .5 } }, Sett: { Q: { d: 2.5, e: .6 } }, Udyr: { Q: { d: 2, e: .6 } }, Yunara: { Q: { d: 3, e: 1 } },
    Shyvana: { W: { d: 1.5, e: 1 } }, Ivern: { W: { d: 1.5, e: .5 } } },
  ohOn(a, key) { const c = (this.OH[a.c] || {})[key]; return !!c && (c.always || (a.oh && a.oh[key] > (typeof $.Sim !== 'undefined' ? $.Sim.T ?? 0 : 0))); },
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
    const G = this.grow(p.lvl), AO = typeof $.Kits !== 'undefined' && $.Kits.allout(p), keep = AO ? 1 / .15 : 1;   // 총공세 중에도 계수용 추가 방어 · 마저는 그대로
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
};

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
$.Views['roster-first-team'] = async el => { await $.Portal.ready; await Traits.load(); Roster.render(el); };
}
// js/champions.js 자리
export function install6() {
$.Views['match-champions'] = el => Champions.render(el);
}
// js/traits.js 자리
export function install7() {

}
// js/fixtures.js 자리
export function install8() {
$.Views['portal-fixtures'] = el => Fixtures.renderFixtures(el);
$.Views['portal-calendar'] = el => Fixtures.renderCalendar(el);
}
// js/career.js 자리
export function install9() {
$.Views['career-profile'] = el => Career.profile(el);
$.Views['career-reputation'] = el => Career.reputation(el);
// 커리어 기록 + 플레이 기록 한 탭 (플레이 시간 카드를 맨 아래에)
$.Views['career-record'] = async el => {
  await Career.record(el);
  const pg = el.querySelector('.cr-page'); if (!pg || typeof $.Play === 'undefined') return;
  pg.insertAdjacentHTML('beforeend', `<div class="card"><div class="card-head"><h3>플레이 기록 <small>이 기기에서 플레이한 시간 · 자리를 비운 시간은 빠집니다</small></h3></div><div id="st-play"></div></div>`);
  const pl = pg.querySelector('#st-play'); pl.innerHTML = $.Play.card(); $.Play.bind(pl);
};
$.Views['career-other-teams'] = el => Career.otherTeams(el);
// 구단에서 나가기 (설정 › 저장): 커리어는 기본 저장 칸에 저장한 뒤, 판타지는 이미 저장돼 있으니 바로 메인 화면으로.
//   메인 화면 이동은 게임 설정의 '메인 화면으로'와 같은 방식(페이지를 새로 읽어 원본 데이터로)
Career.leave = function () {
  const go = () => { try { sessionStorage.removeItem($.SaveSystem.TAB); sessionStorage.removeItem($.SaveSystem.PENDING); sessionStorage.setItem('lm27.toTitle', '1'); } catch (e) {}
    $.App.careerActive = false; location.reload(); };
  if ($.SaveSystem.fz()) return $.UI.modal({ title: '구단에서 나가기', body: '메인 화면으로 나갑니다. 판타지는 이미 저장돼 있어 메인 화면 › 판타지 › 이어하기로 돌아올 수 있습니다.', actions: [{ label: '취소' }, { label: '나가기', primary: true, onClick: go }] });
  const can = $.SaveSystem.canSave();
  $.UI.modal({ title: '구단에서 나가기', body: can ? '지금 상태를 <b>기본 저장</b> 칸에 저장하고 메인 화면으로 나갑니다.' : '지금은 저장할 수 없는 때입니다(경기 중 등). 저장 없이 나가면 마지막 저장 이후 진행은 사라집니다.',
    actions: [{ label: '취소' }, ...(can ? [{ label: '저장 없이 나가기', onClick: go }, { label: '저장하고 나가기', primary: true, onClick: () => {
      const k = $.SaveSystem.ckey($.SaveSystem.cid(), 'main');
      if (!$.SaveSystem.put(k, $.SaveSystem.snapshot())) { $.UI.toast('저장하지 못해 나가지 않았습니다'); return; }
      go(); } }] : [{ label: '저장 없이 나가기', primary: true, onClick: go }])] });
};
$.Views['settings-save'] = el => Career.settings(el);
// 게임 설정 · 플레이 기록 (1.0.0: 커리어 메뉴에서 따로 뺀 설정 메뉴)
$.Views['settings-game'] = el => {
  const s = $.App.state.settings;
  // 메인 화면으로: 페이지를 새로 읽어 원본 데이터로 돌아간다 (예전에는 화면만 바꿔, 새 게임 팀 선택에 불러온 세이브의 로스터가 그대로 보였다 — 베타 제보)
  const toTitle = () => $.UI.modal({ title: '메인 화면으로', body: '저장하지 않은 진행은 사라집니다. 메인 화면으로 갈까요?', actions: [{ label: '취소' }, { label: '메인 화면으로', primary: true, onClick: () => {
    try { sessionStorage.removeItem($.SaveSystem.TAB); sessionStorage.removeItem($.SaveSystem.PENDING); sessionStorage.setItem('lm27.toTitle', '1'); } catch (e) {}
    $.App.careerActive = false; location.reload(); } }] });
  el.innerHTML = `<div class="cr-page st-page">${Career.head('게임 설정', '바꾸면 바로 저장돼요. 게임 설정은 이 기기에 적용되고, 계정 · 로그인은 아래에서 관리합니다.')}<div id="st-set"></div></div>`;
  const box = $.$('#st-set', el), draw = () => { box.innerHTML = $.SetUI.body(s, { career: 1 }); $.SetUI.bind(box, s, { career: 1, toTitle, redraw: draw }); };
  draw();
};
$.Views['career-play'] = $.Views['settings-play'] = el => {
  el.innerHTML = `<div class="cr-page st-page">${Career.head('플레이 기록', '이 기기에서 플레이한 시간입니다. 화면을 켜 두고 자리를 비운 시간은 빠집니다.')}<div class="card"><div id="st-play"></div></div></div>`;
  const pl = $.$('#st-play', el); pl.innerHTML = $.Play.card(); $.Play.bind(pl);
};
}
// js/player.js 자리
export function install10() {
$.Views['roster-compare'] = el => Player.compare(el);
$.Views['roster-contracts'] = el => Player.contracts(el);
$.Views['roster-condition'] = el => Player.condition(el);
}
// js/match.js 자리
export function install11() {
$.Views['match-next'] = el => Match.next(el);
$.Views['match-opponent'] = el => Match.opponent(el);
$.Views['portal-opponent-report'] = el => Match.opponent(el);
$.Views['match-history'] = el => Match.history(el);
$.Views['match-meta'] = el => Match.meta(el);
$.Views['match-standings'] = el => Match.standings(el);
}
// js/stats.js 자리
export function install12() {

}
// js/champstats.js 자리
export function install13() {

}
