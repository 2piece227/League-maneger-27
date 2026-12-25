-- 스크림 보상 한도: 24시간 30번 → 100번 (2026-12-25 서버에 적용함. 나머지는 20270105000000_fz_carry.sql의 fz_scrim과 같다)
create or replace function public.fz_scrim(p_id text, p_w integer, p_l integer)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare u uuid := fz_u(); c bigint; n int; ok boolean;
begin
  ok := p_w >= 0 and p_l >= 0 and p_w + p_l between 1 and 5;   -- 스크림은 정한 판 수(1~5판)를 끝까지 한다 (5:0 · 4:1도 있다)
  select count(*) into n from fz_ledger where uid = u and reason = 'scrim' and at > now() - interval '1 day';
  if not ok or n >= 100 or coalesce(p_id, '') = '' then   -- 24시간 100번까지 (2026-12-25: 30번은 많이 하는 사람이 걸렸다)
    perform sec_flag(u, null, 'wallet_reject', 1, jsonb_build_object('board', 'wallet:scrim', 'ref', p_id, 'w', p_w, 'l', p_l, 'why', case when not ok then '승패 수' else '스크림이 너무 많음' end));
    return '{"ok": false, "msg": "스크림 보상을 받을 수 없습니다"}';
  end if;
  if exists (select 1 from fz_ledger where uid = u and reason = 'scrim' and ref = p_id) then return '{"ok": true, "dup": true}'; end if;
  c := fz_coins_add(u, p_w * 800 + p_l * 300, 'scrim', p_id);
  return jsonb_build_object('ok', true, 'coins', c);
end $function$;
