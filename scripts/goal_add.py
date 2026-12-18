#!/usr/bin/env python3
"""Add today's matches from Kooora's daily table, with tolerant Arabic name matching.
Usage: python3 kooora_add2.py <article-url> [fixtures.json]
Source of channel/commentator is the Kooora article only. No encryption/satellite guessing.
"""
import json, re, sys, difflib, urllib.request

URL = sys.argv[1]
FX = next((a for a in sys.argv[2:] if not a.startswith('--')), '/downloads/pwa/pwa/public/fixtures.json')
UA = {'User-Agent': 'Mozilla/5.0'}
SRC = 'goal.com — جدول مباريات اليوم (القنوات والمعلقين)'
G365 = ('https://webws.365scores.com/web/games/?appTypeId=5&langId=27'
        '&timezoneName=Egypt%20Standard%20Time&userCountryId=59'
        '&competitions=552,7,11,17,25,35,572,573,649,78'
        '&startDate=<d>&endDate=<d>')
ALIAS = {'لو افر': 'لوهافر', 'ابسويتش تاون': 'ايبسويتش تاون',
         'اوجسبورج': 'اوغسبورغ', 'الفيرسبيرج': 'الفيرسبيرغ'}


def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30).read().decode('utf-8', 'ignore')


def norm(s):
    s = re.sub(r'[\u064B-\u0652\u0640]', '', s)
    s = re.sub(r'[أإآ]', 'ا', s)
    s = s.replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
    s = re.sub(r'[^\w\u0600-\u06FF ]', ' ', s)
    s = re.sub(r'(.)\1+', r'\1', s)
    return ' '.join(s.split())


def toksub(a, b):
    A, B = norm(a).split(), norm(b).split()
    if not A or not B:
        return False
    S, L = (A, B) if len(A) <= len(B) else (B, A)
    if len(' '.join(S)) < 3:
        return False
    return all(any(t == u or (len(t) > 3 and (u.startswith(t) or t.startswith(u))) for u in L) for t in S)


def same_team(a, b):
    return toksub(ALIAS.get(norm(a), a), ALIAS.get(norm(b), b))


def article_rows(html):
    out = []
    for row in re.findall(r'<tr[^>]*>(.*?)</tr>', html, re.S):
        cells = [re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', c)).strip()
                 for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', row, re.S)]
        if len(cells) < 3:
            continue
        if cells[0] in ('المباراة', ''):
            continue
        if len(cells) == 3:
            cells = cells + ['']
        m = re.split(r'\s+-\s+|\s+–\s+', cells[0])
        if len(m) != 2:
            continue
        out.append({'home': m[0].strip(), 'away': m[1].strip(), 'ch': cells[2].strip(), 'cm': cells[3].strip()})
    return out


def today_games():
    import datetime
    d = datetime.datetime.now().strftime('%d/%m/%Y')
    j = json.loads(get(G365.replace('<d>', d)))
    return j.get('games', [])


def main():
    rows = article_rows(get(URL))
    games = today_games()
    d = json.load(open(FX, encoding='utf-8'))
    fx = d.setdefault('fixtures', {})
    added, skipped = [], []
    for r in rows:
        best, score = None, 0.0
        for g in games:
            h, a = g['homeCompetitor']['name'], g['awayCompetitor']['name']
            s = 0.0
            if same_team(r['home'], h) and same_team(r['away'], a):
                s = 1.0
            elif same_team(r['home'], a) and same_team(r['away'], h):
                s = 0.6
            if s > score:
                best, score = g, s
        if not best or score < 1.0:
            skipped.append('%s vs %s (no match, best %.2f)' % (r['home'], r['away'], score))
            continue
        gh, ga = best['homeCompetitor']['name'], best['awayCompetitor']['name']
        k = '%s|%s|%s' % (best['competitionId'], gh, ga)
        if k in fx:
            # fill a missing channel/commentator on an existing fixture, never overwrite one
            f = fx[k]
            if not f.get('chs') and r['ch']:
                f['chs'] = [{'n': r['ch'], 'enc': None, 'lbl': None, 'sat': None, 'unv': False}]
            if not f.get('commentator') and r['cm'] not in ('-', '', '—'):
                f['commentator'] = r['cm']
                f['commentator_src'] = SRC
            skipped.append('%s vs %s (already present)' % (gh, ga))
            continue
        fx[k] = {
            'src': 'goal', 'from': SRC,
            'chs': [{'n': r['ch'], 'enc': None, 'lbl': None, 'sat': None, 'unv': False}],
            'commentator': None if r['cm'] in ('-', '', '—') else r['cm'],
            'commentator_src': None if r['cm'] in ('-', '', '—') else SRC,
            'comp': str(best['competitionId']),
            'home': gh, 'away': ga,
            'score_home': -1, 'score_away': -1,
            'status': 'upcoming',
            'gid': best['id'],
        }
        added.append('%s vs %s | %s | %s' % (gh, ga, r['ch'], r['cm']))

    if '--fill-missing' in sys.argv:
        import datetime
        unv = [{'n': 'لسه مش متأكدة', 'enc': None, 'lbl': None, 'sat': None, 'unv': True}]
        for g in games:
            gh, ga = g['homeCompetitor']['name'], g['awayCompetitor']['name']
            k = '%s|%s|%s' % (g['competitionId'], gh, ga)
            if k in fx:
                continue
            fx[k] = {
                'src': 'editorial', 'from': '365scores — مباراة من غير مصدر قناة مؤكد',
                'chs': unv, 'commentator': None, 'commentator_src': None,
                'comp': str(g['competitionId']), 'home': gh, 'away': ga,
                'score_home': -1, 'score_away': -1, 'status': 'upcoming', 'gid': g['id'],
            }
            added.append('%s vs %s | (قناة غير مؤكدة)' % (gh, ga))
    json.dump(d, open(FX, 'w', encoding='utf-8'), ensure_ascii=False)
    print('added', len(added))
    for x in added:
        print('  +', x)
    for x in skipped:
        print('  -', x)
    print('total fixtures', len(fx))


if __name__ == '__main__':
    main()
