// Guard: a refresh cycle must publish fixtures.json and highlights.json together.
// Usage: node scripts/hlcheck.mjs [dir]        (dir defaults to '.')
// Exit 1 = do not commit: highlights.json is missing or older than fixtures.json.
// Why (24 Dec 2026): two evening cycles committed fixtures.json alone and left highlights.json from the
// day before, so finished Egyptian-league matches sat on the site with no «شوف الملخص» button while the
// official summaries were already on YouTube. Run this right before every commit, in the same folder.
import fs from 'fs';
const dir = process.argv[2] || '.';
const rd = f => { try { return JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')); } catch { return null; } };
const rd2 = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const t = s => { const n = new Date(s || 0).getTime(); return isFinite(n) ? n : 0; };
const hh = ms => ms ? new Date(ms).toISOString().replace('.000Z', 'Z') : 'never';
const fx = rd('fixtures.json'), hl = rd('highlights.json');

// Link-count guard (parent, 27 Dec 02:31): a rebuild must never drop a link that was already confirmed.
// Usage: node scripts/hlcheck.mjs <dir> [previous-highlights.json]
// If the previous file is given and the new one has fewer linked matches, refuse.
const prevPath = process.argv[3];
if (prevPath) {
  const prev = rd2(prevPath);
  if (prev) {
    const count = d => Object.values((d && d.matches) || {}).filter(m => m && (m.highlights_video || m.short_video)).length;
    const before = count(prev), after = count(hl);
    console.log('linked matches: previous', before, '-> now', after);
    if (after < before) {
      console.error(`FAIL: the rebuild dropped ${before - after} linked match(es) (${before} -> ${after}).`);
      console.error('      Start the build from the published highlights.json and merge on top of it.');
      process.exit(1);
    }
  }
}

if (!hl) { console.error('FAIL: highlights.json missing or unreadable — run highlights.mjs before committing'); process.exit(1); }
const hlGen = t(hl.generated);
const items = hl.items || [], matches = hl.matches || {};
console.log('highlights.json generated', hh(hlGen), '| items', items.length, '| linked matches', Object.values(matches).filter(m => m && m.highlights_video).length);

if (!fx) { console.log('no fixtures.json here — nothing to compare, highlights-only commit is fine'); process.exit(0); }
const fxGen = t(fx.generated);
console.log('fixtures.json  generated', hh(fxGen), '| fixtures', Object.keys(fx.fixtures || {}).length);

if (hlGen < fxGen) {
  console.error(`FAIL: highlights.json (${hh(hlGen)}) is older than fixtures.json (${hh(fxGen)}).`);
  console.error('      Refresh the highlights in this same cycle, then commit both files together.');
  process.exit(1);
}
// Today's finished matches that still have no link are not a failure on their own (a summary may not exist
// yet), but they must be visible in the cycle log so nobody reports a clean run over them.
const day = fx.day;
const today = new Date().toISOString().slice(0, 10);
const stale = Object.entries(matches).filter(([, m]) => m && m.t && new Date(m.t).toISOString().slice(0, 10) === day && !m.highlights_video);
console.log(`fixtures day ${day}${day === today ? ' (today)' : ''} | finished matches without a link in highlights.json: ${stale.length}`);

// Missing-key guard (parent, 27 Dec 22:36): a finished match with no key at all in highlights.json is
// invisible to the count above, so its summary can never be linked (Coventry, ENPPI, Man Utd on 27 Dec).
// Warn for every fixture that finished more than 90 minutes ago and has no key: run scripts/hlkeys.py.
const ninetyMin = 90 * 60 * 1000;
const noKey = [];
for (const [k, f] of Object.entries(fx.fixtures || {})) {
  const live = f && f.live ? f.live : null;
  if (!live || live.status !== 'finished') continue;
  const gid = f.gid || live.gid;
  if (!gid) continue;
  const kick = t(f.start || live.start);
  const age = kick ? Date.now() - kick : Infinity;
  if (age < ninetyMin) continue;
  if (!matches[String(gid)]) noKey.push(`${gid} ${f.home || ''} - ${f.away || ''}`.trim());
}
if (noKey.length) {
  // Parent, 28 Dec 00:38: a warning is not enough - block the publish until hlkeys has run.
  console.error(`FAIL: ${noKey.length} finished match(es) have no key in highlights.json.`);
  for (const n of noKey) console.error('  ', n);
  console.error('      Run scripts/hlkeys.py on today and yesterday 365 lists, then rebuild the highlights.');
  process.exit(1);
} else {
  console.log('key guard: every finished match has a key in highlights.json');
}
console.log('OK: fixtures and highlights are from the same cycle');
