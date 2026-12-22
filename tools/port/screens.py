# 옛 화면 파일 → 새 모듈 (3.0.0 10단계 1차 옮김): python3 tools/port/screens.py 설정.json
#   설정: { "out": "next/src/ui/shell.ts", "mod": "shell", "title": "주석 첫 줄", "files": ["js/nav.js", …],
#           "flag": true(link에서 flags.<mod> 표시), "imports": ["import …"], "edits": [{"why": "…", "old": "…", "new": "…"}] }
#   edits: 만든 뒤 고칠 곳 (겹 펴기 등). old는 꼭 한 번 있어야 한다 — 없으면(베타에서 그 부분이 바뀜) 멈춘다
#   파일 하나 = installN() 하나. 파일 본문 전체를 그 안에 그대로 두고(전역은 $.이름), 맨 위 const 이름들을 돌려준다
#   → 옛 파일 자리에서 `const { A, B } = __GAME.<mod>.installN();` (계산 시점 · 순서가 옛 파일과 같다)
#   끼우는 줄은 stdout에 JSON으로 (tools/golden/career-next.js TABLE에 넣는다) · 확인 뒤 `node tools/next-build.js --stamp`로 옮긴 원본의 해시를 적는다
import json, subprocess, sys, os, re
cfg = json.load(open(sys.argv[1], encoding='utf-8'))
if cfg.get('frozen'): sys.exit('멈춤: ' + cfg['frozen'])
root = os.path.join(os.path.dirname(__file__), '..', '..')
names_js = os.path.join(os.path.dirname(__file__), 'toplevel.cjs')
used, parts, table = set(), [], {}
for i, f in enumerate(cfg['files'], 1):
    top = json.loads(subprocess.run(['node', names_js, os.path.join(root, f)], capture_output=True, text=True, check=True).stdout)
    r = subprocess.run(['node', os.path.join(root, 'tools/port/globals.cjs'), os.path.join(root, f), ','.join(top['names'])], capture_output=True, text=True, check=True)
    used |= set(filter(None, r.stderr.strip().split(',')))
    body = r.stdout.rstrip('\n')
    body = re.sub(r'(?<![\w.])\$\.fetch\b', 'fetch', body)   # 브라우저 함수: $ 위에서 부르면 Illegal invocation (조용히 실패) — 전역 그대로
    bad = re.findall(r'(?<![\w.])\$\.([A-Za-z_]\w*)\s*(?:[-+*/|&]|\*\*)?=(?!=)', body)   # 엄격 모드: 전역 이름 자체에 대입하면 안 된다 (getter만 있는 $)
    if bad: sys.exit(f'{f}: 전역 이름에 대입 {sorted(set(bad))} — 손으로 옮길 것')
    ret = ('\n  return { ' + ', '.join(top['names']) + ' };') if top['names'] else ''
    parts += [f'// ---------- {f} ----------', f'export function install{i}() {{', body + ret, '}', '']
    table['/' + f] = (f"const {{ {', '.join(top['names'])} }} = " if top['names'] else '') + f"__GAME.{cfg['mod']}.install{i}();"
used.discard('fetch')
names = sorted(used)
head = ['// @ts-nocheck', '// ' + cfg['title'],
  '//   1차 옮김 (tools/port/screens.py가 만듦): 옛 파일 본문을 그대로 installN() 안에 (전역은 $.이름). 옛 파일 자리에서 불러 계산 시점 · 순서가 같다',
  *cfg.get('imports', []), "let $: any = {};", 'export const ENV = ' + json.dumps(names, ensure_ascii=False).replace('"', "'") + ' as const;',
  'export function link(env) { $ = env;' + (f" flags.{cfg['mod']} = true;" if cfg.get('flag') else '') + ' }', '']
text = '\n'.join(head + parts)
for e in cfg.get('edits', []):
    n = text.count(e['old'])
    if n != 1: sys.exit(f"{cfg['out']}: 고칠 곳이 {n}번 — {e.get('why', '')} (옛 파일이 바뀌었으면 edits를 맞출 것)")
    text = text.replace(e['old'], e['new'])
open(os.path.join(root, cfg['out']), 'w', encoding='utf-8').write(text)
print(json.dumps({'link': f"__GAME.{cfg['mod']}.link(__GAME.lazyGlobals(__GAME.{cfg['mod']}.ENV));", 'files': table}, ensure_ascii=False, indent=1))
