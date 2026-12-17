-- 베타 서버 일괄 잠금 (관리자 메뉴 › 관리 › 맨 아래 버튼)
--   beta_lock_ver(): 누구나 읽는 잠금 번호. 베타 서버(js/beta.js)가 열 때 · 20초마다 확인해서, 번호가 바뀌면 모든 기기에 입장 비밀번호 화면을 다시 띄운다
--   admin_beta_lock(): 관리자만. 잠금 번호를 1 올린다
create table if not exists public.beta_lock (
  id int primary key default 1 check (id = 1),
  ver int not null default 0,
  at timestamptz not null default now(),
  by_uid uuid
);
insert into public.beta_lock (id) values (1) on conflict do nothing;
alter table public.beta_lock enable row level security;
revoke all on public.beta_lock from anon, authenticated;

create or replace function public.beta_lock_ver() returns int
language sql security definer set search_path = public stable as $$ select ver from beta_lock where id = 1 $$;
revoke all on function public.beta_lock_ver() from public;
grant execute on function public.beta_lock_ver() to anon, authenticated;

create or replace function public.admin_beta_lock() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  perform need_admin();
  update beta_lock set ver = ver + 1, at = now(), by_uid = auth.uid() where id = 1 returning ver into v;
  return jsonb_build_object('ok', true, 'ver', v);
end $$;
revoke all on function public.admin_beta_lock() from public;
grant execute on function public.admin_beta_lock() to authenticated;
