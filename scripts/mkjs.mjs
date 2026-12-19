// IMPORTANT ORDER (learned 12 Dec 2026): this script reads plan.json from ITS OWN cwd (/downloads/mv).
// plan.mjs writes plan.json into /downloads/pwa/pwa. If you do not copy it first, the search is built
// from the PREVIOUS cycle's plan and the newest matches are never searched (buttons go missing).
// Correct cycle: hl.mjs -> merge.mjs -> feedfilter.py -> plan.mjs -> cp <pwa>/plan.json ./plan.json -> mkjs.mjs -> search.js
// 19 Dec 2026: search.js used to return "nodata" for every query when the tab was not on youtube.com.
// Now it refuses to run off-domain, and parses ytInitialData by slicing to </script> (regex-proof).
import fs from 'fs';
const plan = JSON.parse(fs.readFileSync('plan.json', 'utf8'));
const qs = plan.flatMap(p => p.queries.map(q => ({ id: p.id, q })));
const js = `const qs=${JSON.stringify(qs)};const out=[];
if(!/(^|\\.)youtube\\.com$/.test(location.hostname)){return [{err:'not-on-youtube: '+location.href}];}
const walk=(o,f)=>{if(!o||typeof o!=='object')return;if(o.videoRenderer)f(o.videoRenderer);for(const k in o)walk(o[k],f);};
const parse=(h)=>{const i=h.indexOf('ytInitialData');if(i<0)return null;const s=h.indexOf('{',i);if(s<0)return null;const e=h.indexOf('</script>',s);if(e<0)return null;let b=h.slice(s,e).trim();if(b.endsWith(';'))b=b.slice(0,-1);try{return JSON.parse(b);}catch(err){return null;}};
for(const x of qs){let d=null,last='';
for(let a=0;a<2&&!d;a++){try{const r=await fetch('/results?hl=en&gl=US&search_query='+encodeURIComponent(x.q),{credentials:'same-origin'});const h=await r.text();last='len '+h.length;d=parse(h);if(!d)await new Promise(r=>setTimeout(r,1200));}catch(e){last=String(e);}}
if(!d){out.push({id:x.id,q:x.q,err:'nodata '+last});continue;}
const res=[];walk(d,v=>{res.push({v:v.videoId,t:(v.title&&v.title.runs||[]).map(a=>a.text).join(''),ch:(v.ownerText&&v.ownerText.runs&&v.ownerText.runs[0].text)||'',ver:JSON.stringify(v.ownerBadges||[]).includes('VERIFIED'),dur:v.lengthText&&v.lengthText.simpleText||'',pub:v.publishedTimeText&&v.publishedTimeText.simpleText||''});});
out.push({id:x.id,q:x.q,res:res.slice(0,10)});
await new Promise(r=>setTimeout(r,400));}
return out;`;
fs.writeFileSync('search.js', js);
console.log(qs.length, js.length);
