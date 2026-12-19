# 위키(fandom) 이미지 주소를 작은 크기로: data/**/*.json 안의 .../revision/latest 주소에 /scale-to-width-down/N 을 붙인다
#   팀 로고 원본이 5000×5000 PNG라 한 장을 펼치면 약 100MB — 휴대폰 브라우저가 메모리 부족으로 페이지를 다시 읽던 원인 (2.0.1)
#   로고(파일 이름에 logo) 512px · 그 밖(선수 사진 등) 640px. 이미 작게 바꾼 주소는 그대로. js/imgfix.js의 LMImg.small과 같은 규칙
#   사용: python3 tools/img-small.py   (데이터를 새로 받은 뒤 다시 돌리면 된다)
import glob, re
RX = re.compile(r'(https://static\.wikia\.nocookie\.net/[^"?#]+?/revision/latest)(?!/scale)(?=[?#"])')
def rep(m):
    name = m.group(1).split('/revision/')[0].rsplit('/', 1)[-1]
    return m.group(1) + '/scale-to-width-down/' + ('512' if re.search('logo', name, re.I) else '640')
total = 0
for f in sorted(glob.glob('data/**/*.json', recursive=True)):
    s = open(f, encoding='utf-8').read()
    t, n = RX.subn(rep, s)
    if n: open(f, 'w', encoding='utf-8').write(t); total += n; print(f, n)
print('바꾼 주소', total)
