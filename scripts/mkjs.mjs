// IMPORTANT ORDER (learned 12 Dec 2026): this script reads plan.json from ITS OWN cwd (/downloads/mv).
// plan.mjs writes plan.json into /downloads/pwa/pwa. If you do not copy it first, the search is built
// from the PREVIOUS cycle's plan and the newest matches are never searched (buttons go missing).
// Correct cycle: hl.mjs -> merge.mjs -> feedfilter.py -> plan.mjs -> cp <pwa>/plan.json ./plan.json -> mkjs.mjs -> search.js
import fs from 'fs';
const plan = JSON.parse(fs.readFileSync('plan.json', 'utf8'));
const qs = plan.flatMap(p => p.queries.map(q => ({ id: p.id, q })));
const js = `const qs=${JSON.stringify(qs)};const out=[];
const walk=(o,f)=>{if(!o||typeof o!=='object')return;if(o.videoRenderer)f(o.videoRenderer);for(const k in o)walk(o[k],f);};
for(const x of qs){try{const r=await fetch('/results?hl=en&gl=US&search_query='+encodeURIComponent(x.q),{credentials:'same-origin'});const h=await r.text();const m=h.match(/var ytInitialData = (\\{[\\s\\S]*?\\});<\\/script>/);if(!m){out.push({id:x.id,q:x.q,err:'nodata '+h.length});continue;}const d=JSON.parse(m[1]);const res=[];walk(d,v=>{res.push({v:v.videoId,t:(v.title&&v.title.runs||[]).map(a=>a.text).join(''),ch:(v.ownerText&&v.ownerText.runs&&v.ownerText.runs[0].text)||'',ver:JSON.stringify(v.ownerBadges||[]).includes('VERIFIED'),dur:v.lengthText&&v.lengthText.simpleText||'',pub:v.publishedTimeText&&v.publishedTimeText.simpleText||''});});out.push({id:x.id,q:x.q,res:res.slice(0,10)});}catch(e){out.push({id:x.id,q:x.q,err:String(e)});}
await new Promise(r=>setTimeout(r,500));}
return out;`;
fs.writeFileSync('search.js', js);
console.log(qs.length, js.length);
