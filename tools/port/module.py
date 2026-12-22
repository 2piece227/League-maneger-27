# 옛 파일 → 새 모듈 (3.0.0 1차 옮김, 덮어쓰기를 펴지 않는 경우): python3 tools/port/module.py 설정.json
#   설정: { "out": "next/src/game/season.ts", "title": "주석 첫 줄", "notes": ["주석", …], "local": ["모듈 안 이름", …],
#           "files": [ { "file": "js/season.js", "objects": [[첫 줄, 끝 줄], …], "install": [[첫 줄, 끝 줄], …] }, … ] }
#   objects: `const X = {` … `};` 범위 → `export const X = {` (모듈 안 객체). install: 옛 파일 자리에서 돌릴 코드 → installN()
#   전역 이름은 globals.cjs로 $.이름으로 바꾼다 (지역 변수 · local은 빼고)
import json, subprocess, sys, re, os
cfg = json.load(open(sys.argv[1], encoding='utf-8'))
root = os.path.join(os.path.dirname(__file__), '..', '..')
lines = lambda f: open(os.path.join(root, f), encoding='utf-8').read().split('\n')
skip = ','.join(cfg.get('local', []))
conv_file, used = {}, set()
for x in cfg['files']:   # 파일 전체를 범위를 보고 바꾼 뒤 줄 범위로 자른다 (tools/port/globals.cjs — 지역 변수와 이름이 같은 전역도 구분)
    r = subprocess.run(['node', os.path.join(root, 'tools/port/globals.cjs'), os.path.join(root, x['file']), skip], capture_output=True, text=True, check=True)
    conv_file[x['file']] = r.stdout.split('\n'); used |= set(filter(None, r.stderr.strip().split(',')))
names = ','.join(sorted(used))
out = ['// @ts-nocheck', '// ' + cfg['title']] + ['//   ' + n for n in cfg.get('notes', [])] + [
  '//   1차 옮김: 옛 코드 그대로 (전역은 $.이름). 옛 파일 자리마다 installN()을 불러 매일 처리 · 감싸기를 같은 순서로 등록한다',
  "let $: any = {};", 'export const ENV = ' + json.dumps(names.split(','), ensure_ascii=False).replace('"', "'") + ' as const;', 'export function link(env) { $ = env; }', '']
inst = []
for i, f in enumerate(cfg['files'], 1):
    L = conv_file[f['file']]
    for a, b in f.get('objects', []):
        s = '\n'.join(L[a-1:b]); assert re.match(r'(const|var|let) \w+ = ', s), (f['file'], a)
        out += ['// ---------- ' + f['file'] + ' ----------', 'export ' + s, '']
    body = '\n'.join('\n'.join(L[a-1:b]) for a, b in f.get('install', []))
    inst += ['// ' + f['file'] + ' 자리', f'export function install{i}() {{', body, '}']
open(os.path.join(root, cfg['out']), 'w', encoding='utf-8').write('\n'.join(out + inst) + '\n')
print(cfg['out'], '·', names)
