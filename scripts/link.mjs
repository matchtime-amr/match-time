// link.mjs — attach an Egyptian-checker-approved video to a match card.
// Usage: node link.mjs <highlights.json> <matchId> <videoId> [shortId]
// Rule (parent, 20 Dec 02:20): nothing goes in here until the Egyptian playback check says it works.
// pick.mjs only proposes candidates; this script is the one place a link is written.
import fs from 'fs';
const [file, mid, vid, sid] = process.argv.slice(2);
if (!file || !mid || !vid) { console.log('usage: node link.mjs <highlights.json> <matchId> <videoId> [shortId]'); process.exit(1); }
const hl = JSON.parse(fs.readFileSync(file, 'utf8'));
hl.matches = hl.matches || {};
const m = hl.matches[mid];
if (!m) { console.log('no match', mid); process.exit(2); }
m.highlights_video = vid;
if (sid) m.short_video = sid;
fs.writeFileSync(file, JSON.stringify(hl));
console.log('linked', mid, m.he, m.hs + '-' + m.as, m.ae, '->', vid, sid ? ('| short ' + sid) : '');
