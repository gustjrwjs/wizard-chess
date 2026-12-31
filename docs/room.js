// 로그인 없는 온라인 방. 공개 MQTT 메시지 서버 여러 곳에 동시에 접속해, 같은 방 번호끼리 자기 상태(presence)를 주고받습니다.
// 기기끼리 직접 연결하지 않으므로 공유기나 통신망 종류에 영향을 덜 받고, 서버 한 곳이 멈춰도 나머지로 이어집니다.
(() => {
  const HOSTS = window.WIZ_MQTT || ['wss://mqtt.eclipseprojects.io:443/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const te = new TextEncoder(), td = new TextDecoder(), rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
  const me = rnd(), others = new Map(), subs = new Set(), conn = new Set(); let mine = {}, seq = 0, topic = '', lines = [], was = false;
  const str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const pkt = (type, body) => { const n = []; let l = body.length; do { let d = l % 128; l = l >> 7; if (l) d |= 128; n.push(d); } while (l); return new Uint8Array([type, ...n, ...body]); };
  const fire = () => subs.forEach(f => f({ peers: api.peers() })), up = () => lines.some(l => l.ready), note = () => { const u = up(); if (u !== was) { was = u; conn.forEach(f => f(u)); } };
  const tell = m => { const b = pkt(0x30, [...str(topic), ...te.encode(JSON.stringify(m))]); for (const l of lines) if (l.ready) l.ws.send(b); }, hello = () => tell({ id: me, n: seq, p: mine });
  function take(text) { // 여러 서버에서 같은 소식이 오므로 순서 번호 n으로 거름
    let m; try { m = JSON.parse(text); } catch { return; } if (!m || typeof m.id !== 'string' || m.id === me) return; const old = others.get(m.id); if (m.bye) { if (others.delete(m.id)) fire(); return; }
    if (!Number.isFinite(m.n) || !m.p || typeof m.p !== 'object' || !old && others.size > 24 || old && m.n < old.n) return; const s = JSON.stringify(m.p); if (s.length > 6000) return;
    others.set(m.id, { p: m.p, s, n: m.n, seen: Date.now(), at: old?.s === s ? old.at : Date.now() }); if (!old) hello(); if (old?.s !== s) fire();
  }
  class Line { // MQTT 3.1.1 중 필요한 것만: 접속, 구독, QoS 0 전달, 신호
    constructor(url) { this.url = url; this.wait = 1000; this.open(); }
    open() {
      if (this.dead) return; clearTimeout(this.again); this.ready = false; let buf = new Uint8Array(0), ws; try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return; } ws.binaryType = 'arraybuffer'; this.last = Date.now();
      ws.onopen = () => ws.send(pkt(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('wz' + rnd())]));
      ws.onmessage = e => { if (ws !== this.ws) return; this.last = Date.now(); const a = new Uint8Array(buf.length + e.data.byteLength); a.set(buf); a.set(new Uint8Array(e.data), buf.length); buf = a;
        for (;;) { let len = 0, k = 1, sh = 0, d; do { if (k >= buf.length) return; d = buf[k++]; len += (d & 127) * 2 ** sh; sh += 7; } while (d & 128 && sh < 28); if (len > 20000) return ws.close(); if (buf.length < k + len) return; const t = buf[0], b = buf.subarray(k, k + len); buf = buf.slice(k + len);
          if (t === 0x20) { if (b[1]) return ws.close(); ws.send(pkt(0x82, [0, 1, ...str(topic), 0])); } else if (t === 0x90) { if (b[2] === 128) return ws.close(); this.ready = true; this.wait = 1000; note(); hello(); } else if (t >> 4 === 3) { const n = (b[0] << 8) + b[1]; if (td.decode(b.subarray(2, 2 + n)) === topic) take(td.decode(b.subarray(2 + n + (t & 6 ? 2 : 0)))); } } };
      ws.onclose = () => { if (ws !== this.ws || this.dead) return; this.ready = false; note(); this.again = setTimeout(() => this.open(), this.wait); this.wait = Math.min(this.wait * 2, 15000); };
    }
    fresh() { const w = this.ws; this.ws = null; try { w?.close(); } catch { } this.wait = 1000; this.open(); }
    end() { this.dead = true; clearTimeout(this.again); const w = this.ws; setTimeout(() => { try { w?.close(); } catch { } }, 200); }
  }
  function stop() { if (topic) tell({ id: me, bye: 1 }); lines.forEach(l => l.end()); lines = []; others.clear(); topic = ''; was = false; }
  setInterval(() => { // 5초마다 전체 상태를 다시 보내 빠진 소식을 메움. 보낸 것이 내게도 돌아오므로 조용하면 끊긴 것
    if (!topic) return; hello(); const now = Date.now(); let gone = false; for (const [id, o] of others) if (now - o.seen > 17000) { others.delete(id); gone = true; } if (gone) fire(); for (const l of lines) if (l.ws && now - l.last > 17000 && !document.hidden) l.fresh(); note();
  }, 5000);
  let hid = 0; const back = () => { if (topic) lines.forEach(l => l.fresh()); }; addEventListener('online', back); document.addEventListener('visibilitychange', () => { if (document.hidden) hid = Date.now(); else if (hid && Date.now() - hid > 4000) back(); }); // 메신저에 다녀오면 새로 연결
  addEventListener('pagehide', () => { if (topic) tell({ id: me, bye: 1 }); }); addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  const api = {
    async prepare(rec) { stop(); topic = 'wizchess-hs/v1/' + rec.code; lines = HOSTS.map(u => new Line(u)); },
    peers: () => [{ peer: me, by: null, isMe: true, sameTab: true, kind: 'viewer', presence: mine, updatedAt: 0 }, ...[...others].map(([id, o]) => ({ peer: id, by: null, isMe: false, sameTab: false, kind: 'viewer', presence: o.p, updatedAt: o.at }))],
    onPeers(f) { subs.add(f); return () => subs.delete(f); }, onConnection(f) { conn.add(f); return () => conn.delete(f); }, connected: up, via: () => `서버 ${lines.filter(l => l.ready).length}/${lines.length}`,
    async presence(patch) { mine = Object.fromEntries(Object.entries({ ...mine, ...patch }).filter(e => e[1] !== null)); seq++; if (!mine.room) stop(); else hello(); }
  };
  window.wizRoom = api;
})();
