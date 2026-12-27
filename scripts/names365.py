#!/usr/bin/env python3
"""names365.py - force every fixture's team names to 365's own Arabic names.

Parent, 28 Dec 2026: team names on the cards must be 365's Arabic names on every card, not the
spelling a press source used. fixtures.json keeps the names a source gave it (beIN guide rows,
kooora article rows), so this rewrites home/away from the 365 games list by gid. The match key is
left alone: events.py and hlkeys.py join on gid, and the key is only an internal identifier.

Usage: python3 scripts/names365.py <fixtures.json> <365-games-arabic.json>
  365-games-arabic.json = webws.365scores.com/web/games?...&langId=27 for the same day.
Prints each rename; exits 0 even when nothing changed.
"""
import json, sys

def main():
    if len(sys.argv) < 3:
        print('usage: names365.py <fixtures.json> <365-games-arabic.json>')
        return 2
    with open(sys.argv[1], encoding='utf-8') as f:
        fx = json.load(f)
    with open(sys.argv[2], encoding='utf-8') as f:
        games = json.load(f).get('games') or []
    by_gid = {}
    for g in games:
        try:
            by_gid[int(g['id'])] = g
        except (KeyError, TypeError, ValueError):
            continue
    renamed = 0
    for key, m in (fx.get('fixtures') or {}).items():
        gid = m.get('gid')
        if not gid:
            continue
        g = by_gid.get(int(gid))
        if not g:
            continue
        home = (g.get('homeCompetitor') or {}).get('name')
        away = (g.get('awayCompetitor') or {}).get('name')
        if not home or not away:
            continue
        if m.get('home') != home or m.get('away') != away:
            print('  rename:', gid, m.get('home'), '->', home, '|', m.get('away'), '->', away)
            m['home'], m['away'] = home, away
            renamed += 1
    with open(sys.argv[1], 'w', encoding='utf-8') as f:
        json.dump(fx, f, ensure_ascii=False, indent=1)
    print('names365: %d fixture(s) renamed, %d fixtures checked' % (renamed, len(fx.get('fixtures') or {})))
    return 0

if __name__ == '__main__':
    sys.exit(main())
