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

/**
 * Open a room. role: 'host' | 'guest'.
 * handlers: { onMsg(msg), onJoin(), onLeave(), onError(err) }
 * Returns { send(msg), close(), code, role, connected }.
 */
export async function openRoom(role, code, handlers = {}) {
  const { joinRoom } = await import('trystero');
  const config = {
    appId: APP_ID,
    password: 'cat-' + code,   // encrypts the handshake, so only people with the code can join
    identity: 'none',          // fresh id per tab, so two tabs of one browser count as two players
    maxUsers: 2,
    relayConfig: { urls: RELAYS },
  };
  if (TURN_SERVERS.length) config.turnConfig = TURN_SERVERS;
  const room = joinRoom(config, 'catowner3d-' + code);
  const ch = room.makeAction('m');
  const net = {
    role, code, connected: false, peer: null, lastHeard: 0,
    send(msg) { if (net.connected) ch.send(msg).catch(() => {}); },
    async close() { net.connected = false; clearInterval(beat); try { await room.leave(); } catch {} },
  };
  ch.onMessage((msg, { peerId }) => {
    if (net.peer && peerId !== net.peer) return;   // a third tab: ignored
    net.lastHeard = performance.now();
    handlers.onMsg?.(msg);
  });
  room.onPeerJoin(({ peerId }) => {
    if (net.peer && net.peer !== peerId) return;
    net.peer = peerId; net.connected = true; net.lastHeard = performance.now();
    handlers.onJoin?.();
  });
  room.onPeerLeave(({ peerId }) => {
    if (peerId !== net.peer) return;
    net.peer = null; net.connected = false;
    handlers.onLeave?.();
  });
  room.onError((err) => handlers.onError?.(err));
  // keep-alive: a peer that vanished without saying goodbye (closed laptop, lost signal) times out
  const beat = setInterval(() => {
    if (!net.connected) return;
    ch.send({ t: 'ping' }).catch(() => {});
    if (performance.now() - net.lastHeard > 12000) { net.peer = null; net.connected = false; handlers.onLeave?.(); }
  }, 2000);
  return net;
}
