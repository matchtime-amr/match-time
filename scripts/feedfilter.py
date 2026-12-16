#!/usr/bin/env python3
"""Keep only real match-highlights items in highlights.json.

Usage: python3 feedfilter.py [highlights.json]

A missing video only means no button; a wrong video is the worst outcome, so this filter
is deliberately conservative: an item must look like a match highlights/report clip.
Nothing is invented, items are only dropped.
"""
import json, re, sys

P = sys.argv[1] if len(sys.argv) > 1 else 'highlights.json'

KEEP = re.compile(
    r'ملخص|أهداف|اهداف|هدف المباراة|هايلايت|highlights|highlight|resumen|zusammenfassung|'
    r'résumé|resume|extended highlights|match report|أهداف وملخص',
    re.I)
DROP = re.compile(
    r'تصريح|يتحدث|مؤتمر صحفي|كواليس|تشكيل|معاينة|بث مباشر|مباشر الآن|'
    r'interview|press conference|stemmen|stimmen|behind the scenes|training|تدريب|'
    r'top ?\d+|أفضل \d+|best of|skills|كلاسيك|classic match|mini match|'
    r'preview|prediction|توقعات|road to|draw|قرعة|awards|جوائز|'
    r'can .* recognise|you.?ve never seen|quiz|challenge|تحدي',
    re.I)
SCORE = re.compile(r'\d+\s*[-–:]\s*\d+')


def main():
    d = json.load(open(P, encoding='utf-8'))
    items = d.get('items') or []
    kept, dropped = [], 0
    seen = set()
    for it in items:
        v, t = it.get('v'), (it.get('t') or '')
        if not v or v in seen:
            dropped += 1
            continue
        if DROP.search(t):
            print('  drop:', it.get('ch'), '|', t[:90])
            dropped += 1
            continue
        if not KEEP.search(t) and not SCORE.search(t):
            dropped += 1
            continue
        seen.add(v)
        kept.append(it)
    d['items'] = kept
    json.dump(d, open(P, 'w', encoding='utf-8'), ensure_ascii=False)
    print('items kept', len(kept), 'dropped', dropped)


if __name__ == '__main__':
    main()
