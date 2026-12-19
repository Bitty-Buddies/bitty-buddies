// Discord Rich Presence: shows "Playing Bitty Buddies" on your Discord profile while the app runs.
// Talks to the Discord desktop app on this PC over its local pipe. Nothing goes through the internet,
// and nothing happens if Discord isn't open.
const net = require('net');

const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 };
const ICON = 'https://bitty-buddies.github.io/icon-512.png';
const SITE = 'https://bitty-buddies.github.io/';

let clientId = '', sock = null, ready = false, buf = Buffer.alloc(0), retryT = null, want = null, sent = '', started = Date.now(), on = true;

function frame(op, data) {
  const body = Buffer.from(JSON.stringify(data), 'utf8');
  const head = Buffer.alloc(8); head.writeInt32LE(op, 0); head.writeInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}
function write(op, data) { if (sock && !sock.destroyed) sock.write(frame(op, data)); }

function connect(n = 0) {
  if (!on || !clientId || sock || process.platform !== 'win32') return;
  if (n > 9) return retry();
  const s = net.createConnection(`\\\\?\\pipe\\discord-ipc-${n}`);
  let opened = false;
  s.once('connect', () => { opened = true; sock = s; buf = Buffer.alloc(0); write(OP.HANDSHAKE, { v: 1, client_id: clientId }); });
  s.on('data', d => { buf = Buffer.concat([buf, d]); read(); });
  s.on('error', () => { if (!opened) { s.destroy(); connect(n + 1); } });
  s.on('close', () => { if (sock === s) { sock = null; ready = false; sent = ''; retry(); } });
}
function retry() { clearTimeout(retryT); if (on && clientId) retryT = setTimeout(() => connect(0), 30000); }

function read() {
  while (buf.length >= 8) {
    const op = buf.readInt32LE(0), len = buf.readInt32LE(4);
    if (buf.length < 8 + len) return;
    let msg = {}; try { msg = JSON.parse(buf.slice(8, 8 + len).toString('utf8')); } catch { msg = {}; }
    buf = buf.slice(8 + len);
    if (op === OP.PING) write(OP.PONG, msg);
    else if (op === OP.CLOSE) { if (sock) sock.destroy(); }
    else if (msg.evt === 'READY') { ready = true; sent = ''; push(); }
  }
}

function push() {
  if (!ready) return;
  const activity = want ? {
    details: want.details, state: want.state || undefined,
    timestamps: { start: Math.floor(started / 1000) },
    assets: { large_image: ICON, large_text: 'Bitty Buddies', ...(want.small ? { small_image: ICON, small_text: want.small } : {}) },
    buttons: [{ label: 'Get Bitty Buddies', url: SITE }]
  } : undefined;
  const key = JSON.stringify(activity || null);
  if (key === sent) return;
  sent = key;
  write(OP.FRAME, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity }, nonce: `${Date.now()}${Math.random()}` });
}

module.exports = {
  // id: the Discord application ID (public: it's in every invite link).
  start(id) { clientId = String(id || ''); if (/^\d{15,22}$/.test(clientId)) connect(0); },
  enable(v) {
    on = !!v;
    if (!on) { want = null; push(); setTimeout(() => { if (sock) sock.destroy(); sock = null; ready = false; }, 300); clearTimeout(retryT); }
    else connect(0);
  },
  // { details, state, small } — only sent when it changes.
  set(a) { want = a; push(); }
};
