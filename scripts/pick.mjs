// Pick: verify YouTube search results against each finished match, add best official/verified video to highlights.json
import fs from 'fs';
const plan = JSON.parse(fs.readFileSync('plan.json', 'utf8'));
const results = JSON.parse(fs.readFileSync(process.argv[2] || 'results.json', 'utf8'));
const hlFile = process.argv[3] || 'highlights.json';
const hl = JSON.parse(fs.readFileSync(hlFile, 'utf8'));
const xh = e => String(e || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const AL = { man: 'manchester', utd: 'united', spurs: 'tottenham', munchen: 'munich', internazionale: 'inter', koln: 'cologne' };
const toks = e => xh(e).split(' ').filter(Boolean).map(t => AL[t] || t);
const GEN = new Set(['fc','cf','ac','as','sc','afc','sv','de','la','el','the','club','city','united','town','real','athletic','sporting','al','ud','rc','us','ss','ssc','sad','calcio','riyadh','jeddah','07','04','05']);
const dist = n => { const t = toks(n).filter(x => x.length >= 2 && !/^\d+$/.test(x)); const d = t.filter(x => !GEN.has(x)); return d.length ? d : t; };
const teamIn = (n, title) => { const set = new Set(toks(title)); return dist(n).every(x => set.has(x)); };
const BAD = /classic|best of|top \d|top goals|preview|press conference|\blive\b|training|inside|fantasy|fpl|reaction|interview|trailer|promo|build-?up|lineups?|behind the scenes|mic'?d|fifa|efootball|ea fc|simulation|prediction|watch ?along|full match|post-?match|analysis|مؤتمر|تحليل|توقعات|بث مباشر|ردة فعل|primavera|\bu-?(1\d|2[0-3])\b|youth|women|femenin|femminile|academy|reserves|\b(19|20)(0\d|1\d|2[0-5])\b|\d\d\/\d\d\/(19|20)(0\d|1\d|2[0-5])/i;
const OFFICIAL = /beIN|Sky Sports|TNT Sports|DAZN|ESPN|CBS Sports|Canal\+|RMC Sport|SSC|Thmanyah|ثمانية|الدوري|رابطة|Premier League|LALIGA|Serie A|Bundesliga|Ligue 1|Saudi Pro League|SPL|Süper Lig|UEFA|Amazon|Optus|NBC|Paramount|Telecinco|Movistar|Sport TV|S Sport|TFF|Match of the Day|BBC/i;
const ageMs = s => { s = s || ''; const n = (re) => { const m = s.match(re); return m ? parseInt(m[1], 10) : null; };
  if (/year|month|week|سنة|سنوات|شهر|أشهر|اسابيع|أسابيع|أسبوع/.test(s)) return 1e12;
  if (/ثانية|second/.test(s)) return 60e3;
  if (/دقيق|minute/.test(s)) return (n(/(\d+)/) || (/دقيقتين/.test(s) ? 2 : 1)) * 60e3;
  if (/ساع|hour/.test(s)) return (n(/(\d+)/) || (/ساعتين/.test(s) ? 2 : 1)) * 3600e3;
  if (/يوم|يومين|أيام|day/.test(s)) return (n(/(\d+)/) || (/يومين/.test(s) ? 2 : 1)) * 86400e3;
  return 1e12; };
const dsec = d => { const p = (d || '').split(':').map(Number); if (p.some(isNaN)) return 0; return p.reduce((a, b) => a * 60 + b, 0); };
const GOALS = /\b(all|every|the)\s+(the\s+)?goals?\b|goals? (compilation|only)|كل الأهداف|جميع الأهداف|كل أهداف|أهداف|todos los goles|tous les buts|\bgoals\b|\bgoles\b/i;
const HLRE = /highlights?|resumen|résumé|resume|summary|özet|ملخص|extended/i;
const now = Date.now(); hl.matches = hl.matches || {}; const added = []; const used = new Set(); const miss = [];
const isGoalsTitle = t => GOALS.test(t) && !HLRE.test(t);
function candidates(m, kind) {
  const cands = [];
  for (const r of results.filter(r => r.id === m.id)) for (const v of (r.res || [])) {
    if (cands.some(c => c.v === v.v)) continue;
    if (BAD.test(v.t)) continue;
    const g = isGoalsTitle(v.t);
    if (kind === 'goals' ? !g : g) continue;
    if (!(teamIn(m.he, v.t) && teamIn(m.ae, v.t))) continue;
    const sc = v.t.match(/(\d+)\s*[-–:]\s*(\d+)/);
    let scoreOk = 0;
    if (sc) { const a = +sc[1], b = +sc[2]; if (!((a === m.hs && b === m.as) || (a === m.as && b === m.hs))) continue; scoreOk = 2; }
    const d = dsec(v.dur); if (d < (kind === 'goals' ? 45 : 90) || d > 1800) continue;
    const pubAt = now - ageMs(v.pub); if (pubAt < m.t - 12 * 3600e3) continue;
    const TT = new Set([...toks(m.he), ...toks(m.ae), 'official', 'football', 'club', 'fc', 'tv', 'the', 'afc', 'sc', 'channel', 'hotspur', 'de', 'cf']);
    const ct = toks(v.ch);
    const clubOwn = ct.length && ct.every(x => TT.has(x) || /^\d+$/.test(x));
    const clubVer = v.ver && ct.some(x => dist(m.he).includes(x) || dist(m.ae).includes(x));
    const official = OFFICIAL.test(v.ch) || clubOwn || clubVer;
    if (!official) continue;
    const s = scoreOk + (OFFICIAL.test(v.ch) ? 2 : 0) + (v.ver ? 1 : 0) + (/extended|highlights|resumen|résumé|özet|ملخص/i.test(v.t) ? 1 : 0) + (d >= 180 && d <= 720 ? 1 : 0);
    cands.push({ ...v, s, pubAt });
  }
  cands.sort((a, b) => b.s - a.s);
  return cands;
}
for (const m of plan) {
  const label = `${m.he} ${m.hs}-${m.as} ${m.ae}`;
  const ent = hl.matches[m.id] = { ...(hl.matches[m.id] || {}), he: m.he, ae: m.ae, hs: m.hs, as: m.as, t: m.t };
  if (m.hv && !ent.highlights_video) ent.highlights_video = m.hv;
  {
    const all = candidates(m, 'highlights');
    const long = all.filter(c => dsec(c.dur) >= 300), short = all.filter(c => dsec(c.dur) < 300 && dsec(c.dur) >= 60);
    const best = long[0] || all[0];
    if (best) {
      ent.highlights_video = best.v;
      const sv = short.find(c => c.v !== best.v);
      if (sv) ent.short_video = sv.v;
      if (!hl.items.some(i => i.v === best.v && i.m)) hl.items.push({ v: best.v, t: `${m.he} ${m.hs}-${m.as} ${m.ae} highlights`, p: new Date(Math.max(best.pubAt, m.t + 2 * 3600e3)).toISOString(), ch: best.ch, o: best.t, m: 1 });
      added.push(label + ' [highlights ' + best.dur + '] <- ' + best.ch + ' | ' + best.t + ' | https://youtu.be/' + best.v + (sv ? ' [short ' + sv.dur + '] https://youtu.be/' + sv.v + ' ' + sv.ch : ''));
    } else if (!ent.highlights_video) miss.push(label);
  }
  if (m.needG && !ent.goals_video) {
    const best = candidates(m, 'goals').find(c => c.v !== ent.highlights_video);
    if (best) { ent.goals_video = best.v; added.push(label + ' [GOALS] <- ' + best.ch + ' | ' + best.t + ' | https://youtu.be/' + best.v); }
  }
}
// Second pass: league-official channels that name only one team (Saudi Pro League highlights)
const LEAGUE = /Saudi Pro League|الدوري السعودي/i;
const still = [];
for (const name of miss) still.push(name);
for (const m of plan) {
  const label = `${m.he} ${m.hs}-${m.as} ${m.ae}`;
  if (!miss.includes(label)) continue;
  const c = hl.items.filter(i => !i.m && LEAGUE.test(i.ch || '') && !used.has(i.v) && !BAD.test(i.t)).filter(i => {
    const p = new Date(i.p).getTime(); if (!(p >= m.t && p <= m.t + 2 * 86400e3)) return false;
    const set = new Set(toks(i.t)); const h = dist(m.he).every(x => set.has(x)), a = dist(m.ae).every(x => set.has(x));
    if (!(h || a)) return false;
    const sc = i.t.match(/(\d+)\s*[-–:]\s*(\d+)/); if (sc && !((+sc[1] === m.hs && +sc[2] === m.as) || (+sc[1] === m.as && +sc[2] === m.hs))) return false;
    return true; });
  if (c.length === 1) { used.add(c[0].v); hl.items.push({ v: c[0].v, t: `${m.he} ${m.hs}-${m.as} ${m.ae} highlights`, p: c[0].p, ch: c[0].ch, o: c[0].t, m: 1 }); added.push(label + ' <- (league channel, one team named) ' + c[0].t + ' https://youtu.be/' + c[0].v); miss.splice(miss.indexOf(label), 1); hl.matches[m.id].highlights_video = c[0].v; }
}
hl.items.sort((a, b) => new Date(b.p) - new Date(a.p));
fs.writeFileSync(hlFile, JSON.stringify(hl));
console.log('added', added.length, 'missing', miss.length); console.log(added.join('\n')); console.log('MISSING:\n' + miss.join('\n'));
