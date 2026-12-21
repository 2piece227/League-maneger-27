// 판타지 온라인 대련 결과 서버 확인 (2.0.4) — supabase/migrations/20261224000001_fz_duel.sql
//   대련을 시작하면 서로 서버 계정 번호를 주고받고(relay 'uid'), 대련이 끝나면 각자 결과를 서버에 보낸다
//   두 사람의 보고가 맞을 때만 서버가 승패를 센다 · 판타지 대련 랭킹은 서버가 센 승패로
(() => {
  if (typeof Online === 'undefined') return;
  const myUid = () => (typeof Cloud !== 'undefined' && Cloud.user && Cloud.user()) ? Cloud.user().id : null;
  const sendUid = o => { try { const u = myUid(); if (u) o.send({ t: 'relay', kind: 'uid', data: { uid: u } }); } catch (e) {} };
  // 계정 번호 주고받기
  if (Online.matchStart) { const m0 = Online.matchStart; Online.matchStart = function (...a) { const r = m0.apply(this, a); sendUid(this); return r; }; }
  const on0 = Online.on;
  Online.on = function (m) {
    if (m && m.t === 'relay' && m.kind === 'uid') { if (m.from !== this.slot && m.data && m.data.uid) this._oppUid = String(m.data.uid); else if (m.from === this.slot && !this._uidSent) this._uidSent = 1; return; }
    if (m && m.t === 'hi') this._oppUid = null;
    return on0.call(this, m);
  };
  if (Online.relay) { const r0 = Online.relay; Online.relay = function (x) { if (x && x.kind === 'uid') { if (x.from !== this.slot && x.data && x.data.uid) this._oppUid = String(x.data.uid); return; } return r0.call(this, x); }; }   // 다시 들어왔을 때 (지난 relay 다시 처리)
  // 결과 보내기
  if (Online.record) {
    const rec0 = Online.record;
    Online.record = function (w) {
      const r = rec0.call(this, w);
      try {
        const key = `${this.code}:${this.room && this.room.seed}`, opp = this._oppUid;
        if (opp && this.room && this.room.seed && typeof Cloud !== 'undefined' && Cloud.on() && myUid())
          Cloud.call('fz_duel_report', { p_key: key, p_opp: opp, p_win: w === this.slot }).then(d => {
            if (d && d.tally) { const F = Fantasy.F(); if (F) F.duel = { w: d.tally.w, l: d.tally.l }; }   // 화면 승패도 서버 값으로
          }).catch(() => {});
      } catch (e) {}
      return r;
    };
  }
})();
