// lm27.party 라우팅 (Cloudflare Workers · 정적 파일은 ASSETS)
//   /            → 소개 페이지 (site/index.html)
//   /img/…       → 소개 페이지 이미지 (site/img/…)
//   /play/…      → 게임 (저장소 루트 그대로 — 게임은 상대 경로만 쓰므로 하위 경로에서도 동작)
//   그 밖        → 소개 페이지 쪽 파일, 없으면 404
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    let p = u.pathname;
    if (p === '/play') return Response.redirect(u.origin + '/play/' + u.search, 301);
    const game = p.startsWith('/play/');
    if (game) p = p.slice(5);
    else if (p === '/' || p === '/index.html') p = '/site/';
    else if (!p.startsWith('/site/')) p = '/site' + p;
    u.pathname = p;
    const res = await env.ASSETS.fetch(new Request(u, req));
    // 자산 쪽 리다이렉트(…/index.html → …/ 등)는 바깥 주소 기준으로 돌려준다
    const loc = res.headers.get('Location');
    if (loc && res.status >= 300 && res.status < 400) {
      const L = new URL(loc, u);
      const out = game ? '/play' + L.pathname : L.pathname.startsWith('/site/') ? L.pathname.slice(5) : L.pathname;
      return Response.redirect(new URL(out + L.search, req.url).toString(), res.status);
    }
    return res;
  },
};
