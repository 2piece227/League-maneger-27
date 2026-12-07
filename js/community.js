// 선수별 감독 관계 · 커뮤니티 반응
//
// 관계(Rel): 선수마다 0~100 (처음 50 + 충성도). 사기를 건드리는 일(면담·약속·칭찬·질책·트레이드설…)마다 같이 움직인다.
//   경기력에는 아주 조금(사기와 같은 자리), 재계약·이적 요청에는 크게 (js/negotiate.js · 트레이드설).
// 커뮤니티: 뉴스를 열면 가상의 커뮤니티 반응이 달린다. 기사 종류와 등장 팀·선수에 맞춰 글을 고른다(같은 기사는 늘 같은 반응).
const Rel = {
  st() { return (App.state.relp ||= {}); },
  of(pid) { const s = this.st(); if (s[pid] == null) { const hit = Player.find(pid), loy = hit && ((hit.p.attributes || {}).hidden || {}).loyalty; s[pid] = Math.round(45 + ((loy || 11) - 11) * 1.2); } return s[pid]; },
  why: null,   // 지금 처리 중인 일 (메시지 제목 등). 관계 기록에 이유로 남는다
  add(pid, v, why) {
    if (!pid || !v) return; const s = this.st(), before = this.of(pid); s[pid] = Math.max(0, Math.min(100, before + v));
    const L = (App.state.relLog ||= {}), l = (L[pid] ||= []); l.push({ d: Clock.today(), v: Math.round((s[pid] - before) * 10) / 10, why: why || this.why || '' }); if (l.length > 8) l.shift();
  },
  log(pid) { return ((App.state.relLog || {})[pid] || []).slice().reverse(); },
  word(pid) { const v = this.of(pid); return v >= 80 ? '두터움' : v >= 60 ? '좋음' : v >= 40 ? '보통' : v >= 20 ? '서먹함' : '냉랭함'; },
  // OVR 보정 (사기와 같은 자리, ±0.5)
  ovr(pid) { return (this.of(pid) - 50) / 100; },
};
// 사기가 움직이면 관계도 같이 (World.apply 의 morale / moraleAll)
(() => {
  const apply = World.apply.bind(World);
  World.apply = (fx, ctx) => {
    const why = ctx && ctx.why;
    if (fx.morale && ctx && ctx.pid) Rel.add(ctx.pid, fx.morale * 3, why);
    if (fx.moraleAll && typeof Roster !== 'undefined' && Roster.team()) Roster.team().players.forEach(p => Rel.add(p.id, fx.moraleAll * 2, why));
    return apply(fx, ctx);
  };
})();

const Community = {
  // 가상의 커뮤니티 (실제 사이트 이름은 쓰지 않는다)
  SITES: [['롤마당', 'a'], ['협곡 갤러리', 'b'], ['인벤토리 게시판', 'c'], ['드래곤 광장', 'd'], ['e스포츠 라운지', 'e'], ['소환사 광장', 'f']],
  NICK_A: ['협곡', '바론', '정글', '미드', '탑', '원딜', '서폿', '와드', '용', '포탑', '한타', '솔랭', '월즈', '롤', '점멸', '귀환', '갱킹', '스틸', '라인', '미니언'],
  NICK_B: ['지박령', '장인', '요정', '러버', '박이', '충', '왕', '마스터', '고인물', '뉴비', '덕후', '중독', '전문가', '수호자', '도둑', '철학자', '평론가'],
  r(seed, k) { return G.rand(seed, 'cm' + k); },
  pick(seed, k, arr) { return arr[Math.floor(this.r(seed, k) * arr.length)]; },
  nick(seed, k) { const n = this.pick(seed, k + 'a', this.NICK_A) + this.pick(seed, k + 'b', this.NICK_B); return this.r(seed, k + 'n') < .3 ? n + Math.floor(this.r(seed, k + 'd') * 99 + 1) : n; },
  // 기사에서 팀 · 선수 찾기 (제목에 나오는 순서대로. 결과 기사는 앞 팀 점수가 앞)
  find(x) {
    const txt = x.title + ' ' + (x.body || ''), at = t => { const re = new RegExp(`(^|[^A-Za-z0-9가-힣])${t.short.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`), m = txt.match(re), i = [m ? m.index + m[1].length : -1, t.name ? txt.indexOf(t.name) : -1].filter(v => v >= 0); return i.length ? Math.min(...i) : -1; };   // 약칭 앞뒤가 다른 글자면 안 된다 (DNS 안의 NS 제외)
    const teams = App.db.teams.filter(t => at(t) >= 0).sort((a, b) => at(a) - at(b)), hit = x.pid && Player.find(x.pid);
    return { teams, p: hit ? hit.p : null, pt: hit ? hit.t : null };
  },
  // 지난 1년 리그 경기 승률이 리그 하위 절반이면 '부진'
  weakLast(t) {
    if (!t || !t.league || typeof Results === 'undefined' || !Results.list) return false;
    const from = Store.addDays(Clock.today(), -400), rate = id => { const ms = Results.list.filter(m => m.league === t.league && (m.t1 === id || m.t2 === id) && (m.kst || m.t || '').slice(0, 10) >= from && m.w); if (ms.length < 4) return null; return ms.filter(m => (m.w === 1 ? m.t1 : m.t2) === id).length / ms.length; };
    const mine = rate(t.id); if (mine == null) return false;
    const all = App.db.teams.filter(x => x.league === t.league).map(x => rate(x.id)).filter(v => v != null).sort((a, b) => b - a);
    return all.indexOf(mine) >= all.length / 2;
  },
  kind(x) {
    const t = x.title;
    if (x.hire) return 'hire';
    if (x.fk && this.POOLS[x.fk]) return x.fk;   // 명성 변화 · 재정 위기 (js/fame2.js)
    if (/^\[Thank you\]/.test(t)) return 'thanks';   // 계약 만료 작별 인사 (js/contract.js Lapse)
    if (/^\[메타\]/.test(t)) return /막을 내리다/.test(t) ? 'metaEnd' : /깜짝/.test(t) ? 'metaNew' : 'metaHot';   // 숨은 카드 (js/meta2.js)
    if (/^\[(패치|패치 예고)\]/.test(t) || /^패치 .*적용/.test(t)) return 'patch';
    // 예전에는 아래 기사들이 분류되지 않아 모두 '정리 깔끔하네 · 오 몰랐던 내용이다' 댓글만 달렸다
    if (/^\[루머\]/.test(t)) return 'rumor';
    if (/^\[아시안게임\]/.test(t)) return 'asian';
    if (/^\[논란\]/.test(t)) return 'controversy';
    if (/^\[복귀\]|병역 면제/.test(t)) return 'militaryBack';
    if (/군 입대/.test(t)) return 'military';
    if (/^\[병역\]|입대 전 마지막/.test(t)) return 'militaryLast';
    if (/현역 은퇴|전역 후 은퇴|코치로 새 출발/.test(t)) return 'retire';
    if (/^\[이적 요청\]/.test(t)) return 'request';
    if (/^\[이적 시장\].*이적 허용/.test(t)) return 'allow';
    if (/대진 추첨|상대 지목|상대로 .* 지목|그룹 드래프트/.test(t)) return 'draw';
    if (/대진 .*발표 예정|, .*결승$/.test(t)) return 'notice';
    if (/FA 시장 .*(개장|예정)/.test(t)) return 'market';
    if (/신인 \d+명|^\[유스\]/.test(t)) return 'rookie';
    if (/코치 선임|코치 영입|코칭스태프 개편/.test(t)) return 'coach';
    if (/코치와 결별|코치 해임/.test(t)) return 'coachOut';
    if (/^\[우승\]/.test(t)) return 'title';
    if (/^\[파이널 MVP\]/.test(t)) return 'fmvp';
    if (/^\[올프로\]/.test(t)) return 'allpro';
    if (/^\[LCK 어워드\]/.test(t)) return 'gala';
    if (/역풍|도발.*패배/.test(t)) return 'trashLose';
    if (/도발.*이겼|티저 화제/.test(t)) return 'trashWin';
    if (/트레이드/.test(t)) return /이적설|카드/.test(t) ? 'rumor' : 'trade';
    if (/→|이적료|바이아웃/.test(t)) return 'transfer';
    if (/결별/.test(t)) return 'fire';
    if (/방출/.test(t)) return 'release';
    if (/휴식/.test(t)) return 'rest';
    if (/^\[(결과|이변)\]/.test(t)) return 'win';
    if (/^\[연승\]/.test(t)) return 'streakW';
    if (/^\[연패\]/.test(t)) return 'streakL';
    if (/^\[결승 프리뷰\]/.test(t)) return 'final';
    if (/^\[프리뷰\]/.test(t)) return 'preview';
    if (/^\[개막\]/.test(t)) return 'opening';
    if (/^\[파워랭킹\]/.test(t)) return 'power';
    if (/^\[주간 결산\]/.test(t)) return 'weekly';
    if (/^\[최종 순위\]/.test(t)) return 'standing';
    if (/^\[국제\]/.test(t)) return 'regional';
    if (/입단|잔류|재계약|콜업|영입|이적했|떠나|임대/.test(t)) return 'sign';
    if (/^\[FA\]/.test(t)) return 'fa';
    if (/이적설|관심설/.test(t)) return 'rumor';
    if (/솔랭/.test(t)) return 'soloq';
    if (/^\[분석\]/.test(t)) return 'analysis';
    return 'generic';
  },
  // 문장 틀. {w}이긴 팀 {l}진 팀 {t}주인공 팀 {o}상대/다른 팀 {p}선수 {role}포지션 {rv}라이벌전 이름 {c}챔피언 {nerf}너프된 챔피언 {buff}버프된 챔피언 {pog}POG {sc}스코어
  // 필요한 빈칸을 채울 값이 없으면 그 문장은 쓰지 않는다 (예전에는 '거기' · '그 선수' 같은 말로 채워져 어색했다)
  POOLS: {
    win: {
      neutral: ['오늘은 그냥 {gap} 차이였음', '{gap} 차이 너무 심하게 났다', '{l} 밴픽부터 지고 들어갔다', '{w} 운영 교과서네 그냥', '{min}분 만에 끝나는 게 말이 되냐', '{l} 한타 각을 못 보더라', '{w} 스노우볼 굴리는 거 무슨 기계임', '{l} 오브젝트 앞에서 매번 말리네', '이 경기 다시보기 필수', '중계진 목 다 나갔겠다 ㅋㅋ', '{l} 감코진 밴픽 보고 한숨 나옴', '{w} 지금 폼이면 누가 잡냐'],
      fanW: ['이게 {w}지 ㅋㅋㅋㅋ', '{w} 폼 미쳤다 진짜로', '오늘 저녁은 치킨이다', '가보자고!!!', '{w} 경기는 보는 맛이 있음', '감다살 그 자체', '하이라이트 10번 돌려봄', '이 기세 그대로 끝까지 간다', '오늘 {w} 응원한 사람 다 승리자'],
      fanL: ['{l} 팬인데 오늘은 할 말이 없다', '밴픽 누가 했냐 진짜', '{l} 정글 동선 누가 짰냐', '커뮤 안 들어오려고 했는데 결국 들어옴', '그래도 응원은 한다 {l}', '감다뒤 그 자체', '노트북 덮는다', '{gap}만 버텼어도…', '중꺾마 하자 제발'],
      sweep: ['{sc} 셧아웃 ㄷㄷ', '{l} 한 세트도 못 따냈네', '이건 그냥 체급 차이', '{sc}는 좀 맵다'],
      close: ['풀세트 명경기 인정', '마지막 세트 한타 하나로 갈렸다', '심장 쫄려서 혼났다', '진 팀도 박수 받을 경기', '{l} 이걸 지네 아까비'],
      comeback: ['1세트 내주고 뒤집는 게 근본이지', '역스윕 각 나올 때 소름 돋았다', '{w} 멘탈 뭐임 ㄷㄷ'],
      pog: ['POG {pog} 납득', '{pog} {pogc} 미쳤다', '{pog} {kda} 실화냐', '오늘은 {pog} 원맨쇼', '{pog} 폼 돌아왔다', '{pog} 없었으면 졌다 ㄹㅇ'],
      upset: ['이걸 {w}가 잡네 ㄷㄷ', '오늘 이변 맞지?', '{l} 순위 생각하면 충격패', '{w} 이제 무시 못 한다', '업셋 ㅋㅋㅋㅋ 롤 몰라요'],
      streakW: ['{w} {ws}연승 ㄷㄷ', '{w} 요즘 지는 법을 까먹었네'],
      streakL: ['{l} {ls}연패… 탈출구가 안 보인다', '{l} 이러다 하위권 고정이다'],
      final: ['{w} 우승 ㅊㅊ!!', '결승답게 재밌었다', '{w} 우승 자격 충분하다', '{l} 준우승도 잘했다', '{pog} 결승 체질이네'],
    },
    rivalWin: ['{rv} 이겼다 이번 주는 행복', '{l} 팬들 오늘 조용하네 ㅋㅋㅋ', '{rv}는 이겨야 제맛', '{rv} 승리 짤 만들러 간다', '{l} 상대로는 절대 지면 안 되지'],
    rivalLose: ['{rv} 지는 건 진짜 못 참지', '다른 건 몰라도 {rv}는 이겨야지', '{w} 팬들 신났네 아…', '{rv} 패배는 일주일 간다', '복수전 언제냐'],
    fmvp: {
      neutral: ['{p} 파엠 이견 없음', '결승 {p} 미쳤다 진짜', '{p} 결승 체질이다', '{t} 우승 일등공신 {p}', '큰 경기에서 저렇게 하는 게 클래스지'],
      fanW: ['{p} 사랑한다', '우리 {p} 파엠 ㅠㅠ', '{p} 영구결번 가자'],
      fanL: ['인정할 건 인정한다 {p} 잘했다', '{p} 하나를 못 막았다'],
    },
    allpro: {
      neutral: ['{p} 1st 팀 당연하지', '{role} 1st는 이견 없음', '3rd 팀은 좀 의문인데', '올프로 애들 국제전에서도 보자', '{p} 시즌 내내 꾸준했다'],
      fanW: ['우리 팀 올프로 몇 명이냐 ㅋㅋ', '{p} 1st 축하한다'],
      fanL: ['우리 애들은 왜 없냐', '올프로 투표 다시 해라'],
    },
    gala: {
      neutral: ['올해의 선수 {p} 납득', '{p} 올해 진짜 미쳤었지', '시상식 정장 다들 멋있네 ㅋㅋ', '내년에도 이런 시즌 보자'],
      fanW: ['{p} 상 받는 거 보니 뿌듯하다', '{t} 올해 최고의 해였다'],
      fanL: ['내년엔 우리 차례다'],
    },
    title: {
      neutral: ['{t} 우승 ㅊㅊ!!', '{t} 이번 시즌은 인정할 수밖에', '결승 진짜 역대급이었다', '{t} 왕조 다시 시작하냐', '시즌 내내 제일 꾸준했던 팀', '감코진도 같이 고생했다'],
      fanW: ['울었다 진짜', '{t} 응원한 보람 있다', '우승 굿즈 언제 나오냐 지갑 열려 있다', '오늘 잠 못 잔다 ㅋㅋㅋ', '중꺾마가 이거지'],
      fanL: ['준우승도 잘했다 고생했어', '결승 한타 하나가 너무 아쉽다', '다음엔 우리 차례다'],
    },
    join: ['{p} {t} 오피셜 떴다!!', '{p} {t} 유니폼 상상하니까 어색하네 ㅋㅋ', '{t} 이번 스토브리그 승자다', '{p} 폼만 돌아오면 무섭지', '{t} {role} 걱정 끝났다', '{t} 팬인데 기대 미쳤다', '{p} 데려온 건 진짜 잘했다', '이 영입 맞냐… 일단 지켜본다', '{p} {t}랑 합 잘 맞을 것 같음'],
    stay: ['{p} 잔류 ㄹㅇ 다행이다', '{t} 프런트 일 좀 하네', '역시 {p}는 {t}에 있어야지', '{p} 남아줘서 고맙다', '{t} 팬들 한숨 돌렸다'],
    thanks: {
      neutral: ['{p} 고생 많았다', '{t}에서 보여준 거 안 잊는다', '{p} 다음 팀 어디 가려나', '{p} 실력이면 새 팀 금방 찾는다', 'Thank you 글 보니까 찡하네'],
      fanW: ['{p} 그동안 고마웠다 진짜…', '{t} 유니폼 입은 {p} 못 보는 거 실화냐', '{p} 덕분에 행복했다', '보내주기 싫다 ㅠㅠ', '{p} 나중에 꼭 돌아와라', '{t} 프런트 대체자 제대로 구해라'],
    },
    thanksStar: ['프런트 뭐 하냐 {p}를 보내?', '{p} 못 잡은 건 프런트 책임이다', '{t}의 상징을 이렇게 보내냐', '{p} 없는 {t}는 상상이 안 된다', '단장 나와라 진짜'],
    thanksWeak: ['솔직히 {t} 성적 보면 떠나는 게 맞다', '{p} 더 좋은 팀 가서 우승해라', '{p} 커리어 생각하면 이해한다', '나도 {p} 따라 응원 팀 옮긴다 ㅋㅋ'],
    THANKS_REPLY: ['ㅠㅠ', '진짜 고마웠다', '좋은 데 가라', '눈물 난다', '어디서든 응원한다'],
    leave: ['{p} 잘 가라… 고마웠다', '{t} 팬인데 보내주자', '{p} 새 팀에서 잘하길', '{t} 이제 {role}는 어쩌냐', '{p} 응원은 계속한다'],
    fa: ['{p} 어디 가냐 진짜', '제발 우리 팀 와라 {p}', '{p} 데려가는 팀이 다음 시즌 다크호스', '{p} 은퇴만 하지 마라', '{role} 급한 팀들 지금 전화 돌리는 중일 듯'],
    rumor: ['찌라시 아니냐', '{p} 진짜 가면 슬플 듯', '출처 어디냐', '이런 소문 나오면 보통 진짜더라', '{t} 오피셜 언제 뜸', '오피셜 뜰 때까지 안 믿는다'],
    trade: ['{p} 트레이드라니 충격', '양쪽 다 이득인 트레이드 같은데', '{t} 이번 트레이드 이해 안 됨', '트레이드 승자는 누구냐', '{p} 새 팀에서 잘하길'],
    trashWin: ['말한 대로 했네 ㅋㅋㅋ', '도발하고 이기는 게 낭만이지', '{w} 티저 맛집', '상대 팀 팬들 조용하다 ㅋㅋ', '이래서 이스포츠 보는 거지'],
    trashLose: ['도발하고 졌네 ㅋㅋㅋㅋ', '티저 찍은 사람 반성해라', '이래서 입 털면 안 된다', '{l} 오늘 커뮤 못 들어가겠다', '다음엔 조용히 이기자'],
    rest: ['{p} 휴식이라니 아쉽다', '쉬고 와서 더 잘하면 된다', '{p} 이대로 은퇴는 아니겠지?', '{p} 정도면 기다려도 됨'],
    release: ['{p} 방출이라니…', '{t} 결단 내렸네', '{p} 새 팀 금방 찾을 듯', '{p} 그동안 고마웠다'],
    fire: ['감독 교체 타이밍 늦었다', '{t} 프런트 조급하다', '새 감독은 누구냐', '감독만의 문제는 아니었는데', '이번엔 제대로 된 사람 데려와라'],
    patch: ['패치 노트 읽고 왔다', '이번 패치 메타 어떻게 될지 궁금', '적응 빠른 팀이 이긴다', '밸런스 팀 일 좀 해라', '숨은 카드 나올 때가 됐는데', '{nerf} 너프 드디어 ㅋㅋ', '{nerf} 장인들 곡소리 들린다', '{nerf} 이제 대회에서 덜 보이겠네', '{buff} 버프면 대회에서 나오겠다', '{buff} 장인 행복회로 돌린다'],
    soloq: ['{p} 솔랭 1위 ㄷㄷ', '솔랭이랑 대회는 다르다 ㅋㅋ', '{p} 손 풀렸네', '대회 앞두고 폼 올라온 듯', '방송 켜면 보러 간다'],
    soloqAm: ['저 정도면 프로팀 데려가야지', '이 사람 누구냐 프로 지망생?', '아마추어가 1위면 프로들 뭐 하냐 ㅋㅋ'],
    analysis: ['{p} {c} 장인 인정', '{c} 밴 안 하면 진다', '{c} 꺼내면 그 판은 끝', '상대 팀들 밴카드 하나 날아가겠다', '{p} {c}는 믿고 본다'],
    streakW: ['{t} 지금 폼이면 아무도 못 막는다', '{t} 연승 어디까지 가냐', '{t} 요즘 지는 법을 까먹었네', '상대 팀들 {t} 분석 빡세게 해야 할 듯', '{t} 팬들 요즘 행복하겠다'],
    streakL: ['{t} 무슨 일 있냐', '{t} 감독 교체 얘기 나오겠다', '연패 끊을 방법이 안 보인다', '라인전부터 다 밀리네', '그래도 응원한다 {t}', '로스터 변화 없이는 힘들 듯'],
    preview: ['이 경기 무조건 본다', '{t} 이긴다에 한 표', '{o} 업셋 각 나온다', '밴픽 싸움에서 갈린다', '예측: 2:1 접전', '{t} 팬인데 솔직히 불안하다'],
    final: ['결승 직관 간다', '{t} 우승 가자', '{o} 우승 가자', '역대급 결승 나올 듯', '이번 결승 3:2 본다', '누가 이기든 명경기 예약'],
    opening: ['드디어 개막이다', '이번 시즌 우승은 {t}', '다크호스 누가 될지 궁금하다', '로스터만 보면 {t} 압도적', '올해는 판도가 다를 것 같다', '우리 팀 플옵만 가자'],
    power: ['순위 납득', '{t} 1위는 인정', '이 순위는 너무 후하다', '{o} 저평가됐다', '파워랭킹은 경기로 보여줘라'],
    weekly: ['이번 주 경기 다 재밌었다', '{t} 기세 무섭다', '순위 싸움 치열하네', '다음 주가 진짜 빅매치', '하위권 반등 좀 보고 싶다'],
    standing: ['최종 순위 납득', '{t} 1위 축하한다', '이제 플레이오프가 진짜다', '막판에 순위 많이 바뀌었네'],
    regional: ['역시 국제전이 제맛', '{t} 믿고 있었다', '이번엔 지역 판도가 바뀌었다', '다른 지역도 많이 올라왔네', '국제전 우승은 아무나 못 한다'],
    transfer: ['{p} 이적료 실화냐', '이적료 보니까 시장 미쳤다', '{p} 새 팀에서 바로 주전이겠지', '{p} 몸값 할 수 있을까', '{t} 이번엔 돈 좀 쓰네', '보낸 팀 팬들 속 쓰리겠다', '이 정도 금액이면 사는 쪽이 진심이다', '{p} 새 유니폼 어색할 듯 ㅋㅋ', '이적료 받고 판 팀도 남는 장사네'],
    allow: ['{p} 드디어 풀리네', '{p} 데려갈 팀 줄 서겠다', '이적 허용이면 이미 행선지 정해진 거 아님?', '{p} 출전 기회만 있으면 잘할 선수', '{t} 리빌딩 들어가나', '{p} 어디로 갈지 궁금하다', '{t} 프런트 결단 빠르네'],
    request: ['{p} 벤치에만 있으니 그럴 만하다', '선수 입장도 이해 간다', '{p} 경기 뛰는 거 보고 싶다', '{t} 주전 경쟁 치열하긴 하지', '{p} 데려갈 팀 분명 있다', '{t} 분위기 괜찮은 거 맞냐'],
    coach: ['{t} 감독 바뀌었네', '새 감독 밴픽 스타일 궁금하다', '{t} 이번엔 진짜 리빌딩이네', '첫 시즌 성적 보고 판단하자', '코치진 바뀌면 운영도 달라지겠지', '{p} 지도자로는 어떨지 궁금', '{t} 프런트 이번 선택은 괜찮아 보인다'],
    coachOut: ['코치진 개편 들어가네', '성적 책임은 누군가 져야지', '{t} 분위기 쇄신하나', '새 코치는 누구냐', '코치만의 문제는 아니었는데'],
    retire: ['{p} 그동안 고생 많았다', '{p} 은퇴라니 한 시대가 끝났다', '{p} 플레이 아직도 기억난다', '은퇴 후에도 행복하길', '세월 참 빠르다', '{p} 은퇴 경기라도 해 줬으면', '{p} 지도자로 다시 보자'],
    military: ['{p} 건강하게 다녀와라', '전역하면 다시 보자 {p}', '{p} 공백 크겠다', '{t} {role} 공백 어떻게 메우냐', '군 문제는 어쩔 수 없지', '{p} 기다릴게'],
    militaryLast: ['{p} 마지막 시즌 불태우자', '입대 전에 우승 하나 하자', '{p} 남은 시간이 아깝다', '{t} 올해가 진짜 승부다', '{p} 이번 시즌 경기는 다 챙겨 본다'],
    militaryBack: ['{p} 돌아온다 ㄷㄷ', '{p} 폼 회복이 관건', '이제 군 걱정 없이 달리자', '{p} 복귀 경기 무조건 본다', '감 찾는 데 얼마나 걸릴까'],
    rookie: ['신인 중에 대어 있냐', '솔랭에서 이름 본 애들 있나', '이번 신인 풀 괜찮다던데', '스카우트들 바빠지겠네', '여기서 다음 슈퍼스타 나온다', '신인은 써 봐야 안다', '아카데미 출신 잘 됐으면'],
    draw: ['대진 운 좋다', '죽음의 조 나왔네', '1라운드부터 빅매치 ㄷㄷ', '대진 보니까 벌써 설렌다', '이 대진이면 결승은 뻔하다', '{t} 대진 꿀이다', '상대 지목하는 거 자신감 보소', '{o} 상대면 해볼 만하다'],
    notice: ['달력에 표시했다', '벌써 그 시즌이네', '시간 진짜 빠르다', '이번엔 우리 팀 잘하자', '대진 빨리 나와라', '직관 표 예매 준비한다'],
    market: ['스토브리그 시작이다 꿀잼 시즌', '우리 팀 프런트 일해라', '대형 FA 어디 갈지 궁금', '오피셜 새로고침 시작', '이번 스토브 판 크게 흔들릴 듯', '찌라시 시즌 개막 ㅋㅋ'],
    asian: ['국대 가즈아', '금메달 가자', '병역 혜택 걸렸다 진짜 중요', '대표팀 로스터 납득', '{p} 국대 뽑힐 만하지', '국가대표 경기는 무조건 본다', '태극마크 무게가 다르다'],
    controversy: ['{t} 이건 좀 아니지', '선수 앞길 막는 거 아니냐', '팀 입장도 이해는 간다', '팬들 화날 만하다', '{p} 본인 의사는 뭐였냐', '이 정도면 해명해야 한다'],
    metaNew: ['{c} 이거 진짜 되네 ㅋㅋ', '{c} 처음 본 사람 손', '상대 표정 보고 싶다 ㅋㅋ', '이런 픽 연구하는 팀이 진짜 잘하는 팀', '솔랭에서 따라 하다 질 각', '다음 경기부터 다들 따라 하겠네', '한 번 보여 줬으니 이제 밴 먹겠다'],
    metaHot: ['{c} 밴 안 하면 진다', '요즘 {c} 안 나오는 경기가 없네', '{c} 너프 언제 함', '밸런스 팀 {c} 안 보이냐', '결국 사지절단 엔딩 각', '{c} 장인들 지금이 전성기다', '솔랭도 {c}밭이다'],
    metaEnd: ['{c} 고생했다 ㅋㅋ', '사지절단 엔딩 역시', '그 시절 {c} 그립다', '너프 한 방에 사라지는 거 보소', '다음 숨은 카드는 뭐냐', '{c} 장인들 묵념'],
    // 명성 변화 (js/fame2.js): fanW = 그 팀(선수) 팬, fanL = 다른 팀 팬
    fameUp: {
      neutral: ['{t} 요즘 폼 보면 납득', '{t} 진짜 많이 컸다', '몇 년 전 {t} 생각하면 격세지감', '이제 {t} 상대로 쉽게 이긴다는 말 못 하지', '{t} 프런트 일 잘하네', '이 정도면 {t} 인정해야지', '{t} 스토브리그 때 큰손 되겠네'],
      fanW: ['드디어 우리도 대접받는다 ㅠㅠ', '{t} 팬 몇 년 차인데 이런 날이 오네', '굿즈 매진 각이다', '이 기세 그대로 가자 {t}', '이제 좀 거만해져도 되냐 ㅋㅋ', '버텨 온 보람이 있다'],
      fanL: ['반짝 아니냐 내년에 보자', '명성은 성적으로 증명해라 ㅋㅋ', '기사가 너무 띄워 주는 듯', '한 시즌 잘한 걸로 호들갑은'],
    },
    fameDown: {
      neutral: ['{t} 요즘 많이 내려왔다', '이름값으로 버티는 것도 한계가 있지', '{t} 리빌딩 각 나온다', '{t} 다시 올라올 수 있을까', '팀 컬러가 없어졌다', '프런트가 답을 내야 할 때', '{t} 이러면 FA들이 안 온다'],
      fanW: ['아… 우리 팀 기사 보기 싫다', '그래도 {t} 응원한다 끝까지', '프런트 책임이다 진짜', '내년엔 반드시 돌아온다', '이 팀 팬 하는 거 수행이다 수행', '감코진 교체 필요하다 봄'],
      fanL: ['명가 타령 이제 끝 ㅋㅋㅋ', '영원한 강팀은 없다', '이날만 기다렸다 ㅋㅋ', '{t} 팬들 오늘 조용하네'],
    },
    fameStarUp: {
      neutral: ['{p} 요즘 폼이면 당연하지', '{p} 국제전에서 보여 준 게 있지', '{p} 이제 진짜 간판이다', '{p} 몸값 오르는 소리 들린다', '{p} 경기는 믿고 본다'],
      fanW: ['우리 {p} 잘 컸다 ㅠㅠ', '{p} 재계약 빨리 해라 프런트', '{p} 유니폼 사러 간다', '{p} 영구결번 가자'],
      fanL: ['솔직히 좀 고평가 아님?', '한 시즌 반짝일 수도'],
    },
    fameStarDown: {
      neutral: ['{p} 요즘 확실히 폼이 떨어졌다', '{p}도 세월은 못 이기나', '{p} 반등할 수 있다고 본다', '{p} 환경 바뀌면 살아날 듯', '스타도 경기에 나와야 스타지'],
      fanW: ['{p} 아직 끝 아니다', '{p} 믿는다 다시 올라온다', '팀이 {p}를 못 살리는 거다'],
      fanL: ['{p} 거품 빠지는 중 ㅋㅋ', '이름값으로 버티던 시절 끝'],
    },
    invUp: ['{t} 모기업 드디어 지갑 연다', '이번 스토브 {t} 큰손 예약', '{t} 성적 내니까 돈이 따라오네', '{t} 대형 FA 하나 지르자', '모기업 회장님 사랑합니다 ㅋㅋ', '투자 늘었으면 이제 우승해야지'],
    invDown: ['{t} 모기업 손 떼는 거 아니냐', '성적 안 나오니까 지원도 끊기네', '{t} 이번 스토브 조용하겠다', '이러다 주전 팔고 리빌딩 각', '모기업이 무슨 죄냐 성적이 문제지', '{t} 팬들 굿즈라도 사 줘야 한다'],
    sponCut: ['스폰서도 성적 보고 움직이네', '{t} 요즘 분위기면 그럴 만하다', '돈줄 끊기면 답 없는데', '{t} 프런트 비상이겠다', '스폰서 빠지는 건 진짜 신호다', '성적 올리면 다시 들어온다'],
    sponUp: ['{t} 스폰서들이 줄을 서네', '잘하니까 돈이 붙는다', '{t} 유니폼 로고 늘어나겠다 ㅋㅋ', '이게 성적의 힘이다', '{t} 이제 돈 걱정은 없겠네'],
    sponRival: ['메인 스폰서 바뀌는 거 실화냐', '{t} 유니폼 바뀌면 어색할 듯', '돈 더 주면 가야지 ㅋㅋ', '{t} 몸값 오른 게 체감된다', '정든 로고였는데 아쉽다'],
    crisis: ['{t} 선수들 월급은 제때 나오냐', '{t} 이러다 시드 파는 거 아님?', '스폰서 빠지면 답 없다', '{t} 모기업 뭐 하냐', '팬들이 굿즈라도 사 줘야 하나', '{t} 스토브리그 조용하겠네', '선수들 이탈 걱정된다', '돈 없으면 결국 성적도 떨어진다'],
    generic: ['정리 깔끔하네', '오 몰랐던 내용이다'],
    hire: [],
  },
  // 대댓글: 원글 시점에 맞춰 (중립 글에는 맞장구, 팬 글에는 상대 팬의 반박 · 드립)
  REPLY: ['ㄹㅇㅋㅋ', '인정', '이게 맞다', '반박 불가', 'ㅇㅈ', '나도 그렇게 봄'],
  REPLY_VS: ['응 아니야', '결과 보고 말해라 ㅋㅋ', '그건 좀 아니지', '행복회로 그만 돌려라', '그래서 몇 등?', 'ㅋㅋ 이건 좀'],
  REPLY_FUN: ['ㅋㅋㅋㅋㅋㅋㅋ', '개웃기네 ㅋㅋ', '이 댓글 박제', '드립 미쳤네', '아 ㅋㅋ 이건 인정'],
  AGO: ['방금', '3분 전', '12분 전', '27분 전', '1시간 전', '2시간 전', '5시간 전'],

  // 이적 기사 종류: 들어옴 · 남음 · 떠남
  signKind(x) { const t = x.title; return /재계약|잔류|옵션 행사/.test(t) ? 'stay' : /떠나|결별/.test(t) ? 'leave' : 'join'; },
  // 우리 경기 결과 기사면 저장된 경기 기록에서 POG · 순위 차이를 찾는다
  resultInfo(x, w, l) {
    const S = App.state.season || {}; if (!w || !l) return {};
    // 기사 날짜(당일 · 전날)에 열린 그 두 팀의 경기를 일정에서 찾아 그 경기의 기록을 쓴다
    //   예전에는 같은 두 팀의 아무 기록이나 집어 와서, 지난 맞대결에 뛴 선수(로스터에 없는 선수)가 POG로 칭찬받았다 (베타 제보: 카림이 뛰었는데 오너 칭찬)
    const days = [x.date, Store.addDays(x.date, -1)], ms = (Schedule.all || []).filter(m => [m.t1, m.t2].includes(w.id) && [m.t1, m.t2].includes(l.id) && days.includes(m.t.slice(0, 10)) && S[m.id] && (S[m.id].games || []).length);
    const hit = ms.length ? S[ms[ms.length - 1].id] : null;
    let pog = null, pogc = null, kda = null, min = null, gap = null, comeback = false;
    if (hit) {
      // 시리즈 POG는 이긴 팀 선수 중에서 (기사와 같은 규칙 — js/newsgen2.js Recap.pogOf)
      const pid = typeof Recap !== 'undefined' ? Recap.pogOf(hit, w.id) : null, top = pid ? [pid] : null; const p = top && Player.find(top[0]); if (p) pog = p.p.name;
      // POG의 챔피언 · KDA (가장 많이 쓴 챔피언, 시리즈 합계)
      const ps = top ? hit.games.flatMap(g => (g.s || g.stats || []).filter(r => r[0] === top[0])) : [];
      if (ps.length) { const cc = {}; ps.forEach(r => { cc[r[1]] = (cc[r[1]] || 0) + 1; }); const ch = Champions.byId[Object.entries(cc).sort((a, b) => b[1] - a[1])[0][0]]; pogc = ch ? ch.name : null; const K = ps.reduce((a, r) => [a[0] + r[2], a[1] + r[3], a[2] + r[4]], [0, 0, 0]); kda = `${K[0]}/${K[1]}/${K[2]}`; }
      // 가장 짧은 승리 세트 (25분 안쪽일 때만 말한다)
      const wins = hit.games.filter(g => g.win === w.id && g.t); const m = wins.length ? Math.min(...wins.map(g => g.t)) / 60 : 99; if (m < 25) min = Math.round(m);
      // '○○ 차이': 이긴 팀과 진 팀의 포지션별 (킬+어시−데스) 차이가 가장 큰 라인
      const diff = [0, 0, 0, 0, 0]; hit.games.forEach(g => { const st = g.s || g.stats || [], wb = (g.teams || {}).B === w.id; if (st.length !== 10) return; for (let r = 0; r < 5; r++) { const a = st[wb ? r : r + 5], b = st[wb ? r + 5 : r], v = q => q[2] + q[4] * .6 - q[3]; diff[r] += v(a) - v(b); } });
      const gi = diff.indexOf(Math.max(...diff)); if (diff[gi] >= 6) gap = ['탑', '정글', '미드', '바텀', '서폿'][gi];
      comeback = hit.games.length >= 3 && hit.games[0].win && hit.games[0].win !== w.id;
    }
    const strk = id => { try { const L = Results.forTeam(id); let n = 0, sgn = 0; for (let i = L.length - 1; i >= 0; i--) { const v = Results.won(L[i], id) ? 1 : -1; if (!sgn) sgn = v; if (v !== sgn) break; n++; } return sgn * n; } catch (e) { return 0; } };
    const sw = strk(w.id), sl = strk(l.id);
    let upset = false;
    try { const cur = Results.current(w.league), rows = Results.officialTable(w.league, cur.ids), iw = rows.findIndex(r => r.t.id === w.id), il = rows.findIndex(r => r.t.id === l.id); upset = iw >= 0 && il >= 0 && iw - il >= 4; } catch (e) {}
    return { pog, pogc, kda, min, gap, comeback, upset, ws: sw >= 3 ? sw : null, ls: sl <= -3 ? -sl : null };
  },
  comments(x) {
    const seed = x.title + x.date; let k = this.kind(x); const F = this.find(x);
    if (k === 'sign') k = this.signKind(x);
    let w = F.teams[0], l = F.teams[1];
    const sc = x.title.match(/(\d+):(\d+)/); if (sc && F.teams.length >= 2 && +sc[1] < +sc[2]) [w, l] = [l, w];
    const t = k === 'leave' ? F.teams[0] || null : F.pt && F.pt.id !== 'free' ? F.pt : F.teams[0] || null, o = F.teams.find(y => y !== t) || null;
    const rv = F.teams.length >= 2 ? Rivalry.of(F.teams[0].id, F.teams[1].id) : null;
    const txt = x.title + ' ' + (x.body || '');
    const nerf = (Champions.list || []).find(c => txt.includes(c.name + ' ▼')), buff = (Champions.list || []).find(c => txt.includes(c.name + ' ▲')), cAny = (Champions.list || []).find(c => txt.includes(c.name));
    const R = k === 'win' ? this.resultInfo(x, w, l) : {}, n1 = sc ? Math.max(+sc[1], +sc[2]) : 0, n2 = sc ? Math.min(+sc[1], +sc[2]) : 0;
    const V = { w: w && w.short, l: l && l.short, t: t && t.short, o: o && o.short, p: F.p ? F.p.name : (x.title.match(/'([^']+)'/) || [])[1], role: F.p ? G.ROLE_KO[F.p.role] : null, rv: rv ? rv.name : null, c: cAny ? cAny.name : null, nerf: nerf && nerf.name, buff: buff && buff.name, pog: R.pog, sc: sc ? `${n1}:${n2}` : null, pogc: R.pogc, kda: R.kda, min: R.min, gap: R.gap, ws: R.ws, ls: R.ls };
    // 빈칸 바로 뒤 조사는 채운 값에 맞춘다 ({t}가 → T1이 · GEN이 / {rv}는 → 통신사 대전은)
    const J = { 은: ['은', '는'], 는: ['은', '는'], 이: ['이', '가'], 가: ['이', '가'], 을: ['을', '를'], 를: ['을', '를'], 과: ['과', '와'], 와: ['과', '와'], 이랑: ['이랑', '랑'], 랑: ['이랑', '랑'], 으로: ['으로', '로'], 로: ['으로', '로'] };
    const ok = s => [...s.matchAll(/\{(\w+)\}/g)].every(m => V[m[1]]);
    const fill = s => s.replace(/\{(\w+)\}(이랑|으로|은|는|이|가|을|를|과|와|랑|로)?(?=[\s.,!?…ㅋ]|$)/g, (m, key, j) => { const v = V[key]; return j ? Sim.josa(v, ...J[j]) : v; }).replace(/\{(\w+)\}/g, (m, key) => V[key]);
    // 문장 고르기: 종류별 풀 + 시점(중립 · 이긴 팀 팬 · 진 팀 팬) + 경기 사실(완승 · 풀세트 · POG · 이변) + 라이벌전이면 라이벌 팬 반응
    const P = this.POOLS[k] || this.POOLS.generic, lines = [];
    // 겹치지 않게: 풀을 기사마다 정해진 순서로 섞어 앞에서부터 n개
    const theme = {}, once = x => { const m = x.match(/\{(gap|min|kda|pogc|sc|ws|ls)\}/); if (!m) return true; if (theme[m[1]]) return false; theme[m[1]] = 1; return true; };   // 같은 사실(○○ 차이 · 경기 시간 …)은 한 번만
    const fin = k === 'win' && /우승/.test(x.title), finBad = /끝까지 간다|다음|폼이면 누가|연승|하위권/;   // 결승 기사: 시즌이 끝났는데 '다음 경기' 류 댓글은 빼고 우승 반응을 넣는다
    const add = (arr, who, n) => { const cand = (arr || []).filter(ok).filter(t => !fin || !finBad.test(t)).map((x, i) => [this.r(seed, who + 'o' + i), x]).sort((a, b) => a[0] - b[0]).map(e => e[1]); let c = 0; for (const text of cand) { if (c >= n) break; if (!once(text)) continue; lines.push({ text, who }); c++; } };
    const heat = (rv ? 3 : 0) + (k === 'title' ? 3 : 0) + (/^fame/.test(k) && w && Fame.team(w) >= 80 ? 2 : 0) + (F.p && (F.p.ovr || 0) >= 88 ? 2 : 0) + (Rivalry.mine().some(id => F.teams.some(y => y.id === id)) ? 1 : 0);
    const n = 6 + Math.min(6, heat) + Math.floor(this.r(seed, 'n') * 3);
    if (Array.isArray(P)) add(P, 'n', n);
    else { add(P.neutral, 'n', Math.ceil(n * .4)); add(P.fanW, 'w', Math.ceil(n * .25)); if (k !== 'title' || l) add(P.fanL, 'l', Math.ceil(n * .2)); }   // 우승 기사에 준우승 팀이 안 나오면 '준우승' 팬 글은 뺀다
    if (fin) add(P.final, 'n', 3);
    if (k === 'win') { if (sc && n2 === 0) add(P.sweep, 'sw', 1); if (sc && n2 > 0 && n1 - n2 === 1) add(P.close, 'cl', 2); if (R.pog) add(P.pog, 'pg', 2); if (R.upset) add(P.upset, 'up', 2); if (R.comeback) add(P.comeback, 'cb', 1); if (R.ws) add(P.streakW, 'w', 1); if (R.ls) add(P.streakL, 'l', 1); }
    if (k === 'soloq' && !F.p) add(this.POOLS.soloqAm, 'am', 2);
    if (k === 'thanks' && F.p && w) {   // 작별: 핵심 선수였나 · 팀이 부진했나
      const j = Fame.join && Fame.join[F.p.id], yrs = j ? Fmt.daysBetween(j, Clock.today()) / 365 : 0;
      const ov = F.p.ovr || 0, weak = this.weakLast(w), star = ov >= 88 || (yrs >= 3 && ov >= 80);
      // 부진한 팀을 떠나면 이해 · 응원 (팀의 얼굴급 슈퍼스타만 그래도 화낸다), 아니면 핵심 선수를 놓친 프런트에 화낸다
      if (weak && ov < 92) add(this.POOLS.thanksWeak, 'n', 4);
      else if (star) add(this.POOLS.thanksStar, 'w', 3 + (ov >= 92 ? 1 : 0));
    }
    if (rv && k === 'win') { add(this.POOLS.rivalWin, 'rw', 3); add(this.POOLS.rivalLose, 'rl', 2); }
    const used = new Set(), out = [];
    lines.forEach((L, i) => {
      const text = fill(L.text); if (used.has(text)) return; used.add(text);
      const fanT = L.who === 'w' || L.who === 'rw' ? w : L.who === 'l' || L.who === 'rl' ? l : null;
      const site = fanT && this.r(seed, 'fs' + i) < .55 ? [`${fanT.short} 팬 갤러리`, 'fan'] : this.pick(seed, 's' + i, this.SITES);
      const up = Math.floor(this.r(seed, 'u' + i) ** 2 * (300 + heat * 180)), reps = [];
      const nr = up > 200 ? Math.floor(this.r(seed, 'r' + i) * 3) : this.r(seed, 'r' + i) < .2 ? 1 : 0;
      const fan = ['w', 'l', 'rw', 'rl'].includes(L.who), pool = j => k === 'thanks' ? this.POOLS.THANKS_REPLY : fan && this.r(seed, 'rv' + i + j) < .6 ? this.REPLY_VS : /ㅋㅋ|드립|짤/.test(text) && this.r(seed, 'rf' + i + j) < .5 ? this.REPLY_FUN : this.REPLY;
      for (let j = 0; j < nr; j++) reps.push({ nick: this.nick(seed, 'rn' + i + j), text: this.pick(seed, 'rp' + i + j, pool(j)), up: Math.floor(this.r(seed, 'ru' + i + j) * up * .4) });
      out.push({ site: site[0], cls: site[1], nick: this.nick(seed, 'nk' + i), text, up, ago: this.pick(seed, 'ag' + i, this.AGO), replies: reps });
    });
    return out.sort((a, b) => b.up - a.up);
  },
  // 감독 부임 반응: 평판 · 구단 레전드 여부
  hire() {
    const m = App.state.manager, t = Roster.team(); if (!m || !t) return null;
    const legend = m.background && m.background.formerTeam === t.id, rep = m.reputation || 50, nm = m.displayName || m.name;
    const lines = legend ? [`${Sim.josa(nm, '이', '가')} 다시 온다니 ㄷㄷ 기대되면 개추`, `레전드의 귀환이다`, `${t.short}의 피가 흐르는 감독`, `선수 때처럼만 해 줘라 ${nm}`, `이건 낭만이다`, `${t.short} 프런트 이번엔 잘했다`]
      : rep >= 75 ? [`${nm} 감독이면 무조건 우승 후보`, `${t.short} 이번엔 진심이네`, `명장 모셔 왔다 ㅋㅋ`, `선수 영입도 따라오겠네`, `이 감독 밴픽 스타일 좋아함`]
      : rep >= 45 ? [`${nm}? 누구지 찾아보는 중`, `일단 지켜보자`, `${t.short} 프런트 믿어 본다`, `첫 시즌 성적 보고 판단함`, `코치 시절 평판은 좋았다던데`, `밴픽만 잘하면 된다`]
      : [`${Sim.josa(nm, '이', '가')} 누군데;;`, `${t.short} 프런트 정신 차려라`, `이거 맞냐…`, `신인 감독 키운다고 생각하자`, `기대는 안 하는데 잘하면 사과함`, `시즌 끝나고 다시 얘기하자`];
    const seed = 'hire' + nm + t.id;
    return lines.map((text, i) => { const s = this.pick(seed, 's' + i, this.SITES); return { site: i < 2 ? `${t.short} 팬 갤러리` : s[0], cls: i < 2 ? 'fan' : s[1], nick: this.nick(seed, 'n' + i), text, up: Math.floor(this.r(seed, 'u' + i) ** 2 * 900), ago: this.pick(seed, 'ag' + i, this.AGO), replies: [] }; }).sort((a, b) => b.up - a.up);
  },
  count(list) { return (list || []).reduce((s, c) => s + 1 + (c.replies || []).length, 0); },
  html(list) {
    return `<div class="cm-list">${list.map(c => `<div class="cm-row"><div class="cm-top"><span class="cm-site ${c.cls}">${UI.esc(c.site)}</span><b>${UI.esc(c.nick)}</b><small>${c.ago || ''}</small><em>▲ ${c.up}</em></div><p>${Links.text(c.text)}</p>
      ${(c.replies || []).map(r => `<div class="cm-reply"><span>ㄴ</span><b>${UI.esc(r.nick)}</b><p>${Links.text(r.text)}</p><em>▲ ${r.up}</em></div>`).join('')}</div>`).join('')}</div>`;
  },
};
