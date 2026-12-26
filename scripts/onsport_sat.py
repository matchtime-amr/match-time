#!/usr/bin/env python3
"""Fill verified ON Sport tuning data on fixtures whose channel is ON Sport / Max / Plus.

Source of the data (checked 23 Dec 2026, parent approved the wording):
  LyngSat per service - On-Sport / On-Sport-Max / On-Sport-Plus pages:
    Nilesat 201 · 7.0°W · 11977 V · DVB-S · SR 27500 · FEC 5/6 (HD)
    Nilesat 201 · 7.0°W · 12015 V · DVB-S · SR 27500 · FEC 5/6 (SD)
    encryption column empty = clear
  KingOfSat search "ON Sport": all three services on 11976.80 V and 12015.00 V, marked Clear.

Only the two Nilesat transponders are recorded: no picture quality, no other satellites
(the parent asked to leave out anything the sources do not agree on).

Usage: python3 onsport_sat.py [fixtures.json]
"""
import json
import re
import sys

FX = sys.argv[1] if len(sys.argv) > 1 else '/downloads/pwa/pwa/public/fixtures.json'
SAT = 'نايل سات 201 · 11977 رأسي · 27500 · 5/6 | نايل سات 201 · 12015 رأسي · 27500 · 5/6'

# normalized service name -> canonical display name
NAMES = {
    'on sport': 'ON Sport',
    'on sport plus': 'ON Sport Plus',
    'on sport max': 'ON Sport Max',
}


# Arabic spellings the press sources use for the same services (26 Dec: Kooora wrote
# them in Arabic, so the Latin-only key() never matched and the rows lost their tuning data).
ARABIC = {
    'أون سبورت': 'ON Sport',
    'اون سبورت': 'ON Sport',
    'أون سبورت ماكس': 'ON Sport Max',
    'اون سبورت ماكس': 'ON Sport Max',
    'أون سبورت بلس': 'ON Sport Plus',
    'اون سبورت بلس': 'ON Sport Plus',
    'أون سبورت 1': 'ON Sport',
    'أون سبورت 2': 'ON Sport Max',
}


def key(name):
    raw = str(name or '').strip()
    if raw in ARABIC:
        return ARABIC[raw].lower()
    s = re.sub(r'[^a-z0-9 ]', ' ', raw.lower())
    s = re.sub(r'\bhd\b|\bsd\b', ' ', s)
    return ' '.join(s.split())


def main():
    d = json.load(open(FX, encoding='utf-8'))
    filled = 0
    for k, f in d.get('fixtures', {}).items():
        for ch in f.get('chs') or []:
            canon = NAMES.get(key(ch.get('n')))
            if not canon:
                continue
            if ch.get('n') != canon or ch.get('enc') != 'free' or ch.get('sat') != SAT:
                filled += 1
            ch['n'] = canon
            ch['enc'] = 'free'
            ch['sat'] = SAT
            ch['unv'] = False
    json.dump(d, open(FX, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('onsport_sat: tuned %d channel rows' % filled)


if __name__ == '__main__':
    main()
