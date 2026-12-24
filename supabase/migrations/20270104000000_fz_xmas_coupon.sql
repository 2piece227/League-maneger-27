-- 크리스마스 쿠폰 (2026-12-24 ~ 28): 크리스마스 특가 패키지 값(🪙 30,000)만큼. 계정마다 한 번 (fz_coin이 해시로 확인). 원문은 드라이브 대외비 문서에만 있다
insert into public.fz_coupons (hash, name, coins, from_d, until_d) values
  ('3e8814056c5b52a527eb3958f1a8eaa35cf735be673baa75696c6e1d53f2f122', '크리스마스 쿠폰', 30000, null, '2026-12-28')
on conflict (hash) do update set name = excluded.name, coins = excluded.coins, from_d = excluded.from_d, until_d = excluded.until_d;
