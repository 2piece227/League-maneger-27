#!/usr/bin/env python3
# LC22를 서버 뽑기에 넣는 SQL → supabase/migrations/20261229000000_fz_lc22.sql
#   data/lc22.json의 카드를 fz_pool에 kind = 'lc'로 넣고, 뽑기(fz_pick) · 대련 카드 검사가 'lc' · 'ap'를 알게 한다
#   함수는 지금 migrations에 있는 글을 그대로 가져와 종류 목록만 바꾼다. 실행: python3 tools/lc22-sql.py
import json, os, re
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); M = os.path.join(R, 'supabase', 'migrations')
rd = lambda f: open(os.path.join(M, f), encoding='utf8').read()
def fn(src, mark):   # mark가 들어 있는 create function 한 개
    L = [x for x in re.findall(r'create or replace function .*?\nend \$\$;', src, re.S) if mark in x]
    assert len(L) == 1, (mark, len(L)); return L[0]
A, B = "c.kind in ('live', 'rs', 'icon')", "C.kind not in ('live', 'icon', 'rs')"
pick = fn(rd('20261224000000_fz_draw.sql'), A).replace(A, "c.kind in ('live', 'rs', 'icon', 'lc', 'ap')")
duel = fn(rd('20261226000000_fz_secure.sql'), B).replace(B, "C.kind not in ('live', 'icon', 'rs', 'lc', 'ap')")
D = json.load(open(os.path.join(R, 'data', 'lc22.json'), encoding='utf8')); q = lambda v: "'" + str(v).replace("'", "''") + "'"
rows = ',\n'.join(f"  ({q('lc22-' + p[0])}, 'lc', {p[5]}, 0, {q(p[2])}, {q(D['teams'][p[4]][2])}, {p[9]})" for p in D['players'])
open(os.path.join(M, '20261229000000_fz_lc22.sql'), 'w', encoding='utf8').write(f"""-- 자동 생성: python3 tools/lc22-sql.py — LC22 (레거시 2022) 카드 {len(D['players'])}장을 서버 뽑기에 넣는다
-- ⚠ 순서: LC22가 들어간 게임(js/lc22.js OPEN: true)을 먼저 배포한 다음에 실행한다. 거꾸로 하면 옛 화면이 받은 LC22 카드를 알아보지 못한다
-- 되돌리기: delete from public.fz_pool where kind = 'lc';  (더는 뽑히지 않는다. 이미 받은 카드 기록은 그대로)
{pick}

{duel}

insert into public.fz_pool (id, kind, ovr, dev, role, league, cl) values
{rows}
on conflict (id, kind) do update set ovr = excluded.ovr, role = excluded.role, league = excluded.league, cl = excluded.cl;
""")
print('ok', len(D['players']))
