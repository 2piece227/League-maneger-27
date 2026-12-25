# Supabase 연동

## 지금 켜져 있는 것: 랭킹 · AP26 투표 (2026-12-05)

프로젝트: `https://hehqavwgpeuwlzehwtst.supabase.co` (서울). 공개 키는 `js/cloud.js`에 들어 있습니다.

1. 대시보드 → **SQL Editor**에 `supabase/migrations/20261207000000_rankings.sql`을 통째로 붙여 실행합니다. 여러 번 실행해도 됩니다.
2. **Authentication → Sign In / Providers**에서 **Allow anonymous sign-ins**를 켭니다. 랭킹 참여자는 가입 없이 익명 계정을 씁니다.
3. AP26 투표: `supabase/migrations/20261207010000_ap26_vote.sql`도 SQL Editor에서 실행합니다. 결과는 `select * from public.ap26_tally();` (관리자만). 마감은 `ap26_open()` 날짜.
4. 끝. 게임 타이틀 → **랭킹** · **AP26 올프로 투표**, 판타지 → 온라인 대련 화면 위쪽 → **랭킹 보기**.

- 랭킹 3종: 판타지 구단 가치 (`fz_value`) · 판타지 대련 (`fz_duel`) · 커리어 감독 점수 (`career`). 계산은 `js/ranking.js`.
- 쓰기는 `submit_score()` · `rename_ranker()` · `leave_ranking()` 함수로만 됩니다 (자기 줄만, 20초에 한 번).
- 부정 기록은 대시보드 → Table Editor → `rankings`에서 줄을 지우면 됩니다.
- 2026-12-06부터 투표 · 랭킹 · AP26 보상은 **디스코드 · 구글 로그인 계정만** 됩니다 (아래).

## 디스코드 · 구글 로그인 켜기 (2026-12-06)

익명 계정은 시크릿 창 · 다른 브라우저마다 새로 생겨서 투표를 몰아주거나 AP26 보상을 여러 번 받을 수 있었습니다. 그래서 로그인한 계정만 받습니다.

**순서대로** 하세요. 4번 SQL을 먼저 실행하면 로그인이 켜지기 전까지 아무도 투표 · 랭킹에 참여할 수 없습니다.

1. **디스코드**: https://discord.com/developers/applications → New Application → **OAuth2**
   - Redirects에 `https://hehqavwgpeuwlzehwtst.supabase.co/auth/v1/callback` 추가
   - Client ID · Client Secret을 복사해 Supabase → **Authentication → Sign In / Providers → Discord**에 붙이고 켭니다.
2. **구글**: https://console.cloud.google.com → API 및 서비스 → **OAuth 동의 화면**(외부, 앱 이름 LM 27) → **사용자 인증 정보 → OAuth 클라이언트 ID**(웹 애플리케이션)
   - 승인된 리디렉션 URI: `https://hehqavwgpeuwlzehwtst.supabase.co/auth/v1/callback`
   - 클라이언트 ID · 보안 비밀을 Supabase → Providers → **Google**에 붙이고 켭니다.
   - 동의 화면을 **프로덕션으로 게시**해야 아무 구글 계정이나 로그인됩니다 (테스트 상태면 등록한 사람만).
3. Supabase → **Authentication → URL Configuration**
   - Site URL: `https://lm27.party/play/`
   - Redirect URLs: `https://lm27.party/play/**`, `https://lm27.party/**`
   - **Authentication → Sign In / Providers → Allow manual linking** 켜기 (익명으로 했던 투표를 로그인 계정에 그대로 잇는 데 필요)
4. SQL Editor에서 `supabase/migrations/20261206010000_login.sql` 실행
   - 익명 투표는 지우지 않고 집계에서만 뺍니다. 같은 브라우저에서 로그인하면 그 투표가 그대로 확정됩니다.
   - 익명 랭킹 기록은 지웁니다. 로그인하면 다음 저장 때 자동으로 다시 올라갑니다.
   - 투표 수 확인: `select * from public.ap26_count();` (로그인 · 익명)
   - 예전 익명 투표도 결과에 넣으려면 `supabase/migrations/20261206030000_ap26_tally_all.sql` 실행 (새 익명 투표는 막혀 있으므로 남은 익명 표는 모두 로그인 도입 전 것)
5. AP26 카드가 나올 때: `ap26_released()`를 `select true`로 바꿔 다시 실행. 보상은 `claim_ap26(카드)`로 계정당 한 번 (`ap26_claims`).

비밀값(Client Secret · service_role 키 · DB 비밀번호)은 Supabase 대시보드에만 넣고 저장소 · 채팅에 붙이지 마세요.

## 익명 플레이 통계 보기 (2026-12-06)

게임이 기기마다 무작위 번호 하나로 "오늘 모드별 · 화면별 플레이 시간"을 5분마다 보냅니다. 이름 · 계정 · 세이브 · IP는 보내지 않고, 플레이어가 설정 → 플레이 기록에서 끌 수 있습니다.

1. SQL Editor에서 `supabase/migrations/20261206020000_play_stats.sql` 실행 (로그인 설정과 상관없이 바로 해도 됩니다)
2. 보는 법 (SQL Editor, 결과 표 오른쪽 위 **Chart**로 그래프도 됩니다)
   - `select * from play_daily;` — 날짜별 플레이한 기기 수 · 커리어/판타지/온라인/메인 화면 시간 · 모바일 비율 · 1인당 평균 분
   - `select * from play_modes;` — 최근 30일 모드별 해 본 사람 수 · 총 시간 · 비율
   - `select * from play_screens limit 30;` — 최근 30일 많이 쓰는 화면 순 (라우트 이름: `portal-overview` 대시보드, `fantasy-shop` 팩 상점, `match-live` 경기 중계, `online-duel` 대련 중 …)
   - 레거시 모드 시간: `select * from play_screens where screen = 'mode-legacy';` (2026-12-25 업데이트부터 쌓인다. 커리어 시간 `career`에 들어 있는 것 중 레거시 몫이라, 둘을 더하면 두 번 세는 것이다)
     - 날짜별: `select day, count(*) players, round(sum((r->>'mode-legacy')::int)/3600.0, 1) hours from play_stats where r ? 'mode-legacy' group by day order by day desc;`
3. 이 표들은 브라우저 API로는 읽을 수 없습니다 (운영자 전용). 기기 번호는 브라우저마다 새로 생기니 "사람 수"는 대략입니다.

---

# (보류) 온라인 계정 · 토큰 · 이적시장

지금 저장소에 들어 있는 것과, 실제로 켜려면 해야 할 일을 적어 둡니다.
`js/cloud.js`의 `URL` · `KEY`가 비어 있는 동안 게임에서는 아무것도 바뀌지 않습니다.

## 구조 (B 단계)

거래되는 카드와 토큰만 서버가 보증합니다. 커리어 · 판타지 저장은 지금처럼 브라우저에 남습니다.

| 무엇 | 어디 | 쓰기 권한 |
|---|---|---|
| 프로필 (이름) | `profiles` | 가입할 때 자동 생성 · `set_name()` |
| 토큰 | `wallets` | `claim_daily()` (출석 1,000 · 한국 날짜 하루 1번) · 거래 · 팩 |
| 온라인 카드 | `cards` | Edge Function `open-pack`만 만든다 (`grant_pack`, service_role 전용) |
| 시장 | `listings` · `trades` | `list_card()` · `cancel_listing()` · `buy_listing()` (수수료 5% 소멸) |

- 브라우저(공개 키)는 어떤 테이블에도 직접 쓰지 못합니다. 행 보안(RLS)은 읽기만 엽니다.
- `buy_listing()`은 토큰 이동과 카드 이동을 한 트랜잭션에서 처리합니다. 이중 구매는 막힙니다.
- 토큰을 실제 돈으로 사고팔게 하지 않습니다 (Riot "Legal Jibber Jabber" 정책 — 팬 프로젝트).

로컬 Postgres에서 확인한 것:
- 가입하면 지갑이 생깁니다.
- 출석은 두 번째부터 막힙니다.
- 지갑을 직접 수정하거나 카드를 직접 넣으면 거부됩니다. 로그인 사용자의 `grant_pack` 호출도 거부됩니다.
- 시장 등록 → 토큰이 모자라면 구매 실패 → 구매 성공 → 다시 사면 "이미 팔림"까지 확인했습니다.

## 켜는 순서

1. [supabase.com](https://supabase.com)에서 새 프로젝트를 만듭니다. 지역은 Northeast Asia (Seoul)을 고릅니다.
2. 대시보드 → **SQL Editor**에 `supabase/migrations/20261205000000_cloud_init.sql`을 통째로 붙여 실행합니다.
3. **Authentication → Sign In / Providers → Discord**를 켭니다.
   - Discord 개발자 포털에서 앱을 만들고 Client ID · Secret을 넣습니다.
   - 포털의 Redirect에는 Supabase가 보여 주는 콜백 주소를 넣습니다.
4. **Authentication → URL Configuration**의 Redirect URLs에 다음을 넣습니다.
   - `https://lm27.party/play/`
   - `https://beta.lm27.party/play/`
5. **Project Settings → API**에서 Project URL과 공개 키(anon / publishable)를 저에게 주세요. `js/cloud.js`의 `URL` · `KEY`에 넣습니다. 공개 키는 브라우저에 나가도 되는 값입니다.
6. **비밀 키(service_role / secret)는 채팅에 붙이지 마세요.** Edge Function은 Supabase가 자동으로 넣어 주는 값을 씁니다.
7. Edge Function을 배포합니다: `supabase functions deploy open-pack`. 대시보드의 Edge Functions → Deploy new function에 `supabase/functions/open-pack/index.ts` 내용을 붙여도 됩니다.

## 남은 일 (다음 단계)

- 카드 풀 JSON 만들기: `data/cloud-pool.json` — `[{ key, season, ovr, icon }]`.
  - 게임의 `Packs.pool()`과 같은 목록을 내보내야 합니다.
  - `open-pack`이 이 파일을 읽어 서버에서 뽑습니다.
- 게임 화면 만들기:
  - 계정 줄은 이미 있습니다 (온라인 대련 화면 위, 켜져 있을 때만 보임).
  - 더 만들 화면: 온라인 보관함 · 시장 목록 · 등록 · 구매 화면.
- 온라인 카드를 판타지에서 쓰는 방법 정하기.
  - 제안: 판타지 저장으로 복사해 쓸 수 있되, 저장 쪽 카드를 시장으로 보낼 수는 없게 합니다.
- 경매 방식은 나중에. 마감 처리(예약 작업)가 필요합니다.
