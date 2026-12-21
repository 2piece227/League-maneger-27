# 옛 전역 이름 → $.이름 (3.0.0 1차 옮김용)
#   python3 tools/port/globals.py 이름,이름,… < 원본 > 결과
#   python3 tools/port/globals.py --auto 뺄이름,… < 원본 > 결과   (js/*.js가 정의하는 전역 중 원본이 쓰는 것을 찾아 바꾸고, 쓴 이름을 stderr로)
#   주석(// 뒤)은 건드리지 않는다. 앞에 . · 영문자 · $ · 따옴표가 붙은 것(속성 · 문자열 키) · 객체 키(이름:)는 바꾸지 않는다
import re, sys, glob, os
root = os.path.join(os.path.dirname(__file__), '..', '..')
src = sys.stdin.read()
if sys.argv[1] == '--auto':
    skip = set(sys.argv[2].split(',')) if len(sys.argv) > 2 else set()
    defs = set()
    for f in glob.glob(os.path.join(root, 'js', '**', '*.js'), recursive=True):
        s = open(f, encoding='utf-8').read()
        defs |= set(re.findall(r'^(?:const|var|let|function|class) ([A-Za-z_$][\w$]*)', s, re.M))
        defs |= set(re.findall(r'window\.([A-Za-z_$][\w$]*) =', s))
    used = set(re.findall(r'(?<![.\w$\'"])\b([A-Z][\w$]*)\b', src))
    names = sorted((defs & used) - skip)
    sys.stderr.write(','.join(names) + '\n')
else:
    names = sys.argv[1].split(',')
pat = re.compile(r"(?<![.\w$'\"])\b(" + '|'.join(map(re.escape, names)) + r")\b(?!\s*:(?!:))")
out = []
for ln in src.split('\n'):
    m = re.search(r"(^|\s)//", ln)
    code, cm = (ln[:m.start()], ln[m.start():]) if m else (ln, '')
    out.append(pat.sub(lambda m: '$.' + m.group(1), code) + cm)
sys.stdout.write('\n'.join(out))
