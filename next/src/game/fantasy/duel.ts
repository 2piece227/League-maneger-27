// 온라인 대련 결과 서버 확인 (옛 js/fzduel.js)
import { $ } from './env';
import { Fantasy } from './club';
import { Online } from './online';
import { Wallet } from './wallet';

export function install() {
// 판타지 온라인 대련 결과 서버 확인 (2.0.4) — supabase/migrations/20261224000001_fz_duel.sql
//   대련을 시작하면 서로 서버 계정 번호를 주고받고(relay 'uid'), 대련이 끝나면 각자 결과를 서버에 보낸다
//   두 사람의 보고가 맞을 때만 서버가 승패를 센다 · 판타지 대련 랭킹은 서버가 센 승패로
(() => {
  if (typeof Online === 'undefined') return;
  const myUid = () => (typeof $.Cloud !== 'undefined' && $.Cloud.user && $.Cloud.user()) ? $.Cloud.user().id : null;
  const sendUid = (o: any) => { try { const u = myUid(); if (u) o.send({ t: 'relay', kind: 'uid', data: { uid: u } }); } catch (e: any) {} };
  // 계정 번호 주고받기
  if (Online.matchStart) { const m0 = Online.matchStart; Online.matchStart = function (...a: any[]) { const r = m0.apply(this, a); sendUid(this); return r; }; }
  const on0 = Online.on;
  Online.on = function (m: any) {
    if (m && m.t === 'relay' && m.kind === 'uid') { if (m.from !== this.slot && m.data && m.data.uid) { this._oppUid = String(m.data.uid); checkOpp(this); } else if (m.from === this.slot && !this._uidSent) this._uidSent = 1; return; }
    if (m && m.t === 'hi') { this._oppUid = null; this._chk = null; this._noRank = 0; }
    return on0.call(this, m);
  };
  if (Online.relay) { const r0 = Online.relay; Online.relay = function (x: any) { if (x && x.kind === 'uid') { if (x.from !== this.slot && x.data && x.data.uid) { this._oppUid = String(x.data.uid); checkOpp(this); } return; } return r0.call(this, x); }; }   // 다시 들어왔을 때 (지난 relay 다시 처리)
  // 상대 팀 확인 (supabase/migrations/20261226000000_fz_secure.sql): 상대 주전 카드(번호 · 카드 · OVR)가 서버 카드 기록과 맞는지
  //   안 맞으면 대련을 끝낸다. 카드 번호를 안 보내는 상대(예전 버전)는 대련은 하되 서버에 결과를 보내지 않는다 (랭킹에 안 셈)
  //   서버에 확인 함수가 아직 없으면 예전처럼
  const checkOpp = (o: any) => {
    const opp = o._oppUid, seat = o.room && o.room.seats && o.room.seats[o.slot === 1 ? 2 : 1];
    if (!opp || !seat || o._chk === opp || typeof $.Cloud === 'undefined' || !$.Cloud.on() || !myUid()) return;
    o._chk = opp; o._noRank = 0;
    const cards = (seat.cards || []).map((c: any) => ({ u: c.u, id: c.cid, ovr: c.ovr, base: c.base }));
    if (!cards.length || cards.some((c: any) => c.u == null || !c.id)) { o._noRank = 1; return; }
    $.Cloud.call('fz_team_check', { p_uid: opp, p_cards: cards }).then((d: any) => {
      if (!d || d.ok !== false || o._oppUid !== opp) return;
      o._noRank = 1; $.UI.toast('상대 팀 카드가 서버 기록과 맞지 않아 대련을 끝냅니다', 5000);
      try { o.close(); } catch (e: any) {} try { o.draw && o.draw(); } catch (e: any) {}
    }).catch((e: any) => { if (!(typeof Wallet !== 'undefined' && Wallet.missing(e))) console.warn('[fzduel] 상대 팀 확인', e.message); });
  };
  // 결과 보내기
  if (Online.record) {
    const rec0 = Online.record;
    Online.record = function (w: number) {
      const r = rec0.call(this, w);
      try {
        const key = `${this.code}:${this.room && this.room.seed}`, opp = this._oppUid;
        if (opp && !this._noRank && this.room && this.room.seed && typeof $.Cloud !== 'undefined' && $.Cloud.on() && myUid())
          $.Cloud.call('fz_duel_report', { p_key: key, p_opp: opp, p_win: w === this.slot }).then((d: any) => {
            if (d && d.tally) { const F = Fantasy.F(); if (F) F.duel = { w: d.tally.w, l: d.tally.l }; }   // 화면 승패도 서버 값으로
          }).catch(() => {});
      } catch (e: any) {}
      return r;
    };
  }
})();
}
