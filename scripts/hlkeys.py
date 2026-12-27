#!/usr/bin/env python3
"""hlkeys.py - guarantee a highlights.json key for every match that has finished.

Why (parent, 27 Dec 2026): a match that kicks off after the fixtures build has no key in
highlights.json at all, so when its official summary appears there is nowhere to put it and the
card silently keeps no button (Coventry, ENPPI, Man Utd). Every finished match must have a key,
even an empty one; the highlights pass fills it in later.

Usage: python3 scripts/hlkeys.py <fixtures.json> <highlights.json> <365-games.json>
  365-games.json = the daily webws.365scores.com/web/games list (English team names + kickoff).
Prints how many keys it added. Never touches an existing key.
"""
import json, sys, datetime

def load(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)

def main():
    if len(sys.argv) < 4:
        print('usage: hlkeys.py <fixtures.json> <highlights.json> <365-games.json>')
        return 2
    fx = load(sys.argv[1])
    hl = load(sys.argv[2])
    games = load(sys.argv[3]).get('games') or []
    by_gid = {}
    for g in games:
        try:
            by_gid[int(g['id'])] = g
        except (KeyError, TypeError, ValueError):
            continue
    matches = hl.setdefault('matches', {})
    added = 0
    for key, fxr in (fx.get('fixtures') or {}).items():
        live = fxr.get('live') or {}
        if live.get('status') != 'finished':
            continue
        gid = fxr.get('gid') or live.get('gid')
        if not gid:
            print('  skip (no gid):', key)
            continue
        gid = int(gid)
        if str(gid) in matches:
            continue
        g = by_gid.get(gid)
        if not g:
            print('  skip (not in the 365 list):', gid)
            continue
        def score(side):
            v = (g.get(side) or {}).get('score')
            try:
                return int(v)
            except (TypeError, ValueError):
                return None
        st = g.get('startTime')
        try:
            t = int(datetime.datetime.fromisoformat(st).timestamp() * 1000)
        except (TypeError, ValueError):
            t = None
        matches[str(gid)] = {
            'he': (g.get('homeCompetitor') or {}).get('name'),
            'ae': (g.get('awayCompetitor') or {}).get('name'),
            'hs': score('homeCompetitor'),
            'as': score('awayCompetitor'),
            't': t,
        }
        added += 1
        print('  key added:', gid, matches[str(gid)]['he'], '-', matches[str(gid)]['ae'])
    with open(sys.argv[2], 'w', encoding='utf-8') as f:
        json.dump(hl, f, ensure_ascii=False, separators=(',', ':'))
    print('hlkeys: %d key(s) added, %d match keys total' % (added, len(matches)))
    return 0

if __name__ == '__main__':
    sys.exit(main())
