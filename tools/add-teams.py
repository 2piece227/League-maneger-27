# 빠진 팀 되살리기: 지정한 팀을 그 대회 로스터로 data/teams.json · players.json에 덧붙인다 (있는 팀 · 선수는 건드리지 않는다).
#   python tools/add-teams.py "LPL/2026 Season/Split 2" "Oh My God" "Ultra Prime"
# 수집 스크립트(tools/scrape/scrape.mjs)는 리그별 가장 최근 대회 로스터만 쓰는데, LPL 2026은 3스플릿(12팀)이라
# 2스플릿 뒤 시즌 탈락한 OMG · Ultra Prime이 빠졌다. 일정 템플릿의 'X:팀이름'(게임에 없는 팀) 토큰도 'T:팀id'로 바꾼다.
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
D = lambda f: os.path.join(ROOT, 'data', f)
API = 'https://lol.fandom.com/api.php'
ROLE = {'Top': 'TOP', 'Jungle': 'JGL', 'Mid': 'MID', 'Bot': 'BOT', 'Support': 'SUP'}


def api(params):
    q = urllib.parse.urlencode({**params, 'format': 'json'})
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(API + '?' + q, headers={'User-Agent': 'lm27-add-teams'}), timeout=40) as r:
                return json.load(r)
        except Exception as e:
            print('  retry', i + 1, e); time.sleep(3 * (i + 1))
    raise SystemExit('Leaguepedia 요청 실패')


def cargo(tables, fields, where):
    return [x['title'] for x in api({'action': 'cargoquery', 'tables': tables, 'fields': fields, 'where': where, 'limit': '500'}).get('cargoquery', [])]


def inlist(field, vals): return '%s IN (%s)' % (field, ','.join('"%s"' % v.replace('"', '\\"') for v in vals))
def slug(s): return re.sub(r'^-|-$', '', re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', s.lower())))


def image_urls(files):
    out, files = {}, [f for f in dict.fromkeys(files) if f]
    for i in range(0, len(files), 40):
        js = api({'action': 'query', 'prop': 'imageinfo', 'iiprop': 'url', 'titles': '|'.join('File:' + f for f in files[i:i + 40])})
        norm = {n['to']: n['from'] for n in js.get('query', {}).get('normalized', [])}
        for p in js.get('query', {}).get('pages', {}).values():
            ii = p.get('imageinfo'); t = p.get('title', '')
            if ii: out[norm.get(t, t)[5:]] = ii[0]['url']
    return out


def main():
    page, names = sys.argv[1], sys.argv[2:]
    league = page.split('/')[0]
    TJ = json.load(open(D('teams.json'), encoding='utf8')); PJ = json.load(open(D('players.json'), encoding='utf8'))
    have_t = {t['id'] for t in TJ['teams']}; have_p = {p['id'] for p in PJ['players']}
    roster = cargo('TournamentPlayers', 'Team,Link,Role', 'OverviewPage="%s" AND %s' % (page, inlist('Team', names)))
    teams = {t['OverviewPage']: t for t in cargo('Teams', 'Name,OverviewPage,Short,Location,Image,RosterPhoto', inlist('OverviewPage', names))}
    links = sorted({r['Link'] for r in roster})
    players = {p['OverviewPage'].lower(): p for p in cargo('Players', 'ID,OverviewPage,Name,NativeName,Country,NationalityPrimary,Birthdate,Role,Contract', inlist('OverviewPage', links))} if links else {}
    imgs = cargo('PlayerImages', 'FileName,Link,Tournament,IsProfileImage,SortDate', inlist('Link', links)) if links else []
    yr = lambda r: max([0] + [int(y) for y in re.findall(r'20\d\d', '%s %s' % (r.get('Tournament', ''), r.get('FileName', '')))])
    best = {}
    for r in imgs:
        k = (r['IsProfileImage'] == '1', yr(r), r.get('SortDate') or '')
        if r['Link'] not in best or k > best[r['Link']][0]: best[r['Link']] = (k, r['FileName'])
    urls = image_urls([t.get('Image') for t in teams.values()] + [t.get('RosterPhoto') for t in teams.values()] + [v[1] for v in best.values()])
    nt = np_ = 0
    for n in names:
        tid = slug(n)
        if tid in have_t: print('이미 있음:', tid); continue
        t = teams.get(n, {})
        TJ['teams'].append({'id': tid, 'league': league, 'name': t.get('Name') or n, 'short': t.get('Short') or n[:4].upper(), 'city': t.get('Location') or '',
                            'logo': urls.get(t.get('Image')), 'photo': urls.get(t.get('RosterPhoto')), 'sourcePage': n, 'rosterFrom': page}); nt += 1
    for r in roster:
        pid = slug(r['Link'])
        if pid in have_p: continue
        p = players.get(r['Link'].lower(), {})
        role = ROLE.get(r['Role']) or ('COACH' if re.search('coach', r['Role'] or '', re.I) else ROLE.get(p.get('Role'), r['Role']))
        PJ['players'].append({'id': pid, 'team': slug(r['Team']), 'name': p.get('ID') or r['Link'], 'realName': (p.get('Name') or '').replace('&nbsp;', ' ').strip(), 'nativeName': p.get('NativeName') or '',
                              'role': role, 'nation': p.get('NationalityPrimary') or p.get('Country') or '', 'birthdate': p.get('Birthdate') or None, 'contractEnd': p.get('Contract') or None,
                              'photo': urls.get(best.get(r['Link'], (0, None))[1]), 'sourcePage': r['Link']}); have_p.add(pid); np_ += 1
    json.dump(TJ, open(D('teams.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=2)
    json.dump(PJ, open(D('players.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=2)
    # 일정 템플릿: X:팀이름 → T:팀id
    tf = D('season-template.json'); s = open(tf, encoding='utf8').read(); k = 0
    for n in names:
        a, b = json.dumps('X:' + n), json.dumps('T:' + slug(n)); k += s.count(a); s = s.replace(a, b)
    open(tf, 'w', encoding='utf8').write(s)
    print('팀 %d · 인원 %d 추가, 일정 토큰 %d개 연결' % (nt, np_, k))


if __name__ == '__main__':
    main()
