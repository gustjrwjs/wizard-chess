// 로그인 없는 온라인 방: PeerJS 중개 서버로 상대를 찾고, 이후에는 브라우저끼리 직접(WebRTC) 주고받습니다.
// 방장이 가운데에서 모두의 상태(presence)를 전달합니다. net.js가 쓰는 room 기능과 같은 모양입니다.
(() => {
  const ID = 'wizchess-hs-', me = Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36)).join(''), others = new Map(), conns = new Set(), subs = new Set(), links = new Set();
  let mine = {}, peer = null, host = false, code = '', up = false, turn = 0;
  const opts = window.WIZ_PEER || { debug: 0 }, fire = () => subs.forEach(f => f({ peers: api.peers() })), pack = () => ({ id: me, p: mine }), tell = (m, but) => { for (const c of conns) if (c !== but && c.open) try { c.send(m); } catch { } };
  function stop() { turn++; tell({ bye: me }); const p = peer; peer = null; conns.clear(); others.clear(); up = false; if (p) setTimeout(() => p.destroy(), 150); }
  function wire(c, my) {
    c.on('open', () => { if (my !== turn) return c.close(); conns.add(c); c.send(pack()); if (host) for (const [id, o] of others) c.send({ id, p: o.p }); });
    c.on('data', m => { if (my !== turn || !m || typeof m !== 'object') return; if (typeof m.bye === 'string') { if (others.delete(m.bye)) fire(); if (host) tell(m, c); return; }
      if (typeof m.id !== 'string' || m.id === me || !m.p || typeof m.p !== 'object' || others.size > 24 && !others.has(m.id) || JSON.stringify(m.p).length > 6000) return; const old = others.get(m.id), s = JSON.stringify(m.p); others.set(m.id, { p: m.p, s, seen: Date.now(), at: old?.s === s ? old.at : Date.now() }); if (host) tell(m, c); if (old?.s !== s) fire(); });
    c.on('close', () => conns.delete(c)); c.on('error', () => conns.delete(c));
  }
  const dial = my => { if (my !== turn || host || !peer || peer.destroyed || peer.disconnected || [...conns].some(c => c.open)) return; wire(peer.connect(ID + code, { reliable: true }), my); };
  setInterval(() => { // 살아 있다는 신호. 끊긴 사람은 정리하고 다시 연결
    if (!peer) return; tell(pack()); let gone = false; for (const [id, o] of others) if (Date.now() - o.seen > 9000) { others.delete(id); gone = true; } if (gone) { if (!host) { for (const c of conns) c.close(); conns.clear(); } fire(); } if (peer.disconnected && !peer.destroyed) peer.reconnect(); else dial(turn);
  }, 2500);
  const open = (rec, my) => new Promise((yes, no) => { const p = peer = host ? new Peer(ID + code, opts) : new Peer(opts); p.on('open', () => { up = true; links.forEach(f => f(true)); dial(my); yes(); }); p.on('connection', c => wire(c, my)); p.on('disconnected', () => { up = false; links.forEach(f => f(false)); }); p.on('error', e => { if (e.type !== 'peer-unavailable') no({ code: e.type || 'peer_error' }); }); });
  const api = {
    async prepare(rec) { stop(); const my = turn; host = rec.host; code = rec.code; if (!window.Peer) throw { code: 'no_library' }; for (let i = 0; ; i++) try { await open(rec, my); return; } catch (e) { peer?.destroy(); peer = null; if (my !== turn) throw { code: 'cancelled' }; if (e.code !== 'unavailable-id' || i > 7) throw e; await new Promise(r => setTimeout(r, 2000)); } }, // 새로 고침 직후엔 옛 번호가 잠깐 남아 있음
    peers: () => [{ peer: me, by: null, isMe: true, sameTab: true, kind: 'viewer', presence: mine, updatedAt: 0 }, ...[...others].map(([id, o]) => ({ peer: id, by: null, isMe: false, sameTab: false, kind: 'viewer', presence: o.p, updatedAt: o.at }))],
    onPeers(f) { subs.add(f); return () => subs.delete(f); }, onConnection(f) { links.add(f); return () => links.delete(f); }, connected: () => up,
    async presence(patch) { mine = Object.fromEntries(Object.entries({ ...mine, ...patch }).filter(e => e[1] !== null)); if (!mine.room) stop(); else tell(pack()); }
  };
  addEventListener('pagehide', () => { tell({ bye: me }); peer?.destroy(); }); addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  window.wizRoom = api;
})();
