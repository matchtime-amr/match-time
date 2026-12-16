#!/usr/bin/env python3
"""Attach 365Scores live match data (events, minute, score, game id) to fixtures.json
and write a standalone events.json snapshot.

Usage: python3 events.py [fixtures.json] [events.json]
Source: webws.365scores.com (same feed the fixtures schedule comes from). CORS is open,
so the UI can also poll it directly per game id.

Nothing is invented: a field the feed does not give stays null.
"""
import json, sys, urllib.request, urllib.error

FIX = sys.argv[1] if len(sys.argv) > 1 else '/downloads/pwa/pwa/public/fixtures.json'
EV = sys.argv[2] if len(sys.argv) > 2 else '/downloads/pwa/pwa/public/events.json'
API = ('https://webws.365scores.com/web/game/?appTypeId=5&langId=27'
       '&timezoneName=Egypt%20Standard%20Time&userCountryId=59&gameId=<gid>')
UA = {'User-Agent': 'Mozilla/5.0'}


def get(u):
    return json.load(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=25))


def status_of(g):
    grp = g.get('statusGroup')
    if grp == 4:
        return 'finished'
    if grp == 3:
        return 'live'
    if grp == 2:
        return 'upcoming'
    gt = g.get('gameTime')
    if isinstance(gt, (int, float)) and gt > 0:
        return 'finished' if gt >= 90 else 'live'
    return 'upcoming'


def num(v):
    if isinstance(v, (int, float)):
        return int(v)
    return -1


def build_events(g, names, home, away):
    out = []
    hs = as_ = 0
    for e in (g.get('events') or []):
        et = e.get('eventType') or {}
        name = et.get('name') or ''
        sub = et.get('subTypeName')
        if 'هدف' in name:
            if e.get('competitorId') == g.get('homeCompetitor', {}).get('id'):
                hs += 1
            else:
                as_ += 1
            typ = 'goal'
        elif 'صفراء' in name:
            typ = 'yellow'
        elif 'حمراء' in name:
            typ = 'red'
        elif name.lower().startswith('substitution') or 'تبديل' in name:
            typ = 'sub'
        elif name.lower() == 'woodwork' or 'عارضة' in name:
            typ = 'woodwork'
        else:
            typ = name or 'other'
        detail = []
        if typ == 'goal':
            detail.append('%d-%d' % (hs, as_))
        if sub:
            detail.append(sub)
        out.append({
            'minute': e.get('gameTimeDisplay') or None,
            'min': e.get('gameTime'),
            'type': typ,
            'team': home if e.get('competitorId') == g.get('homeCompetitor', {}).get('id') else away,
            'player': names.get(e.get('playerId')),
            'detail': ' · '.join(detail) if detail else None,
        })
    return out


def main():
    d = json.load(open(FIX, encoding='utf-8'))
    fx = d.get('fixtures') or {}
    out = {
        'generated': d.get('generated'),
        'day': d.get('day'),
        'src': '365scores.com',
        'api': {
            'game': API,
            'cors': 'access-control-allow-origin: *',
        },
        'matches': {},
    }
    matched = with_events = 0
    for k, f in fx.items():
        gid = f.get('gid')
        if not gid:
            continue
        try:
            g = get(API.replace('<gid>', str(gid))).get('game') or {}
        except (urllib.error.URLError, ValueError, KeyError) as ex:
            print('  ! %s: %s' % (k, ex))
            continue
        matched += 1
        names = {m['id']: m.get('name') for m in (g.get('members') or []) if m.get('id')}
        home = g.get('homeCompetitor', {}).get('name') or f.get('home')
        away = g.get('awayCompetitor', {}).get('name') or f.get('away')
        hs, as_ = num(g.get('homeCompetitor', {}).get('score')), num(g.get('awayCompetitor', {}).get('score'))
        evs = build_events(g, names, home, away)
        if evs:
            with_events += 1
        st = status_of(g)
        live = {
            'status': st,
            'statusText': g.get('statusText'),
            'minute': None if st == 'upcoming' else g.get('gameTime'),
            'score': {f.get('home'): hs, f.get('away'): as_},
            'events': evs,
        }
        f['live'] = live
        f['score_home'] = hs
        f['score_away'] = as_
        f['status'] = st
        out['matches'][k] = {
            'gid': gid,
            'comp': f.get('comp'),
            'home': f.get('home'),
            'away': f.get('away'),
            'hs': hs,
            'status': st,
            'statusText': g.get('statusText'),
            'minute': None if st == 'upcoming' else g.get('gameTime'),
            'score': {f.get('home'): hs, f.get('away'): as_},
            'events': evs,
            'as': as_,
            'start': g.get('startTime'),
        }
    out['generated'] = d.get('generated')
    d['updated'] = __import__('datetime').datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')
    json.dump(d, open(FIX, 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump(out, open(EV, 'w', encoding='utf-8'), ensure_ascii=False)
    print('events: %d of %d fixtures matched to 365 games; %d with events -> %s'
          % (matched, len(fx), with_events, EV))


if __name__ == '__main__':
    main()
