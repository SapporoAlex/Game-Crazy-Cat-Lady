// Two-player co-op over WebRTC, peer to peer. There is no game server: the two browsers find each other
// through public Nostr relays (the trystero library does the signalling), then talk directly.
// The host's browser runs the simulation and owns the save; the guest sends its actions and draws snapshots.

// Strict networks (some offices, schools and mobile carriers: roughly 1 connection in 10) block direct
// peer-to-peer links. Those need a TURN relay. Put one here to enable it, e.g. from a free tier of a TURN
// provider, or your own coturn server:
//   export const TURN_SERVERS = [{ urls: 'turn:turn.example.com:3478', username: 'user', credential: 'pass' }];
export const TURN_SERVERS = [];

const APP_ID = 'github.com/SapporoAlex/Game-Crazy-Cat-Lady';

// The public Nostr relays the two players meet on. Free relays come and go, so instead of the library's own
// pick (5 out of its list, some of which have shut down) this is a list that was checked: on 20 Dec 2026 two
// separate browsers found each other through each one in 2-4 s. Both players need at least one in common,
// so more is safer. If co-op stops finding games, re-check these and swap out any that are down.
export const RELAYS = [
  'wss://relay.primal.net', 'wss://nos.lol', 'wss://relay.snort.social', 'wss://nostr.mom', 'wss://offchain.pub',
  'wss://relay.nostr.net', 'wss://yabu.me', 'wss://fanfares.nostr1.com', 'wss://relay.mostro.network', 'wss://nostr.azzamo.net',
];
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O, 1/I/L
const ROOM_PARAM = 'room';

export function newRoomCode() {
  let s = '';
  const r = crypto.getRandomValues(new Uint8Array(6));
  for (const b of r) s += CODE_CHARS[b % CODE_CHARS.length];
  return s;
}
export const cleanCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

/** the invite link for a room: this page's own address with ?room=CODE (works on localhost and on GitHub Pages) */
export function inviteLink(code) {
  const u = new URL(location.href);
  u.search = ''; u.hash = '';
  u.searchParams.set(ROOM_PARAM, code);
  return u.toString();
}
/** room code from the address bar, if the page was opened from an invite link */
export const roomFromURL = () => cleanCode(new URLSearchParams(location.search).get(ROOM_PARAM)) || null;
/** drop ?room= from the address bar (after leaving a game, so a reload doesn't re-join) */
export function clearRoomFromURL() {
  const u = new URL(location.href);
  if (!u.searchParams.has(ROOM_PARAM)) return;
  u.searchParams.delete(ROOM_PARAM);
  history.replaceState(null, '', u.toString());
}

// A second, independent route through public MQTT message brokers (free, no sign-up). Players meet on these
// as well as on the Nostr relays, and if the two computers can't connect directly (a router, firewall or VPN
// in the way; there is no free TURN server to fall back on) the game's messages travel through a broker
// instead, end-to-end encrypted with a key made from the room code. Checked 20 Dec 2026: both echo 400 KB.
export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

const te = new TextEncoder(), td = new TextDecoder();
const sha256 = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s)));
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

/** a tiny MQTT 3.1.1 client over WebSocket (QoS 0 publish/subscribe is all we need); reconnects by itself */
function mqttLink(url, topic, onData) {
  const str = (x) => { const b = typeof x === 'string' ? te.encode(x) : x; return [b.length >> 8, b.length & 255, ...b]; };
  const len = (n) => { const o = []; do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; o.push(d); } while (n); return o; };
  const pkt = (h, parts) => { const body = parts.flat ? parts : [parts]; const out = new Uint8Array(1 + len(body.length).length + body.length); out.set([h, ...len(body.length)]); out.set(body, 1 + len(body.length).length); return out; };
  const L = { url, ready: false, closed: false, ws: null, tries: 0 };
  let buf = new Uint8Array(0), ping = 0;
  const open = () => {
    if (L.closed) return;
    let ws;
    try { ws = new WebSocket(url, 'mqtt'); } catch { return retry(); }
    L.ws = ws; ws.binaryType = 'arraybuffer'; buf = new Uint8Array(0);
    ws.onopen = () => ws.send(pkt(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('ccl' + hex(crypto.getRandomValues(new Uint8Array(8))))]));
    ws.onclose = () => { L.ready = false; clearInterval(ping); if (L.ws === ws) retry(); };
    ws.onerror = () => {};
    ws.onmessage = (ev) => {
      const nb = new Uint8Array(ev.data), m = new Uint8Array(buf.length + nb.length); m.set(buf); m.set(nb, buf.length); buf = m;
      for (;;) {
        if (buf.length < 2) return;
        let i = 1, mult = 1, rl = 0, d;
        do { if (i >= buf.length) return; d = buf[i++]; rl += (d & 127) * mult; mult *= 128; } while (d & 128);
        if (buf.length < i + rl) return;
        const type = buf[0] >> 4, body = buf.subarray(i, i + rl); buf = buf.slice(i + rl);
        if (type === 2) ws.send(pkt(0x82, [0, 1, ...str(topic), 0]));                               // CONNACK → SUBSCRIBE
        else if (type === 9) { L.ready = true; L.tries = 0; ping = setInterval(() => ws.readyState === 1 && ws.send(new Uint8Array([0xc0, 0])), 25000); }   // SUBACK
        else if (type === 3) { const tl = (body[0] << 8) | body[1]; onData(body.slice(2 + tl)); }   // PUBLISH
      }
    };
  };
  const retry = () => { if (L.closed) return; L.tries++; setTimeout(open, Math.min(15000, 1000 * 2 ** Math.min(L.tries, 4))); };
  L.publish = (bytes) => { if (L.ready && L.ws.readyState === 1) L.ws.send(pkt(0x30, [...str(topic), ...bytes])); };
  L.close = () => { L.closed = true; L.ready = false; clearInterval(ping); try { L.ws?.send(new Uint8Array([0xe0, 0])); L.ws?.close(); } catch {} };
  open();
  return L;
}

/**
 * Open a room. role: 'host' | 'guest'.
 * handlers: { onMsg(msg), onJoin(), onLeave(), onError(err), onDiag() }
 * Returns { send(msg), close(), code, role, connected, via, diag() }.
 *
 * Both routes run at once. The other player is "found" as soon as either route hears them; messages go
 * directly (WebRTC) whenever that link is open, otherwise through the brokers. Every message carries the
 * sender's id and a sequence number, so copies arriving by more than one route are dropped.
 */
export async function openRoom(role, code, handlers = {}) {
  const me = hex(crypto.getRandomValues(new Uint8Array(8)));
  const net = {
    role, code, connected: false, peer: null, lastHeard: 0, via: '', p2pId: null, seq: 0,
    diag() {
      const relays = net.relaySockets?.() ?? {};
      const up = RELAYS.filter((u) => relays[u]?.readyState === 1).length;
      return { relays: `${up}/${RELAYS.length}`, brokers: `${links.filter((l) => l.ready).length}/${links.length}`, via: net.via };
    },
  };
  const seen = new Set(), seenQ = [];
  const fresh = (f, s) => { const k = f + ':' + s; if (seen.has(k)) return false; seen.add(k); seenQ.push(k); if (seenQ.length > 4000) seen.delete(seenQ.shift()); return true; };
  const setVia = (v) => { if (net.via !== v) { net.via = v; handlers.onDiag?.(); } };

  // whatever route it came by
  const receive = (env, route, p2pPeer) => {
    if (!env || env.f === me || env.r === role) return;            // my own echo, or another host/guest
    if (net.peer && env.f !== net.peer) return;                     // someone else: one friend per game
    if (route === 'p2p' && p2pPeer) { net.p2pId = p2pPeer; setVia('direct'); }
    if (!fresh(env.f, env.s)) return;
    net.lastHeard = performance.now();
    if (!net.peer) {
      net.peer = env.f; net.connected = true;
      if (!net.via) setVia(route === 'p2p' ? 'direct' : 'relay server');
      handlers.onJoin?.();
    }
    if (env.c === 'bye') { lost(); return; }
    if (env.m) handlers.onMsg?.(env.m);
  };
  const lost = () => { if (!net.peer) return; net.peer = null; net.p2pId = null; net.connected = false; setVia(''); handlers.onLeave?.(); };

  // ---- route 1: brokers (end-to-end encrypted with the room code)
  const topic = 'crazycatlady/v1/' + hex(await sha256('topic|' + code)).slice(0, 32);
  const key = await crypto.subtle.importKey('raw', await sha256('key|crazycatlady|' + code), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const seal = async (obj) => { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj)))); const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out; };
  const open = async (bytes) => { try { return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12)))); } catch { return null; } };
  const links = BROKERS.map((u) => mqttLink(u, topic, async (bytes) => receive(await open(bytes), 'broker')));
  const viaBrokers = async (env) => { const b = await seal(env); for (const l of links) l.publish(b); };

  // ---- route 2: WebRTC, found through the Nostr relays
  let room = null, ch = null;
  try {
    const { joinRoom, getRelaySockets } = await import('trystero');
    const config = {
      appId: APP_ID,
      password: 'cat-' + code,   // encrypts the handshake, so only people with the code can join
      identity: 'none',          // fresh id per tab, so two tabs of one browser count as two players
      maxUsers: 2,
      relayConfig: { urls: RELAYS },
    };
    if (TURN_SERVERS.length) config.turnConfig = TURN_SERVERS;
    room = joinRoom(config, 'ccl2-' + code);   // v2 message format: an out-of-date copy of the game can't half-join
    net.relaySockets = getRelaySockets ?? null;
    ch = room.makeAction('m');
    ch.onMessage((env, { peerId }) => receive(env, 'p2p', peerId));
    room.onPeerJoin(({ peerId }) => { ch.send({ f: me, r: role, s: ++net.seq, c: 'hi' }, peerId).catch(() => {}); });
    room.onPeerLeave(({ peerId }) => { if (peerId === net.p2pId) { net.p2pId = null; if (net.peer) setVia('relay server'); } });
    room.onError((err) => handlers.onError?.(err));
  } catch (e) { handlers.onError?.(e); }

  const sendEnv = (env) => {
    if (net.p2pId && ch) ch.send(env, net.p2pId).catch(() => viaBrokers(env));
    else viaBrokers(env);
  };
  net.send = (msg) => { if (net.connected) sendEnv({ f: me, r: role, s: ++net.seq, m: msg }); };

  // say hello until someone answers, then keep the link alive; a friend silent for 12 s has gone
  const beat = setInterval(() => {
    sendEnv({ f: me, r: role, s: ++net.seq, c: net.peer ? 'ping' : 'hi' });
    if (net.peer && performance.now() - net.lastHeard > 12000) lost();
  }, 2000);
  sendEnv({ f: me, r: role, s: ++net.seq, c: 'hi' });

  net.close = async () => {
    clearInterval(beat);
    if (net.peer) { sendEnv({ f: me, r: role, s: ++net.seq, c: 'bye' }); await new Promise((r) => setTimeout(r, 200)); }
    net.connected = false;
    links.forEach((l) => l.close());
    try { await room?.leave(); } catch {}
  };
  return net;
}
