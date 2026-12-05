// Plan: list finished matches (last 3 days, 10 leagues) lacking a video in highlights.json -> queries.json
import fs from 'fs';
const COMPS = [552, 7, 11, 17, 25, 35, 572, 573, 649, 78];
const fmt = d => { const p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`; };
async function games(lang) {
  const now = new Date(); const u = new URL('https://webws.365scores.com/web/games/');
  Object.entries({ appTypeId: '5', langId: String(lang), timezoneName: 'Egypt Standard Time', userCountryId: '59', competitions: COMPS.join(','), startDate: fmt(new Date(now.getTime() - 3 * 86400000)), endDate: fmt(now) }).forEach(([k, v]) => u.searchParams.set(k, v));
  const j = await (await fetch(u)).json(); return (j.games || []).filter(g => COMPS.includes(g.competitionId));
}
const [ar, en] = await Promise.all([games(27), games(1)]);
const enBy = new Map(en.map(g => [g.id, g]));
const VH = new Set(["fc","cf","ac","as","sc","afc","fsv","sv","vfl","vfb","de","la","el","the","club","calcio","sad","ud","rc","us","ss","ssc","1","04","05","96","98","09","1846","1899"]);
const YH = { munchen: 'munich', internazionale: 'inter', koln: 'cologne', 'mönchengladbach': 'gladbach' };
const xh = e => String(e || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const id = e => xh(e).split(' ').filter(Boolean).map(t => YH[t] || t);
const ld = e => id(e).filter(t => t.length >= 3 && !VH.has(t));
const HL = (() => { try { return JSON.parse(fs.readFileSync(process.argv[2] || 'highlights.json', 'utf8')); } catch { return {}; } })();
const old = HL.items || [], MAP = HL.matches || {};
const WH = /classic|best of|top \d|top goals|preview|press conference|\blive\b|training|inside|fantasy|fpl|reaction|interview|trailer|promo|build-?up|lineups?|behind the scenes|mic'?d/i;
const has = (h, a, t) => old.find(i => { const s = new Date(i.p).getTime(); if (!(s >= t && s <= t + 4 * 864e5) || WH.test(i.t)) return false; const f = new Set(id(i.t)); return ld(h).every(m => f.has(m)) && ld(a).every(m => f.has(m)); });
const plan = [];
for (const g of en) {
  if (g.statusGroup !== 4) continue; // ended
  const h = g.homeCompetitor, a = g.awayCompetitor; if (h.score == null || a.score == null || h.score < 0) continue;
  const t = new Date(g.startTime).getTime();
  const ent = MAP[g.id] || {};
  const hv = ent.highlights_video || has(h.name, a.name, t)?.v || null;
  const needH = !hv, needG = !ent.goals_video;
  if (!needH && !needG) { continue; }
  const A = ar.find(x => x.id === g.id);
  plan.push({ id: g.id, comp: g.competitionId, t, he: h.name, ae: a.name, hs: h.score, as: a.score, ha: A?.homeCompetitor.name, aa: A?.awayCompetitor.name,
    hv, needH, needG, queries: [...(needH ? [`${h.name} ${a.name} highlights`, `${h.name} vs ${a.name} ${h.score}-${a.score}`, ...(A ? [`ملخص ${A.homeCompetitor.name} ${A.awayCompetitor.name}`] : [])] : []), ...(needG ? [`${h.name} ${a.name} all goals`, `${h.name} vs ${a.name} every goal`, ...(A ? [`كل أهداف ${A.homeCompetitor.name} ${A.awayCompetitor.name}`] : [])] : [])] });
}
fs.writeFileSync('plan.json', JSON.stringify(plan, null, 1));
console.log('finished', en.filter(g => g.statusGroup === 4).length, 'need video', plan.length);
console.log(plan.map(p => `${p.comp} ${p.he} ${p.hs}-${p.as} ${p.ae}`).join('\n'));
