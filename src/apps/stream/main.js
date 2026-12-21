// Bitty Stream for Bitty Hub. Downloaded from the Hub's store (it isn't built into the app), then run by
// src/apps/index.js in the app's main process. Its window only draws and sends clicks.
const path = require('path');
const http = require('http');
const fs = require('fs');
const PRIVATE_PACKS = new Set(['mitty', 'rider', 'nightshift', 'tester', 'supporter']);   // never shown on a stream
module.exports = function (k) {
  const { BrowserWindow, screen, clipboard, S, save, earn, activity, pushHub, pets, packFiles, packs, windows, reactions, twitch, notify, skins, ach, achView } = k;
  const ctx = { homeDisplay: k.homeDisplay };
  let streamWin = null, server = null, port = 0;
  const clients = new Set();
  const live = new Map();            // user -> { user, name, color, pet, seen }
  let twitchState = 'off', lastCmd = new Map();
  const stream = () => {
    const st = S();
    st.stream = st.stream || {};
    st.stream.config = { join: true, bubbles: true, plays: true, alerts: true, size: 4, maxBuddies: 30, idleMin: 30, ...(st.stream.config || {}) };
    st.stream.joined = Array.isArray(st.stream.joined) ? st.stream.joined.slice(-500) : [];
    return st.stream;
  };
  const streamPets = () => pets().filter(p => !PRIVATE_PACKS.has(p.id.split('/')[0]));
  const streamFiles = () => packs().filter(p => !PRIVATE_PACKS.has(p.id) && !p.hidden && packFiles().includes(p.file)).map(p => p.file);
  const url = () => (port ? `http://127.0.0.1:${port}/overlay` : '');
  function broadcast(ev) { const data = `data: ${JSON.stringify(ev)}\n\n`; for (const res of clients) { try { res.write(data); } catch { clients.delete(res); } } }
  function streamState() {
    const s = stream();
    return { channel: s.channel || '', twitch: twitchState, url: url(), config: s.config, overlays: clients.size, buddies: [...live.values()].map(b => ({ user: b.user, name: b.name, color: b.color })), joinedTotal: s.joined.length };
  }
  function pushStream() { if (streamWin && !streamWin.isDestroyed()) streamWin.webContents.send('bstream:update', streamState()); pushHub(); }
  function join(msg, want) {
    const s = stream();
    let b = live.get(msg.user);
    if (!b) {
      if (live.size >= s.config.maxBuddies) { const oldest = [...live.values()].sort((a, z) => a.seen - z.seen)[0]; if (oldest) { live.delete(oldest.user); broadcast({ type: 'leave', user: oldest.user }); } }
      b = { user: msg.user, name: msg.name, color: msg.color, pet: '', seen: Date.now() }; live.set(msg.user, b);
      if (!s.joined.includes(msg.user)) { s.joined.push(msg.user); save(); }
      ach('stream', 'first-join');
      if (s.joined.length >= 25) ach('stream', 'joins-25');
      if (s.joined.length >= 100) ach('stream', 'joins-100');
    }
    b.seen = Date.now();
    broadcast({ type: 'join', user: b.user, name: b.name, color: b.color, pet: want || '' });
    pushStream();
  }
  const reader = twitch.create({
    onState: st => { twitchState = st; if (st === 'connected' && clients.size) ach('stream', 'on-air'); pushStream(); },
    onChat: msg => {
      const s = stream(), words = msg.text.trim().split(/\s+/), cmd = words[0].toLowerCase();
      if (cmd === '!join' && s.config.join) return join(msg, (words[1] || '').toLowerCase().slice(0, 20));
      if (cmd === '!leave') { if (live.delete(msg.user)) { broadcast({ type: 'leave', user: msg.user }); pushStream(); } return; }
      const b = live.get(msg.user);
      if (!b) return;
      b.seen = Date.now();
      if (['!jump', '!dance', '!wave'].includes(cmd)) { if (Date.now() - (lastCmd.get(msg.user) || 0) > 3000) { lastCmd.set(msg.user, Date.now()); broadcast({ type: 'cmd', user: msg.user, cmd: cmd.slice(1) }); } return; }
      if (!cmd.startsWith('!')) broadcast({ type: 'say', user: msg.user, text: msg.text });
    },
    onCommand: (play, msg) => {
      const s = stream();
      if (!s.config.plays) return;
      if (/^!dance\b/i.test(msg.text) && live.has(msg.user)) return;          // !dance is just their own buddy
      broadcast({ type: 'play', play });
    },
    onEvent: ev => {
      const s = stream();
      if (ev.type === 'sub' || ev.type === 'gift') ach('stream', 'sub');
      if (ev.type === 'raid' && clients.size) ach('stream', 'raid');
      if (ev.type === 'bits') ach('stream', 'bits');
      if (s.config.alerts) broadcast({ type: 'alert', kind: ev.type, name: ev.name, months: ev.months, amount: ev.amount, viewers: ev.viewers });
    }
  });
  // Quiet chatters' buddies go home.
  k.every(() => {
    const cut = Date.now() - stream().config.idleMin * 60000; let gone = false;
    for (const [u, b] of live) if (b.seen < cut) { live.delete(u); broadcast({ type: 'leave', user: u }); gone = true; }
    if (gone) pushStream();
  }, 60000);
  // The overlay is served to OBS from this PC only (127.0.0.1).
  const FILES = {
    '/overlay': [path.join(__dirname, 'overlay.html'), 'text/html; charset=utf-8'],
    '/overlay.js': [path.join(__dirname, 'overlay.js'), 'text/javascript; charset=utf-8'],
    '/js/pixel.js': [path.join(k.coreDir, 'shared', 'pixel.js'), 'text/javascript; charset=utf-8'],
    '/js/skin.js': [path.join(k.coreDir, 'shared', 'skin.js'), 'text/javascript; charset=utf-8']
  };
  function startServer(tryPort = 47321) {
    if (server) return;
    const srv = http.createServer((req, res) => {
      const host = String(req.headers.host || '');
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) { res.writeHead(403); return res.end(); }   // no DNS rebinding tricks
      const u = new URL(req.url, 'http://127.0.0.1');
      const send = (code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(body); };
      if (FILES[u.pathname]) { const [file, type] = FILES[u.pathname]; return fs.readFile(file, (err, buf) => (err ? send(404, 'text/plain', 'Not found') : send(200, type, buf))); }
      const pm = u.pathname.match(/^\/packs\/([a-z0-9-]+\.js)$/);
      if (pm) { if (!streamFiles().includes(pm[1])) return send(404, 'text/plain', 'Not found'); return fs.readFile(path.join(k.coreDir, 'packs', pm[1]), (err, buf) => (err ? send(404, 'text/plain', 'Not found') : send(200, 'text/javascript; charset=utf-8', buf))); }
      if (u.pathname === '/state.json') return send(200, 'application/json', JSON.stringify({ config: stream().config, packFiles: [...new Set(['critters.js', ...streamFiles()])], pets: streamPets(), skins: skins(), buddies: [...live.values()] }));
      if (u.pathname === '/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(': hello\n\n'); clients.add(res);
        if (twitchState === 'connected') ach('stream', 'on-air');
        const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* closed */ } }, 20000);
        req.on('close', () => { clearInterval(ping); clients.delete(res); pushStream(); });
        pushStream(); return;
      }
      send(404, 'text/plain', 'Not found');
    });
    srv.on('error', err => { if (err.code === 'EADDRINUSE' && tryPort < 47330) { server = null; startServer(tryPort + 1); } });
    srv.listen(tryPort, '127.0.0.1', () => { server = srv; port = tryPort; pushStream(); });
    server = srv;
  }
  function openStream() {
    startServer();
    if (streamWin) { streamWin.show(); streamWin.focus(); return; }
    streamWin = new BrowserWindow({ width: 1040, height: 800, minWidth: 560, minHeight: 500, title: 'Bitty Stream', autoHideMenuBar: true, backgroundColor: '#14182A', show: false,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    streamWin.loadURL(k.url('stream.html'));
    streamWin.once('ready-to-show', () => streamWin.show());
    streamWin.on('closed', () => { streamWin = null; });
    S().appsUsed = { ...(S().appsUsed || {}), stream: Date.now() }; save(); pushHub();
  }
  k.handle('bstream:state', () => streamState());
  k.handle('bstream:do', (_e, { what, value } = {}) => {
    const s = stream();
    if (what === 'channel') { reader.watch(String(value || '')); s.channel = reader.channel(); save(); if (value && !s.channel) return { error: 'That doesn’t look like a Twitch channel name.', state: streamState() }; }
    else if (what === 'copy') { if (!url()) return { error: 'The overlay is still starting. Try again in a second.' }; clipboard.writeText(url()); return { ok: true, message: 'Copied! Paste it into an OBS Browser source.', state: streamState() }; }
    else if (what === 'config' && value) { const c = s.config; Object.assign(c, { join: !!value.join, bubbles: !!value.bubbles, plays: !!value.plays, alerts: !!value.alerts, size: Math.min(6, Math.max(3, Number(value.size) || 4)), maxBuddies: Math.min(60, Math.max(5, Number(value.maxBuddies) || 30)), idleMin: Math.min(240, Math.max(5, Number(value.idleMin) || 30)) }); save(); broadcast({ type: 'config', config: c }); }
    else if (what === 'kick') { if (live.delete(String(value))) broadcast({ type: 'leave', user: String(value) }); }
    else if (what === 'clear') { live.clear(); broadcast({ type: 'clear' }); }
    else if (what === 'test') {
      const names = ['PixelPal', 'CozyGamer', 'BittyFan', 'NightOwl', 'SnackAttack', 'LuckyDuck'], colors = ['#FF6B8B', '#66C2FF', '#6FCF4A', '#F2C14E', '#C792EA', '#FF9F43'];
      const k = Math.floor(Math.random() * names.length);
      if (value === 'join') { const n = `${names[k]}${Math.floor(Math.random() * 90 + 10)}`; join({ user: `test_${n.toLowerCase()}`, name: n, color: colors[k] }); setTimeout(() => broadcast({ type: 'say', user: `test_${n.toLowerCase()}`, text: 'hi chat! 👋' }), 1500); }
      if (value === 'sub') broadcast({ type: 'alert', kind: 'sub', name: names[k], months: 3 });
      if (value === 'raid') broadcast({ type: 'alert', kind: 'raid', name: names[k], viewers: 24 });
      if (value === 'bits') broadcast({ type: 'alert', kind: 'bits', name: names[k], amount: 500 });
      if (value === 'party') broadcast({ type: 'play', play: 'party' });
    }
    pushStream();
    return { ok: true, state: streamState() };
  });
  // Reconnect to the saved channel when the app starts.
  k.later(() => { const s = stream(); if (s.channel) { startServer(); reader.watch(s.channel); } }, 4000);

  return {
    open: openStream,
    view() { const s = stream(); return { channel: s.channel || '', twitch: twitchState, live: live.size, joined: s.joined.length, overlays: clients.size, open: !!streamWin, used: !!(S().appsUsed || {}).stream, ach: achView('stream') }; },
    stop() {
      try { reader.stop(); } catch { /* fine */ }
      for (const res of clients) { try { res.end(); } catch { /* closed */ } }
      clients.clear(); if (server) { try { server.close(); } catch { /* fine */ } server = null; }
      if (streamWin && !streamWin.isDestroyed()) streamWin.destroy();
    }
  };
};
