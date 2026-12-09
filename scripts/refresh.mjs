// Usage: node scripts/refresh.mjs rows.json  -> writes public/fixtures.json (per-match channels confirmed by beIN's official TV guide, today only).
// rows.json = LIVE rows scraped from https://www.beinsports.com/en-mena/tv-guide with the browser: [[channelName, 'Home vs Away - competition - week'], ...]
import fs from 'fs';

const COMPS = [552, 7, 11, 17, 25, 35, 572, 573, 649, 78];
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const E8 = 'يوتلسات 8 غرب', ES = 'سهيل سات 26 شرق';
const TABLE = [
  [E8, '11013 أفقي', ['1', '2', '3', 'XTRA 5', 'XTRA 7', 'MAX 2', 'MAX 3']],
  [E8, '11054 أفقي', ['', '4', '6', '8', 'XTRA 3', 'XTRA 8', 'MAX 5']],
  [E8, '12604 أفقي', ['4K', 'XTRA 1', 'XTRA 6', 'XTRA 9', 'MAX 1', 'MAX 4']],
  [E8, '12245 رأسي', ['5', '7', '9', 'MAX 6', 'XTRA 2', 'XTRA 4']],
  [ES, '10810 أفقي', ['1', '2', '3', '5', 'XTRA 1']],
  [ES, '10810 رأسي', ['8', 'MAX 1', 'MAX 6', 'XTRA 3', 'XTRA 4', 'XTRA 9']],
  [ES, '10850 رأسي', ['7', '9', '1 EN', '2 FR', 'XTRA 7', 'MAX 2']],
  [ES, '11390 رأسي', ['4', '6', '1 FR', '2 EN']],
  [ES, '10850 أفقي', ['', 'XTRA 2', 'XTRA 5', 'XTRA 6', 'XTRA 8', 'MAX 3', 'MAX 4', 'MAX 5']],
  [ES, '11310 أفقي', ['4K']],
];
const BANNED_CH = /beIN/i; // beIN SPORTS محجوب في مصر وممنوع نهائياً - قنواته بتتشال قبل النشر
const key = (name) => name.replace(/^beIN\s*(SPORTS)?\s*/i, '').trim().toUpperCase().replace(/^(EN|FR)\s*(\d)$/, '$2 $1');
function satFor(name) {
  const k = key(name);
  const out = [];
  for (const [sat, f, list] of TABLE) if (list.some(x => x.toUpperCase() === k)) out.push(`${sat} · ${f} · 27500 · 2/3`);
  return out.join(' | ') || 'التردد مش مكتوب';
}

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/\bman\b/g, 'manchester').replace(/\butd\b/g, 'united')
  .replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
  .filter(t => t && !['fc', 'cf', 'ac', 'as', 'sc', 'afc', 'ss', 'ssc', 'us', 'club', 'de', 'the', 'cd', 'ud', 'rc', 'sv', 'fk', 'sk', 'as', 'og', 'a', 's'].includes(t));
function same(a, b) {
  const A = norm(a), B = norm(b); if (!A.length || !B.length) return false;
  const [s, l] = A.length <= B.length ? [A, B] : [B, A];
  const hit = s.filter(t => l.some(u => u === t || (t.length > 4 && (u.startsWith(t) || t.startsWith(u))))).length;
  return hit / s.length >= 0.6;
}

function fmt(d) { const p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`; }
async function games(lang) {
  const now = new Date();
  const u = new URL('https://webws.365scores.com/web/games/');
  Object.entries({ appTypeId: '5', langId: String(lang), timezoneName: 'Egypt Standard Time', userCountryId: '59', competitions: COMPS.join(','), startDate: fmt(now), endDate: fmt(new Date(now.getTime() + 2 * 86400000)) }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u); const j = await r.json();
  return (j.games || []).filter(g => COMPS.includes(g.competitionId));
}

const [ar, en] = await Promise.all([games(27), games(1)]);
const enById = new Map(en.map(g => [g.id, g]));
const todayCairo = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());

const rows = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); // [[channel, title], ...] scraped from the beIN guide LIVE rows

const byMatch = new Map();
for (const [ch, title] of rows) {
  const m = title.split(' - ')[0].split(' vs ');
  if (m.length !== 2) continue;
  const k = m[0].trim() + '|' + m[1].trim();
  if (!byMatch.has(k)) byMatch.set(k, { home: m[0].trim(), away: m[1].trim(), chans: new Set() });
  byMatch.get(k).chans.add(ch);
}

const fixtures = {};
for (const g of ar) {
  if (new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(g.startTime)) !== todayCairo) continue;
  const e = enById.get(g.id); if (!e) continue;
  for (const v of byMatch.values()) {
    if (same(e.homeCompetitor.name, v.home) && same(e.awayCompetitor.name, v.away)) {
      const chs = [...v.chans].filter(n => !BANNED_CH.test(n)).map(n => ({
        n, enc: 'enc', lbl: 'مشفرة · Irdeto', sat: satFor(n),
        unv: /4K|EN|FR/i.test(n) && !/^beIN SPORTS \d$/.test(n),
      }));
      fixtures[`${g.competitionId}|${g.homeCompetitor.name}|${g.awayCompetitor.name}`] = chs.length
        ? { src: 'official', from: 'جدول beIN الرسمي', chs }
        : { src: null, from: null, chs: [] };
    }
  }
}
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/fixtures.json', JSON.stringify({ generated: new Date().toISOString(), day: todayCairo, fixtures }, null, 1));
console.log('usage: node scripts/refresh.mjs rows.json; beIN rows', rows.length, 'matches in guide', byMatch.size, 'fixtures matched', Object.keys(fixtures).length);
