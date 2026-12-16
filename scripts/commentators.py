#!/usr/bin/env python3
"""Merge Kooora's daily 'matches today + commentators' table into fixtures.json.
Usage: python3 commentators.py <article-url> [fixtures.json]

Only fills a commentator that the article states, matched to an existing fixture by team
names. Never types a name, never overwrites an existing commentator.
"""
import json, re, sys, urllib.request

sys.path.insert(0, '/downloads/mv')
from kooora_add2 import article_rows, get, same_team, SRC  # noqa: E402

URL = sys.argv[1]
FX = sys.argv[2] if len(sys.argv) > 2 else '/downloads/pwa/pwa/public/fixtures.json'


def main():
    rows = article_rows(get(URL))
    d = json.load(open(FX, encoding='utf-8'))
    fx = d.get('fixtures') or {}
    setn = 0
    for k, f in fx.items():
        h, a = f.get('home') or '', f.get('away') or ''
        for r in rows:
            if same_team(r['home'], h) and same_team(r['away'], a) and r['cm'] not in ('-', '', '—'):
                if f.get('commentator') != r['cm']:
                    print('   %s %s vs %s => %s :: %s' % (f.get('comp'), h, a, k, r['cm']))
                f['commentator'] = r['cm']
                f['commentator_src'] = SRC
                setn += 1
                break
    json.dump(d, open(FX, 'w', encoding='utf-8'), ensure_ascii=False)
    print('commentators set: %d of %d' % (setn, len(fx)))


if __name__ == '__main__':
    main()
