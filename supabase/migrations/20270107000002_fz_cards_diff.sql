-- 화면의 카드 목록과 서버 기록의 차이 (읽기만). p_have: 화면에 있는 카드 번호
--   add: 서버에는 있는데 화면에 없는 카드 · gone: 이미 팔거나 쓴 카드 · lv: 가진 카드의 강화 단계
create or replace function public.fz_cards_diff(p_have int[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := fz_u();
begin
  return jsonb_build_object('ok', true,
    'add', coalesce((select jsonb_agg(jsonb_build_object('u', cuid, 'id', cid, 'k', kind, 'lv', lv) order by cuid) from fz_cards where uid = u and st = 'own' and not (cuid = any (coalesce(p_have, '{}')))), '[]'::jsonb),
    'gone', coalesce((select jsonb_agg(cuid) from fz_cards where uid = u and st <> 'own' and cuid = any (coalesce(p_have, '{}'))), '[]'::jsonb),
    'lv', coalesce((select jsonb_object_agg(cuid, lv) from fz_cards where uid = u and st = 'own' and cuid = any (coalesce(p_have, '{}'))), '{}'::jsonb));
end $$;
revoke all on function public.fz_cards_diff(int[]) from public, anon;
grant execute on function public.fz_cards_diff(int[]) to authenticated;
