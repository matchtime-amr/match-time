#!/usr/bin/env python3
"""approved_items.py — keep `items` limited to videos a human check already approved.
Usage: python3 approved_items.py <highlights.json>
Parent decision (20 Dec 04:00): the app auto-picks a video from `items` for any finished match with no
explicit link, so `items` must never contain a video that has not passed the Egyptian playback check.
Run this after merge.mjs and before pick.mjs, every cycle.
"""
import json, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'highlights.json'
d = json.load(open(p, encoding='utf-8'))
approved = set()
for m in d.get('matches', {}).values():
    for k in ('highlights_video', 'short_video'):
        if m.get(k):
            approved.add(m[k])
before = len(d.get('items', []))
d['items'] = [i for i in d.get('items', []) if i.get('v') in approved]
json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False)
print('items %d -> %d (approved ids %d)' % (before, len(d['items']), len(approved)))
