-- 팩 구매 한도: 주간 → 하루 (한국 0시 초기화). 픽업 팩은 하루 3개 (예전 주 10개), 나머지는 같은 개수를 하루 한도로
do $$
declare f text; g text; day text := '(date_trunc(''day'', now() at time zone ''Asia/Seoul'') at time zone ''Asia/Seoul'')';
begin
  f := pg_get_functiondef('public.fz_coin(text,bigint,text)'::regprocedure);
  g := replace(replace(f, 'at >= fz_week_at()', 'at >= ' || day), '이번 주 구매 한도를 다 썼습니다 (월요일 0시에 초기화)', '오늘 구매 한도를 다 썼습니다 (매일 0시에 초기화)');
  if g not like '%' || day || '%' or g not like '%오늘 구매 한도%' then raise exception 'fz_coin 모양이 다릅니다'; end if;
  execute g;
  f := pg_get_functiondef('public.fz_state()'::regprocedure);
  g := replace(replace(f, 'at >= fz_week_at()', 'at >= ' || day), '''ok'', true, ''rday'', rd', '''ok'', true, ''packDay'', true, ''rday'', rd');
  if g not like '%' || day || '%' or g not like '%packDay%' then raise exception 'fz_state 모양이 다릅니다'; end if;
  execute g;
end $$;
update public.fz_prices set lim = 3 where pack = 'pickup';
