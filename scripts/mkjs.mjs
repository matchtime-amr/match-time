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
