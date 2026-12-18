#!/usr/bin/env python3
"""Match stats for Match Time.

Source: ESPN public scoreboard/summary API (site.api.espn.com).
Writes match["stats"] inside public/events.json, shape the app reads:
  {src, home:{possession,shots,shotsOnTarget,corners,fouls,offsides,yellow,red}, away:{...}}

Rules: every number comes from ESPN for that exact match; if ESPN has no real
stats for it (all-zero possession/shots) nothing is written; an existing stats
block is never erased; score must match before anything is taken.
"""
import json, sys, os, urllib.request, datetime

LEAGUE = {
    "649": "ksa.1",   # Saudi Pro League
    "78":  "tur.1",   # Süper Lig
    "17":  "ita.1",   # Serie A
    "25":  "ger.1",   # Bundesliga
    "11":  "egy.1",   # Egyptian Premier League
}
BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer/%s/%s"
CACHE = {}
UA = {"User-Agent": "Mozilla/5.0 (MatchTime refresh)"}

MAP = {
    "possession": "possessionPct",
    "shots": "totalShots",
    "shotsOnTarget": "shotsOnTarget",
    "corners": "wonCorners",
    "fouls": "foulsCommitted",
    "offsides": "offsides",
    "yellow": "yellowCards",
    "red": "redCards",
}


def get(url):
    if url in CACHE:
        return CACHE[url]
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=20) as r:
            CACHE[url] = json.load(r)
    except Exception as e:
        print("fetch fail", url.split("?")[0], e, file=sys.stderr)
        CACHE[url] = None
    return CACHE[url]


def num(v):
    try:
        f = float(str(v).strip())
    except Exception:
        return None
    return int(f) if f == int(f) else f


def scoreboard(league, dates):
    d = get(BASE % (league, "scoreboard") + "?dates=" + dates)
    return (d or {}).get("events", [])


def summary(league, event_id):
    return get(BASE % (league, "summary") + "?event=" + str(event_id))


def find_event(league, start, hs, as_):
    """Match our game to an ESPN event by kickoff time (and score when known)."""
    for delta in (0, 1, -1):
        day = (start + datetime.timedelta(days=delta)).strftime("%Y%m%d")
        for ev in scoreboard(league, day):
            try:
                ed = datetime.datetime.fromisoformat(ev["date"].replace("Z", "+00:00"))
            except Exception:
                continue
            if abs((ed - start).total_seconds()) > 20 * 60:
                continue
            comps = ev["competitions"][0]["competitors"]
            es = {c["homeAway"]: c.get("score") for c in comps}
            if hs is not None and hs >= 0 and as_ is not None and as_ >= 0:
                eh, ea = num(es.get("home")), num(es.get("away"))
                if eh != hs or ea != as_:
                    continue
            return ev
    return None


def side_stats(team_block):
    raw = {s.get("name"): s.get("displayValue") for s in team_block.get("statistics", [])}
    out = {}
    for k, espn_key in MAP.items():
        out[k] = num(raw.get(espn_key))
    return out


def real(st):
    """ESPN publishes all-zero possession/shots when it has no stats: treat as none."""
    pos = st.get("possession") or 0
    shots = st.get("shots") or 0
    return pos > 0 or shots > 0


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "/downloads/pwa/pwa/public/events.json"
    doc = json.load(open(path, encoding="utf-8"))
    matches = doc.get("matches", {})
    touched = []
    for key, m in matches.items():
        if m.get("status") not in ("live", "finished"):
            continue
        league = LEAGUE.get(str(m.get("comp")))
        if not league:
            continue
        try:
            start = datetime.datetime.fromisoformat(m["start"])
        except Exception:
            continue
        ev = find_event(league, start.astimezone(datetime.timezone.utc), m.get("hs"), m.get("as"))
        if not ev:
            print("no espn event:", key)
            continue
        sm = summary(league, ev["id"])
        if not sm:
            continue
        blocks = {t["team"]["displayName"]: t for t in (sm.get("boxscore") or {}).get("teams", [])}
        comps = ev["competitions"][0]["competitors"]
        names = {c["homeAway"]: c["team"]["displayName"] for c in comps}
        home = side_stats(blocks.get(names.get("home"), {}))
        away = side_stats(blocks.get(names.get("away"), {}))
        if not (real(home) and real(away)):
            print("espn has no real stats:", key)
            continue
        new = {"src": "ESPN", "home": home, "away": away}
        if m.get("stats") != new:
            m["stats"] = new
            touched.append(key)
            print("stats:", key, json.dumps(new, ensure_ascii=False))
    if touched:
        json.dump(doc, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("updated %d match(es) -> %s" % (len(touched), path))


if __name__ == "__main__":
    main()
