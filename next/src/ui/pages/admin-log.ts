// 관리 기록 · 통계 (옛 js/adminlog.js)
import type { Dict } from '../../engine/types';
import { showAdmin } from '../react';
import { $ } from './env';

export function install() {
// 관리자 메뉴: 상단바 설정 옆 (쿠폰 bibotong). 통계 · 그래프 · 코인/쿠폰 · 로그 · 관리
//   숫자는 전부 Supabase에서 불러온다 (supabase/migrations/20261211000000_admin_log.sql):
//   admin_dashboard(일수) · admin_logs() · admin_bans() · admin_ban(ip, 사유) · admin_unban(ip) — 관리자 계정(admins 표)만 된다
//   아직 기록이 없으면 0 · 빈 칸으로 나온다 (예시 값 없음)
const AdminLog: Dict = {
  days: 1,   // 91 = 전체
  data: null, err: '', logs: null, bans: null,
  label(d: number) { return d >= 91 ? '전체 기간' : d === 1 ? '오늘 (1일)' : `최근 ${d}일`; },
  hms(s: number) { s = Math.round(+s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h.toLocaleString()}시간 ${m}분` : `${m}분`; },
  N(v: number) { return Math.round(+v || 0).toLocaleString(); },
  ts(t: string) { const d = new Date(t), z = (v: number) => String(v).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; },
  // 서버 부르기 (관리자 아니면 오류 메시지)
  async call(fn: string, args: any) {
    if (typeof $.Cloud === 'undefined' || !$.Cloud.on()) throw new Error('서버(Supabase)가 꺼져 있어요');
    if (!$.Cloud.member()) throw new Error('관리자 디스코드 계정으로 로그인해야 볼 수 있어요');
    try { return await $.Cloud.call(fn, args); } catch (e: any) {
      const m = String(e && e.message || e);
      throw new Error(/관리자만/.test(m) ? '관리자 계정이 아니에요 (admins 표에 등록된 계정만 볼 수 있어요)' : /does not exist|Could not find/i.test(m) ? '서버에 관리자 SQL이 아직 없어요 (admin_log.sql 실행 필요)' : m);
    }
  },
  async load(what: string) {
    try {
      if (what === 'dash') this.data = await this.call('admin_dashboard', { p_days: this.days >= 91 ? 0 : this.days });
      if (what === 'logs') this.logs = await this.call('admin_logs');
      if (what === 'bans') this.bans = await this.call('admin_bans');
      this.err = '';
    } catch (e: any) { this.err = e.message; }
  },
  M(mode: string) { const m = ((this.data || {}).modes || {})[mode] || {}; return { md: +m.memberDev || 0, gd: +m.guestDev || 0, ms: +m.memberSec || 0, gs: +m.guestSec || 0 }; },
  T() { const m = (this.data || {}).total || {}; return { md: +m.memberDev || 0, gd: +m.guestDev || 0, ms: +m.memberSec || 0, gs: +m.guestSec || 0 }; },
  // 시간대별 0~23시: 로그인 · 비로그인 기기 수와 초
  hourData() { const H = (this.data || {}).hours || []; return Array.from({ length: 24 }, (_: any, h) => { const x = H.find((y: any) => +y.hour === h) || {}; return { h, m: +x.memberDev || 0, g: +x.guestDev || 0, ms: +x.memberSec || 0, gs: +x.guestSec || 0 }; }); },
  // 메뉴 · 탭 목록: 커리어는 상단바 메뉴(NAV), 판타지는 판타지 모드 메뉴(js/fantasy.js navEdit) — 새 탭은 자동 반영
  navOf(list: any) { return list.filter((m: any) => m.id !== 'admin' && m.id !== 'test').map((m: any) => ({ id: m.id, label: m.label, tabs: m.tabs.filter((t: any) => !t[2]).map((t: any) => ({ id: t[0], label: t[1] })) })); },
  BASE_NAV: JSON.stringify((typeof $.NAV !== 'undefined' ? $.NAV : []).filter((m: any) => m.id !== 'admin' && m.id !== 'test').map((m: any) => ({ id: m.id, label: m.label, tabs: m.tabs }))),
  get CAREER_NAV() { return this.navOf(JSON.parse(this.BASE_NAV)); },
  get FANTASY_NAV() { try { return this.navOf($.Fantasy.navEdit(JSON.parse(this.BASE_NAV))); } catch (e: any) { return []; } },
  // 화면별 초: 라우트 '메뉴-탭' 또는 '메뉴-탭-…'을 그 탭에 더한다 (모드 구분 없는 화면 합계)
  tabTime(menu: string, tab: string) {
    const R = (this.data || {}).routes || {}, k = menu + '-' + tab; let ms = 0, gs = 0;
    for (const [r, v] of Object.entries(R)) if (r === k || r.startsWith(k + '-')) { ms += +(v as any).member || 0; gs += +(v as any).guest || 0; }
    return { ms, gs };
  },
  // 종류별 표 자료: names는 [종류, 이름]. 목록 밖 종류도 화면에서 뒤에 붙인다
  kinds(mode: string) {
    const d = this.data || {}, G = d.games || {};
    if (mode === 'career') return [{ title: '경기 판 수', data: G.match, names: [['official', '공식 경기 · 직접 관전'], ['auto', '공식 경기 · 결과만 보기'], ['scrim', '스크림'], ['intl', '국제대회']], unit: '판', time: true }];
    return [
      { title: '경기 판 수 (온라인 대련 제외)', data: G.fz_match, names: [['win', '승리'], ['loss', '패배']], unit: '판', time: true },
      { title: '온라인 대련', data: G.online, names: [['win', '승리'], ['loss', '패배'], ['quit', '기권 · 끊김']], unit: '판', time: true },
      { title: '팩 개봉 횟수', data: d.packs, names: (typeof $.Packs !== 'undefined' && $.Packs.LIST || []).map((p: any) => [p.id, p.name]), unit: '회', time: false },
      { title: '강화 횟수', data: d.enhance, names: [['ok', '강화 성공'], ['fail', '강화 실패'], ['prot', '보호권 사용']], unit: '회', time: false },
    ];
  },
  // 접속 기록 선 그래프의 점 [이름표 l, 기기 수 v]: 1일이면 시간마다, 그 밖엔 하루마다 (전체 = 최근 90일)
  visits() {
    if (this.days === 1) return this.hourData().map((x: any) => ({ l: x.h + '시', v: x.m + x.g }));
    const nd = Math.min(90, this.days), daily = (this.data || {}).daily || [];
    return Array.from({ length: nd }, (_: any, i) => { const t = nd - 1 - i, dt = new Date(Date.now() + 9 * 36e5 - t * 864e5), key = dt.toISOString().slice(0, 10), r = daily.find((x: any) => String(x.day).slice(0, 10) === key); return { l: `${dt.getUTCMonth() + 1}/${dt.getUTCDate()}`, v: r ? +r.dev || 0 : 0 }; });
  },
  // 의심스러운 기록: 불러온 로그(최근 100줄)에서 사람(이름 + IP)별로 바로 검사한다 — 판단은 관리자가 (밴은 관리 탭)
  SUS: { fastN: 4, fastSec: 60, coinWin: 600, coinMax: 60000, bigOne: 30000, ipNames: 3, upRow: 5 },
  suspects(L: any) {
    const C = this.SUS, by = new Map(), ips = new Map(), out: any[] = [], num = (t: string) => { const m = /([+-]?[\d,]{3,})\s*$/.exec(t || ''); return m ? +m[1]!.replace(/,/g, '') : 0; };
    [...L].reverse().forEach((r: any) => { const k = (r.who || '?') + '|' + (r.ip || ''); (by.get(k) || by.set(k, []).get(k)).push(r); if (r.ip) (ips.get(r.ip) || ips.set(r.ip, new Set()).get(r.ip)).add(r.who || '?'); });
    const add = (who: string, ip: string, why: string, lv: number) => out.push({ who, ip, why, lv });
    by.forEach((R: any, k: string) => {
      const [who, ip] = k.split('|'), T = (r: any) => new Date(r.at).getTime() / 1000;
      // 1) 판타지 정식 경기(스크림 제외)가 너무 빠르게
      const fm = R.filter((r: any) => r.kind === 'fz_match' && /^판타지 경기/.test(r.content || ''));
      for (let i = 0; i + C.fastN - 1 < fm.length; i++) if (T(fm[i + C.fastN - 1]) - T(fm[i]) <= C.fastSec) { add(who!, ip!, `판타지 정식 경기 ${C.fastN}판 이상을 ${C.fastSec}초 안에`, 2); break; }
      // 2) 짧은 시간에 코인을 너무 많이 · 3) 한 번에 큰 코인 (대회 상금 · 쿠폰 제외)
      const gs = R.filter((r: any) => r.kind === 'gain').map((r: any) => ({ t: T(r), v: num(r.content), c: r.content || '' }));
      let j = 0, sum = 0, peak = 0; for (let i = 0; i < gs.length; i++) { sum += gs[i].v; while (gs[i].t - gs[j].t > C.coinWin) sum -= gs[j++].v; peak = Math.max(peak, sum); }
      if (peak > C.coinMax) add(who!, ip!, `${C.coinWin / 60}분 안에 코인 +${peak.toLocaleString()}`, 2);
      const big = gs.filter((g: any) => g.v > C.bigOne && !/상금|쿠폰/.test(g.c)); if (big.length) add(who!, ip!, `한 번에 큰 코인 +${Math.max(...big.map((g: any) => g.v)).toLocaleString()} (${(big[0].c.split('·')[1] || '').trim()})`, 1);
      // 4) 강화 연속 성공
      let run = 0, best = 0; R.filter((r: any) => r.kind === 'enhance').forEach((r: any) => { run = /성공/.test(r.content || '') ? run + 1 : 0; best = Math.max(best, run); });
      if (best >= C.upRow) add(who!, ip!, `강화 ${best}번 연속 성공`, 1);
      // 5) 같은 쿠폰을 두 번 이상
      const cp: Dict = {}; R.filter((r: any) => r.kind === 'coupon').forEach((r: any) => { cp[r.content] = (cp[r.content] || 0) + 1; }); Object.entries(cp).forEach(([c, n]) => { if (n > 1) add(who!, ip!, `같은 쿠폰 ${n}번 (${c})`, 2); });
    });
    // 6) 한 IP에서 여러 이름
    ips.forEach((W: any, ip: string) => { if (W.size >= C.ipNames) add([...W].slice(0, 4).join(', ') + (W.size > 4 ? ' …' : ''), ip, `한 IP에서 이름 ${W.size}개`, 1); });
    return out.sort((a: any, b: any) => b.lv - a.lv);
  },
  // 코인 · 쿠폰 탭: 지금까지 만든 쿠폰 전부 (js/coupon.js Coupon.LIST 그대로) — 보상 · 기한 · 만료 여부. 사용 횟수는 서버 기록. 10개씩
  couponPage() {
    const L = (typeof $.Coupon !== 'undefined' && $.Coupon.LIST) || {}, today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
    const reward = (c: any) => c.admin ? '개발자 권한 켜기' : c.unadmin ? '개발자 권한 끄기' : c.stats ? '관리자 통계 메뉴 열기'
      : [c.coins ? `🪙 ${c.coins.toLocaleString()}` : '', c.puzzle ? `퍼즐 조각 ${c.puzzle}` : '', c.desc && !c.coins && !c.puzzle ? c.desc : ''].filter(Boolean).join(' · ') || '—';
    const D = (v: any) => v ? v.replace(/-/g, '.') : '';
    const SO = this.cpSort ||= 'new', isA = (c: any) => c.admin || c.unadmin || c.stats || c.adminOnly ? 1 : 0, live = (c: any) => c.until && today > c.until ? 2 : c.from && today < c.from ? 1 : 0;
    const all = Object.entries(L).reverse().map((e: any, k) => [...e, k]).sort((x, y) => SO === 'admin' ? isA(y[1]) - isA(x[1]) || x[2] - y[2] : SO === 'live' ? live(x[1]) - live(y[1]) || x[2] - y[2] : x[2] - y[2]), PG = 10, pages = Math.max(1, Math.ceil(all.length / PG)), pg = this.cpPage = Math.min(Math.max(1, this.cpPage || 1), pages);
    const rows = all.slice((pg - 1) * PG, pg * PG).map(([code, c]) => {
      const exp = c.until && today > c.until, wait = c.from && today < c.from;
      const kind = c.admin || c.unadmin || c.stats || c.adminOnly ? ['관리자 전용', 'g'] : c.limit ? [`선착순 ${c.limit.toLocaleString()}명`, 'm'] : ['일반', 'm'];
      const CS = (this.data || {}).coupons || {}, U = code[0] === '#' ? Object.entries(CS).filter(([k]: any) => '#' + $.LMHash($.Coupon.norm(k)) === code).reduce((a: any, [, n]: any) => a + n, 0) : CS[code] || 0;
      return {
        key: code, code: code[0] === '#' ? '(비공개 · 드라이브 문서)' : code, name: c.name || '', kind, reward: reward(c), hidden: c.hidden, infinite: c.infinite,
        period: `${c.from ? D(c.from) : '처음부터'} ~ ${c.until ? D(c.until) : '기한 없음'}`, state: exp ? ['만료', 'out'] : wait ? ['시작 전', 'mv'] : ['사용 중', 'in'],
        used: c.admin || c.unadmin || c.stats ? '—' : `${this.N(U)}회${c.limit ? ` / ${c.limit.toLocaleString()}` : ''}`,
      };
    });
    return { total: Object.keys(L).length, sort: SO, page: pg, pages, rows };
  },
  // 조작 의심 기록 · 숨긴 랭킹 · 랭킹 참여 금지
  SEC_KO: { win_rate: '판타지 승률 이상(전승 · 50경기 49승 이상)', champ_rate: '판타지 우승 비율 이상', career_bad: '커리어 점수가 기록과 안 맞음', rank_jump: '랭킹 급상승(의심)', rank_bad: '랭킹 조작 의심(강함)', coin_jump: '코인 급증(의심)', client: '게임이 찾은 흔적', tamper_coins: '코인 직접 수정', tamper_duel: '대련 기록 직접 수정', tamper_save: '세이브 직접 수정', bad_card: '이상한 카드', tamper_other: '기타 조작', wallet_reject: '코인 요청 거절', wallet_migrate_big: '처음 옮긴 코인이 많음', wallet_reset_many: '판타지 새로 시작이 잦음' },
  BOARD_KO: { fz_value: '판타지 평균 OVR', fz_duel: '판타지 대련', career: '커리어' },
  WHY_KO: { all_win: '한 해 전승', win50: '최근 50경기 49승 이상', champ_rate: '대회 우승 90% 이상', career_mismatch: '점수와 우승 · 승리 기록이 안 맞음', score_jump: '짧은 시간에 점수가 크게 오름', duel_fast: '짧은 시간에 대련 판수가 너무 많음', duel_mismatch: '대련 점수와 승패가 맞지 않음' },
  boardName(b: string) { return this.BOARD_KO[b] || (String(b).startsWith('watch:') ? '판타지 감시' : b); },
  // 의심 기록 한 줄의 내용: 랭킹 · 이유 · 점수 변화
  flagText(x: any) { const t = x.detail || {}; return [t.board ? this.boardName(t.board) : '', (this.WHY_KO[t.why] || t.why || ''), t.from != null && t.to != null ? `${Number(t.from).toLocaleString()} → ${Number(t.to).toLocaleString()}` : ''].filter(Boolean).join(' · '); },
};
$.Views['admin-log'] = (el: HTMLElement) => showAdmin(el, AdminLog, 'log');
$.Views['admin-graph'] = (el: HTMLElement) => showAdmin(el, AdminLog, 'graph');
$.Views['admin-events'] = (el: HTMLElement) => showAdmin(el, AdminLog, 'events');
$.Views['admin-access'] = (el: HTMLElement) => showAdmin(el, AdminLog, 'access');
$.Views['admin-ban'] = (el: HTMLElement) => showAdmin(el, AdminLog, 'ban');
$.Views['test-main'] = (el: any) => { el.innerHTML = '<div style="min-height:78vh;display:grid;place-items:center;text-align:center;padding:16px">apk자동 업로드 테스트창입니다 지우지마세요</div>'; };   // 테스트 메뉴 (APK 자동 업로드 확인용 — 지우지 않는다)
  return { AdminLog };
}
