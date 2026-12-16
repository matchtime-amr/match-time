const hs=[...document.querySelectorAll('h2')].filter(h=>/^beIN/.test(h.innerText.trim()));
const all=[...document.querySelectorAll('*')].filter(e=>e.children.length===0 && / vs /.test(e.textContent) && e.textContent.length<140);
const out=[];
for(const e of all){let ch=null;for(const h of hs){ if(h.compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING) ch=h.innerText.trim(); else break;}
 let c=e.parentElement, tm=''; for(let k=0;k<6&&c;k++){const tx=c.innerText; if(tx.length<260){ const m=tx.match(/(\d\d:\d\d)\s*\n?\s*(\d\d:\d\d)/); if(m&&!tm) tm=m[1]+'-'+m[2];} c=c.parentElement;}
 out.push([ch,e.textContent.trim(),tm]);}
return {n: out.length, rows: out};
