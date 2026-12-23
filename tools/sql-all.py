import re,sys
order=['20261205000000_cloud_init','20261206020000_play_stats','20261207000000_rankings','20261207010000_ap26_vote','20261206030000_ap26_tally_all','20261206010000_login','20261208000000_play_member','20261211000000_admin_log','20261220000000_anticheat','20261221000000_fz_wallet','20261222000000_fz_events','20261223000001_fz_seed','20261223000000_fz_verify','20261224000000_fz_draw','20261224000001_fz_duel','20261225000000_fz_watch','20261226000000_fz_secure','20261228000000_fz_migrate_cap','20261229000000_fz_lc22','20261230000000_fz_ap26','20261231000000_ap26_close','20270101000000_fz_puz26','20270102000000_fz_rank_ovr','20270103000000_fz_shop']
def idem(s):
  s=re.sub(r'(?i)create table (?!if not exists)','create table if not exists ',s)
  s=re.sub(r'(?i)create function ','create or replace function ',s)
  s=re.sub(r'(?i)create view ','create or replace view ',s)
  s=re.sub(r'(?i)create (unique )?index (?!if not exists)',lambda m:'create '+(m.group(1) or '')+'index if not exists ',s)
  def pol(m):
    name,tbl=m.group(1),m.group(2)
    return f'drop policy if exists {name} on {tbl};\ncreate policy {name} on {tbl}'
  s=re.sub(r'(?i)(?<!drop policy if exists )(?<!-- )create policy ("[^"]+") on ([\w.]+)',pol,s)
  def trg(m):
    return f'drop trigger if exists {m.group(1)} on {m.group(3)};\n'+m.group(0)
  s=re.sub(r'(?i)create trigger (\w+)\s+((?:after|before)[^;]*?) on ([\w.]+)',trg,s)
  return s
out=["-- LM 27 Supabase SQL 전체 (한 번에 붙여 실행용) — supabase/migrations/의 파일들를 실행 순서대로 이어 붙인 것",
"-- ⚠ 기존 표 · 데이터를 지우지 않는다. 이미 있는 것은 건너뛰거나 새 버전으로 바꾼다 → 이미 쓰던 Supabase에 다시 실행해도 데이터는 그대로",
"-- 사용: Supabase 대시보드 → SQL Editor → New query → 이 파일 전체를 붙여 넣고 Run (여러 번 실행해도 된다)",
"-- 만드는 법: python3 tools/sql-all.py (migrations 파일이 원본 — 다시 실행할 수 있게 create table/index/policy/trigger만 바꿔 이어 붙인다)",""]
for f in order:
  s=open(f'supabase/migrations/{f}.sql',encoding='utf8').read()
  out+=['','-- '+'='*76,f'-- {f}.sql','-- '+'='*76,idem(s)]
open('supabase/all-in-one.sql','w',encoding='utf8').write('\n'.join(out)+'\n')
