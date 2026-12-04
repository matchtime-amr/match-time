// Fetch latest videos from official league YouTube channels (RSS, no key) -> public/highlights.json
// Usage: node highlights.mjs [out.json]   (Node 18+, no packages, no login, ~15 s). Writes highlights.json in the current folder, then upload it to the repo root like fixtures.json.
import fs from 'fs';
const CH = { 'Premier League': 'UCG5qGWdu8nIRZqJ_GgDwQ-w', 'LALIGA': 'UCTv-XvfzLX3i4IGWAm4sbmA', 'Serie A': 'UCBJeMCIeLQos7wacox4hmLQ', 'UEFA': 'UCyGa1YEx9ST66rYrJTGIKOw', 'Bundesliga': 'UC6UL29enLNe4mqwTfAyeNuw' };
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
// keep only embeddable videos (oembed 200)
const ok = [];
for (const it of items) {
    if (/classic|best of|top \d|top goals|preview|press conference|\blive\b|training|inside|fantasy|fpl|reaction|interview|trailer|promo|build-?up|lineups?|behind the scenes|mic'?d/i.test(it.t)) continue;
    const r = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${it.v}&format=json`);
    if (r.status === 200) ok.push(it);
}
fs.writeFileSync(process.argv[2] || 'highlights.json', JSON.stringify({ generated: new Date().toISOString(), items: ok }));
console.log('videos', items.length, 'embeddable highlights', ok.length);
