#!/usr/bin/env python3
"""Fallback channel source: a full syndication of Kooora's daily table.

Usage: python3 kooora_mirror.py <article-url> [fixtures.json]

Kooora's own article is sometimes not published yet at 00:05. Mirrors republish the same
table verbatim (they state the original source is Kooora). This parses the plain-text table
("match / time / channel / commentator") and adds any of today's 365 fixtures that are not
already in fixtures.json. Nothing is invented: a channel the table does not state stays out.
"""
import json, re, sys, urllib.request, datetime

sys.path.insert(0, '/downloads/mv')
from kooora_add2 import same_team  # noqa: E402

HEADERS = {
    'User-Agent': ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
                   '(KHTML, like Gecko) Chrome/126.0 Safari/537.36'),
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'ar,en;q=0.8',
}


def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=HEADERS), timeout=30).read().decode('utf-8', 'ignore')

URL = sys.argv[1]
FX = sys.argv[2] if len(sys.argv) > 2 else '/downloads/pwa/pwa/public/fixtures.json'
SRC = 'kooora.com — جدول مباريات اليوم (نسخة معاد نشرها)'
G365 = ('https://webws.365scores.com/web/games/?appTypeId=5&langId=27'
        '&timezoneName=Egypt%20Standard%20Time&userCountryId=59'
        '&competitions=552,7,11,17,25,35,572,573,649,78&startDate=<d>&endDate=<d>')

TIME = re.compile(r'^(\d{1,2}):(\d{2})\b')
ROW = re.compile(r'^\s*([^\d\n]{2,60}?)\s+-\s+([^\d\n]{2,60}?)\s*$')
SKIP = ('المباراة', 'الموعد', 'القنوات الناقلة', 'التعليق', 'شاهد', 'اشترك')


def rows_from_text(t):
    lines = [l.strip() for l in t.split('\n')]
    out = []
    for i, l in enumerate(lines):
        m = ROW.match(l)
        if not m or any(s in l for s in SKIP):
            continue
        # next non-empty line must be a kickoff time
        j = i + 1
        while j < len(lines) and not lines[j]:
            j += 1
        if j >= len(lines) or not TIME.match(lines[j]):
            continue
        k = j + 1
        while k < len(lines) and not lines[k]:
            k += 1
        ch = lines[k] if k < len(lines) else ''
        if not ch or TIME.match(ch) or any(s in ch for s in SKIP):
            continue
        cm = ''
        n = k + 1
        while n < len(lines) and not lines[n]:
            n += 1
        if n < len(lines):
            cand = lines[n]
            if cand and not TIME.match(cand) and not ROW.match(cand) and not cand.startswith('#') and not any(s in cand for s in SKIP):
                cm = cand
        out.append({'home': m.group(1).strip(), 'away': m.group(2).strip(), 'ch': ch.strip(), 'cm': cm.strip()})
    return out


def main():
    rows = rows_from_text(get(URL))
    d = datetime.datetime.now().strftime('%d/%m/%Y')
    games = json.loads(get(G365.replace('<d>', d))).get('games', [])
    fx = json.load(open(FX, encoding='utf-8'))
    fixtures = fx.setdefault('fixtures', {})
    added, skipped = [], []
    for r in rows:
        best, score = None, 0.0
        for g in games:
            h, a = g['homeCompetitor']['name'], g['awayCompetitor']['name']
            s = 1.0 if (same_team(r['home'], h) and same_team(r['away'], a)) else 0.0
            if s > score:
                best, score = g, s
        if not best or score < 1.0:
            skipped.append('%s - %s (no 365 match)' % (r['home'], r['away']))
            continue
        gh, ga = best['homeCompetitor']['name'], best['awayCompetitor']['name']
        k = '%s|%s|%s' % (best['competitionId'], gh, ga)
        if k in fixtures:
            skipped.append('%s - %s (already present)' % (gh, ga))
            continue
        fixtures[k] = {
            'src': 'editorial', 'from': SRC,
            'chs': [{'n': r['ch'], 'enc': None, 'lbl': None, 'sat': None, 'unv': False}],
            'commentator': None if r['cm'] in ('-', '', '—') else r['cm'],
            'commentator_src': None if r['cm'] in ('-', '', '—') else SRC,
            'comp': str(best['competitionId']),
            'home': gh, 'away': ga,
            'score_home': -1, 'score_away': -1,
            'status': 'upcoming',
            'gid': best['id'],
        }
        added.append('%s - %s | %s | %s' % (gh, ga, r['ch'], r['cm']))
    json.dump(fx, open(FX, 'w', encoding='utf-8'), ensure_ascii=False)
    print('rows parsed', len(rows), 'added', len(added), 'total fixtures', len(fixtures))
    for x in added:
        print('  +', x)
    for x in skipped[:12]:
        print('  -', x)


if __name__ == '__main__':
    main()
