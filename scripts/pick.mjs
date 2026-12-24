// v14 (21 Dec, parent 02:59): beIN SPORTS YouTube accepted as a source (not geo-blocked in Egypt).
// v13 (20 Dec, parent 04:14): "رياضة ثمانية" accepted as a known Saudi sports outlet (same class as beIN/AD Sports),
// not a re-upload channel. Score with no dash ("Brentford 1 Newcastle United 4") + club channels like "U.S. Sassuolo Calcio".
// v12: never publish a stripped id inside items (auto-pick would use it).
// v10: no synthetic feed items (no invented titles or publish times).
// v9: strip.json is loaded from cwd first (robust to a workspace reset); see the rule in the comment below.
// v8: id-level rejections from scripts/strip.json + scripts/rejected.json are never proposed again (parent, 17 Dec).
// v6: the score must match the card in home-away order; a reversed score is rejected (parent, 14 Dec).
// v5: AD Sports (أبوظبي الرياضية) added as an official broadcaster on the parent's approval (13 Dec).
// v4: reject interview/statement clips in Arabic and German too (يتحدث / تصريح / Stimmen).
// v3: official broadcaster channels (NBC/USA/CBS/TNT/Sky/DAZN/ESPN...) count as candidates, BUT every picked video still has to pass the human playability check before it is linked. BLOCKED stays permanent.
// Pick v2: verify search results against finished matches (bilingual team match, official channel, score, duration, date)
import fs from 'fs';
const plan = JSON.parse(fs.readFileSync('plan.json', 'utf8'));
const results = JSON.parse(fs.readFileSync(process.argv[2] || 'results.json', 'utf8'));
const hlFile = process.argv[3] || 'highlights.json';
const hl = JSON.parse(fs.readFileSync(hlFile, 'utf8'));
hl.matches = hl.matches || {}; hl.items = hl.items || [];

const TRMAP = { '\u0131': 'i', '\u0130': 'i', '\u015f': 's', '\u011f': 'g', '\u00e7': 'c', '\u00f6': 'o', '\u00fc': 'u' };
const LAT = s => String(s || '').toLowerCase().replace(/[\u0131\u0130\u015f\u011f\u00e7\u00f6\u00fc]/g, c => TRMAP[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const ARN = s => String(s || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\u0600-\u06FF0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(x => (x.length > 3 && x[0] === '\u0648' && x !== '\u0648\u0627\u062f\u064a') ? x.slice(1) : x).map(x => ARALIAS[x] || x);
const ALIAS = { man: 'manchester', manchester: 'manchester', utd: 'united', united: 'united', spurs: 'tottenham', tottenham: 'tottenham', munchen: 'munchen', munich: 'munchen', psg: 'paris', paris: 'paris', internazionale: 'inter', inter: 'inter', koln: 'koln', cologne: 'koln', gladbach: 'gladbach', monchengladbach: 'gladbach', sociedad: 'sociedad', madrid: 'madrid' };
const ARALIAS = { 'لايبتسيغ': 'لايبزيج', 'لايبزج': 'لايبزيج', 'لايبزغ': 'لايبزيج', 'بروخ': 'بروج', 'ميونيخ': 'ميونخ', 'سبورتينغ': 'سبورتنج', 'غلطه': 'جلطه', 'غلطة': 'جلطة', 'ايندهوفن': 'آيندهوفن', 'بورتو': 'بورتو', 'سلافيا': 'سلافيا', 'براج': 'براغ', 'براغ': 'براغ' };
const GEN = new Set(['fc', 'cf', 'ac', 'as', 'sc', 'afc', 'sv', 'fsv', 'vfl', 'vfb', 'de', 'la', 'el', 'the', 'club', 'calcio', 'sad', 'ud', 'rc', 'us', 'ss', 'ssc', 'sporting', 'atletico', 'sport', 'sports', 'team', 'official', 'channel', 'tv', 'hd']);
const ARSTOP = new Set(['نادي', 'فريق', 'مباراه', 'ملخص', 'اهداف', 'هدف', 'كاس', 'الدوري', 'الجوله', 'ضد', 'و', 'في', 'علي', 'من', 'رسمي', 'الرسمي', 'قناه', 'بث', 'مباشر']);
const prim = s => { const t = LAT(s).flatMap(x => [ALIAS[x] || x]).filter(x => x.length >= 3 && !GEN.has(x) && !/^\d+$/.test(x)); return [...new Set(t)]; };
const primAr = s => [...new Set(ARN(s).map(x => x.replace(/^ال/, '')).filter(x => x.length >= 3 && !ARSTOP.has(x)))];
const titleToks = t => new Set([...LAT(t).flatMap(x => [ALIAS[x] || x]), ...ARN(t).map(x => x.replace(/^ال/, ''))]);
const lev = (a, b) => { const dp = Array.from({length: a.length + 1}, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 0; j <= b.length; j++) dp[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i-1][j] + 1, dp[i][j-1] + 1, dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1)); return dp[a.length][b.length]; };
// A token counts as present when it is in the title, or differs from a title token by one character (Gounah/Gouna, Brugge/Bruges...).
const near = (tok, set) => set.has(tok) || [...set].some(x => tok.length >= 5 && x.length >= 5 && lev(x, tok) <= 1);
const teamHit = (m, set) => { const p = [...prim(m.he), ...primAr(m.ha || '')]; return p.some(x => near(x, set)); };
const teamHitA = (m, set) => { const p = [...prim(m.ae), ...primAr(m.aa || '')]; return p.some(x => near(x, set)); };

const BAD = /classic|best of|top \d|top goals|preview|press conference|\blive\b|training|inside|fantasy|fpl|reaction|interview|trailer|promo|build-?up|lineups?|behind the scenes|mic'?d|fifa|efootball|ea fc|simulation|prediction|watch ?along|full match|post-?match|analysis|مؤتمر|تحليل|توقعات|بث مباشر|رده فعل|رد فعل|ردود فعل|ردود أفعال|ردة فعل|يتحدث|تصريح(ات)?|Stimmen|primavera|\bu-?(1\d|2[0-3])\b|youth|women|femenin|femminile|academy|reserves|\b(19|20)(0\d|1\d|2[0-5])\b|\d\d\/\d\d\/(19|20)(0\d|1\d|2[0-5])/i;
const OFFICIAL = /NBC ?Sports|USA ?Sports|CBS ?Sports|TNT ?Sports|Sky ?Sports?|DAZN|ESPN|Movistar|Canal\+|Paramount\+|Amazon Prime|AD ?Sports|أبوظبي الرياضية|Sportsnet|\bTSN\b|Ziggo|\bTF1\b|\bRTL\b|Mediaset|\bRAI\b|\bON ?Sport\b|\bON ?TV\b|Premier League|LALIGA|La Liga|Serie A|Bundesliga|Ligue 1|Saudi Pro League|\bSPL\b|S\u00fcper Lig|UEFA|TFF|DFB|FIFA|Eredivisie|Liga Portugal|MLS|CONMEBOL|CONCACAF|CAF|AFC|الدوري|رابطة|الكأس|Egyptian Pro League|beIN ?Sports?|ثمانية|Thmanyah|\bORA\b|Sports United|المتحدة للرياضة/i; // Sports United added 24 Dec 2026: المتحدة للرياضة, rights holder (parent, 23 Dec)
// Permanently blocked channels: geo-blocked in Egypt or reported as not playing. A channel that blocks ONCE goes here for good.
// v14 (21 Dec, parent 02:59): beIN SPORTS' YouTube channel is NOT geo-blocked in Egypt - the inspector
// played a beIN video from an Egyptian browser. The block was on beIN's TV feed, not on their YouTube
// channel, so beIN videos are candidates again. Individual ids still go to strip.json when the check fails.
const BLOCKED = /__never__/;
const AGG = /highlights? (hd|zone|hub|tv|channel|world|city)|goals? (zone|tv|hub|show)|football (highlights|zone|tv|world|mania|daily)|sport ?hd|sports? (zone|hub|tv|world)|best ?goals|كل الاهداف|ملخصات|كوره (عربيه|مصر)|re-?upload|archive|fans?|army|compilation/i;
const ageMs = s => { s = s || ''; const n = (re) => { const m = s.match(re); return m ? parseInt(m[1], 10) : null; };
  if (/year|month|week|سنة|سنوات|شهر|أشهر|اسابيع|أسابيع|أسبوع/.test(s)) return 1e12;
  if (/ثانية|second/.test(s)) return 60e3;
  if (/دقيق|minute/.test(s)) return (n(/(\d+)/) || (/دقيقتين/.test(s) ? 2 : 1)) * 60e3;
  if (/ساع|hour/.test(s)) return (n(/(\d+)/) || (/ساعتين/.test(s) ? 2 : 1)) * 3600e3;
  if (/يوم|يومين|أيام|day/.test(s)) return (n(/(\d+)/) || (/يومين/.test(s) ? 2 : 1)) * 86400e3;
  return 1e12; };
const dsec = d => { const p = (d || '').split(':').map(Number); if (p.some(isNaN)) return 0; return p.reduce((a, b) => a * 60 + b, 0); };
const GOALS = /\b(all|every|the)\s+(the\s+)?goals?\b|goals? (compilation|only)|كل الأهداف|جميع الأهداف|كل أهداف|todos los goles|tous les buts|\bgoles\b/i;
const HLRE = /highlights?|resumen|résumé|resume|summary|özet|ملخص|extended|buts/i;
const isGoalsTitle = t => GOALS.test(t) && !HLRE.test(t);
const now = Date.now();
// Permanent id-level rejections: geo-blocked ids and candidates that never got a real playback verdict
// within two cycles (parent, 17 Dec). Kept in the repo so a workspace reset cannot lose them.
// v9 (parent, 19 Dec): the strip list is read from the script's own cwd first, then /downloads/mv, so a
// workspace reset cannot silently drop it. Rule going forward: every id the human check rejects goes into
// strip.json in the same report, so the next cycle never proposes it again.
const readJson = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
let STRIP = new Set(readJson('strip.json') || readJson('/downloads/mv/strip.json') || []);
for (const r of (readJson('rejected.json') || readJson('/downloads/mv/rejected.json') || [])) if (r && r.id) STRIP.add(r.id);

function candidates(m, kind) {
  const out = [];
  for (const r of results.filter(r => String(r.id) === String(m.id))) for (const v of (r.res || [])) {
    if (!v || !v.v || STRIP.has(v.v) || out.some(c => c.v === v.v)) continue;
    if (BLOCKED.test(v.ch || '')) continue;
    // v13: Arabic re-upload/aggregator channel names ("مباريات الدوري السعودي", "ملخصات كورة") are never a source,
    // even when the name happens to contain a league word.
    if (/مباريات|ملخصات|كورة|كوره|أهداف|اهداف|highlights?[ ]*(zone|tv|hub)/i.test(v.ch || '')) continue;
    if (BAD.test(v.t || '')) continue;
    if (kind === 'highlights' && isGoalsTitle(v.t || '')) continue;
    const set = titleToks(v.t || '');
    if (!(teamHit(m, set) && teamHitA(m, set))) continue;
    // Guard: if the two sides share a token (e.g. "Madrid"), require a distinctive non-shared token from each side.
    {
      const hp = prim(m.he).filter(x => !GEN.has(x)), ap = prim(m.ae).filter(x => !GEN.has(x));
      const shared = hp.filter(x => ap.includes(x));
      if (shared.length) {
        const hOnly = hp.filter(x => !shared.includes(x)), aOnly = ap.filter(x => !shared.includes(x));
        const hExtra = hOnly.length ? hOnly.some(x => set.has(x)) : primAr(m.ha || '').some(x => set.has(x));
        const aExtra = aOnly.length ? aOnly.some(x => set.has(x)) : primAr(m.aa || '').some(x => set.has(x));
        if (!(hExtra && aExtra)) continue;
      }
    }
    // STRICT: the score must be in the title in HOME-AWAY order and equal the card (v6: reversed scores are rejected).
    // v7 (parent, 15 Dec 01:04): ON Sport's Egyptian-league graphics lay the score bar out right-to-left, so a card
    // "Smouha 1-0 Zamalek" shows on screen as "0 - 1" with the scorer on the right. For ON Sport / ON TV / ORA only,
    // accept the swapped digits as a match; the real score is still checked against the 365 card, and teams are matched
    // separately above. Do not widen this to other channels: reversed scores there stay rejected.
    const sc = (v.t || '').match(/(?<!\d)(\d{1,2})\s*[-–:\/]\s*(\d{1,2})(?!\d)/);
    // v13 (20 Dec 04:2x): club and broadcaster titles often write the score with no dash
    // ("Brentford 1 Newcastle United 4"). When there is no "a-b" form, read the standalone numbers
    // in order and accept the first consecutive pair that equals the card. Season/date numbers
    // ("26/27", "2026") are skipped by the digit scan.
    let pair = sc ? [+sc[1], +sc[2]] : null;
    if (!pair) {
      const nums=[]; const t0=String(v.t||''); for(let i=0;i<t0.length;i++){ if(t0[i]<'0'||t0[i]>'9') continue; const pv=i?t0[i-1]:' '; if(pv>='0'&&pv<='9') continue; if(pv==='/'||t0[i+1]==='/') continue; let j=i; while(j<t0.length&&t0[j]>='0'&&t0[j]<='9') j++; const num=t0.slice(i,j); if(num.length<=2) nums.push(+num); i=j; }
      for (let i = 0; i + 1 < nums.length; i++) if (nums[i] === m.hs && nums[i + 1] === m.as) { pair = [nums[i], nums[i + 1]]; break; }
    }
    if (!pair) continue;
    { const a = pair[0], b = pair[1];
      const rtl = /\bON ?Sport\b|\bON ?TV\b|\bORA\b/i.test(v.ch || '');
      const ok = (a === m.hs && b === m.as) || (rtl && a === m.as && b === m.hs);
      if (!ok) continue; }
    const scoreOk = 2;
    const d = dsec(v.dur); if (d < 45 || d > 1800) continue;
    // v13: YouTube only gives a coarse age ("قبل يوم واحد"), so for day/week/month ages the publish
    // time is a guess within +/-12h. Accept when that interval overlaps the match window instead of
    // dropping a real summary published just after the final whistle.
    const pubAt = now - ageMs(v.pub);
    const coarse = /يوم|أيام|أسبوع|شهر|سنة|day|week|month|year/.test(v.pub || '');
    const jit = coarse ? 12 * 3600e3 : 0;
    if (pubAt - jit < m.t - 12 * 3600e3 || pubAt - jit > m.t + 24 * 3600e3) continue;
    const ct = LAT(v.ch || '').flatMap(x => [ALIAS[x] || x]);
    const ctAr = ARN(v.ch || '').map(x => x.replace(/^ال/, ''));
    const chanSet = new Set([...ct, ...ctAr]);
    const teamChan = [...prim(m.he), ...prim(m.ae), ...primAr(m.ha || ''), ...primAr(m.aa || '')].some(x => chanSet.has(x));
    const named = OFFICIAL.test(v.ch || '');
    const looksClub = teamChan && (v.ver || /official|club|fc|calcio|نادي|الرسمي|channel|tv|sport/i.test(v.ch || ''));
    if (AGG.test(v.ch || '') && !named) continue;
    if (!(named || looksClub)) continue;
    if (named && d < 180) continue; // broadcaster clips under 3 min are single moments, not a match summary
    const s = scoreOk + (named ? 2 : 0) + (v.ver ? 1 : 0) + (/extended|highlights|resumen|résumé|özet|ملخص/i.test(v.t || '') ? 1 : 0) + (d >= 180 && d <= 720 ? 1 : 0);
    out.push({ ...v, s, pubAt, official: named ? 'broadcaster/league' : 'club' });
  }
  out.sort((a, b) => b.s - a.s);
  return out;
}

const added = []; const miss = []; const proposals = [];
for (const m of plan) {
  const label = `${m.he} ${m.hs}-${m.as} ${m.ae}`;
  const ent = hl.matches[m.id] = { ...(hl.matches[m.id] || {}), he: m.he, ae: m.ae, hs: m.hs, as: m.as, t: m.t };
  // v11 (parent, 20 Dec 02:20): a video is linked ONLY after the Egyptian playback check says it works.
  // pick never writes a link itself; it reports candidates and keeps already-approved links.
  if (ent.highlights_video && STRIP.has(ent.highlights_video)) { delete ent.highlights_video; delete ent.short_video; }
  const all = candidates(m, 'highlights');
  const long = all.filter(c => dsec(c.dur) >= 240), short = all.filter(c => dsec(c.dur) < 240 && dsec(c.dur) >= 45);
  const best = long[0] || all[0];
  if (best) {
    const prev = ent.highlights_video;
    // approved links are never touched; an empty slot only produces a CANDIDATE for the checker
    if (!prev) {
      const sv = short.find(c => c.v !== best.v) || all.find(c => c.v !== best.v && dsec(c.dur) < dsec(best.dur));
      proposals.push({ id: String(m.id), match: label, v: best.v, ch: best.ch, dur: best.dur, title: best.t, short: sv ? sv.v : null, url: 'https://youtu.be/' + best.v });
    }
    // v10 (parent, 20 Dec): do NOT fabricate a feed item for a new link. The app resolves an id that is
    // not in `items` as-is, so a made-up title/publish time added nothing except invented metadata.
    if (prev !== best.v) added.push(`${label} [${best.dur} ${best.official}] <- ${best.ch} | ${best.t} | https://youtu.be/${best.v}` + (ent.short_video ? ` | short ${ent.short_video}` : ''));
  } else if (!ent.highlights_video) miss.push(label);
}
hl.items.sort((a, b) => new Date(b.p) - new Date(a.p));
// v12 (parent, 20 Dec 04:00): the app AUTO-PICKS a video for any finished match with no explicit link,
// so a blocked id left in `items` still shows a button that lands on a geo-block. Never publish one.
const _before = hl.items.length;
hl.items = hl.items.filter(i => i && !STRIP.has(i.v));
if (hl.items.length !== _before) console.log('items stripped of blocked ids:', _before - hl.items.length);
try { fs.writeFileSync('candidates.json', JSON.stringify(proposals, null, 1)); } catch {}
if (proposals.length) {
  console.log('CANDIDATES (not linked, need the Egyptian check):');
  for (const p of proposals) console.log(`  ${p.match} | ${p.v} | ${p.ch} | ${p.dur} | ${p.url}` + (p.short ? ` | short ${p.short}` : ''));
}
fs.writeFileSync(hlFile, JSON.stringify(hl));
console.log('added', added.length, 'missing', miss.length);
console.log(added.join('\n'));
console.log('MISSING:\n' + miss.join('\n'));
