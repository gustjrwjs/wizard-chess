import '../site/engine.js'; globalThis.self=globalThis; const {encode,decode}=await import('../site/net.js'); const {Chess,promo}=WizardEngine; let bad=0,pr=0,max=0;
for(let k=0;k<150;k++){const g=new Chess(),h=[];while(h.length<300){const s=g.status();if(s&&s!=='check')break;const L=g.legal(),m=L[Math.random()*L.length|0];if(promo(m))pr++;g.make(m);h.push(m)}const e=encode(h);max=Math.max(max,e.length);if(decode(e).join()!==h.join())bad++}
console.log('encode/decode mismatches',bad,'promotions',pr,'max bytes',max, 'junk', decode('zzz!!').length, decode(null).length)
