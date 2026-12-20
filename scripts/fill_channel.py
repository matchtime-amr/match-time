#!/usr/bin/env python3
"""fill_channel.py — set the channel (and commentator) of one fixture the automatic matchers missed.
Usage: python3 fill_channel.py <fixtures.json> "<home-ar>" "<away-ar>" "<channel>" ["<commentator>"] ["<source>"]
Only for a value read from an approved source (kooora / goal.com article). Never invent a channel.
"""
import json, sys
fx, home, away, ch = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
comm = sys.argv[5] if len(sys.argv) > 5 else ''
src = sys.argv[6] if len(sys.argv) > 6 else 'kooora'
d = json.load(open(fx, encoding='utf-8'))
hits = [k for k in d['fixtures'] if home in k and away in k]
if len(hits) != 1:
    print('expected exactly one match, got', len(hits), hits); sys.exit(1)
k = hits[0]
v = d['fixtures'][k]
v['src'] = src
v['chs'] = [{'n': ch, 'enc': None, 'lbl': None, 'sat': None, 'unv': False}]
if comm:
    v['commentator'] = comm
    v['commentator_src'] = 'kooora.com — جدول مباريات اليوم (القنوات والمعلقين)'
json.dump(d, open(fx, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('filled', k, '->', ch, '|', comm)
