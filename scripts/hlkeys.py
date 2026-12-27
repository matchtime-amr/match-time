#!/usr/bin/env python3
"""hlkeys.py - guarantee a highlights.json key for every match that has finished.

Why (parent, 27 Dec 2026): a match with no key in highlights.json has nowhere to hold its summary,
so a finished match can sit with no button even when the official summary exists (Coventry, ENPPI,
Man Utd). Parent, 28 Dec 00:38: the first version only read today's fixtures.json, so matches that
finished just before the midnight rollover were already gone and never got a key. This version reads
the 365 games lists directly, for as many days as you pass, and keys every finished game it finds.

Usage: python3 scripts/hlkeys.py <highlights.json> <365-games.json> [<365-games.json> ...]
  365-games.json = webws.365scores.com/web/games?...&langId=1 for the day(s) you want covered
  (pass today and yesterday; the English names are what the app matches item titles against).
Existing keys are never touched. Prints what it added.
"""
import json, sys, datetime

FINISHED_TEXT = ('انتهت', 'Ended', 'Finished', 'FT', 'After Penalties', 'After Extra Time')

def is_finished(g):
    try:
        if int(g.get('statusGroup')) == 4:
            return True
    except (TypeError, ValueError):
        pass
    return (g.get('statusText') or '') in FINISHED_TEXT

def main():
    if len(sys.argv) < 3:
        print('usage: hlkeys.py <highlights.json> <365-games.json> [<365-games.json> ...]')
        return 2
    hl_path = sys.argv[1]
    with open(hl_path, encoding='utf-8') as f:
        hl = json.load(f)
    matches = hl.setdefault('matches', {})
    added = 0
    seen = set()
    for path in sys.argv[2:]:
        with open(path, encoding='utf-8') as f:
            games = json.load(f).get('games') or []
        for g in games:
            try:
                gid = int(g['id'])
            except (KeyError, TypeError, ValueError):
                continue
            if gid in seen or not is_finished(g):
                continue
            seen.add(gid)
            if str(gid) in matches:
                continue
            home = (g.get('homeCompetitor') or {})
            away = (g.get('awayCompetitor') or {})
            def score(side):
                try:
                    return int(side.get('score'))
                except (TypeError, ValueError):
                    return None
            try:
                t_ms = int(datetime.datetime.fromisoformat(g.get('startTime')).timestamp() * 1000)
            except (TypeError, ValueError):
                t_ms = None
            matches[str(gid)] = {
                'he': home.get('name'),
                'ae': away.get('name'),
                'hs': score(home),
                'as': score(away),
                't': t_ms,
            }
            added += 1
            print('  key added:', gid, matches[str(gid)]['he'], '-', matches[str(gid)]['ae'])
    with open(hl_path, 'w', encoding='utf-8') as f:
        json.dump(hl, f, ensure_ascii=False, separators=(',', ':'))
    print('hlkeys: %d key(s) added, %d match keys total, %d finished games scanned'
          % (added, len(matches), len(seen)))
    return 0

if __name__ == '__main__':
    sys.exit(main())
