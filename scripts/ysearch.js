// ysearch.js — run a YouTube search batch inside the cloud browser on a youtube.com tab.
// Set window.__QS = [{id, q}, ...] first, then evaluate this file as a function body.
// Returns [{id, q, res:[{v,t,ch,ver,dur,pub}]}]; each entry keeps the match id it was searched for,
// so pick.mjs can line the results up with plan.json. Verified working 20 Dec 2026 (38 queries, ~2.5 min).
const qs = (window.__QS || []);
const out=[];
if(!(location.hostname==='youtube.com'||location.hostname.endsWith('.youtube.com'))){return [{err:'not-on-youtube: '+location.href}];}
const walk=(o,f)=>{if(!o||typeof o!=='object')return;if(o.videoRenderer)f(o.videoRenderer);for(const k in o)walk(o[k],f);};
const parse=(h)=>{const i=h.indexOf('ytInitialData');if(i<0)return null;const s=h.indexOf('{',i);if(s<0)return null;const e=h.indexOf('</script>',s);if(e<0)return null;let b=h.slice(s,e).trim();if(b.endsWith(';'))b=b.slice(0,-1);try{return JSON.parse(b);}catch(err){return null;}};
for(const x of qs){let d=null,last='';
for(let a=0;a<2&&!d;a++){try{const r=await fetch('/results?hl=en&gl=US&search_query='+encodeURIComponent(x.q),{credentials:'same-origin'});const h=await r.text();last='len '+h.length;d=parse(h);if(!d)await new Promise(r=>setTimeout(r,1200));}catch(e){last=String(e);}}
if(!d){out.push({id:x.id,q:x.q,err:'nodata '+last});continue;}
const res=[];walk(d,v=>{res.push({v:v.videoId,t:(v.title&&v.title.runs||[]).map(a=>a.text).join(''),ch:(v.ownerText&&v.ownerText.runs&&v.ownerText.runs[0].text)||'',ver:JSON.stringify(v.ownerBadges||[]).includes('VERIFIED'),dur:v.lengthText&&v.lengthText.simpleText||'',pub:v.publishedTimeText&&v.publishedTimeText.simpleText||''});});
out.push({id:x.id,q:x.q,res:res.slice(0,10)});
await new Promise(r=>setTimeout(r,400));}
return out;
