// 온라인 팩 열기 (Supabase Edge Function · Deno) — 거래 가능한 카드는 여기서만 생긴다
//   1. 요청한 사람의 로그인 토큰(Authorization: Bearer …)을 확인
//   2. 서버가 카드 풀에서 뽑기 (브라우저가 보낸 결과는 믿지 않는다)
//   3. grant_pack(): 토큰 차감 + 카드 생성을 한 트랜잭션으로 (service_role만 부를 수 있다)
// 비밀 값: SUPABASE_URL · SUPABASE_ANON_KEY · SUPABASE_SERVICE_ROLE_KEY는 Supabase가 자동으로 넣어 준다. 코드 · 채팅 · 저장소에 절대 적지 않는다
// 배포: supabase functions deploy open-pack
// 준비 단계: 카드 풀(POOL_URL)은 아직 없다 — 게임의 Packs.pool()과 같은 목록을 JSON으로 내보내는 작업이 다음 단계 (docs/supabase.md)
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

type Card = { key: string; season: string; ovr: number; icon?: boolean };
// 온라인 팩 목록 (가격은 토큰). 게임 안 코인 팩과 따로 — 토큰은 출석 · 거래로만 번다
const PACKS: Record<string, { cost: number; n: number; min?: number; top?: number }> = {
  'on-pro': { cost: 2000, n: 3 },
  'on-elite': { cost: 12000, n: 1, min: 85 },
};
const POOL_URL = Deno.env.get('POOL_URL') || 'https://lm27.party/play/data/cloud-pool.json';
const ORIGINS = ['https://lm27.party', 'https://beta.lm27.party'];

let pool: Card[] | null = null;
async function getPool(): Promise<Card[]> {
  if (!pool) { const r = await fetch(POOL_URL); if (!r.ok) throw new Error('카드 풀을 받지 못했습니다'); pool = await r.json(); }
  return pool!;
}
// 게임 packs.js의 odds()와 같은 모양: OVR이 높을수록 확률이 가파르게 줄고(로지스틱), ICON은 0.1배
function weight(c: Card) { return (1 / (1 + Math.exp((c.ovr - 82) / 2.6))) * (c.icon ? 0.1 : 1) + 1e-4; }
function draw(list: Card[], n: number): Card[] {
  const out: Card[] = [], left = [...list];
  for (let i = 0; i < n && left.length; i++) {
    const W = left.map(weight), sum = W.reduce((a, b) => a + b, 0);
    let r = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 * sum, k = 0;
    while (k < W.length - 1 && (r -= W[k]) > 0) k++;
    out.push(left.splice(k, 1)[0]);   // 한 팩 안에서는 같은 카드가 두 번 나오지 않는다
  }
  return out;
}
const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && (ORIGINS.includes(origin) || /^https:\/\/[a-z0-9-]+\.workers\.dev$/.test(origin)) ? origin : ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
});

Deno.serve(async req => {
  const H = cors(req.headers.get('Origin'));
  if (req.method === 'OPTIONS') return new Response(null, { headers: H });
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...H, 'Content-Type': 'application/json' } });
  try {
    if (req.method !== 'POST') return json({ error: 'POST만 됩니다' }, 405);
    const auth = req.headers.get('Authorization') || '';
    const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: '로그인이 필요합니다' }, 401);
    const { pack } = await req.json().catch(() => ({}));
    const P = PACKS[pack as string]; if (!P) return json({ error: '없는 팩입니다' }, 400);
    let list = await getPool();
    if (P.min) list = list.filter(c => c.ovr >= P.min!);
    if (P.top) list = [...list].sort((a, b) => b.ovr - a.ovr).slice(0, P.top);
    const got = draw(list, P.n);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: ids, error } = await admin.rpc('grant_pack', { p_user: user.id, p_pack: pack, p_cost: P.cost, p_cards: got });
    if (error) return json({ error: error.message }, 400);
    return json({ cards: got.map((c, i) => ({ ...c, id: ids[i] })) });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
