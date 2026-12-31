// 온라인 방. 저장소 없이 "지금 접속해 있는 사람"끼리만 이어지는 room 기능의 presence를 씁니다.
// 각자 자기가 아는 기보 전체를 늘 공개하므로, 전달이 끊겨도 다시 이어지면 저절로 맞춰집니다.
// 방장이 상대 자리(opp)를 정하고, 나머지는 관전합니다.
const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', E = self.WizardEngine, sq = i => i < 0 ? -1 : (i & 7) | (i >> 3) << 4, i64 = s => (s & 7) | (s >> 4) << 3;
export const encode = ms => ms.map(m => AB[i64(E.from(m))] + AB[i64(E.to(m))] + E.promo(m)).join('');
export function decode(s) { // 상대가 보낸 값은 믿지 않고, 합법 수만 받아들임
  const g = new E.Chess(), out = []; if (typeof s !== 'string' || s.length > 3600) return out;
  for (let i = 0; i + 2 < s.length; i += 3) { const a = sq(AB.indexOf(s[i])), b = sq(AB.indexOf(s[i + 1])), p = +s[i + 2], m = g.legal().find(m => E.from(m) === a && E.to(m) === b && E.promo(m) === p); if (!m || (g.status() && g.status() !== 'check')) break; g.make(m); out.push(m); }
  return out;
}
const rnd = (n, a) => Array.from(crypto.getRandomValues(new Uint32Array(n)), x => a[x % a.length]).join('');
export const cleanCode = s => String(s || '').toLowerCase().replace(/[^0-9]/g, '').slice(0, 6);
const ses = { get() { try { return JSON.parse(sessionStorage.getItem('wizchess.room')); } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem('wizchess.room', JSON.stringify(v)) : sessionStorage.removeItem('wizchess.room'); } catch { } } };
export class Net {
  constructor(on) { this.on = on; this.rec = null; this.lobby = null; this.names = {}; this.ready = this.open(); }
  async open() { // 이름 조회(user)는 느릴 수 있어 방 연결과 따로 기다림
    const c = window.claude; if (window.wizRoom) { this.lobby = window.wizRoom; this.lobby.onPeers(() => this.rec ? this.sync() : 0); this.lobby.onConnection(() => this.on.change()); return true; } if (!c?.use) { this.err = 'no_host'; return false; } c.use('user').then(u => { this.user = u; }, () => { }); let r = null; try { r = await c.use('room'); } catch (e) { this.err = e?.code; } if (!r) { this.err ||= 'no_room'; return false; } this.lobby = r;
    const dead = e => { this.err = e?.code || 'closed'; this.lobby = null; if (this.rec) this.on.lost(this.err); }; r.onPeers(() => this.rec ? this.sync() : 0, dead); r.onConnection(() => this.on.change(), dead); return true;
  }
  static saved() { return ses.get(); } static forget() { ses.set(null); }
  get live() { return !!this.lobby && this.lobby.connected(); }
  create(side) { return this.enter({ code: rnd(6, '0123456789'), host: true, side, tok: rnd(12, AB), opp: '', g: 0, n: 0, x: -1, m: '' }); }
  join(code) { return this.enter({ code, host: false, side: '', tok: rnd(12, AB), opp: '', g: 0, n: 0, x: -1, m: '', fresh: true }); }
  // 별도 방에 join하지 않고, 같은 페이지에 접속한 사람 중 방 번호가 같은 사람만 골라냄
  async enter(rec) {
    this.leave(true); this.rec = rec; this.since = Date.now(); const late = new Promise((_, no) => setTimeout(() => no({ code: 'timeout' }), 20000)), mine = () => { if (this.rec !== rec) throw { code: 'cancelled' }; };
    try { const ok = await Promise.race([this.ready, late]); mine(); if (!ok || !this.lobby) throw { code: this.err || 'no_room' }; if (this.lobby.prepare) { await Promise.race([this.lobby.prepare(rec), late]); mine(); } for (let i = 0; i < 60 && !this.lobby?.connected(); i++) { await new Promise(r => setTimeout(r, 200)); mine(); } if (!this.lobby?.connected()) throw { code: this.err || 'not_connected' }; await this.push(true); mine(); } catch (e) { if (this.rec === rec) this.rec = null; throw e; }
    this.since = Date.now(); this.sync();
  }
  leave(keep) { const had = this.rec; this.rec = null; if (!keep) ses.set(null); if (had) this.lobby?.presence({ room: null, tok: null, host: null, side: null, opp: null, g: null, n: null, x: null, m: null }).catch(() => { }); }
  push(strict) { const r = this.rec; if (!r) return; ses.set(r); const { code, tok, host, side, opp, g, n, x, m } = r, p = this.lobby?.presence({ room: code, tok, host, side, opp, g, n, x, m }); return strict ? p : p?.catch(() => { }); }
  find(f) { let b = null; for (const p of this.lobby?.peers() || []) if (p.kind === 'viewer' && !p.sameTab && p.presence.room === this.rec.code && typeof p.presence.tok === 'string' && f(p.presence) && (!b || p.updatedAt > b.updatedAt)) b = p; return b; }
  sync() {
    const r = this.rec; if (!r) return;
    if (r.host) { if (r.opp && !r.m && !r.g && !this.find(p => p.tok === r.opp)) { this.gone ||= Date.now(); if (Date.now() - this.gone > 12000) { r.opp = ''; this.push(); } } else this.gone = 0; if (!r.opp) { const p = this.find(p => !p.host && p.tok !== r.tok); if (p) { r.opp = p.presence.tok; this.push(); } } }
    else { const h = this.find(p => p.host === true); if (h && (r.opp !== h.presence.opp || r.side !== h.presence.side)) { r.opp = String(h.presence.opp || ''); r.side = h.presence.side === 'b' ? 'b' : 'w'; ses.set(r); } }
    this.on.change();
  }
  get role() { const r = this.rec; return !r ? '' : r.host ? 'host' : !r.opp ? 'wait' : r.opp === r.tok ? 'guest' : 'watch'; }
  // 판마다 색을 바꿈: 짝수판은 방장이 고른 색
  sideOf(host, g = this.rec.g) { const hs = this.rec.side === 'b' ? 1 : 0; return (host ? hs : hs ^ 1) ^ (g & 1); }
  peer(host) { return host ? this.find(p => p.host === true) : this.find(p => !p.host && p.tok === this.rec.opp); }
  get foe() { return this.rec && this.peer(!this.rec.host); }
  async name(by) { if (!by || !this.user) return ''; const p = await this.user.profiles([by]); return p[by]?.name || ''; }
}
