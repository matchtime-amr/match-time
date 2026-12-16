// Merge fresh RSS feed items into the live highlights.json without losing the matches map.
// Usage (from /downloads/mv): node merge.mjs /tmp/hl-feed.json
// Permanent blocked ids live in scripts/strip.json so they survive a workspace reset.
import fs from 'fs';

const live = JSON.parse(fs.readFileSync('highlights.json', 'utf8'));
const feed = JSON.parse(fs.readFileSync(process.argv[2] || '/tmp/hl-feed.json', 'utf8'));
let BLOCKED = new Set();
try { BLOCKED = new Set(JSON.parse(fs.readFileSync('/downloads/mv/strip.json', 'utf8'))); } catch {}
try { for (const id of JSON.parse(fs.readFileSync('/downloads/mv/strip.extra.json', 'utf8'))) BLOCKED.add(id); } catch {}

const have = new Map((live.items || []).map(i => [i.v, i]));
let added = 0;
for (const it of (feed.items || [])) {
  if (!it || !it.v || BLOCKED.has(it.v)) continue;
  if (!have.has(it.v)) { have.set(it.v, it); added++; }
}
live.items = [...have.values()].filter(i => !BLOCKED.has(i.v));

let cleared = 0;
for (const m of Object.values(live.matches || {})) {
  for (const f of ['highlights_video', 'short_video']) {
    if (m[f] && BLOCKED.has(m[f])) { m[f] = null; cleared++; }
  }
}
live.generated = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
fs.writeFileSync('highlights.json', JSON.stringify(live));
console.log('feed', (feed.items || []).length, 'added', added, 'items', live.items.length,
            'matches', Object.keys(live.matches || {}).length, 'blocked-cleared', cleared);
