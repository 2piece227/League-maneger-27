# 옛 전역 이름 → $.이름 (3.0.0 1차 옮김용): python3 tools/port/globals.py 이름,이름,… < 원본 > 결과
#   주석(// 뒤)은 건드리지 않는다. 앞에 . · 영문자 · $ · 따옴표가 붙은 것(속성 · 문자열 키)은 바꾸지 않는다
import re, sys
names = sys.argv[1].split(',')
pat = re.compile(r"(?<![.\w$'\"])\b(" + '|'.join(map(re.escape, names)) + r")\b(?!\s*:(?!:))")
out = []
for ln in sys.stdin.read().split('\n'):
    m = re.search(r"(^|\s)//", ln)
    code, cm = (ln[:m.start()], ln[m.start():]) if m else (ln, '')
    out.append(pat.sub(lambda m: '$.' + m.group(1), code) + cm)
sys.stdout.write('\n'.join(out))
