# 옮기기 공용 (3.0.0): conv(파일, 뺄이름들) → 범위를 보고 전역을 $.이름으로 바꾼 줄 목록 · 쓴 이름
import subprocess, os
root = os.path.join(os.path.dirname(__file__), '..', '..')
USED = set()
def conv(f, local):
    r = subprocess.run(['node', os.path.join(root, 'tools/port/globals.cjs'), os.path.join(root, f), ','.join(local)], capture_output=True, text=True, check=True)
    USED.update(filter(None, r.stderr.strip().split(',')))
    return r.stdout.split('\n')
def rng(L, a, b): return '\n'.join(L[a-1:b])
def rename(body, pairs):
    for a, b in pairs:
        assert body.count(a) == 1, a
        body = body.replace(a, b)
    return body
def header(names):
    import json
    return "let $: any = {};\nexport const ENV = " + json.dumps(sorted(names), ensure_ascii=False).replace('"', "'") + " as const;\n"
def fill(tpl, parts):
    for k, v in parts.items(): tpl = tpl.replace('@@' + k + '@@', v)
    assert '@@' not in tpl, tpl[tpl.index('@@'):][:40]
    return tpl
