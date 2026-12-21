// Bitty Hub apps (1.6): Bitty Farm, Bitty Focus and Bitty Stream. They live inside Bitty Hub, share your
// buddies and Buddy Bucks, and have their own achievements. Everything here runs in the app (main process);
// each app's window only draws and sends clicks.
const path = require('path');
const http = require('http');
const fs = require('fs');
const FarmL = require('./farm/logic');
const FocusL = require('./focus/logic');

const ACH = {
  farm: [
    { id: 'first-harvest', icon: '🥕', name: 'Green fingers', desc: 'Pick your first crop.' },
    { id: 'harvest-100', icon: '🧺', name: 'Busy farmer', desc: 'Pick 100 crops.' },
    { id: 'harvest-1000', icon: '🚜', name: 'Big harvest', desc: 'Pick 1,000 crops.' },
    { id: 'coins-5000', icon: '💰', name: 'Market day', desc: 'Earn 5,000 coins in total.' },
    { id: 'farmhand', icon: '🤝', name: 'Hired help', desc: 'Hire a buddy as a farmhand.' },
    { id: 'all-plots', icon: '🗺️', name: 'Big farm', desc: 'Dig all 12 plots.' },
    { id: 'golden', icon: '🍎', name: 'Golden touch', desc: 'Pick a golden apple.' }
  ],
  focus: [
    { id: 'first', icon: '🎯', name: 'First focus', desc: 'Finish a focus session.' },
    { id: 'sessions-10', icon: '🔟', name: 'In the zone', desc: 'Finish 10 focus sessions.' },
    { id: 'sessions-100', icon: '💯', name: 'Unstoppable', desc: 'Finish 100 focus sessions.' },
    { id: 'hours-10', icon: '⏱️', name: 'Ten hours in', desc: 'Focus for 10 hours in total.' },
    { id: 'laser', icon: '🔦', name: 'Laser focus', desc: 'Finish 4 sessions in a day without getting distracted.' },
    { id: 'streak-7', icon: '🔥', name: 'Week streak', desc: 'Focus on 7 days in a row.' },
    { id: 'level-5', icon: '🎓', name: 'Study buddy', desc: 'Get your focus buddy to level 5.' },
    { id: 'tasks-25', icon: '✅', name: 'Ticked off', desc: 'Tick off 25 tasks.' }
  ],
  stream: [
    { id: 'on-air', icon: '🔴', name: 'On air', desc: 'Have the overlay open while connected to your chat.' },
    { id: 'first-join', icon: '👋', name: 'Say hello', desc: 'Have a chatter join with !join.' },
    { id: 'joins-25', icon: '👥', name: 'Crowd pleaser', desc: 'Have 25 different chatters join.' },
    { id: 'joins-100', icon: '🏟️', name: 'Packed house', desc: 'Have 100 different chatters join.' },
    { id: 'sub', icon: '🎉', name: 'Big thanks', desc: 'Get a sub alert on stream.' },
    { id: 'raid', icon: '🚨', name: 'Raid party', desc: 'Get raided while the overlay is on.' },
    { id: 'bits', icon: '💎', name: 'Cha-ching', desc: 'Get cheered with bits.' }
  ]
};
const PRIVATE_PACKS = new Set(['mitty', 'rider', 'nightshift', 'tester', 'supporter']);   // never shown on a stream

module.exports = function setupApps(ctx) {
  const { BrowserWindow, ipcMain, screen, Notification, clipboard, settings, save, earn, activity, pushHub, pets, packFiles, packs, windows, reactions, twitch, iconPath } = ctx;
  // Your buddies are shared: everything you've unlocked in Bitty Buddies (free packs, packs you've bought, events,
  // Discord perks, shop buddies and your skin buddies) works in every app.
  const skins = () => S().skins || [];
  const S = () => settings();
  const notify = (title, body, onClick) => {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title, body, icon: iconPath }); if (onClick) n.on('click', onClick); n.show();
  };

  // ---------- achievements per app ----------
  function ach(app, id) {
    const a = ACH[app].find(x => x.id === id); if (!a) return;
    const st = S(); st.appAch = st.appAch || {}; st.appAch[app] = st.appAch[app] || {};
    if (st.appAch[app][id]) return;
    st.appAch[app][id] = new Date().toISOString();
    activity(`You unlocked ${a.name} in ${NAMES[app]}`); save(); pushHub();
    notify(`🏆 ${NAMES[app]}: ${a.name}`, a.desc, () => open(app));
  }
  const achView = app => ACH[app].map(a => { const at = ((S().appAch || {})[app] || {})[a.id]; return { ...a, locked: !at, at: at ? Date.parse(at) : 0 }; });
  const NAMES = { farm: 'Bitty Farm', focus: 'Bitty Focus', stream: 'Bitty Stream' };

  // =====================================================================
  // Bitty Farm
  // =====================================================================
  let farmWin = null, farmShop = false;
  const farm = () => { const st = S(); st.farm = FarmL.normalise(st.farm); return st.farm; };
  function farmEarned(coins) {
    // Every 50 coins you earn on the farm is a Buddy Buck (through the usual daily cap).
    const f = farm(); f.bucksFrac = (f.bucksFrac || 0) + coins / 50;
    const whole = Math.floor(f.bucksFrac); f.bucksFrac -= whole;
    if (whole > 0) earn(whole);
  }
  function farmChecks() {
    const f = farm();
    if (f.stats.harvests >= 1) ach('farm', 'first-harvest');
    if (f.stats.harvests >= 100) ach('farm', 'harvest-100');
    if (f.stats.harvests >= 1000) ach('farm', 'harvest-1000');
    if (f.stats.earned >= 5000) ach('farm', 'coins-5000');
    if (f.hands.length) ach('farm', 'farmhand');
    if (f.plots.length >= FarmL.MAX_PLOTS) ach('farm', 'all-plots');
    if (f.stats.golden >= 1) ach('farm', 'golden');
  }
  function farmState() { const f = farm(); return { ...f, now: Date.now(), pets: pets(), packFiles: packFiles(), skins: skins(), pinned: S().farmPinned !== false }; }
  function farmTick() {
    const f = farm(), r = FarmL.advance(f, Date.now());
    if (r.coins) { farmEarned(r.coins); farmChecks(); }
    if (r.picked || farmWin) save();
    if (farmWin && !farmWin.isDestroyed()) farmWin.webContents.send('farm:update', farmState());
    return r;
  }
  function placeFarm(h) {
    const wa = (ctx.homeDisplay ? ctx.homeDisplay() : screen.getPrimaryDisplay()).workArea, w = 780;
    return { x: wa.x + wa.width - w - 16, y: wa.y + wa.height - h - 8, width: w, height: h };
  }
  function openFarm() {
    if (farmWin) { farmWin.show(); farmWin.focus(); return; }
    // What farmhands did while you were away.
    const r = FarmL.advance(farm(), Date.now());
    if (r.picked) { farmEarned(r.coins); save(); setTimeout(() => notify('🌾 Welcome back to the farm!', `Your farmhands picked ${r.picked} crops and earned ${r.coins.toLocaleString('en-GB')} coins.`), 800); }
    farmWin = new BrowserWindow({ ...placeFarm(236), frame: false, resizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: S().farmPinned !== false, skipTaskbar: false, title: 'Bitty Farm', backgroundColor: '#14182A', show: false,
      webPreferences: { preload: path.join(__dirname, 'farm', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    farmWin.loadFile(path.join(__dirname, 'farm', 'farm.html'));
    farmWin.once('ready-to-show', () => farmWin.show());
    farmWin.on('closed', () => { farmWin = null; farmShop = false; });
    S().appsUsed = { ...(S().appsUsed || {}), farm: Date.now() }; save(); pushHub();
  }
  ipcMain.handle('farm:state', () => farmState());
  ipcMain.handle('farm:do', (_e, a = {}) => {
    const f = farm(), now = Date.now();
    FarmL.advance(f, now);
    if (a.act === 'hire' && !pets().some(p => p.id === a.pet)) return { error: 'Pick one of your buddies to hire.', state: farmState() };
    const before = f.stats.earned;
    const r = FarmL.act(f, { act: String(a.act || ''), plot: Number.isInteger(a.plot) ? a.plot : -1, crop: String(a.crop || ''), id: String(a.id || ''), pet: String(a.pet || '') }, now);
    const gained = f.stats.earned - before;
    if (gained > 0) farmEarned(gained);
    farmChecks(); save(); pushHub();
    return { ...r, state: farmState() };
  });
  ipcMain.handle('farm:win', (_e, { what, value } = {}) => {
    if (!farmWin) return {};
    if (what === 'pin') { S().farmPinned = !!value; save(); farmWin.setAlwaysOnTop(!!value); }
    if (what === 'min') farmWin.minimize();
    if (what === 'close') farmWin.close();
    if (what === 'shop') { farmShop = !!value; farmWin.setBounds(placeFarm(farmShop ? 560 : 236)); }
    return {};
  });
  setInterval(farmTick, 5000);

  // =====================================================================
  // Bitty Focus
  // =====================================================================
  let focusWin = null, focusT = null, distractedSince = 0, lastNudge = 0, distractedNow = '', justDone = '';
  const focus = () => { const st = S(); st.focus = FocusL.normalise(st.focus); return st.focus; };
  function focusState() {
    const f = focus(), d = FocusL.dayKey();
    return { ...f, today: f.days[d] || 0, streak: FocusL.streak(f), week: FocusL.week(f), pets: pets(), packFiles: packFiles(), skins: skins(), distractedNow, justDone, mini: !!S().focusMini };
  }
  function pushFocus() { if (focusWin && !focusWin.isDestroyed()) focusWin.webContents.send('focus:update', focusState()); justDone = ''; pushHub(); }
  function credit(minutes, clean) {
    const f = focus(), d = FocusL.dayKey();
    f.days[d] = (f.days[d] || 0) + minutes; f.minutes += minutes; f.xp += minutes + (clean ? 10 : 0);
    if (f.cleanToday.day !== d) f.cleanToday = { day: d, n: 0 };
  }
  function schedule() {
    clearTimeout(focusT);
    const ss = focus().session;
    if (ss && !ss.paused) focusT = setTimeout(finishPhase, Math.max(0, ss.ends - Date.now()) + 50);
  }
  function startPhase(mode) {
    const f = focus(), min = mode === 'focus' ? f.focusMin : mode === 'long' ? f.longMin : f.breakMin;
    f.session = { mode, ends: Date.now() + min * 60000, started: Date.now(), paused: false, left: 0, distractions: 0, minutes: min };
    distractedSince = 0; distractedNow = '';
    save(); schedule(); pushFocus();
  }
  function finishPhase() {
    const f = focus(), ss = f.session; if (!ss) return;
    if (ss.mode === 'focus') {
      const clean = !ss.distractions;
      credit(ss.minutes, clean);
      f.sessions++; f.cycle++;
      if (clean) { const d = FocusL.dayKey(); if (f.cleanToday.day !== d) f.cleanToday = { day: d, n: 0 }; f.cleanToday.n++; }
      earn(5);
      const buddy = (pets().find(p => p.id === f.buddy) || { name: 'Your buddy' }).name;
      justDone = clean ? `Great focus! +${ss.minutes + 10} XP. Time for a break.` : `Done! +${ss.minutes} XP. Time for a break.`;
      activity(`You focused for ${ss.minutes} minutes`);
      focusChecks();
      const long = f.cycle % f.longEvery === 0;
      notify('🎯 Focus session done!', `${buddy} is proud of you. Take a ${long ? f.longMin : f.breakMin}-minute break.`, () => openFocus());
      startPhase(long ? 'long' : 'break');
    } else {
      f.session = null; distractedNow = ''; save();
      notify('☕ Break’s over', 'Ready for another focus session?', () => openFocus());
      pushFocus();
    }
  }
  function focusChecks() {
    const f = focus();
    if (f.sessions >= 1) ach('focus', 'first');
    if (f.sessions >= 10) ach('focus', 'sessions-10');
    if (f.sessions >= 100) ach('focus', 'sessions-100');
    if (f.minutes >= 600) ach('focus', 'hours-10');
    if (f.cleanToday.day === FocusL.dayKey() && f.cleanToday.n >= 4) ach('focus', 'laser');
    if (FocusL.streak(f) >= 7) ach('focus', 'streak-7');
    if (FocusL.level(f.xp) >= 5) ach('focus', 'level-5');
    if ((f.ticked || 0) >= 25) ach('focus', 'tasks-25');
    save();
  }
  // Spot distractions while focusing (the window in front: its title and program).
  setInterval(() => {
    const f = focus(), ss = f.session;
    if (!ss || ss.mode !== 'focus' || ss.paused || !f.nudges) { if (distractedNow) { distractedNow = ''; pushFocus(); } return; }
    const w = windows.foreground && windows.foreground();
    const hit = FocusL.distraction(f, w, reactions.isGame);
    if (hit) {
      if (!distractedSince) distractedSince = Date.now();
      if (Date.now() - distractedSince > 20000 && distractedNow !== hit) {
        distractedNow = hit; ss.distractions++; save(); pushFocus();
        if (Date.now() - lastNudge > 5 * 60000) {
          lastNudge = Date.now();
          const buddy = (pets().find(p => p.id === f.buddy) || { name: 'Your buddy' }).name;
          notify(`👀 ${buddy} spotted ${hit}`, 'Back to it? Your focus session is still running.', () => openFocus());
        }
      }
    } else if (distractedSince || distractedNow) { distractedSince = 0; distractedNow = ''; pushFocus(); }
  }, 10000);
  function openFocus() {
    if (focusWin) { focusWin.show(); focusWin.focus(); return; }
    const mini = !!S().focusMini;
    focusWin = new BrowserWindow({ width: mini ? 300 : 440, height: mini ? 170 : 780, minWidth: 280, minHeight: 150, title: 'Bitty Focus', autoHideMenuBar: true, alwaysOnTop: mini, backgroundColor: '#14182A', show: false,
      webPreferences: { preload: path.join(__dirname, 'focus', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    focusWin.loadFile(path.join(__dirname, 'focus', 'focus.html'));
    focusWin.once('ready-to-show', () => focusWin.show());
    focusWin.on('closed', () => { focusWin = null; });
    S().appsUsed = { ...(S().appsUsed || {}), focus: Date.now() }; save(); pushHub();
  }
  ipcMain.handle('focus:state', () => focusState());
  ipcMain.handle('focus:do', (_e, { what, value } = {}) => {
    const f = focus(), ss = f.session;
    if (what === 'start') startPhase('focus');
    else if (what === 'pause' && ss && !ss.paused) { ss.left = Math.max(0, ss.ends - Date.now()); ss.paused = true; clearTimeout(focusT); save(); }
    else if (what === 'resume' && ss && ss.paused) { ss.ends = Date.now() + ss.left; ss.paused = false; save(); schedule(); }
    else if (what === 'skip' && ss) { if (ss.mode === 'focus') { const done = Math.floor(((ss.paused ? ss.minutes * 60000 - ss.left : Date.now() - ss.started)) / 60000); if (done > 0) { credit(Math.min(done, ss.minutes), false); focusChecks(); } startPhase(f.cycle % f.longEvery === f.longEvery - 1 ? 'long' : 'break'); } else { f.session = null; save(); clearTimeout(focusT); } }
    else if (what === 'stop' && ss) { if (ss.mode === 'focus') { const done = Math.floor(((ss.paused ? ss.minutes * 60000 - ss.left : Date.now() - ss.started)) / 60000); if (done > 0) { credit(Math.min(done, ss.minutes), false); focusChecks(); } } f.session = null; distractedNow = ''; clearTimeout(focusT); save(); }
    else if (what === 'task-add') { const t = String(value || '').trim().slice(0, 120); if (t) f.tasks.push({ id: Math.random().toString(36).slice(2), text: t, done: false }); save(); }
    else if (what === 'task-done') { const t = f.tasks.find(x => x.id === (value && value.id)); if (t) { if (!t.done && value.done) { f.ticked = (f.ticked || 0) + 1; f.xp += 2; } t.done = !!value.done; focusChecks(); } save(); }
    else if (what === 'task-del') { f.tasks = f.tasks.filter(x => x.id !== value); save(); }
    else if (what === 'settings' && value) {
      Object.assign(f, { focusMin: value.focusMin, breakMin: value.breakMin, longMin: value.longMin, nudges: !!value.nudges, list: String(value.list || '').slice(0, 600) });
      if (pets().some(p => p.id === value.buddy)) f.buddy = value.buddy;
      S().focus = FocusL.normalise(f); save();
      return { ok: true, state: focusState() };
    }
    else if (what === 'mini') {
      S().focusMini = !!value; save();
      if (focusWin) { focusWin.setAlwaysOnTop(!!value); focusWin.setSize(value ? 300 : 440, value ? 170 : 780); }
    }
    pushHub();
    return { ok: true, state: focusState() };
  });
  // Count progress you already have.
  setTimeout(() => { try { farmChecks(); focusChecks(); } catch { /* next time */ } }, 6000);
  // A session that ended while the app was closed.
  setTimeout(() => { const ss = focus().session; if (ss && !ss.paused) { if (ss.ends <= Date.now()) finishPhase(); else schedule(); } }, 3000);

  // =====================================================================
  // Bitty Stream
  // =====================================================================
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
  setInterval(() => {
    const cut = Date.now() - stream().config.idleMin * 60000; let gone = false;
    for (const [u, b] of live) if (b.seen < cut) { live.delete(u); broadcast({ type: 'leave', user: u }); gone = true; }
    if (gone) pushStream();
  }, 60000);
  // The overlay is served to OBS from this PC only (127.0.0.1).
  const FILES = {
    '/overlay': [path.join(__dirname, 'stream', 'overlay.html'), 'text/html; charset=utf-8'],
    '/overlay.js': [path.join(__dirname, 'stream', 'overlay.js'), 'text/javascript; charset=utf-8'],
    '/js/pixel.js': [path.join(__dirname, '..', 'shared', 'pixel.js'), 'text/javascript; charset=utf-8'],
    '/js/skin.js': [path.join(__dirname, '..', 'shared', 'skin.js'), 'text/javascript; charset=utf-8']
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
      if (pm) { if (!streamFiles().includes(pm[1])) return send(404, 'text/plain', 'Not found'); return fs.readFile(path.join(__dirname, '..', 'packs', pm[1]), (err, buf) => (err ? send(404, 'text/plain', 'Not found') : send(200, 'text/javascript; charset=utf-8', buf))); }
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
      webPreferences: { preload: path.join(__dirname, 'stream', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    streamWin.loadFile(path.join(__dirname, 'stream', 'stream.html'));
    streamWin.once('ready-to-show', () => streamWin.show());
    streamWin.on('closed', () => { streamWin = null; });
    S().appsUsed = { ...(S().appsUsed || {}), stream: Date.now() }; save(); pushHub();
  }
  ipcMain.handle('bstream:state', () => streamState());
  ipcMain.handle('bstream:do', (_e, { what, value } = {}) => {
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
  setTimeout(() => { const s = stream(); if (s.channel) { startServer(); reader.watch(s.channel); } }, 4000);

  // ---------- for Bitty Hub ----------
  function open(app) { if (app === 'farm') openFarm(); else if (app === 'focus') openFocus(); else if (app === 'stream') openStream(); }
  function hubApps() {
    const f = farm(), fo = focus(), s = stream();
    const ready = f.plots.filter(p => p.crop && FarmL.ripe(f, p, Date.now())).length;
    return {
      farm: { coins: f.coins, plots: f.plots.length, ready, harvests: f.stats.harvests, earned: f.stats.earned, hands: f.hands.length, open: !!farmWin, used: !!(S().appsUsed || {}).farm, ach: achView('farm') },
      focus: { today: fo.days[FocusL.dayKey()] || 0, streak: FocusL.streak(fo), hours: Math.round(fo.minutes / 6) / 10, level: FocusL.level(fo.xp), sessions: fo.sessions, running: fo.session ? fo.session.mode : null, ends: fo.session && !fo.session.paused ? fo.session.ends : 0, open: !!focusWin, used: !!(S().appsUsed || {}).focus, ach: achView('focus') },
      stream: { channel: s.channel || '', twitch: twitchState, live: live.size, joined: s.joined.length, overlays: clients.size, open: !!streamWin, used: !!(S().appsUsed || {}).stream, ach: achView('stream') }
    };
  }
  return { open, hubApps, ACH };
};
