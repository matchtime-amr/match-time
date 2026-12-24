#!/usr/bin/env python3
"""Head-to-head, recent form, league table and top scorers from 365Scores.

Usage: python3 teams.py [fixtures.json] [teams.json]

Adds to every fixture:
  h2h  : {src, matches:[{date, comp, home, away, hs, as, winner}]}  (last 5 meetings, finished)
  form : {home:[{date, comp, opp, venue, score, res}], away:[...]}   (last 5 finished per team)

Writes teams.json: per team -> competitor id, league, table row, form, upcoming, last results,
and per league the top scorers table. Everything unknown stays null; nothing is invented.
"""
import json, sys, time, urllib.request, urllib.parse
from datetime import datetime, timedelta, timezone

FIX = sys.argv[1] if len(sys.argv) > 1 else '/downloads/pwa/pwa/public/fixtures.json'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/downloads/pwa/pwa/public/teams.json'
UA = {'User-Agent': 'Mozilla/5.0'}
BASE = 'https://webws.365scores.com/web/'
COMMON = {'appTypeId': '5', 'langId': '27', 'timezoneName': 'Egypt Standard Time', 'userCountryId': '59'}
SRC = '365scores.com'


def get(path, **params):
    q = dict(COMMON); q.update(params)
    url = BASE + path + '?' + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, headers=UA)
    return json.load(urllib.request.urlopen(req, timeout=30))


def d(dt):
    return dt.strftime('%d/%m/%Y')


def dmy(day):
    """'YYYY-MM-DD' -> 'DD/MM/YYYY' (365 needs DD/MM/YYYY; YYYY/MM/DD is parsed as garbage and falls back to 'today')"""
    return day[8:10] + '/' + day[5:7] + '/' + day[0:4]


def gm(g):
    """normalise a 365 game row"""
    h, a = g.get('homeCompetitor') or {}, g.get('awayCompetitor') or {}
    st = g.get('statusGroup')
    return {'id': g['id'], 'cid': g.get('competitionId'), 'comp': g.get('competitionDisplayName'),
            'date': (g.get('startTime') or '')[:10], 'status': st,
            'hid': h.get('id'), 'aid': a.get('id'), 'home': h.get('name'), 'away': a.get('name'),
            'hs': h.get('score'), 'as': a.get('score')}


def main():
    fx = json.load(open(FIX, encoding='utf-8'))
    day = fx['day']
    y, m, dd = int(day[:4]), int(day[5:7]), int(day[8:10])
    today = datetime(y, m, dd, tzinfo=timezone.utc)

    COMPS_ALL = ['552', '7', '11', '17', '25', '35', '572', '573', '649', '78']
    comps = sorted({k.split('|')[0] for k in fx['fixtures']} | set(COMPS_ALL))
    games = get('games/', competitions=','.join(comps), startDate=dmy(day),
                endDate=dmy(day)).get('games') or []
    ids = {}      # arabic name -> competitor id (from today's fixtures)
    for g in games:
        for side in ('homeCompetitor', 'awayCompetitor'):
            c = g.get(side) or {}
            if c.get('name') and c.get('id'):
                ids[c['name']] = c['id']

    # league table + top scorers, one call per competition
    tables, scorers = {}, {}
    for cid in comps:
        try:
            st = get('standings/', competitions=cid).get('standings') or []
            rows = (st[0].get('rows') if st else None) or []
            tables[cid] = {}
            for r in rows:
                c = r.get('competitor') or {}
                tables[cid][str(c.get('id'))] = {'pos': r.get('position'), 'team': c.get('name'),
                                                'played': r.get('gamePlayed'), 'pts': r.get('points'),
                                                'won': r.get('gamesWon'), 'drawn': r.get('gamesEven'),
                                                'lost': r.get('gamesLost'), 'gf': r.get('for'),
                                                'ga': r.get('against')}
        except Exception as e:
            print(f'  ! standings {cid}: {e}', file=sys.stderr)
            tables[cid] = {}
        try:
            s = get('stats/', competitions=cid).get('stats') or {}
            a = s.get('athletesStats')
            if isinstance(a, dict):
                tab = a.get('tables') or []
            elif isinstance(a, list):
                g0 = next((x for x in a if isinstance(x, dict) and x.get('id') == 1), None) or {}
                tab = [g0] if g0 else []
            else:
                tab = []
            rows = (tab[0].get('rows') if tab else None) or []
            out = []
            for r in rows[:5]:
                ent = r.get('entity') or {}
                goals = next((st.get('value') for st in (r.get('stats') or []) if st.get('typeId') == 1), None)
                team = (tables.get(cid, {}).get(str(ent.get('competitorId'))) or {}).get('team')
                out.append({'player': ent.get('name'), 'team': team, 'goals': goals})
            scorers[cid] = out
        except Exception as e:
            print(f'  ! stats {cid}: {e}', file=sys.stderr)
            scorers[cid] = None

    cache = {}

    def team_games(cid):
        if cid in cache:
            return cache[cid]
        gs = []
        try:
            gs += [gm(g) for g in (get('games/results/', competitors=cid, limit='40').get('games') or [])]
        except Exception as e:
            print(f'  ! results {cid}: {e}', file=sys.stderr)
        try:
            gs += [gm(g) for g in (get('games/', competitors=cid, startDate=dmy(day),
                                        endDate=d(today + timedelta(days=21))).get('games') or [])]
        except Exception as e:
            print(f'  ! upcoming {cid}: {e}', file=sys.stderr)
        seen, out = set(), []
        for g in gs:
            if g['id'] not in seen:
                seen.add(g['id']); out.append(g)
        cache[cid] = out
        return out

    teams = {}
    perfixture = {}
    for key, f in fx['fixtures'].items():
        cid, home, away = key.split('|')
        hid, aid = ids.get(home), ids.get(away)
        if not hid or not aid:
            perfixture[key] = {'h2h': None, 'form': None}
            continue
        hg, ag = team_games(hid), team_games(aid)

        def form_of(gs, me):
            fin = [g for g in gs if g['status'] == 4 and g['hs'] is not None]
            fin.sort(key=lambda g: g['date'])
            out = []
            for g in fin[-5:]:
                ishome = g['hid'] == me
                mine, theirs = (g['hs'], g['as']) if ishome else (g['as'], g['hs'])
                res = 'W' if mine > theirs else ('D' if mine == theirs else 'L')
                out.append({'date': g['date'], 'comp': g['comp'],
                            'opp': g['away'] if ishome else g['home'],
                            'venue': 'H' if ishome else 'A',
                            'score': f'{int(mine)}-{int(theirs)}', 'res': res})
            return out

        perfixture.setdefault(key, {})['form'] = {'src': SRC, 'home': form_of(hg, hid), 'away': form_of(ag, aid)}
        shared = {g['id']: g for g in hg} 
        h2h = [g for gid_, g in shared.items() if gid_ in {x['id'] for x in ag} and g['status'] == 4]
        h2h.sort(key=lambda g: g['date'])
        perfixture.setdefault(key, {})['h2h'] = {'src': SRC, 'scope': 'الموسم الحالي (365 بيدي آخر ٢٩ ماتش لكل فريق)',
                    'note': 'المواجهات الأقدم من الموسم الحالي مش متاحة من المصدر، فالقايمة ممكن تكون أقل من ٥',
                    'matches': [
            {'date': g['date'], 'comp': g['comp'], 'home': g['home'], 'away': g['away'],
             'hs': int(g['hs'] or 0), 'as': int(g['as'] or 0),
             'winner': (g['home'] if (g['hs'] or 0) > (g['as'] or 0) else
                        (g['away'] if (g['as'] or 0) > (g['hs'] or 0) else 'draw'))}
            for g in h2h[-5:]]}

        for name, tid in ((home, hid), (away, aid)):
            if name in teams:
                continue
            gs = team_games(tid)
            up = [g for g in gs if g['status'] in (1, 2) and g['date'] >= day]
            up.sort(key=lambda g: g['date'])
            teams[name] = {'src': SRC, 'competitorId': tid, 'league': (gs[0]['comp'] if gs else None),
                           'table': tables.get(cid, {}).get(str(tid)),
                           'form': form_of(gs, tid),
                           'upcoming': [{'date': g['date'], 'comp': g['comp'], 'home': g['home'],
                                         'away': g['away']} for g in up[:5]],
                           'results': form_of(gs, tid)}

    # keep every team we already published: today's fixtures cover only part of the leagues,
    # so a fresh build would drop the rest and empty their league tables in the app.
    try:
        live = json.load(urllib.request.urlopen(urllib.request.Request(
            'https://matchtime-amr.github.io/match-time/teams.json?x=' + str(int(time.time())), headers=UA), timeout=30))
        row_index = {}
        for cid, rows in (tables or {}).items():
            for comp_id, row in (rows or {}).items():
                row_index[str(comp_id)] = row
        added = 0
        for name, v in (live.get('teams') or {}).items():
            if name not in teams:
                teams[name] = v
                added += 1
        for name, v in teams.items():
            row = row_index.get(str(v.get('competitorId')))
            if row:
                v['table'] = row
        if added:
            print(f'  + merged {added} teams kept from the live file', file=sys.stderr)
    except Exception as e:
        print('  ! live teams merge skipped:', e, file=sys.stderr)

    out = {'generated': datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z'),
           'day': day, 'src': SRC, 'fixtures': perfixture, 'teams': teams,
           'leagues': {cid: {'table': tables.get(cid), 'topScorers': scorers.get(cid)} for cid in comps}}
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'teams: {len(teams)} teams, h2h on {sum(1 for v in perfixture.values() if (v.get("h2h") or {}).get("matches"))} fixtures -> {OUT}')


if __name__ == '__main__':
    main()
