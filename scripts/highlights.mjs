// Fetch latest videos from official league YouTube channels (RSS, no key) -> public/highlights.json
// Usage: node highlights.mjs [out.json]   (Node 18+, no packages, no login, ~15 s). Writes highlights.json in the current folder, then upload it to the repo root like fixtures.json.
import fs from 'fs';
const CH = { 'Premier League': 'UCG5qGWdu8nIRZqJ_GgDwQ-w', 'LALIGA': 'UCTv-XvfzLX3i4IGWAm4sbmA', 'Serie A': 'UCBJeMCIeLQos7wacox4hmLQ', 'UEFA': 'UCyGa1YEx9ST66rYrJTGIKOw', 'Bundesliga': 'UC6UL29enLNe4mqwTfAyeNuw',
  'Ligue 1': 'UCQsH5XtIc9hONE1BQjucM0g', 'Saudi Pro League': 'UCqXAWrjSgLb0EPa_icPt-pw', 'Süper Lig': 'UC8W51NTJvusqK0_BBVxqe8g', 'Egyptian Pro League': 'UCc6TnDj0mcXTXIP1YW-RHFg',
  // Egyptian league rights holders (added 24 Dec 2026 after two evening cycles published fixtures with no
  // highlights: the summaries come from Sports United = المتحدة للرياضة and the goals clips from ON Sport,
  // and neither channel was in this list, so Egyptian matches never got a link from the feed.)
  'Sports United': 'UCNyKhK1GI6CUbJ-BDtJ44DA', 'ON Sport': 'UCo2TvjBHS1BtyIkeGGTMe6w' };
const dec = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const items = [];
for (const [name, id] of Object.entries(CH)) {
    try {
        const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
        if (!r.ok) { console.error('FAIL', name, r.status); continue; }
        const x = await r.text();
        for (const e of x.split('<entry>').slice(1)) {
            const v = /<yt:videoId>([^<]+)/.exec(e)?.[1], t = /<title>([^<]*)/.exec(e)?.[1], p = /<published>([^<]+)/.exec(e)?.[1];
            if (v && t && p) items.push({ v, t: dec(t), p, ch: name });
        }
    } catch (e) { console.error('FAIL', name, String(e)); }
}
// Accumulate: keep previously found videos (RSS only shows the latest ~15 per channel), drop anything older than 9 days.
const out = process.argv[2] || 'highlights.json';
let old = [];
try { old = JSON.parse(fs.readFileSync(out, 'utf8')).items || []; }
catch (e) { try { old = (await (await fetch('https://matchtime-amr.github.io/match-time/highlights.json?x=' + Date.now())).json()).items || []; } catch (e2) { /* first run */ } }
const known = new Set(old.map((x) => x.v));
const ok = old.filter((x) => Date.now() - new Date(x.p).getTime() < 9 * 86400000);
for (const it of items) {
    if (known.has(it.v)) continue;
    if (/classic|best of|top \d|top goals|preview|press conference|\blive\b|training|inside|fantasy|fpl|reaction|interview|trailer|promo|build-?up|lineups?|behind the scenes|mic'?d|#shorts|\bshorts?\b|top arrêts|bangers/i.test(it.t)) continue;
    const r = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${it.v}&format=json`);
    if (r.status === 200) ok.push(it);
}
ok.sort((a, b) => new Date(b.p) - new Date(a.p));
fs.writeFileSync(out, JSON.stringify({ generated: new Date().toISOString(), items: ok }));
console.log('videos', items.length, 'embeddable highlights', ok.length);
