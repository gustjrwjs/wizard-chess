// 체스 규칙 + 인공지능. 페이지(<script>)와 Web Worker 양쪽에서 같은 파일을 씁니다.
// 보드는 0x88 배열, 기물 코드 = 종류(1폰 2나이트 3비숍 4룩 5퀸 6킹) + (흑이면 8)
(function (root) {
  const VAL = [0, 100, 320, 335, 500, 950, 0];
  const PST = [null,
    [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 12,14,20,30,30,20,14,12, 5,6,12,26,26,12,6,5, 0,2,8,22,22,2,2,0, 5,0,-4,4,4,-8,0,5, 4,8,8,-20,-20,10,8,4, 0,0,0,0,0,0,0,0],
    [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,12,15,15,12,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,8,0,0,0,0,8,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    [0,0,0,0,0,0,0,0, 8,12,12,12,12,12,12,8, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,3,8,8,5,0,0],
    [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 15,15,-5,-10,-10,-5,15,15, 20,32,12,0,0,10,34,20]];
  const KEND = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];
  const N = [33, 31, 18, 14, -33, -31, -18, -14], B = [17, 15, -17, -15], R = [16, 1, -16, -1], K = [...B, ...R];
  const CR = new Uint8Array(128).fill(15); CR[0] = 13; CR[7] = 14; CR[4] = 12; CR[112] = 7; CR[119] = 11; CR[116] = 3; // 1=백K 2=백Q 4=흑K 8=흑Q
  let seed = 20240607; const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const Z1 = [], Z2 = []; for (let i = 0; i < 16 * 128 + 200; i++) { Z1.push(rnd()); Z2.push(rnd()); }
  const ZS = 2048, ZC = 2049, ZE = 2070;
  // 수: from | to<<7 | 승격종류<<14 | 특수<<17 (1=두칸 전진 2=앙파상 3=캐슬링)
  const mv = (f, t, p = 0, s = 0) => f | t << 7 | p << 14 | s << 17;
  const from = m => m & 127, to = m => m >> 7 & 127, promo = m => m >> 14 & 7, spec = m => m >> 17 & 3;
  const sq = s => (s & 7) | (s >> 3) * 16;
  const name = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
  const uci = m => name(from(m)) + name(to(m)) + (promo(m) ? '  nbrq'[promo(m)] : '');

  class Chess {
    constructor(fen) { this.load(fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'); }
    load(fen) {
      const [p, t, c, e, h] = fen.split(' ');
      this.b = new Uint8Array(128); this.k = [0, 0]; this.stack = []; this.keys = [];
      p.split('/').forEach((row, i) => { let f = 0; for (const ch of row) { if (ch > '0' && ch < '9') f += +ch; else { const ty = ' pnbrqk'.indexOf(ch.toLowerCase()), bl = ch === ch.toLowerCase(), s = (7 - i) * 16 + f++; this.b[s] = ty | (bl ? 8 : 0); if (ty === 6) this.k[bl ? 1 : 0] = s; } } });
      this.t = t === 'b' ? 1 : 0; this.c = 0; for (const ch of c) this.c |= ({ K: 1, Q: 2, k: 4, q: 8 })[ch] || 0;
      this.ep = e && e !== '-' ? 'abcdefgh'.indexOf(e[0]) + (e[1] - 1) * 16 : -1; this.half = +(h || 0);
      this.h1 = this.h2 = 0;
      for (let s = 0; s < 128; s++) if (!(s & 136) && this.b[s]) this.x(this.b[s] * 128 + s);
      if (this.t) this.x(ZS); this.x(ZC + this.c); if (this.ep >= 0) this.x(ZE + this.ep);
      this.keys.push(this.h1, this.h2);
    }
    fen() {
      let o = ''; for (let r = 7; r >= 0; r--) { let e = 0; for (let f = 0; f < 8; f++) { const p = this.b[r * 16 + f]; if (!p) e++; else { if (e) o += e; e = 0; const ch = ' pnbrqk'[p & 7]; o += p & 8 ? ch : ch.toUpperCase(); } } if (e) o += e; if (r) o += '/'; }
      const c = (this.c & 1 ? 'K' : '') + (this.c & 2 ? 'Q' : '') + (this.c & 4 ? 'k' : '') + (this.c & 8 ? 'q' : '');
      return `${o} ${this.t ? 'b' : 'w'} ${c || '-'} ${this.ep >= 0 ? name(this.ep) : '-'} ${this.half} 1`;
    }
    x(i) { this.h1 ^= Z1[i]; this.h2 ^= Z2[i]; }
    attacked(s, by) { // by 진영이 s를 공격하는가
      const b = this.b, c = by << 3, d = by ? 16 : -16;
      for (const o of [d - 1, d + 1]) { const q = s + o; if (!(q & 136) && b[q] === (1 | c)) return true; }
      for (const o of N) { const q = s + o; if (!(q & 136) && b[q] === (2 | c)) return true; }
      for (let i = 0; i < 8; i++) { const o = K[i]; let q = s + o, n = 0; while (!(q & 136)) { const p = b[q]; if (p) { if (p >> 3 === by) { const ty = p & 7; if (ty === 5 || ty === (i < 4 ? 3 : 4) || (ty === 6 && !n)) return true; } break; } q += o; n++; } }
      return false;
    }
    inCheck(c = this.t) { return this.attacked(this.k[c], c ^ 1); }
    pseudo(capsOnly) {
      const b = this.b, t = this.t, o = [];
      for (let s = 0; s < 120; s++) {
        if (s & 136) { s += 7; continue; }
        const p = b[s]; if (!p || p >> 3 !== t) continue; const ty = p & 7;
        if (ty === 1) {
          const d = t ? -16 : 16, last = t ? 0 : 7; let q = s + d;
          if (!b[q]) { if (q >> 4 === last) { o.push(mv(s, q, 5)); if (!capsOnly) o.push(mv(s, q, 4), mv(s, q, 3), mv(s, q, 2)); } else if (!capsOnly) { o.push(mv(s, q)); if (s >> 4 === (t ? 6 : 1) && !b[q + d]) o.push(mv(s, q + d, 0, 1)); } }
          for (const e of [-1, 1]) { q = s + d + e; if (q & 136) continue; if (b[q] && b[q] >> 3 !== t) { if (q >> 4 === last) for (const pr of [5, 4, 3, 2]) o.push(mv(s, q, pr)); else o.push(mv(s, q)); } else if (q === this.ep && !b[q]) o.push(mv(s, q, 0, 2)); }
        } else if (ty === 2 || ty === 6) {
          for (const e of ty === 2 ? N : K) { const q = s + e; if (q & 136) continue; if (b[q] ? b[q] >> 3 !== t : !capsOnly) o.push(mv(s, q)); }
          if (ty === 6 && !capsOnly) {
            const r = t ? 112 : 0, ks = t ? 4 : 1, qs = t ? 8 : 2;
            if (this.c & ks && !b[r + 5] && !b[r + 6] && !this.attacked(r + 4, t ^ 1) && !this.attacked(r + 5, t ^ 1)) o.push(mv(s, r + 6, 0, 3));
            if (this.c & qs && !b[r + 1] && !b[r + 2] && !b[r + 3] && !this.attacked(r + 4, t ^ 1) && !this.attacked(r + 3, t ^ 1)) o.push(mv(s, r + 2, 0, 3));
          }
        } else for (const e of ty === 3 ? B : ty === 4 ? R : K) { let q = s + e; while (!(q & 136)) { if (b[q]) { if (b[q] >> 3 !== t) o.push(mv(s, q)); break; } if (!capsOnly) o.push(mv(s, q)); q += e; } }
      }
      return o;
    }
    make(m) { // 불법(자기 왕 노출)이면 되돌리고 false
      const b = this.b, t = this.t, f = from(m), q = to(m), sp = spec(m), p = b[f];
      const cs = sp === 2 ? q + (t ? 16 : -16) : q, cap = b[cs];
      this.stack.push(m, cap, this.c, this.ep, this.half, this.h1, this.h2);
      if (cap) { this.x(cap * 128 + cs); b[cs] = 0; }
      this.x(p * 128 + f); b[f] = 0; const np = promo(m) ? promo(m) | t << 3 : p; b[q] = np; this.x(np * 128 + q);
      if ((p & 7) === 6) this.k[t] = q;
      if (sp === 3) { const a = q > f ? q + 1 : q - 2, z = q > f ? q - 1 : q + 1, r = b[a]; b[a] = 0; b[z] = r; this.x(r * 128 + a); this.x(r * 128 + z); }
      this.x(ZC + this.c); this.c &= CR[f] & CR[q]; this.x(ZC + this.c);
      if (this.ep >= 0) this.x(ZE + this.ep); this.ep = -1;
      if (sp === 1) { const e = f + q >> 1, en = 1 | (t ^ 1) << 3; if ((!(q + 1 & 136) && b[q + 1] === en) || (!(q - 1 & 136) && b[q - 1] === en)) { this.ep = e; this.x(ZE + e); } }
      this.half = cap || (p & 7) === 1 ? 0 : this.half + 1;
      this.t ^= 1; this.x(ZS); this.keys.push(this.h1, this.h2);
      if (this.attacked(this.k[t], t ^ 1)) { this.undo(); return false; }
      return true;
    }
    undo() {
      const S = this.stack, b = this.b; this.keys.length -= 2;
      this.h2 = S.pop(); this.h1 = S.pop(); this.half = S.pop(); this.ep = S.pop(); this.c = S.pop(); const cap = S.pop(), m = S.pop();
      this.t ^= 1; const t = this.t, f = from(m), q = to(m), sp = spec(m);
      const p = promo(m) ? 1 | t << 3 : b[q]; b[q] = 0; b[f] = p; if (cap) b[sp === 2 ? q + (t ? 16 : -16) : q] = cap;
      if ((p & 7) === 6) this.k[t] = f;
      if (sp === 3) { const a = q > f ? q + 1 : q - 2, z = q > f ? q - 1 : q + 1; b[a] = b[z]; b[z] = 0; }
      return m;
    }
    legal() { return this.pseudo().filter(m => { if (this.make(m)) { this.undo(); return true; } return false; }); }
    reps() { const k = this.keys; let n = 0; for (let i = k.length - 2, c = 0; i >= 0 && c <= this.half; i -= 2, c++) if (k[i] === this.h1 && k[i + 1] === this.h2) n++; return n; }
    thin() { // 기물 부족
      let n = 0; const bs = []; for (let s = 0; s < 128; s++) { if (s & 136) continue; const ty = this.b[s] & 7; if (!ty || ty === 6) continue; if (ty === 1 || ty > 3) return false; n++; bs.push(ty === 3 ? (s ^ s >> 4) & 1 : -1); }
      return n < 2 || (bs[0] >= 0 && bs.every(x => x === bs[0]));
    }
    status() {
      if (!this.legal().length) return this.inCheck() ? 'mate' : 'stalemate';
      if (this.thin()) return 'material'; if (this.half >= 100) return 'fifty'; if (this.reps() >= 3) return 'repeat';
      return this.inCheck() ? 'check' : '';
    }
    san(m) { // 두기 전에 호출
      if (spec(m) === 3) { var s = to(m) > from(m) ? 'O-O' : 'O-O-O'; }
      else {
        const p = this.b[from(m)] & 7, cap = this.b[to(m)] || spec(m) === 2; s = p === 1 ? '' : ' PNBRQK'[p];
        if (p === 1) { if (cap) s = 'abcdefgh'[from(m) & 7]; }
        else { const o = this.legal().filter(x => to(x) === to(m) && x !== m && (this.b[from(x)] & 7) === p); if (o.length) s += o.every(x => (from(x) & 7) !== (from(m) & 7)) ? name(from(m))[0] : o.every(x => from(x) >> 4 !== from(m) >> 4) ? name(from(m))[1] : name(from(m)); }
        s += (cap ? 'x' : '') + name(to(m)) + (promo(m) ? '=' + ' PNBRQ'[promo(m)] : '');
      }
      this.make(m); const st = this.status(); s += st === 'mate' ? '#' : this.inCheck() ? '+' : ''; this.undo(); return s;
    }
    evaluate() {
      const b = this.b; let s = 0, ph = 0, bw = 0, bb = 0; const pf = [new Uint8Array(8), new Uint8Array(8)];
      for (let q = 0; q < 120; q++) {
        if (q & 136) { q += 7; continue; } const p = b[q]; if (!p) continue; const ty = p & 7, bl = p >> 3; if (ty === 6) continue;
        const i = bl ? (q >> 4) * 8 + (q & 7) : (7 - (q >> 4)) * 8 + (q & 7), v = VAL[ty] + PST[ty][i];
        s += bl ? -v : v; if (ty > 1) ph += ty === 5 ? 4 : ty === 4 ? 2 : 1; if (ty === 1) pf[bl][q & 7]++; if (ty === 3) bl ? bb++ : bw++;
      }
      if (bw > 1) s += 30; if (bb > 1) s -= 30;
      for (let c = 0; c < 2; c++) for (let f = 0; f < 8; f++) if (pf[c][f]) { let pen = (pf[c][f] - 1) * 14; if (!(pf[c][f - 1] || pf[c][f + 1])) pen += 12; s += c ? pen : -pen; }
      const g = Math.min(ph, 24) / 24;
      for (let c = 0; c < 2; c++) { const q = this.k[c], i = c ? (q >> 4) * 8 + (q & 7) : (7 - (q >> 4)) * 8 + (q & 7), v = PST[6][i] * g + KEND[i] * (1 - g); s += c ? -v : v; }
      return (this.t ? -s : s) + 8 | 0;
    }
  }

  function think(g, { ms = 800, depth = 32, noise = 0 } = {}) {
    const end = Date.now() + ms, SZ = 1 << 18, TH = new Int32Array(SZ), TM = new Int32Array(SZ), TV = new Int16Array(SZ), TD = new Int8Array(SZ), TF = new Uint8Array(SZ);
    const hist = new Int32Array(16 * 128), kil = new Int32Array(128); let nodes = 0, stop = false;
    const order = (ms, tm, ply) => { const sc = new Map(); for (const m of ms) { const v = g.b[to(m)] & 7, a = g.b[from(m)]; sc.set(m, m === tm ? 1e9 : v ? 1e7 + VAL[v] * 16 - (a & 7) : promo(m) === 5 ? 9e6 : kil[ply] === m ? 8e6 : hist[a * 128 + to(m)]); } return ms.sort((a, b) => sc.get(b) - sc.get(a)); };
    const qs = (al, be, ply) => {
      if (!(++nodes & 1023) && Date.now() > end) stop = true; if (stop) return 0;
      const s = g.evaluate(); if (s >= be || ply > 60) return s; if (s > al) al = s;
      for (const m of order(g.pseudo(true), 0, 127)) { if (s + VAL[g.b[to(m)] & 7] + 200 < al && !promo(m)) continue; if (!g.make(m)) continue; const v = -qs(-be, -al, ply + 1); g.undo(); if (stop) return 0; if (v >= be) return v; if (v > al) al = v; }
      return al;
    };
    const ab = (d, al, be, ply, nul) => {
      if (ply && (g.half >= 100 || g.reps() > 1)) return 0;
      const chk = g.inCheck(); if (chk) d++; if (d <= 0) return qs(al, be, ply); if (ply > 60) return g.evaluate();
      if (!(++nodes & 1023) && Date.now() > end) stop = true; if (stop) return 0;
      const i = g.h1 & SZ - 1; let tm = 0; if (TH[i] === g.h2) { tm = TM[i]; if (ply && TD[i] >= d) { const v = TV[i], f = TF[i]; if (f === 0 || (f === 1 && v >= be) || (f === 2 && v <= al)) return v; } }
      if (nul && !chk && d > 2 && be < 20000 && g.evaluate() >= be) { let big = false; for (let s = 0; s < 120; s++) if (!(s & 136) && g.b[s] >> 3 === g.t && (g.b[s] & 7) > 1 && (g.b[s] & 7) < 6) { big = true; break; }
        if (big) { const e = g.ep, a = g.h1, b = g.h2, h = g.half; if (e >= 0) g.x(ZE + e); g.ep = -1; g.t ^= 1; g.x(ZS); g.half = 0; g.keys.push(g.h1, g.h2); const v = -ab(d - 3, -be, 1 - be, ply + 1, false); g.keys.length -= 2; g.t ^= 1; g.ep = e; g.h1 = a; g.h2 = b; g.half = h; if (stop) return 0; if (v >= be) return v > 20000 ? be : v; } }
      let best = -32000, bm = 0, n = 0; const a0 = al;
      for (const m of order(g.pseudo(), tm, ply)) {
        const quiet = !g.b[to(m)] && !promo(m), key = g.b[from(m)] * 128 + to(m); if (!g.make(m)) continue; n++;
        let v; if (n === 1) v = -ab(d - 1, -be, -al, ply + 1, true); else { const r = n > 4 && d > 2 && quiet && !chk ? 1 : 0; v = -ab(d - 1 - r, -al - 1, -al, ply + 1, true); if (v > al && (r || v < be)) v = -ab(d - 1, -be, -al, ply + 1, true); }
        g.undo(); if (stop) return 0;
        if (v > best) { best = v; bm = m; if (!ply) rootBest = m; } if (v > al) al = v; if (al >= be) { if (quiet) { kil[ply] = m; hist[key] += d * d; } break; }
      }
      if (!n) return chk ? ply - 30000 : 0;
      TH[i] = g.h2; TM[i] = bm; TV[i] = best; TD[i] = d; TF[i] = best >= be ? 1 : best <= a0 ? 2 : 0; return best;
    };
    const L = g.legal(); if (!L.length) return { move: 0 }; let rootBest = L[0], move = L[0], score = 0, dep = 0;
    if (noise) { // 쉬운 난이도: 얕게 읽고 점수에 흔들림을 줌
      let bs = -1e9; for (const m of L) { g.make(m); const s = -ab(depth - 1, -32000, 32000, 1, false) + (Math.random() - .5) * noise; g.undo(); if (stop) break; if (s > bs) { bs = s; move = m; } } return { move, score: bs, nodes };
    }
    for (let d = 1; d <= depth; d++) { const s = ab(d, -32000, 32000, 0, true); if (stop) break; move = rootBest; score = s; dep = d; if (Math.abs(s) > 29000 || L.length === 1) break; }
    return { move, score, depth: dep, nodes };
  }
  root.WizardEngine = { Chess, think, from, to, promo, spec, sq, name, uci };
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) root.onmessage = e => {
    const { id, moves, opt } = e.data, g = new Chess(); for (const m of moves) g.make(m); root.postMessage({ id, move: think(g, opt).move });
  };
})(typeof self !== 'undefined' ? self : globalThis);
