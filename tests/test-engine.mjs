import '../site/engine.js'; import {Chess as C} from 'chess.js';
const {Chess,think,uci}=globalThis.WizardEngine;
const perft=(g,d)=>{if(!d)return 1;let n=0;for(const m of g.pseudo())if(g.make(m)){n+=perft(g,d-1);g.undo()}return n};
for(const [f,d,x] of [[,4,197281],['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',3,97862],['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',5,674624],['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',4,422333],['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',3,62379]]){const g=new Chess(f),n=perft(g,d);console.log(n===x?'ok':'FAIL',n,x)}
let bad=0,ends={};for(let k=0;k<60;k++){const g=new Chess(),c=new C();for(let i=0;i<250;i++){const a=g.legal();const b=c.moves({verbose:true});if(a.map(uci).sort().join()!==b.map(m=>m.lan).sort().join()){bad++;break}
 const st=g.status(),cs=c.isCheckmate()?'mate':c.isStalemate()?'stalemate':c.isInsufficientMaterial()?'material':c.isDrawByFiftyMoves?.()?'fifty':c.isThreefoldRepetition()?'repeat':c.isCheck()?'check':'';if(st!==cs){bad++;console.log(st,cs,c.fen())}
 if(st&&st!=='check'){ends[st]=(ends[st]||0)+1;break}
 const m=a[Math.random()*a.length|0],s=g.san(m);g.make(m);const r=c.move(uci(m));if(r.san!==s){bad++;console.log(r.san,s)}}}
console.log('random mismatches',bad,ends);
for(const f of [undefined,'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4','6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1']){const g=new Chess(f);const r=think(g,{ms:1200});console.log(uci(r.move),r)}
let g=new Chess(),w=0;for(let i=0;i<160&&!['mate','stalemate','material','fifty','repeat'].includes(g.status());i++)g.make(think(g,g.t?{ms:3000,depth:2,noise:120}:{ms:120}).move);console.log('strong(w) vs easy(b):',g.status(),'to move',g.t);
