// players.json builder: age + national team per athleteId.
// Source: English Wikipedia (search + page summary) and Wikidata (birth date, country for sport).
// Free, no API keys. Resumable: every athlete is looked up once and stored; nothing is invented -
// when the lookup is not confirmed the fields stay null.
//
// Usage:
//   node scripts/players.mjs                 # resolve up to 60 new players
//   node scripts/players.mjs --limit 120     # resolve up to 120 new players
//   node scripts/players.mjs --retry-nulls   # also retry players stored with null fields
//
// Players are taken from today's matches that already have lineups (starters only, 22 per match).

import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://matchtime-amr.github.io/match-time';
const UA = 'MatchTimeApp/1.0 (personal football fixtures app; contact adam.amr1620202@gmail.com)';
const ROOT = path.resolve(process.cwd());
const OUT = path.join(ROOT, 'public', 'players.json');
const args = process.argv.slice(2);
const LIMIT = Number((args[args.indexOf('--limit') + 1]) || 60) || 60;
const RETRY_NULLS = args.includes('--retry-nulls');
const DELAY = 120;
const BUDGET = Number((args[args.indexOf('--seconds') + 1]) || 80) * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function jget(url, tries = 3) {
    for (let i = 0; i < tries; i++) {
        try {
            const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
            if (r.ok) return await r.json();
            if (r.status === 404) return null;
        } catch { /* retry */ }
        await sleep(400 * (i + 1));
    }
    return null;
}

// ---------- collect athletes from today's games ----------
async function gameIds() {
    const ids = new Set();
    for (const f of ['events.json', 'fixtures.json']) {
        const j = await jget(`${SITE}/${f}?t=${Date.now()}`);
        if (!j) continue;
        const bag = j.matches || j.fixtures || {};
        for (const k of Object.keys(bag)) {
            const gid = bag[k] && bag[k].gid;
            if (gid) ids.add(gid);
        }
    }
    return [...ids];
}

async function startersOf(gid) {
    const url = `https://webws.365scores.com/web/game/?appTypeId=5&langId=1&timezoneName=Egypt%20Standard%20Time&userCountryId=59&gameId=${gid}`;
    const j = await jget(url);
    const g = j && j.game;
    if (!g) return [];
    const mem = {};
    for (const m of g.members || []) mem[m.id] = m;
    const out = [];
    for (const c of [g.homeCompetitor, g.awayCompetitor]) {
        const l = c && c.lineups;
        if (!l || !Array.isArray(l.members)) continue;
        for (const m of l.members) {
            if (m.statusText !== 'Starting') continue;
            const info = mem[m.id] || {};
            if (!info.athleteId) continue;
            out.push({ athleteId: String(info.athleteId), name: info.name || '', short: info.shortName || '', slug: info.nameForURL || '', club: c.name || '' });
        }
    }
    return out;
}

// ---------- Wikipedia / Wikidata ----------
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

async function wikiSearch(name) {
    const q = encodeURIComponent(`intitle:"${name}" footballer`);
    const j = await jget(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${q}&srlimit=6&format=json&origin=*`);
    return ((j && j.query && j.query.search) || []).map((r) => r.title);
}

const STOP = new Set(['fc', 'cf', 'sc', 'afc', 'ac', 'club', 'de', 'of', 'the', 'football', 'f.c.', 's.a.d', 'calcio']);
const toks = (x) => norm(x).split(' ').filter((t) => t && !STOP.has(t));
function clubMatch(a, b) {
    const A = toks(a), B = toks(b);
    if (!A.length || !B.length) return false;
    return A.some((t) => t.length > 3 && B.includes(t));
}

async function summary(title) {
    return jget(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`);
}

function nameMatches(wanted, title) {
    const w = norm(wanted).split(' ').filter(Boolean);
    const t = norm(title);
    if (!w.length) return false;
    const last = w[w.length - 1];
    return t.includes(last);
}

function isFootballer(desc, extract) {
    const s = `${desc || ''} ${extract || ''}`.toLowerCase();
    return /footballer|football player|soccer player|goalkeeper/.test(s);
}

async function clubLabels(qids) {
    if (!qids.length) return [];
    const j = await jget(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qids.slice(0, 40).join('|')}&props=labels&languages=en&format=json&origin=*`);
    const ents = (j && j.entities) || {};
    return Object.values(ents).map((e) => (e && e.labels && e.labels.en && e.labels.en.value) || '').filter(Boolean);
}

async function wikidata(qid) {
    const j = await jget(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=claims&format=json&origin=*`);
    const e = j && j.entities && j.entities[qid];
    if (!e || !e.claims) return {};
    const one = (p) => {
        const c = (e.claims[p] || [])[0];
        if (!c || !c.mainsnak || !c.mainsnak.datavalue) return null;
        return c.mainsnak.datavalue.value;
    };
    const bd = one('P569');
    const country = one('P1532') || one('P27');
    const clubs = (e.claims['P54'] || [])
        .map((c) => c && c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value && c.mainsnak.datavalue.value['id'])
        .filter(Boolean);
    return {
        bd: bd && bd.time ? bd.time.slice(1, 11) : null,
        countryQ: country && country['id'] ? country['id'] : null,
        clubs,
    };
}

async function countryName(qid) {
    const j = await jget(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=labels&languages=ar|en&format=json&origin=*`);
    const e = j && j.entities && j.entities[qid];
    const l = e && e.labels;
    if (!l) return null;
    return (l.ar && l.ar.value) || (l.en && l.en.value) || null;
}

async function resolve(p) {
    const wanted = p.name || p.slug.replace(/-/g, ' ');
    const titles = (await wikiSearch(wanted)).filter((t) => nameMatches(wanted, t));
    const exact = (t) => norm(t) === norm(wanted);
    titles.sort((a, b) => (exact(a) ? 0 : 1) - (exact(b) ? 0 : 1));
    for (const t of titles.slice(0, 4)) {
        const s = await summary(t);
        if (!s || s.type === 'disambiguation') continue;
        if (!isFootballer(s.description, s.extract)) continue;
        const qid = s.wikibase_item;
        if (!qid) continue;
        const wd = await wikidata(qid);
        // a page with a disambiguated title has to be confirmed by the club we know from the match feed
        let clubOk = true;
        if (!exact(t) && p.club) {
            const labels = await clubLabels(wd.clubs || []);
            clubOk = labels.some((l) => clubMatch(p.club, l));
        }
        if (!clubOk) continue;
        const bd = wd.bd || null;
        const team = wd.countryQ ? await countryName(wd.countryQ) : null;
        if (!bd && !team) continue;
        return { n: s.title, bd, team, src: `en.wikipedia.org/wiki/${encodeURIComponent(s.title.replace(/ /g, '_'))}` };
    }
    return null;
}

// ---------- main ----------
const store = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { generated: '', players: {} };
store.players = store.players || {};

const gids = await gameIds();
const want = new Map();
for (const gid of gids) {
    for (const p of await startersOf(gid)) if (!want.has(p.athleteId)) want.set(p.athleteId, p);
}

const pending = [...want.values()].filter((p) => {
    const cur = store.players[p.athleteId];
    if (!cur) return true;
    if (RETRY_NULLS && !cur.bd && !cur.team) return true;
    return false;
});

console.log(`games=${gids.length} starters=${want.size} stored=${Object.keys(store.players).length} pending=${pending.length}`);

function save() {
    store.generated = new Date().toISOString();
    store.count = Object.keys(store.players).length;
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify(store));
}

let done = 0, ok = 0;
const t0 = Date.now();
for (const p of pending.slice(0, LIMIT)) {
    if (Date.now() - t0 > BUDGET) break;
    const r = await resolve(p);
    store.players[p.athleteId] = r
        ? { n: r.n, bd: r.bd, team: r.team, src: r.src, at: new Date().toISOString().slice(0, 10) }
        : { n: p.name || p.slug, bd: null, team: null, src: null, at: new Date().toISOString().slice(0, 10) };
    if (r) ok++;
    done++;
    if (done % 5 === 0) save();
    await sleep(DELAY);
}

save();
console.log(`resolved=${done} confirmed=${ok} total=${store.count} remaining=${Math.max(0, pending.length - done)}`);
