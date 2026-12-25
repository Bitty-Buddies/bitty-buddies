const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, dialog, shell, powerMonitor, net, safeStorage, Notification } = require('electron');
const os = require('os');
const path = require('path');
const fs = require('fs');
const pkg = require('../package.json');
const licence = require('./licence');
const windows = require('./windows');
const stats = require('./stats');
const bucks = require('./bucks');
const presence = require('./discord-presence');
const integrity = require('./integrity');   // anti-tamper: app fingerprint and odd things noticed, sent with each check-in
integrity.start();
// ---------- languages (Settings → Language). Pages get ?lang=; pop-ups and notifications are translated here. ----------
const i18n = require('./shared/i18n');
require('./i18n-app'); require('./shared/i18n-ach');                                  // the app's own words (pop-ups, notifications, tray)
const langSetting = () => (settings && settings.lang) || 'auto';
const langNow = () => i18n.norm(langSetting() === 'auto' ? app.getLocale() : langSetting());
const T = s => i18n.t(s, langNow());
{
  const raw = dialog.showMessageBox.bind(dialog), rawSync = dialog.showMessageBoxSync.bind(dialog);
  const tr = o => (o && typeof o === 'object' ? { ...o, title: o.title && T(o.title), message: o.message && T(o.message), detail: o.detail && T(o.detail), checkboxLabel: o.checkboxLabel && T(o.checkboxLabel), buttons: Array.isArray(o.buttons) ? o.buttons.map(T) : o.buttons } : o);
  dialog.showMessageBox = (a, b) => (b === undefined ? raw(tr(a)) : raw(a, tr(b)));
  dialog.showMessageBoxSync = (a, b) => (b === undefined ? rawSync(tr(a)) : rawSync(a, tr(b)));
  const show = Notification.prototype.show;
  Notification.prototype.show = function () { try { this.title = T(this.title); this.body = T(this.body); } catch { /* as is */ } return show.call(this); };
}
const trMenu = items => items.map(m => ({ ...m, ...(m.label ? { label: T(m.label) } : {}), ...(Array.isArray(m.submenu) ? { submenu: trMenu(m.submenu) } : {}) }));
// Every page's address carries the language; changing it reloads the open windows (not the desktop overlays).
const withLang = (q = {}) => ({ ...q, lang: langSetting(), gfx: gfxTier() });
function setLang(l) {
  l = l === 'auto' ? 'auto' : i18n.norm(l);
  if (l === langSetting()) return;
  settings.lang = l; saveSettings();
  reloadAll();
  buildTrayMenu();
}
// Reload every page with the current language and graphics level (not the desktop overlays).
function reloadAll() {
  for (const w of BrowserWindow.getAllWindows()) {
    try {
      const u = new URL(w.webContents.getURL());
      if (/renderer\/index\.html$/.test(u.pathname) || !/^(file|bitty-app):$/.test(u.protocol)) continue;
      if (u.searchParams.get('lang') === langSetting() && u.searchParams.get('gfx') === gfxTier()) continue;
      u.searchParams.set('lang', langSetting()); u.searchParams.set('gfx', gfxTier()); w.webContents.loadURL(u.toString());
    } catch { /* skip */ }
  }
}
// ---------- graphics auto-optimise (see graphics.js) ----------
const gfx = require('./graphics');
let gfxSlow = null, gfxSlowT = null, onBattery = false;
const gfxMode = () => (settings && gfx.TIERS[settings.gfx]) ? settings.gfx : 'auto';
function gfxTier() {
  if (gfxMode() !== 'auto') return gfxMode();
  let t = settings && gfx.TIERS[settings.gfxTier] ? settings.gfxTier : 'balanced';
  if (onBattery) t = gfx.down(t);
  if (gfxSlow && gfx.ORDER.indexOf(gfxSlow) < gfx.ORDER.indexOf(t)) t = gfxSlow;
  return t;
}
const gfxData = () => ({ tier: gfxTier(), ...gfx.TIERS[gfxTier()] });
// Check the PC and pick a level. reason: 'first' (first start), 'update' (after a Bitty Hub update), 'app' (an app
// was downloaded or updated) or 'manual' (Graphics set back to Auto).
async function gfxOptimise(reason) {
  const before = settings.gfxTier, shown = gfxTier();
  const { tier, info } = await gfx.detect(app, screen);
  Object.assign(settings, { gfxTier: tier, gfxInfo: info, gfxFor: app.getVersion(), gfxAt: new Date().toISOString() });
  saveSettings();
  if (gfxMode() === 'auto' && (reason === 'first' || tier !== before)) {
    setTimeout(() => { try { new Notification({ title: '✨ Graphics set up for your PC', body: `${T(gfx.NAMES[tier])}. ${T('You can change it in Settings → Graphics.')}`, icon: path.join(__dirname, '..', 'assets', 'tray.png') }).show(); } catch { /* no notifications */ } }, reason === 'first' ? 9000 : 1500);
  }
  if (gfxTier() !== shown) applyGfx(true);
  else pushCentre();
}
// Tell every window. Pages (Bitty Hub, the Control Centre, the apps) carry the level in their address, so they reload.
function applyGfx(reloadPages) {
  send('set-gfx', gfxData());
  if (streamWin && !streamWin.isDestroyed()) streamWin.webContents.send('set-gfx', gfxData());
  if (reloadPages) reloadAll();
  pushCentre();
}
ipcMain.on('gfx-slow', e => {
  if (fromStream(e)) return;                           // the OBS window is judged by the stream, not the desktop
  // The desktop couldn't keep up (not while the PC is locked or idle). Drop one level for the next 30 minutes.
  try { if (powerMonitor.getSystemIdleState(60) !== 'active') return; } catch { /* carry on */ }
  if (gfxMode() !== 'auto' || gfxTier() === 'saver') return;
  gfxSlow = gfx.down(gfxTier()); applyGfx(false);
  clearTimeout(gfxSlowT); gfxSlowT = setTimeout(() => { gfxSlow = null; applyGfx(false); }, 30 * 60 * 1000);
});

const setupApps = require('./apps');                  // Bitty Farm, Bitty Focus and Bitty Stream (downloaded from the Hub's store)
setupApps.registerScheme();
let apps = null;   // Discord "Playing Bitty Buddies" (1.4.5)
const reactions = require('./reactions');
const achievements = require('./achievements');
const twitch = require('./twitch');
const BBSkin = require('./shared/skin');

const MAX_THINGS = 40;

// From 1.5 the app is called Bitty Hub (it installs over Bitty Buddies). Keep the settings, buddies,
// Buddy Bucks and keys where Bitty Buddies kept them.
app.setPath('userData', path.join(app.getPath('appData'), 'Bitty Buddies'));
const LAUNCHED_AT_LOGIN = process.argv.includes('--login');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}

// ---------- packs ----------
const PACK_FILES = require('./packs');
const PACKS = PACK_FILES.map(file => ({ file, ...require(path.join(__dirname, 'packs', file)) }));
const ITEMS = {};
for (const p of PACKS) {
  for (const [key, it] of Object.entries(p.items)) {
    ITEMS[`${p.id}/${key}`] = { id: `${p.id}/${key}`, pack: p, name: it.name, blurb: it.blurb || '', kind: it.kind || 'pet', day: it.day || 0, flies: !!it.flies, caster: !!it.caster, zombie: !!it.zombie, curer: !!it.curer, vehicle: !!it.vehicle, month: it.month || '', event: it.event || '' };
  }
}

// Packs with `licensed: true` need a valid licence key that covers them.
// `testing: true` packs are open to Dev/Beta key holders until they're published.
// On Steam, a DLC the player owns unlocks its packs too.
const owns = id => licence.isUnlocked(id);
// Perk packs (`perk: 'discord'`) unlock by being in our Discord, with Discord linked to your account (and for testers).
const packUnlocked = p => p.perk ? (!!settings.discordPerk || licence.isUnlocked('tester'))
  : !p.licensed || owns(p.id) || (p.id === 'builds' && settings.keepBuilds) || (p.testing && licence.isUnlocked('tester'));
// Bitty Shop items (pack with `shop: true`) unlock one by one when bought with Buddy Bucks.
const SHOP_ITEM = Object.fromEntries(bucks.CATALOGUE.filter(c => c.item).map(c => [c.item, c.id]));
const shopOwned = id => !SHOP_ITEM[id] || (wallet && wallet.owned.includes(SHOP_ITEM[id]));
// Advent calendar packs (`advent: <year>`): each item's `day` opens on that day of December by this PC's
// clock and then stays open for good. Days missed while the app was closed all open together.
const opensAt = i => new Date(i.pack.advent, 11, i.day).getTime();
const dayOpen = i => !i.pack.advent || !i.day || Date.now() >= opensAt(i);
// Monthly event buddies (`events: true` packs): yours for good once claimed in their month. Testers get them all.
const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const eventHave = i => (settings.claimed || []).includes(i.id) || licence.isUnlocked('tester');
const itemUnlocked = id => !!ITEMS[id] && packUnlocked(ITEMS[id].pack) && dayOpen(ITEMS[id]) && (!ITEMS[id].pack.shop || shopOwned(id)) && (!ITEMS[id].pack.events || eventHave(ITEMS[id]));

// Skin buddies: made on this PC from a skin file, kept in settings.skins as { id, name, parts }.
const SKIN_PACK = { id: 'skins', name: 'My skin buddies', items: {}, file: null };
const MAX_SKINS = 12;
function registerSkin(sk) {
  if (!sk || !/^[a-z0-9]{6,12}$/.test(sk.id || '') || !BBSkin.valid(sk.parts)) return false;
  ITEMS[`skins/${sk.id}`] = { id: `skins/${sk.id}`, pack: SKIN_PACK, name: sk.name, blurb: 'made from your skin', kind: 'pet', day: 0, skin: true };
  return true;
}
const unlockedPackFiles = () => PACKS.filter(packUnlocked).map(p => p.file);

// ---------- settings ----------
const DEFAULTS = { things: [{ id: 'critters/pup' }, { id: 'critters/kit' }], scale: 4, hidden: false, mischief: true, gore: false, shareStats: true, stats: {}, snow: 'auto' };

// ---------- seasons ----------
// Snow: 'auto' snows from 1 December to 6 January, or 'on' / 'off' all year.
const inSnowSeason = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
const snowOn = () => settings.snow === 'on' || (settings.snow !== 'off' && inSnowSeason());
// The fireworks menu item shows from midday on New Year's Eve to the end of New Year's Day.
const newYearTime = (d = new Date()) => (d.getMonth() === 11 && d.getDate() === 31 && d.getHours() >= 12) || (d.getMonth() === 0 && d.getDate() === 1);
let settings = { ...DEFAULTS };
let wallet = null;              // Buddy Bucks (kept in settings.bucks)
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

let hadSettings = false;
function loadSettings() {
  hadSettings = fs.existsSync(settingsFile());
  try {
    const s = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    settings = { ...DEFAULTS, ...s };
    settings.skins = (Array.isArray(settings.skins) ? settings.skins : []).filter(registerSkin).slice(0, MAX_SKINS);
    settings.things = (settings.things || []).filter(t => t && ITEMS[t.id]);
  } catch { settings = { ...DEFAULTS }; }
  wallet = bucks.normalise(settings.bucks);
  settings.bucks = wallet;
  // Builds used to be free. Anyone who had the app before it became a paid pack keeps them for good.
  if (settings.keepBuilds === undefined) settings.keepBuilds = hadSettings;
}
function saveSettings() {
  try { fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); } catch (e) { console.error(e); }
}

// ---------- overlay windows (one per screen) ----------
// Buddies live on a "home" screen (Windows' main screen unless you pick another), or on every screen,
// walking from one to the next. Each screen gets its own see-through window, which copes far better with
// screens at different sizes and scaling than one giant window would.
let win = null;                       // the home screen's overlay: spawns, visits and menus go here
const overlays = new Map();           // screen key -> overlay window
let tray = null;
const screenKey = d => `${d.bounds.x},${d.bounds.y}`;           // where the screen sits: survives resolution changes
const screensSorted = () => screen.getAllDisplays().sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
function homeDisplay() { return screen.getAllDisplays().find(d => screenKey(d) === settings.homeScreen) || screen.getPrimaryDisplay(); }
const homeKey = () => screenKey(homeDisplay());
function wantedDisplays() { return settings.screens === 'all' ? screen.getAllDisplays() : [homeDisplay()]; }
function keyOfSender(e) { for (const [k, w] of overlays) if (!w.isDestroyed() && w.webContents === e.sender) return k; return null; }
// The screen touching this one on the left or right (with enough height side by side to walk across).
function neighbourKey(key, side) {
  if (settings.screens !== 'all') return null;
  const all = screen.getAllDisplays(), me = all.find(d => screenKey(d) === key); if (!me) return null;
  const b = me.bounds;
  const hit = all.find(o => o.id !== me.id && Math.min(b.y + b.height, o.bounds.y + o.bounds.height) - Math.max(b.y, o.bounds.y) > 100 &&
    (side < 0 ? Math.abs(o.bounds.x + o.bounds.width - b.x) <= 4 : Math.abs(b.x + b.width - o.bounds.x) <= 4));
  return hit ? screenKey(hit) : null;
}
function screensForSettings() {
  const prim = screen.getPrimaryDisplay().id;
  return screensSorted().map((d, i) => ({ key: screenKey(d), label: `Screen ${i + 1}${d.id === prim ? ' (main)' : ''}`, size: `${d.size.width}×${d.size.height}` }));
}
const eachOverlay = fn => { for (const [k, w] of overlays) if (!w.isDestroyed()) fn(w, k); };

function createOverlay(display) {
  const key = screenKey(display);
  const o = new BrowserWindow({
    ...display.workArea,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    acceptFirstMouse: true,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  o.setAlwaysOnTop(true, 'screen-saver');
  o.setIgnoreMouseEvents(true, { forward: true });
  o.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: withLang() });
  o.webContents.on('did-finish-load', () => {
    if (o.isDestroyed()) return;
    o.webContents.send('init', initData(key));
    if (key === homeKey()) sendFriends();
    o.showInactive();
  });
  o.on('closed', () => { if (overlays.get(key) === o) overlays.delete(key); liveByKey.delete(key); if (win === o) win = overlays.get(homeKey()) || null; });
  overlays.set(key, o);
  return o;
}
// Open, close or move overlays to match the screens and the setting. Buddies on a screen that's gone go home.
function syncOverlays({ reload = false } = {}) {
  const want = wantedDisplays(), keys = new Set(want.map(screenKey));
  let moved = false;
  for (const t of settings.things) if (t.d && !keys.has(t.d)) { delete t.d; moved = true; }
  if (moved) saveSettings();
  for (const [k, w] of [...overlays]) if (!keys.has(k)) { overlays.delete(k); liveByKey.delete(k); if (!w.isDestroyed()) w.destroy(); reload = true; }
  for (const d of want) {
    const k = screenKey(d), w = overlays.get(k);
    if (!w || w.isDestroyed()) createOverlay(d);
    else { w.setBounds(d.workArea); if (reload) w.reload(); }
  }
  win = overlays.get(homeKey()) || null;
  for (const [k, w] of overlays) if (!w.isDestroyed() && !w.webContents.isLoading()) w.webContents.send('edges', { left: !!neighbourKey(k, -1), right: !!neighbourKey(k, 1) });
}
function reloadOverlays() { eachOverlay(w => w.reload()); }
let screensT = null;
const screensChanged = () => { clearTimeout(screensT); screensT = setTimeout(() => syncOverlays({ reload: true }), 800); };

function createWindow() {
  syncOverlays();
  // Windows doesn't always forward mouse movement to a click-through window, which meant
  // the overlay never noticed the pointer over a pet and clicks went straight through.
  // So we also tell each overlay where the cursor is, and it switches clicks on over a pet.
  let lastCursor = '';
  setInterval(() => {
    const p = screen.getCursorScreenPoint();
    const key = `${p.x},${p.y}`;
    if (key === lastCursor) return;
    lastCursor = key;
    eachOverlay(w => { if (!w.isVisible()) return; const b = w.getBounds(); w.webContents.send('cursor', { x: p.x - b.x, y: p.y - b.y }); });
  }, 33);
  screen.on('display-metrics-changed', () => { eachOverlay((w, k) => { const d = screen.getAllDisplays().find(x => screenKey(x) === k); if (d) w.setBounds(d.workArea); }); screensChanged(); });
  screen.on('display-added', screensChanged);
  screen.on('display-removed', screensChanged);
}

function initData(key = homeKey()) {
  const home = homeKey(), live = new Set(overlays.keys());
  const idx = Math.max(0, screensSorted().findIndex(d => screenKey(d) === key));
  return {
    packFiles: unlockedPackFiles(),
    things: settings.things.filter(t => itemUnlocked(t.id) && ((t.d && live.has(t.d)) ? t.d : home) === key),
    uidBase: idx * 100000 + 1,                  // buddy numbers never clash between screens
    edges: { left: !!neighbourKey(key, -1), right: !!neighbourKey(key, 1) },
    skins: settings.skins,
    scale: settings.scale,
    hidden: settings.hidden,
    mischief: settings.mischief,
    gore: !!settings.gore,
    snow: snowOn(),
    gfx: gfxData(),
    windowGrab: windows.supported()
  };
}

// The streamer window (1.4) is a second stage with the same buddies, for OBS. Plays and spawns go to both.
let streamWin = null;
const STREAM_MIRROR = new Set(['play', 'visit', 'react', 'spawn', 'set-hats', 'clear', 'add-skin', 'remove-skin', 'set-snow', 'set-friends']);
const fromStream = e => !!(streamWin && !streamWin.isDestroyed() && e && e.sender === streamWin.webContents);
const HOME_ONLY = new Set(['spawn', 'visit', 'bucks-drop', 'bucks-gift']);
function send(channel, data) {
  if (HOME_ONLY.has(channel)) { if (win && !win.isDestroyed()) win.webContents.send(channel, data); }
  else eachOverlay(w => w.webContents.send(channel, data));
  if (streamWin && !streamWin.isDestroyed() && STREAM_MIRROR.has(channel)) streamWin.webContents.send(channel, data);
}

// ---------- IPC from the overlay ----------
ipcMain.on('set-ignore', (_e, ignore) => {
  if (fromStream(_e)) return;
  const w = overlays.get(keyOfSender(_e)); if (!w) return;
  if (ignore) w.setIgnoreMouseEvents(true, { forward: true });
  else w.setIgnoreMouseEvents(false);
});
// A buddy walked off the edge of one screen: it walks on at the edge of the next one.
ipcMain.on('cross', (_e, t = {}) => {
  const from = keyOfSender(_e); if (!from || !t.id || !ITEMS[t.id]) return;
  const side = t.side < 0 ? -1 : 1, to = neighbourKey(from, side), target = to && overlays.get(to);
  const ok = target && !target.isDestroyed();
  const arrive = { id: t.id, hat: t.hat || null, zombie: !!t.zombie, side: ok ? side : -side };
  (ok ? target : overlays.get(from)).webContents.send('arrive', arrive);
});

// Mischief: pets can grab the window you're using and tug it along a bit.
ipcMain.handle('grab-window', e => { const w = overlays.get(keyOfSender(e)); return w && settings.mischief && !fromStream(e) ? windows.pickWindow(w.getBounds(), [process.pid]) : null; });
ipcMain.handle('move-window', (_e, dx) => (fromStream(_e) ? false : windows.moveWindow(Number(dx) || 0)));
ipcMain.on('release-window', e => { if (!fromStream(e)) windows.release(); });

ipcMain.on('things-changed', (_e, things) => {
  if (!Array.isArray(things) || fromStream(_e)) return;
  const kx = keyOfSender(_e); if (!kx) return;
  // Each screen saves its own buddies (tagged with the screen); the rest stay as they were.
  const home = homeKey(), mine = t => ((t.d && overlays.has(t.d)) ? t.d : home) === kx;
  const others = settings.things.filter(t => !mine(t));
  // The overlay only knows about unlocked packs, so keep any saved locked items as they were.
  const locked = settings.things.filter(t => mine(t) && ITEMS[t.id] && !itemUnlocked(t.id));
  const tag = kx === home ? {} : { d: kx };
  const shown = things
    .filter(t => t && itemUnlocked(t.id))
    .map(t => (typeof t.x === 'number' ? { id: t.id, x: Math.max(0, Math.min(1, t.x)), ...tag }
      : Object.assign({ id: t.id }, t.hat && hatAllowed(t.hat, t.id) ? { hat: t.hat } : {}, t.zombie === true ? { zombie: true } : {}, tag)));
  settings.things = [...others, ...shown, ...locked].slice(0, MAX_THINGS * Math.max(1, overlays.size));
  saveSettings();
  // What's on screen right now (every screen), with the overlays' ids, for the Control Centre's "On screen now".
  liveByKey.set(kx, things.filter(t => t && itemUnlocked(t.id) && Number.isInteger(t.uid))
    .map(t => ({ uid: t.uid, id: t.id, hat: typeof t.hat === 'string' ? t.hat : null, zombie: t.zombie === true })));
  live = [...liveByKey.values()].flat();
  pushCentre();
  if (live.length) ach('first-buddy');
  if (live.length >= 10) ach('crowd');
  if (live.length >= MAX_THINGS) ach('full-house');
});
let live = [];
const liveByKey = new Map();   // screen key -> what's on that screen

// ---------- licence window ----------
let licenceWin = null;

function licenceStatus() {
  const s = licence.status();
  const nameOf = id => (PACKS.find(p => p.id === id) || {}).name || id;
  return { ...s, keys: s.keys.map(k => ({ ...k, packNames: k.packs.map(nameOf) })), configured: licence.configured() };
}

// mode 'key': paste a Bitty licence key. mode 'redeem': paste the purchase code from a Payhip receipt (no account needed).
function openLicenceWindow(mode = 'key') {
  mode = mode === 'redeem' ? 'redeem' : 'key';
  if (licenceWin) { licenceWin.webContents.send('licence:mode', mode); licenceWin.show(); licenceWin.focus(); return; }
  licenceWin = new BrowserWindow({
    width: 440, height: 470, resizable: false, minimizable: false, maximizable: false,
    fullscreenable: false, title: 'Bitty Buddies licence', alwaysOnTop: true, show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'licence-window', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  licenceWin.loadFile(path.join(__dirname, 'licence-window', 'licence.html'), { query: withLang({ mode }) });
  licenceWin.once('ready-to-show', () => licenceWin.show());
  licenceWin.on('closed', () => { licenceWin = null; });
}

function refreshUnlocks() {
  buildTrayMenu();
  reloadOverlays(); // reloads with the newly unlocked (or locked) packs
}

ipcMain.handle('licence:status', () => licenceStatus());
ipcMain.handle('licence:activate', async (_e, key) => {
  try {
    const packs = await licence.activate(key);
    refreshUnlocks();
    deviceCheck().then(applyDevice);
    const names = packs.map(id => (PACKS.find(p => p.id === id) || {}).name || id);
    return { ...licenceStatus(), unlocked: names.join(' and ') };
  }
  catch (e) { return { error: e.message }; }
});
// Redeem a purchase code straight from the app: the server turns it into a licence key, which unlocks here.
// Signed in? The key goes on the account too. Not signed in is fine.
ipcMain.handle('licence:redeem', async (_e, raw) => {
  const code = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9]{4,8}(-[A-Z0-9]{4,8}){2,5}$/.test(code)) return { error: 'That doesn’t look like a purchase code. It’s in your receipt email, like ABCDE-FGHIJ-KLMNO-PQRST.' };
  if (!ACCOUNT_API) return { error: 'Redeeming isn’t set up in this version.' };
  let d;
  try {
    const res = await net.fetch(`${ACCOUNT_API}/account/redeem`, { method: 'POST', headers: { 'content-type': 'application/json', ...(account ? { authorization: `Bearer ${account.token}` } : {}) }, body: JSON.stringify({ code }) });
    d = await res.json().catch(() => ({}));
    if (!res.ok || !d.key) return { error: d.error || 'Couldn’t redeem that code. Try again in a moment.' };
  } catch { return { error: 'Couldn’t reach the shop server. Check you’re online and try again.' }; }
  try {
    const packs = await licence.activate(d.key);
    refreshUnlocks();
    deviceCheck().then(applyDevice);
    const names = packs.map(id => (PACKS.find(p => p.id === id) || {}).name || id);
    return { ...licenceStatus(), unlocked: names.join(' and ') };
  } catch (e) {
    if (/already active/.test(e.message || '')) return { ...licenceStatus(), unlocked: (d.packNames || []).join(' and ') || 'your pack', again: true };
    return { error: e.message };
  }
});
ipcMain.handle('licence:remove', async (_e, id) => { await licence.remove(id); refreshUnlocks(); return licenceStatus(); });
ipcMain.on('licence:close', () => { if (licenceWin) licenceWin.close(); });

// ---------- report a problem ----------
const REPORT_URL = (pkg.bitty && pkg.bitty.reportUrl) || '';
let reportWin = null;

function openReportWindow() {
  if (reportWin) { reportWin.show(); reportWin.focus(); return; }
  reportWin = new BrowserWindow({
    width: 500, height: 700, resizable: false, minimizable: false, maximizable: false,
    fullscreenable: false, title: 'Report a problem', alwaysOnTop: true, show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'report-window', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  reportWin.loadFile(path.join(__dirname, 'report-window', 'report.html'), { query: withLang() });
  reportWin.once('ready-to-show', () => reportWin.show());
  reportWin.on('closed', () => { reportWin = null; });
}

// What gets sent with a report when "Include app details" is ticked. Nothing personal.
function reportDetails() {
  return {
    version: app.getVersion(),
    os: `${process.platform === 'win32' ? 'Windows' : process.platform} ${os.release()} (${process.arch})`,
    packs: PACKS.filter(p => !p.hidden && packUnlocked(p)).map(p => p.name || p.id).join(', '),
    size: `${settings.scale}x`,
    things: String(settings.things.length),
    settings: `hidden ${settings.hidden ? 'on' : 'off'}, mischief ${settings.mischief ? 'on' : 'off'}, screens ${screen.getAllDisplays().length}`
  };
}

ipcMain.handle('report:details', () => reportDetails());
ipcMain.handle('report:send', async (_e, data) => {
  const msg = String((data && data.message) || '').trim().slice(0, 2000);
  if (msg.length < 10) return { error: 'Describe the problem in a few more words.' };
  if (!REPORT_URL) return { error: 'Reporting isn’t set up in this version.' };
  try {
    const res = await net.fetch(REPORT_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: msg, contact: String((data && data.contact) || '').slice(0, 120), details: data && data.include ? reportDetails() : {} })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return { error: out.error || `The report server said no (${res.status}). Try again later.` };
    return { ok: true };
  } catch {
    return { error: "Couldn't reach the report server. Check you're online and try again." };
  }
});
ipcMain.on('report:close', () => { if (reportWin) reportWin.close(); });

// ---------- account: sign in with the website account ----------
// Signing in is optional: free pets work without it. Once signed in the app stays signed in (the session
// token is kept encrypted with Windows' own protection), and keys added to the account unlock by themselves:
// on start-up, every few hours, and from the tray's "Check for new packs".
const ACCOUNT_API = REPORT_URL ? new URL(REPORT_URL).origin : '';
const accountFile = () => path.join(app.getPath('userData'), 'account.json');
let account = null;            // { token, username }
let signInWin = null;

function loadAccount() {
  try {
    const raw = JSON.parse(fs.readFileSync(accountFile(), 'utf8'));
    const token = raw.enc && safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(Buffer.from(raw.enc, 'base64')) : raw.token;
    if (/^[0-9a-f]{64}$/.test(token || '')) account = { token, username: raw.username || '' };
  } catch { account = null; }
}
function saveAccount() {
  try {
    if (!account) { fs.rmSync(accountFile(), { force: true }); return; }
    const out = { username: account.username };
    if (safeStorage.isEncryptionAvailable()) out.enc = safeStorage.encryptString(account.token).toString('base64');
    else out.token = account.token;
    fs.writeFileSync(accountFile(), JSON.stringify(out));
  } catch { /* not fatal: they'd just sign in again next time */ }
}

function openSignInWindow() {
  if (!ACCOUNT_API) return;
  if (signInWin) { signInWin.show(); signInWin.focus(); return; }
  signInWin = new BrowserWindow({
    width: 480, height: 640, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    title: 'Sign in to Bitty Buddies', alwaysOnTop: true, autoHideMenuBar: true, show: false,
    webPreferences: { partition: 'bitty-account', contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  let done = false;
  const check = url => {
    const m = String(url).match(/\/account\/signed-in#token=([0-9a-f]{64})/);
    if (!m || done) return;
    done = true;
    if (account && account.token !== m[1]) signOutRemote(account.token);
    account = { token: m[1], username: '' };
    syncAccount({ announce: true }).then(() => deviceCheck().then(applyDevice)).finally(() => setTimeout(() => signInWin && !signInWin.isDestroyed() && signInWin.close(), 400));
  };
  const wc = signInWin.webContents;
  wc.on('will-redirect', (_e, url) => check(url));
  wc.on('did-navigate', (_e, url) => check(url));
  wc.on('did-redirect-navigation', (_e, url) => check(url));
  wc.on('did-navigate-in-page', (_e, url) => check(url));
  wc.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  signInWin.loadURL(`${ACCOUNT_API}/account/app`);
  signInWin.once('ready-to-show', () => signInWin.show());
  signInWin.on('closed', () => { signInWin = null; });
}

const signOutRemote = token => net.fetch(`${ACCOUNT_API}/account/logout`, { method: 'POST', headers: { authorization: `Bearer ${token}` } }).catch(() => {});
function signOut() {
  if (!account) return;
  signOutRemote(account.token);
  account = null;
  saveAccount();
  buildTrayMenu();
  dialog.showMessageBox({ type: 'info', message: 'Signed out', detail: 'Packs you’ve already unlocked stay unlocked on this PC.' });
}

// Fetch the account's keys and unlock any this PC doesn't have yet.
// announce: show a message even when nothing changed (sign-in, or "Check for new packs").
let syncing = null;
// Rewards from the account (invite a friend): add each to the wallet once, then tell the server they're collected.
function collectRewards(list) {
  if (!Array.isArray(list) || !list.length || !account) return;
  const ids = [];
  for (const r of list) {
    const n = bucks.gift(wallet, r.id, r.bucks);
    ids.push(r.id);
    if (n) { logActivity(`🎁 ${n} Buddy Bucks: ${r.why}`); if (Notification.isSupported()) new Notification({ title: '🎁 Buddy Bucks for you!', body: `${n} Buddy Bucks: ${r.why}.`, icon: path.join(__dirname, '..', 'assets', 'tray.png') }).show(); }
  }
  walletChanged(); saveWallet(); updateBucksLabel();
  net.fetch(`${ACCOUNT_API}/account/rewards/claim`, { method: 'POST', headers: { authorization: `Bearer ${account.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ids }) }).catch(() => { /* collected again next time: the wallet only counts each once */ });
}
function syncAccount({ announce = false } = {}) {
  if (!account || !ACCOUNT_API) return Promise.resolve();
  if (syncing) return syncing;
  syncing = (async () => {
    let data;
    try {
      const res = await net.fetch(`${ACCOUNT_API}/account/me`, { headers: { authorization: `Bearer ${account.token}` } });
      data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {          // signed out on the server, or account locked/deleted
        account = null; saveAccount(); buildTrayMenu();
        dialog.showMessageBox({ type: 'info', message: 'You’ve been signed out of Bitty Buddies', detail: (data.error || 'Your sign-in ran out.') + ' Your unlocked packs stay unlocked. Sign in from the tray to pick up new ones.' });
        return;
      }
      if (!res.ok) throw new Error(data.error || 'The account server said no.');
    } catch (e) {
      if (announce) dialog.showMessageBox({ type: 'error', message: 'Couldn’t reach your account', detail: (e.message || '') + ' Check you’re online and try again.' });
      return;                                                   // offline on a quiet check: try again later
    }
    account.username = data.user ? data.user.username : account.username;
    account.discordLinked = !!(data.user && data.user.discord);
    account.look = (data.user && data.user.look) || null;            // profile picture and banner (website and Bitty Hub)
    account.pics = (data.user && data.user.pics) || null;            // uploaded / Discord picture, banner and hover picture (URLs)
    account.name = data.user && data.user.discord ? data.user.discord.name : (data.user ? data.user.username : '');
    account.discordAvatar = data.user && data.user.discord ? data.user.discord.avatar || '' : '';
    account.steam = data.user && data.user.steam ? { id: data.user.steam.id, name: data.user.steam.name || '' } : null;
    rolesSentAt = 0;                                                 // friends see the new picture on the next sync
    steamPerkCheck(!!account.steam);
    // Role badges (Founder, Admin, Dev, Mod, Supporter…) for the Bitty Hub profile.
    account.roles = ((data.user && data.user.shownBadges) || []).map(id => (data.badges || []).find(b => b.id === id)).filter(Boolean).map(b => ({ id: b.id, emoji: b.emoji, label: b.label, color: b.color }));
    // Invite a friend: your code, and any Buddy Bucks rewards waiting in your account.
    account.invite = data.invite ? { code: data.invite.code, count: data.invite.count, reward: data.invite.reward, canUse: data.invite.canUse, by: data.invite.by } : null;
    collectRewards(data.invite && data.invite.rewards);
    pushHub();
    saveAccount();
    discordPerkCheck(!!data.discordMember);
    buildTrayMenu();
    const usable = (data.keys || []).filter(k => !k.revoked && k.key);
    const unlocked = new Set();
    let already = 0, failed = 0;
    for (const k of usable) {
      try { (await licence.activate(k.key)).forEach(id => unlocked.add((PACKS.find(p => p.id === id) || {}).name || id)); }
      catch (e) { if (/already active/.test(e.message)) already++; else failed++; }
    }
    if (unlocked.size) refreshUnlocks();
    await pullBucks();
    const who = account.username || 'your account';
    if (unlocked.size) {
      dialog.showMessageBox({ type: 'info', message: `🎉 Unlocked ${[...unlocked].join(' and ')}`, detail: `From your account, ${who}. Find them in the tray under Spawn and Build.` });
    } else if (failed && announce) {
      dialog.showMessageBox({ type: 'warning', message: 'Some keys couldn’t be unlocked', detail: 'Ask on the Bitty Buddies Discord and we’ll sort it out.' });
    } else if (announce) {
      dialog.showMessageBox({ type: 'info', message: `Signed in as ${who}`, detail: usable.length
        ? 'Everything on your account is already unlocked on this PC. Packs you buy later unlock by themselves.'
        : 'There are no packs on your account yet. When you buy one, it unlocks here by itself.' });
    }
  })().finally(() => { syncing = null; });
  return syncing;
}

// ---------- Buddy Bucks ----------
// Hats: Santa is free for everyone, shop hats once bought, the golden crown with the Supporter Pack,
// and the Forever friend heart for a buddy that has reached friendship level 5.
const HAT_LABELS = { santa: '🎅 Santa hat', golden: '👑 Golden crown (Supporter)', heart: '💖 Forever friend heart' };
// Discord members get a new hat each week (Monday to Sunday) and keep every one they've had.
const DISCORD_HATS = [{ id: 'headset', label: '🎧 Gamer headset (Discord)' }, { id: 'bandana', label: '🟥 Bandana (Discord)' }, { id: 'antenna', label: '📡 Bot antenna (Discord)' }, { id: 'beret', label: '🎨 Beret (Discord)' }];
const weekHat = (d = new Date()) => DISCORD_HATS[Math.floor((d.getTime() / 864e5 + 3) / 7) % DISCORD_HATS.length];
function hatsFor(itemId) {
  const out = [{ id: 'santa', label: HAT_LABELS.santa }];
  for (const c of bucks.CATALOGUE) if (c.kind === 'hat' && wallet.owned.includes(c.id)) out.push({ id: c.id, label: c.name });
  if (owns('supporter')) out.push({ id: 'golden', label: HAT_LABELS.golden });
  if (itemId && bucks.level(wallet.friends[itemId] || 0) >= 5) out.push({ id: 'heart', label: HAT_LABELS.heart });
  for (const h of DISCORD_HATS) if ((settings.discordHats || []).includes(h.id)) out.push({ id: h.id, label: h.label });
  if (settings.steamPerk) out.push({ id: 'gamercap', label: 'Gamer cap (Steam perk)' });
  return out;
}
const hatAllowed = (hat, itemId) => hatsFor(itemId).some(h => h.id === hat);

let walletDirty = false;
function walletChanged() { walletDirty = true; settings.bucks = wallet; }
function saveWallet() { if (!walletDirty) return; walletDirty = false; saveSettings(); }
function gained(n) {
  if (!n) return;
  walletChanged();
  send('bucks-drop', n);
  updateBucksLabel();
}
const playEarn = () => gained(bucks.event(wallet, 'play'));
ipcMain.on('bucks-event', (_e, kind) => {
  if (fromStream(_e)) return;
  if (['nap', 'ball', 'battle'].includes(kind)) gained(bucks.event(wallet, kind));
  // A friend's buddy left a gift: only once per visit the app started itself.
  if (kind === 'visit' && visitPending && Date.now() - visitPending < 3 * 60 * 1000) { visitPending = 0; gained(bucks.event(wallet, 'visit')); ach('friend-visit'); }
});

function sendFriends() {
  send('set-friends', Object.fromEntries(Object.entries(wallet.friends).map(([k, m]) => [k, bucks.level(m)])));
}

// Every minute: buddies out earn Bucks and friendship. Not while hidden, or the PC is locked or asleep.
function bucksMinute() {
  if (settings.hidden || !win) return;
  try { if (powerMonitor.getSystemIdleState(60) === 'locked') return; } catch { /* not supported: carry on */ }
  const out = settings.things.filter(t => itemUnlocked(t.id));
  if (!out.length) return;
  gained(bucks.minute(wallet));
  settings.minutesUsed = (settings.minutesUsed || 0) + 1;
  const ups = bucks.friendMinute(wallet, out.filter(t => ITEMS[t.id].kind === 'pet').map(t => t.id));
  walletChanged();
  for (const u of ups) {
    if (u.level >= 3) ach('best-buddies');
    if (u.level >= 5) ach('forever-friend');
    const it = ITEMS[u.id];
    const who = wallet.names[u.id] || it.name;
    const extra = u.level === 2 ? `${who} will hop when your cursor comes by.`
      : u.level === 3 ? `Right-click ${who} for a new trick!`
      : u.level === 4 ? `${who} brought you a gift of ${u.gift} Buddy Bucks!`
      : `${who} can wear the Forever friend heart now.`;
    if (Notification.isSupported() && settings.buddyNews !== false) {
      const n = new Notification({ title: `❤ ${who} is now your ${u.name}!`, body: extra, icon: path.join(__dirname, '..', 'assets', 'tray.png') });
      n.on('click', () => openShopWindow('book'));
      n.show();
    }
    if (u.gift) gained(u.gift);
  }
  if (ups.length) { sendFriends(); buildTrayMenu(); }
  if (shopWin) shopWin.webContents.send('shop:update', shopState());
}

// The daily gift: the first time the app runs each day.
function checkDailyGift() {
  const n = bucks.dailyGift(wallet);
  if (!n) return;
  walletChanged(); saveWallet();
  send('bucks-gift');
  updateBucksLabel();
}

let lastBucksLabel = -1;
function updateBucksLabel() {
  const b = bucks.balance(wallet);
  if (tray) tray.setToolTip(`Bitty Hub · ${b} Buddy Bucks`);
  if (b !== lastBucksLabel) { lastBucksLabel = b; buildTrayMenu(); }
  if (shopWin) shopWin.webContents.send('shop:update', shopState());
}

// Signed in: Buddy Bucks, unlocks and friendship are backed up to the account, so a new PC or a reinstall
// loses nothing. Both copies are merged (nothing earned is lost, nothing can be bought twice).
let lastPush = 0;
async function pullBucks() {
  if (!account || !ACCOUNT_API) return;
  try {
    const res = await net.fetch(`${ACCOUNT_API}/account/bucks`, { headers: { authorization: `Bearer ${account.token}` } });
    if (!res.ok) return;
    const data = await res.json();
    const before = JSON.stringify(wallet);
    const remote = bucks.normalise({ ...(data.wallet || {}), device: wallet.device });
    wallet = bucks.merge(wallet, data.wallet || {});
    settings.bucks = wallet;
    if (JSON.stringify(wallet) !== before) { walletChanged(); saveWallet(); sendFriends(); updateBucksLabel(); buildTrayMenu(); }
    // Only save back when this PC has something the backup doesn't (each save is a write on the free plan).
    const behind = Object.entries(wallet.earned).some(([k, v]) => v > (remote.earned[k] || 0)) || wallet.owned.some(id => !remote.owned.includes(id));
    if (behind) pushBucks(true); else pushBucks();   // also sends what's unlocked here, when that has changed
  } catch { /* offline: next time */ }
}
let lastReport = '';
function pushBucks(force = false) {
  if (!account || !ACCOUNT_API) return;
  const r = appReport(), key = JSON.stringify({ ...r, at: 0, version: 0 });
  if (key !== lastReport) force = true;          // unlocks or achievements changed: send them
  if (!force && wallet.updated <= lastPush) return;
  lastReport = key;
  lastPush = wallet.updated;
  net.fetch(`${ACCOUNT_API}/account/bucks`, {
    method: 'POST', headers: { authorization: `Bearer ${account.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ wallet: { ...wallet, keepBuilds: !!settings.keepBuilds, app: appReport() } })   // the website's Buddy Book and profile show what's unlocked in the app
  }).catch(() => { lastPush = 0; });
}

// ---------- Control Centre (also the Bitty Shop and Buddy Book) ----------
// One window for everything that used to live in the tray menu. Grouped in a sidebar: Play, My buddies,
// Shop, Settings and Help. Every change it asks for goes through the same code the tray uses.
const SIZES = [['Small', 3], ['Medium', 4], ['Large', 6], ['Huge', 8]];
const hasPack = id => PACKS.some(p => p.id === id && packUnlocked(p));
function playList() {
  const L = [['battle', 'Start a battle', 'Everyone'], ['ball', 'Throw a ball', 'Everyone'], ['treats', 'Drop some treats', 'Everyone'],
    ['party', 'Dance party', 'Everyone'], ['conga', 'Conga line', 'Everyone'], ['tidy', 'Move things around', 'Everyone']];
  if (windows.supported()) L.push(['window', 'Grab a window', 'Everyone']);
  if (hasPack('serverroom')) L.push(['outage', 'Break a server', 'Server Room']);
  if (hasPack('outbreak')) L.push(['outbreak', 'Zombie outbreak', 'Outbreak'], ['supplydrop', 'Supply drop', 'Outbreak']);
  if (hasPack('nightshift')) L.push(['lightsout', 'Lights out', 'Night Shift']);
  if (hasPack('mitty')) L.push(['feed-chocolate', 'Feed Mitty chocolate', "Mitty's Pack"], ['feed-sweets', 'Feed Mitty sweets', "Mitty's Pack"]);
  L.push(['fireworks', 'Fireworks', newYearTime() ? 'New Year' : 'New Year only', !newYearTime()]);
  return L.map(([id, label, from, off]) => ({ id, label, from, off: !!off }));
}
// What one buddy can be asked to do (the same list as its right-click menu).
function actionsFor(item, lv) {
  if (item.kind !== 'pet') return [];
  const a = [['sit', 'Sit'], ['sleep', 'Nap time'], ['walk', 'Go for a walk'], ['chase', 'Chase the mouse']];
  if (!item.vehicle) a.push(['climb', 'Climb the wall'], ['grab', 'Pick something up']);
  a.push(['battle', 'Start a battle']);
  if (item.flies) a.push(['fly', 'Fly around']);
  if (item.caster) a.push(['cast', 'Cast a spell']);
  if (item.zombie) a.push(['bite', 'Bite someone']);
  if (item.curer) a.push(['cure', 'Cure a zombie']);
  if (lv >= 3) a.push(['trick', 'Show off a trick']);
  return a.map(([id, label]) => ({ id, label }));
}
function centreState() {
  const tester = PACKS.find(p => p.id === 'tester');
  return {
    version: app.getVersion(), testing: testerOn(), canTest: !!tester && packUnlocked(tester), ready: readyVersion,
    max: MAX_THINGS,
    live: live.map(t => {
      const it = ITEMS[t.id], lv = bucks.level(wallet.friends[t.id] || 0);
      return { uid: t.uid, id: t.id, name: it.name, nick: wallet.names[t.id] || '', kind: it.kind, pack: it.pack.name, hat: t.hat, zombie: t.zombie,
        level: it.kind === 'pet' ? lv : 0, levelName: it.kind === 'pet' ? bucks.LEVEL_NAMES[lv - 1] : '', acts: actionsFor(it, lv), hats: it.kind === 'pet' ? hatsFor(t.id) : [] };
    }),
    plays: playList(),
    advent: adventState(),
    achievements: achievements.view(settings.achievements || {}),
    hatList: hatsFor(null),
    settings: { screens: settings.screens === 'all' ? 'all' : 'home', homeScreen: homeKey(), screenList: screensForSettings(), discordPresence: settings.discordPresence !== false, adventPopup: settings.adventPopup !== false, mischief: !!settings.mischief, gore: !!settings.gore, goreShown: hasPack('outbreak'), snow: settings.snow || 'auto', hidden: !!settings.hidden,
      gfx: gfxMode(), gfxTier: gfxTier(), gfxAuto: settings.gfxTier || 'balanced', gfxGpu: (settings.gfxInfo && settings.gfxInfo.gpu) || '', gfxBattery: onBattery,
      scale: settings.scale, sizes: SIZES, login: app.getLoginItemSettings({ args: ['--login'] }).openAtLogin, shareStats: !!settings.shareStats, buddyNews: settings.buddyNews !== false,
      reactions: settings.reactions !== false, reactShown: reactions.supported() },
    account: ACCOUNT_API ? (account ? { username: account.username || 'you', discordLinked: !!account.discordLinked } : { signedOut: true }) : null,
    keys: licence.status().keys.length,
    // 1.4
    friends: {
      online: !!FRIENDS_API, code: settings.friend ? settings.friend.code : '', name: settings.friendName || '',
      visitor: visitorId(), last: settings.lastVisit || null,
      list: (settings.friends || []).map(c => ({ code: c, card: friendCards[c] ? { name: friendCards[c].name, by: friendCards[c].by, id: friendCards[c].id } : null }))
    },
    skins: (settings.skins || []).map(x => ({ id: x.id, item: `skins/${x.id}`, name: x.name })), maxSkins: MAX_SKINS,
    events: eventsState(),
    discord: { perk: !!settings.discordPerk, member: !!settings.discordMemberNow, hats: (settings.discordHats || []).length, weekHat: weekHat().label },
    stream: { open: !!streamWin, bg: settings.streamBg || '#00FF00', bgs: STREAM_BGS, twitch: settings.twitch || '', chat: twitch.state(), commands: Object.keys(twitch.COMMANDS) }
  };
}
let pushT = null;
function pushCentre() {
  if (!shopWin || pushT) return;
  pushT = setTimeout(() => { pushT = null; if (shopWin) shopWin.webContents.send('shop:update', shopState()); }, 250);
}
const SETTERS = {
  mischief: v => { settings.mischief = !!v; send('set-mischief', settings.mischief); },
  gore: v => { settings.gore = !!v; send('set-gore', settings.gore); },
  hidden: v => { settings.hidden = !!v; send('set-hidden', settings.hidden); },
  snow: v => { if (['auto', 'on', 'off'].includes(v)) { settings.snow = v; send('set-snow', snowOn()); } },
  gfx: v => {
    if (v === 'auto') { delete settings.gfx; gfxSlow = null; gfxOptimise('manual').catch(() => {}); applyGfx(true); }
    else if (gfx.TIERS[v]) { settings.gfx = v; applyGfx(true); }
  },
  scale: v => { if (SIZES.some(x => x[1] === v)) { settings.scale = v; send('set-scale', v); } },
  login: v => { app.setLoginItemSettings({ openAtLogin: !!v, args: ['--login'] }); },
  // Which screen is the buddies' home, and whether they use every screen.
  homeScreen: v => { if (screen.getAllDisplays().some(d => screenKey(d) === v)) { settings.homeScreen = v; syncOverlays({ reload: true }); } },
  screens: v => { settings.screens = v === 'all' ? 'all' : 'home'; syncOverlays({ reload: true }); },
  shareStats: v => { settings.shareStats = !!v; if (v) statsCheckIn(); },
  buddyNews: v => { settings.buddyNews = !!v; },
  adventPopup: v => { settings.adventPopup = !!v; },
  discordPresence: v => { settings.discordPresence = !!v; presence.enable(!!v); if (v) startPresence(); },
  reactions: v => { settings.reactions = !!v; }
};
ipcMain.handle('centre:set', async (_e, { key, value } = {}) => {
  if (key === 'testVersions') await setTesting(!!value);
  else if (SETTERS[key]) { SETTERS[key](value); saveSettings(); buildTrayMenu(); }
  return shopState();
});
ipcMain.handle('centre:play', (_e, what) => { const p = playList().find(x => x.id === what && !x.off); if (p) playSend(p.id); return true; });
ipcMain.handle('centre:thing', (_e, { uid, action } = {}) => {
  const t = live.find(x => x.uid === uid);
  if (!t || typeof action !== 'string') return false;
  const it = ITEMS[t.id], lv = bucks.level(wallet.friends[t.id] || 0);
  if (actionsFor(it, lv).some(a => a.id === action)) { playEarn(); send('thing-action', { uid, action }); }
  else if (action === 'remove' || (it.kind === 'pet' && (action === 'hat-off' || (action.startsWith('hat:') && hatAllowed(action.slice(4), t.id))))) { send('thing-action', { uid, action }); if (action.startsWith('hat:')) ach('fashion'); }
  else return false;
  return true;
});
ipcMain.handle('centre:clear', (_e, kind) => { if (['pet', 'build', 'all'].includes(kind)) send('clear', kind); return true; });
ipcMain.handle('centre:do', (_e, what) => {
  if (what === 'report') openReportWindow();
  else if (what === 'signin') openSignInWindow();
  else if (what === 'signout') signOut();
  else if (what === 'sync') syncAccount({ announce: true });
  else if (what === 'licence') openLicenceWindow('key');
  else if (what === 'redeem') openLicenceWindow('redeem');
  else if (what === 'account-page') shell.openExternal(ACCOUNT_PAGE);
  else if (what === 'restart' && readyVersion && autoUpdater) setImmediate(() => installUpdate());
  else if (what === 'update') checkForUpdates(true);
  else if (what === 'discord') shell.openExternal(DISCORD_INVITE);
  else if (what === 'stream') openStream();
  else if (what === 'hub') openHub();
  else if (what === 'tour') { if (shopWin) shopWin.webContents.send('shop:tour'); else openShopWindow('play', { tour: true }); }
  else if (what === 'toured') { settings.toured = true; saveSettings(); }
  return true;
});
let shopWin = null;
// quiet: show the window without taking focus (used when an advent door opens, so it never interrupts a game or typing).
function openShopWindow(tab = 'shop', { quiet = false, tour = false } = {}) {
  if (shopWin) {
    shopWin.webContents.send('shop:tab', tab);
    if (tour) shopWin.webContents.send('shop:tour');
    if (quiet) { if (!shopWin.isVisible() || shopWin.isMinimized()) shopWin.showInactive(); }
    else { shopWin.show(); shopWin.focus(); }
    return;
  }
  shopWin = new BrowserWindow({
    width: 1040, height: 720, minWidth: 780, minHeight: 560, resizable: true, minimizable: true, maximizable: true,
    fullscreenable: false, title: 'Bitty Buddies', show: false, autoHideMenuBar: true, backgroundColor: '#8FCBF0',
    webPreferences: { preload: path.join(__dirname, 'shop-window', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  shopWin.loadFile(path.join(__dirname, 'shop-window', 'shop.html'), { query: withLang(tour ? { tab, tour: '1' } : { tab }) });
  shopWin.once('ready-to-show', () => (quiet ? shopWin.showInactive() : shopWin.show()));
  shopWin.on('closed', () => { shopWin = null; });
}
// Real-money packs, shown in the Bitty Shop's Packs tab. Buying happens on our Payhip shop in the browser;
// the receipt email has a code to redeem on the account page, then the pack unlocks here.
const ACCOUNT_PAGE = 'https://bitty-buddies.github.io/account.html';
const PAID_PACKS = [
  { id: 'builds', name: 'Builds', price: '£1.99', url: 'https://payhip.com/b/eUfOF', packs: ['builds'],
    blurb: '10 builds for your village: a windmill, a wishing well, a fountain, a market stall and more.' },
  { id: 'fantasy', name: 'Fantasy Folk', price: '£3.99', url: 'https://payhip.com/b/tA5Ho', packs: ['fantasy'],
    blurb: '11 adventurers and 4 homes. The Witch flies on her broom and the Wizard casts real magic.' },
  { id: 'serverroom', name: 'Server Room', price: '£2.99', url: 'https://payhip.com/b/zo4WY', packs: ['serverroom'],
    blurb: 'An IT team and their kit. Boot up the servers, and your engineers fix them when they break.' },
  { id: 'outbreak', name: 'Outbreak', price: '£5.99', url: 'https://payhip.com/b/UeZck', packs: ['outbreak'],
    blurb: '42 zombies, soldiers, vehicles and outpost builds. Zombies bite, the army fights back, and only the medic can cure them.' },
  // Night Shift: shows here once it has a shop link (when it's released). Suggested price £3.99.
  { id: 'nightshift', name: 'Night Shift', price: '£3.99', url: '', packs: ['nightshift'],
    blurb: 'An 80s spooky adventure: kids on bikes, torches and walkie-talkies, gloopy things from a portal and something big in the dark. Turn the lights out.' },
  { id: 'bundle', name: 'Everything Bundle', price: '£11.99', url: 'https://payhip.com/b/ngN9f', packs: ['fantasy', 'builds', 'serverroom', 'outbreak', 'supporter'],
    blurb: 'Every pack: Fantasy Folk, Builds, Server Room and Outbreak, plus the Supporter Pack (a golden hat for everyone).' }
];
const paidOwned = p => p.packs.every(id => { const pk = PACKS.find(x => x.id === id); return pk ? packUnlocked(pk) : owns(id); });

// Everything the window shows. Private packs only appear once unlocked, and never as silhouettes.
function shopState() {
  const book = [];
  for (const p of PACKS) {
    if (p.hidden && !packUnlocked(p)) continue;
    for (const [key, it] of Object.entries(p.items)) {
      const id = `${p.id}/${key}`, i = ITEMS[id];
      if (p.advent && !dayOpen(i)) continue;            // advent doors stay a surprise
      if (p.events && !itemUnlocked(id)) continue;      // event buddies only once claimed (the Events page shows the rest)
      book.push({ id, pack: p.id, packName: p.name, file: p.file, name: i.name, blurb: i.blurb, kind: i.kind, have: itemUnlocked(id), shopId: SHOP_ITEM[id] || null, licensed: !!p.licensed });
    }
  }
  for (const sk of settings.skins || []) book.push({ id: `skins/${sk.id}`, pack: 'skins', packName: SKIN_PACK.name, file: null, name: sk.name, blurb: 'made from your skin', kind: 'pet', have: true, shopId: null, licensed: false });
  return {
    wallet: bucks.view(wallet), catalogue: bucks.CATALOGUE, book, skins: settings.skins || [],
    hats: hatsFor(null).map(h => h.id), supporter: owns('supporter'), signedIn: !!account,
    centre: centreState(),
    paid: PAID_PACKS.filter(p => p.url)
      .map(p => ({ id: p.id, name: p.name, price: p.price, blurb: p.blurb, packs: p.packs, owned: paidOwned(p) }))
  };
}
ipcMain.handle('shop:state', () => shopState());
ipcMain.handle('shop:buy', (_e, id) => {
  try {
    const it = bucks.buy(wallet, String(id));
    ach('shopper');
    walletChanged(); saveWallet();
    updateBucksLabel();
    if (it.item) send('spawn', it.item);   // a new buddy or decoration: bring it straight out
    pushBucks();
    return { ok: true, message: it.kind === 'hat' ? `${it.name} is yours! Right-click a pet → Hats to put it on.` : `${it.name} is yours and on its way to your desktop!`, state: shopState() };
  } catch (e) { return { error: e.message, state: shopState() }; }
});
ipcMain.handle('shop:name', (_e, { id, name } = {}) => {
  if (!ITEMS[id]) return shopState();
  bucks.setName(wallet, id, name);
  if (String(name || '').trim()) ach('named');
  walletChanged(); saveWallet();
  return shopState();
});
ipcMain.handle('shop:spawn', (_e, id) => { if (itemUnlocked(id)) send('spawn', id); return true; });
// Packs tab buttons. Only these fixed destinations can be opened, never a URL from the window.
ipcMain.handle('shop:open', (_e, what) => {
  const p = PAID_PACKS.find(x => x.id === what);
  if (p) shell.openExternal(p.url);
  else if (what === 'redeem') openLicenceWindow('redeem');
  else if (what === 'signin') openSignInWindow();
  else if (what === 'licence') openLicenceWindow('key');
  return true;
});
ipcMain.handle('shop:hats', (_e, hat) => { if (!hat || hatAllowed(hat, null)) { send('set-hats', hat || null); if (hat) ach('fashion'); } return true; });

ipcMain.on('thing-menu', (_e, { uid, id } = {}) => {
  const item = ITEMS[id];
  if (!item || !win || fromStream(_e)) return;
  const nick = wallet.names[id];
  const lv = bucks.level(wallet.friends[id] || 0);
  const tpl = [{ label: nick ? `${nick} (${item.name})` : item.name, enabled: false }];
  if (item.kind === 'pet') tpl.push({ label: `${'❤'.repeat(lv)}  ${bucks.LEVEL_NAMES[lv - 1]}`, enabled: false });
  tpl.push({ type: 'separator' });
  if (item.kind === 'pet') {
    const act = action => () => { playEarn(); send('thing-action', { uid, action }); };
    tpl.push({ label: 'Sit', click: act('sit') });
    tpl.push({ label: 'Nap time', click: act('sleep') });
    tpl.push({ label: 'Go for a walk', click: act('walk') });
    tpl.push({ label: 'Chase the mouse', click: act('chase') });
    if (!item.vehicle) tpl.push({ label: 'Climb the wall', click: act('climb') });
    if (!item.vehicle) tpl.push({ label: 'Pick something up', click: act('grab') });
    tpl.push({ label: 'Start a battle!', click: act('battle') });
    if (item.flies) tpl.push({ label: '🧹 Fly around', click: act('fly') });
    if (item.caster) tpl.push({ label: '✨ Cast a spell', click: act('cast') });
    if (item.zombie) tpl.push({ label: '🧟 Bite someone', click: act('bite') });
    if (item.curer) tpl.push({ label: '💉 Cure a zombie', click: act('cure') });
    tpl.push({ type: 'separator' });
    if (lv >= 3) tpl.push({ label: '⭐ Show off a trick', click: () => { playEarn(); send('thing-action', { uid, action: 'trick' }); } });
    tpl.push({ label: '🎩 Hats', submenu: [
      ...hatsFor(id).map(h => ({ label: h.label, click: () => { send('thing-action', { uid, action: `hat:${h.id}` }); ach('fashion'); } })),
      { type: 'separator' },
      { label: 'Take hat off', click: () => send('thing-action', { uid, action: 'hat-off' }) },
      { label: 'Get more in the Bitty Shop…', click: () => openShopWindow('shop') }
    ] });
    tpl.push({ type: 'separator' });
  }
  tpl.push({ label: `Remove ${item.name}`, click: () => send('thing-action', { uid, action: 'remove' }) });
  Menu.buildFromTemplate(trMenu(tpl)).popup({ window: overlays.get(keyOfSender(_e)) || win });
});

// ---------- tray ----------
function spawnMenu(kind) {
  const packs = PACKS
    .map(p => ({ p, items: Object.values(ITEMS).filter(i => i.pack === p && i.kind === kind) }))
    .filter(g => g.items.length)
    .map(g => (g.p.shop ? { ...g, items: g.items.filter(i => itemUnlocked(i.id)) } : g))
    .filter(g => g.items.length)
    .filter(g => !g.p.hidden || packUnlocked(g.p)); // private packs don't even show as locked
  const toEntry = i => ({ label: i.blurb ? `${i.name}  —  ${i.blurb}` : i.name, click: () => send('spawn', i.id) });
  const lockedEntries = g => [
    { label: `${g.items.map(i => i.name).join(', ')}`, enabled: false },
    { type: 'separator' },
    { label: 'Get this pack…', click: () => openShopWindow('packs') }
  ];
  const group = g => g.p.advent ? adventGroup(g, toEntry) : packUnlocked(g.p)
    ? { label: g.p.name, submenu: g.items.map(toEntry) }
    : { label: `🔒 ${g.p.name}`, submenu: lockedEntries(g) };
  if (packs.length === 1) return packUnlocked(packs[0].p) ? packs[0].items.map(toEntry) : lockedEntries(packs[0]);
  return packs.map(group);
}

// An advent pack's menu: the doors opened so far, in order, and when the next one opens.
function adventGroup(g, toEntry) {
  const all = Object.values(ITEMS).filter(i => i.pack === g.p && i.day).sort((a, b) => a.day - b.day);
  const open = all.filter(dayOpen);
  const next = all.find(i => !dayOpen(i));
  const mine = g.items.filter(dayOpen).sort((a, b) => a.day - b.day)
    .map(i => ({ ...toEntry(i), label: `${i.day}.  ${toEntry(i).label}` }));
  const info = [];
  if (next) {
    const when = new Date(opensAt(next));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((when - today) / 86400000);
    info.push({ label: !open.length ? `🎄 The first door opens ${days === 1 ? 'tomorrow' : `on ${next.day} December`}` : `🎁 Door ${next.day} opens ${days === 1 ? 'tomorrow' : `on ${next.day} December`}`, enabled: false });
  } else info.push({ label: '🎄 All 25 doors are open. Merry Christmas!', enabled: false });
  return { label: `🎄 ${g.p.name} (${open.length} of ${all.length})`, submenu: [...mine, ...(mine.length ? [{ type: 'separator' }] : []), ...info] };
}

// Tells the user when new advent doors open (on start-up, after sleep, and as midnight passes).
function checkAdvent() {
  if (!settings.advent || typeof settings.advent !== 'object') settings.advent = {};
  let changed = false;
  for (const p of PACKS.filter(x => x.advent && packUnlocked(x))) {
    const open = Object.values(ITEMS).filter(i => i.pack === p && i.day && dayOpen(i)).sort((a, b) => a.day - b.day);
    const fresh = open.filter(i => i.day > (settings.advent[p.id] || 0));
    if (!fresh.length) continue;
    settings.advent[p.id] = open[open.length - 1].day;
    changed = true;
    const last = fresh[fresh.length - 1];
    const title = fresh.length === 1 ? `🎄 Door ${last.day} is open: ${last.name}!` : `🎄 ${fresh.length} advent doors are open!`;
    const body = fresh.length === 1
      ? `${last.blurb.charAt(0).toUpperCase()}${last.blurb.slice(1)}. Click to bring ${last.kind === 'build' ? 'it' : 'them'} to your desktop.`
      : `${fresh.map(i => i.name).join(', ')}. Find them in the tray under Spawn and Build. Click to meet ${last.name}.`;
    if (Notification.isSupported()) {
      const n = new Notification({ title, body, icon: path.join(__dirname, '..', 'assets', 'tray.png') });
      n.on('click', () => openShopWindow('advent'));
      n.show();
    }
    // Pop the calendar up (without stealing focus) and send today's newest buddy out to say hello.
    if (settings.adventPopup !== false) {
      if (settings.things.length < MAX_THINGS) send('spawn', last.id);
      setTimeout(() => openShopWindow('advent', { quiet: true }), 1500);
    }
  }
  if (changed) { saveSettings(); buildTrayMenu(); }
}
// The Control Centre's advent calendar page: every door, but only the opened ones say who is inside.
function adventState() {
  const p = PACKS.find(x => x.advent && packUnlocked(x));
  if (!p) return null;
  const items = Object.values(ITEMS).filter(i => i.pack === p && i.day).sort((a, b) => a.day - b.day);
  const now = new Date(), today = now.getFullYear() === p.advent && now.getMonth() === 11 ? now.getDate() : 0;
  return { name: p.name, year: p.advent, today, doors: items.map(i => dayOpen(i)
    ? { day: i.day, open: true, id: i.id, name: i.name, blurb: i.blurb, kind: i.kind, nick: wallet.names[i.id] || '' }
    : { day: i.day, open: false }) };
}

const PLAY_ACH = { party: 'party', conga: 'conga', battle: 'battle', outbreak: 'outbreak', outage: 'server-down', window: 'window-tug' };
const playSend = what => {
  playEarn(); send('play', what);
  if (PLAY_ACH[what]) ach(PLAY_ACH[what]);
};

function buildTrayMenu() {
  // Short on purpose: everything else lives in the Control Centre window.
  const menu = Menu.buildFromTemplate(trMenu([
    { label: `Bitty Buddies v${app.getVersion()}${testerOn() ? ' · testing' : ''}`, enabled: false },
    { label: 'Open Bitty Buddies…', click: () => openShopWindow('play') },
    { label: 'Open Bitty Hub…', click: () => openHub() },
    ...(() => {
      const got = apps ? apps.hubApps() : {}, names = { farm: '🌾 Bitty Farm', focus: '🎯 Bitty Focus', stream: '📺 Bitty Stream' };
      const ids = Object.keys(names).filter(id => got[id] && got[id].installed);
      return ids.length ? [{ label: 'Apps', submenu: ids.map(id => ({ label: names[id], click: () => apps.open(id) })) }] : [];
    })(),
    { type: 'separator' },
    { label: 'Spawn', submenu: spawnMenu('pet') },
    { label: 'Build', submenu: spawnMenu('build') },
    { label: 'Play', submenu: playList().filter(p => !p.off).map(p => ({ label: p.label, click: () => playSend(p.id) })) },
    {
      label: 'Hide everything', type: 'checkbox', checked: settings.hidden,
      click: i => { settings.hidden = i.checked; saveSettings(); send('set-hidden', settings.hidden); pushCentre(); }
    },
    { type: 'separator' },
    { label: `🪙 ${bucks.balance(wallet)} Buddy Bucks`, click: () => openShopWindow('shop') },
    { label: '🛒 Get more packs…', click: () => openShopWindow('packs') },
    { type: 'separator' },
    // Updates check and download by themselves; the tray only shows up once one is ready to install.
    ...(readyVersion ? [{ label: `🎉 Restart to update to v${readyVersion}`, click: () => setImmediate(() => installUpdate()) }] : []),
    { label: 'Report a problem…', click: openReportWindow },
    { label: 'Quit', click: () => app.quit() }
  ]));
  tray.setContextMenu(menu);
  pushCentre();
}

function createTray() {
  const file = 'tray.png';
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', file));
  tray = new Tray(icon);
  tray.setToolTip('Bitty Hub');
  buildTrayMenu();
  // Left-click opens the Control Centre; right-click shows the short menu.
  tray.on('click', () => openHub());
}

// ---------- auto-update (GitHub Releases) ----------
const pub = (pkg.build && pkg.build.publish && pkg.build.publish[0]) || {};
let manualCheck = false;
let autoUpdater = null;
let readyVersion = null;   // an update that has downloaded and is waiting for a restart
let lastAutoCheck = 0;

// Restarting to update opens the Bitty Buddies Updater (the installer's window, shipped in resources/updater):
// it waits for the app to close, installs the downloaded update with a progress bar, then starts the app again.
// If it's missing for any reason, the standard update install runs instead.
let downloadedFile = null;
function installUpdate() {
  const updater = path.join(process.resourcesPath || '', 'updater', 'Bitty Buddies Updater.exe');
  try {
    if (downloadedFile && fs.existsSync(downloadedFile) && fs.existsSync(updater)) {
      require('child_process').spawn(updater, ['--update', downloadedFile], { detached: true, stdio: 'ignore' }).unref();
      autoUpdater.autoInstallOnAppQuit = false;   // the updater does it
      saveWallet();
      app.quit();
      return;
    }
  } catch { /* fall back below */ }
  autoUpdater.quitAndInstall();
}
function setupUpdates() {
  if (!app.isPackaged) return;
  autoUpdater = require('electron-updater').autoUpdater; // loaded lazily: only the installed app needs it
  autoUpdater.autoDownload = true;   // downloads in the background
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', () => {
    manualCheck = false;
  });
  autoUpdater.on('update-not-available', () => {
    if (manualCheck) dialog.showMessageBox({ type: 'info', message: "You're on the latest version.", detail: `v${app.getVersion()}` });
    manualCheck = false;
  });
  autoUpdater.on('update-downloaded', async info => {
    if (info && info.downloadedFile) downloadedFile = info.downloadedFile;
    if (readyVersion === info.version) return; // already told them about this one
    readyVersion = info.version;
    buildTrayMenu();
    const r = await dialog.showMessageBox({
      type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0,
      message: `Bitty Buddies ${info.version} is ready`,
      detail: 'Restart to finish updating (or it will install next time you quit).'
    });
    if (r.response === 0) setImmediate(() => installUpdate());
  });
  autoUpdater.on('error', err => {
    if (manualCheck) dialog.showErrorBox('Update check failed', String((err && err.message) || err));
    manualCheck = false;
  });

  // Check at launch, every 30 minutes while the app is open, and when the PC wakes up
  // or is unlocked (sleeping laptops can miss the timer for hours).
  const autoCheck = () => {
    if (readyVersion || Date.now() - lastAutoCheck < 5 * 60 * 1000) return;
    lastAutoCheck = Date.now();
    checkForUpdates(false);
  };
  autoCheck();
  setInterval(autoCheck, 30 * 60 * 1000);
  powerMonitor.on('resume', () => setTimeout(autoCheck, 15000));
  powerMonitor.on('unlock-screen', () => setTimeout(autoCheck, 15000));
}

// ---------- test versions ----------
// A Tester licence key (made in the Admin Tool) adds "Get test versions" to the tray. Testers get each new
// version as soon as it's built; everyone else only gets it once it's been checked and promoted to a full release.
const testerOn = () => !!settings.testVersions && licence.isUnlocked('tester');
async function setTesting(on) {
  if (on) {
    const r = await dialog.showMessageBox({
      type: 'question', buttons: ['Get test versions', 'Cancel'], defaultId: 0, cancelId: 1,
      message: 'Get test versions?',
      detail: 'You’ll get new versions before everyone else so you can check them. They might have the odd bug: use “Report a problem…” in this menu if something’s wrong.\n\nTurning this off keeps you on your current version until the next full release.'
    });
    if (r.response !== 0) { buildTrayMenu(); return; }
  }
  settings.testVersions = on;
  saveSettings();
  buildTrayMenu();
  if (on) checkForUpdates(false);
}

function checkForUpdates(manual) {
  if (!app.isPackaged || !autoUpdater) {
    if (manual) dialog.showMessageBox({ type: 'info', message: 'Updates only work in the installed app.' });
    return;
  }
  manualCheck = manual;
  autoUpdater.allowPrerelease = testerOn();        // test versions are GitHub pre-releases
  autoUpdater.checkForUpdates().catch(() => {});
}

// ---------- anonymous user count ----------
function statsCheckIn() {
  if (!app.isPackaged || !settings.shareStats) return;
  if (!settings.stats || typeof settings.stats !== 'object') settings.stats = {};
  stats.checkIn(settings.stats, { version: app.getVersion(), licensed: licence.status().active })
    .then(changed => { if (changed) saveSettings(); })
    .catch(() => {});
}


// ======================= 1.4: skins, friends, events, Discord perks, streaming =======================
const DISCORD_INVITE = 'https://discord.gg/aCHyjABJG7';
const newId = () => require('crypto').randomBytes(4).toString('hex');

// ---------- achievements ----------
function ach(id) {
  const a = achievements.BY_ID[id];
  if (!a || !wallet) return;
  settings.achievements = settings.achievements || {};
  if (settings.achievements[id]) return;
  settings.achievements[id] = new Date().toISOString();
  logActivity(`You unlocked ${a.name}`);
  saveSettings();
  pushHub();
  if (Notification.isSupported() && settings.buddyNews !== false) {
    const n = new Notification({ title: `🏆 Achievement: ${a.name}`, body: a.desc, icon: path.join(__dirname, '..', 'assets', 'tray.png') });
    n.on('click', () => openShopWindow('achievements'));
    n.show();
  }
  pushCentre();
  setTimeout(() => pushBucks(true), 3000);     // shows on your profile on the website
}
// Achievements that come from adding things up, checked every minute.
function achTick() {
  if (!wallet) return;
  const earned = Object.values(wallet.earned || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  if (earned >= 100) ach('bucks-100');
  if (earned >= 1000) ach('bucks-1000');
  if (earned >= 5000) ach('bucks-5000');
  const st = wallet.stats || {};
  if ((st.battles || 0) >= 25) ach('battles-25');
  if ((st.naps || 0) >= 50) ach('naps-50');
  if ((st.balls || 0) >= 25) ach('fetch-25');
  if (PACKS.some(p => p.licensed && !p.testing && p.id !== 'tester' && owns(p.id))) ach('pack-owner');
  if (Object.keys(ITEMS).filter(itemUnlocked).length >= 50) ach('collector');
  for (const p of PACKS.filter(x => x.advent && packUnlocked(x))) if ((settings.advent || {})[p.id] >= 25) ach('advent');
  if (new Date().getHours() === 3 && !settings.hidden && live.some(t => ITEMS[t.id] && ITEMS[t.id].kind === 'pet')) ach('night-owl');
  const today = bucks.dayKey(new Date());
  if (settings.lastDay !== today) { settings.lastDay = today; settings.daysUsed = (settings.daysUsed || 0) + 1; saveSettings(); }
  if (settings.daysUsed >= 7) ach('regular');
  if (settings.daysUsed >= 30) ach('veteran');
}
// What the app tells your account (signed in only), so the website's Buddy Book and profile match the app:
// the packs unlocked here, claimed event buddies and achievements. Sent with the Buddy Bucks backup.
function appReport() {
  return {
    packs: PACKS.filter(p => packUnlocked(p) && p.id !== 'tester').map(p => p.id),
    claimed: settings.claimed || [],
    achievements: settings.achievements || {},
    version: app.getVersion(),
    at: new Date().toISOString()
  };
}

// ---------- skin buddies ----------
async function addSkin() {
  if ((settings.skins || []).length >= MAX_SKINS) return { error: `You can have up to ${MAX_SKINS} skin buddies. Remove one first.` };
  const r = await dialog.showOpenDialog(shopWin || undefined, { title: 'Pick a skin file', filters: [{ name: 'Skin pictures (PNG)', extensions: ['png'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return { cancelled: true };
  const file = r.filePaths[0];
  try {
    if (fs.statSync(file).size > 256 * 1024) throw new Error('That file is too big to be a skin.');
    const img = nativeImage.createFromPath(file);
    const { width, height } = img.getSize();
    if (width !== 64 || (height !== 64 && height !== 32)) throw new Error(`Skins are 64 by 64 pixels (or the old 64 by 32). That picture is ${width} by ${height}.`);
    const bmp = img.toBitmap();            // BGRA on Windows, one byte each
    const rgba = (x, y) => { const i = (y * width + x) * 4; return [bmp[i + 2], bmp[i + 1], bmp[i], bmp[i + 3]]; };
    const parts = BBSkin.partsFrom(rgba, height);
    const name = path.basename(file, path.extname(file)).replace(/[_-]+/g, ' ').replace(/[^\p{L}\p{N} '.]/gu, '').trim().slice(0, 20) || 'Skin buddy';
    const sk = { id: newId(), name, parts };
    registerSkin(sk);
    settings.skins = [...(settings.skins || []), sk];
    saveSettings();
    send('add-skin', sk);
    if (live.length < MAX_THINGS) send('spawn', `skins/${sk.id}`);
    ach('skin');
    return { ok: true, message: `${name} is on your desktop!` };
  } catch (e) { return { error: e.message || 'That picture couldn’t be read.' }; }
}
function removeSkin(id) {
  const full = `skins/${id}`;
  if (!(settings.skins || []).some(x => x.id === id)) return;
  settings.skins = settings.skins.filter(x => x.id !== id);
  settings.things = settings.things.filter(t => t.id !== full);
  delete ITEMS[full];
  if (settings.visitBuddy === full) settings.visitBuddy = '';
  saveSettings();
  send('remove-skin', full);
}

// ---------- friend visits ----------
const FRIENDS_API = ACCOUNT_API ? `${ACCOUNT_API}/friends` : '';
let friendCards = {}, visitPending = 0, cardSent = '';
async function friendCode() {
  if (settings.friend && /^[A-Z2-9]{6}$/.test(settings.friend.code || '')) return settings.friend;
  if (!FRIENDS_API) return null;
  try {
    const res = await net.fetch(`${FRIENDS_API}/register`, { method: 'POST' });
    const d = await res.json();
    if (!res.ok || !d.code) return null;
    settings.friend = { code: d.code, secret: d.secret };
    saveSettings();
    return settings.friend;
  } catch { return null; }
}
// Which buddy goes visiting: the one picked, else the first buddy out, else Pup.
function visitorId() {
  const ok = id => id && ITEMS[id] && ITEMS[id].kind === 'pet' && itemUnlocked(id) && !ITEMS[id].pack.hidden;
  if (ok(settings.visitBuddy)) return settings.visitBuddy;
  const out = settings.things.find(t => ok(t.id));
  return out ? out.id : 'critters/pup';
}
function myCard() {
  const id = visitorId(), it = ITEMS[id];
  const worn = settings.things.find(t => t.id === id && t.hat);
  const card = { id, name: wallet.names[id] || it.name, by: settings.friendName || (account && account.username) || 'A friend' };
  if (worn) card.hat = worn.hat;
  if (it.skin) card.skin = (settings.skins.find(x => `skins/${x.id}` === id) || {}).parts;
  return card;
}
async function pushCard() {
  const me = await friendCode();
  if (!me) return;
  const card = myCard(), key = JSON.stringify(card);
  if (key === cardSent) return;
  try {
    const res = await net.fetch(`${FRIENDS_API}/card`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: me.code, secret: me.secret, card }) });
    if (res.ok) cardSent = key;
  } catch { /* offline: next time */ }
}
async function fetchCards(codes = settings.friends || []) {
  if (!FRIENDS_API || !codes.length) return {};
  try {
    const res = await net.fetch(`${FRIENDS_API}/cards?codes=${codes.join(',')}`);
    const d = await res.json();
    return res.ok ? d.cards || {} : {};
  } catch { return null; }
}
async function refreshFriends() {
  const cards = await fetchCards();
  if (cards) { friendCards = cards; pushCentre(); }
}
function startVisit(code, { manual = false, card: given = null, invited = false } = {}) {
  const card = given || friendCards[code];
  if (!card || !win || settings.hidden) return false;
  const packId = card.id.split('/')[0];
  const pk = PACKS.find(p => p.id === packId && !p.hidden);
  if (!pk && packId !== 'skins') return false;
  visitPending = Date.now();
  settings.lastVisit = { code, at: new Date().toISOString(), name: card.name, by: card.by };
  saveSettings();
  send('visit', { card, file: pk ? pk.file : null });
  if (!manual && Notification.isSupported() && settings.buddyNews !== false) {
    new Notification({ title: `👋 ${card.name} came to visit!`, body: invited ? `${card.by} sent their buddy over with a gift.` : `${card.by}'s buddy dropped by with a gift.`, icon: path.join(__dirname, '..', 'assets', 'tray.png') }).show();
  }
  logActivity(`${card.by}'s ${card.name} came to visit`);
  pushCentre();
  return true;
}
// Now and then (at most every 40 minutes), a friend's buddy drops by.
function maybeVisit() {
  const codes = Object.keys(friendCards).filter(c => friendCards[c]);
  if (!codes.length || settings.hidden) return;
  try { if (powerMonitor.getSystemIdleState(120) !== 'active') return; } catch { /* fine */ }
  const last = settings.lastVisit ? Date.parse(settings.lastVisit.at) : 0;
  if (Date.now() - last < 40 * 60 * 1000 || Math.random() > 0.5) return;
  startVisit(codes[Math.floor(Math.random() * codes.length)]);
}
ipcMain.handle('friends:do', async (_e, { what, value } = {}) => {
  const v = String(value ?? '').trim();
  if (what === 'add') {
    const code = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z2-9]{6}$/.test(code)) return { error: 'Friend codes are 6 letters and numbers, like K7Q2MX.', state: shopState() };
    const me = await friendCode();
    if (me && me.code === code) return { error: 'That’s your own code. Send it to a friend instead!', state: shopState() };
    const list = settings.friends || [];
    if (list.includes(code)) return { error: 'You’ve already added that friend.', state: shopState() };
    if (list.length >= 20) return { error: 'You can have up to 20 friends.', state: shopState() };
    const cards = await fetchCards([code]);
    if (cards === null) return { error: 'Couldn’t reach the friends server. Check you’re online.', state: shopState() };
    if (!(code in cards)) return { error: 'No one has that friend code. Check it and try again.', state: shopState() };
    settings.friends = [...list, code];
    friendCards[code] = cards[code];
    saveSettings();
    ach('friend-added');
    return { ok: true, message: cards[code] ? `Added! ${cards[code].name} will drop by now and then.` : 'Added! Their buddy will visit once they’ve opened Bitty Buddies 1.4.', state: shopState() };
  }
  if (what === 'remove') { settings.friends = (settings.friends || []).filter(c => c !== v); delete friendCards[v]; saveSettings(); }
  else if (what === 'name') { settings.friendName = v.replace(/[<>\u0000-\u001f]/g, '').slice(0, 24); saveSettings(); pushCard(); }
  else if (what === 'visitor') { if (ITEMS[v] && ITEMS[v].kind === 'pet' && itemUnlocked(v)) { settings.visitBuddy = v; saveSettings(); pushCard(); } }
  else if (what === 'visit') {
    const codes = Object.keys(friendCards).filter(c => friendCards[c]);
    const pick = codes.includes(v) ? v : codes[Math.floor(Math.random() * codes.length)];
    if (!pick || !startVisit(pick, { manual: true })) return { error: 'None of your friends has a buddy ready to visit yet.', state: shopState() };
    return { ok: true, message: `${friendCards[pick].name} is on the way!`, state: shopState() };
  }
  else if (what === 'copy') { const me = await friendCode(); if (me) { require('electron').clipboard.writeText(me.code); return { ok: true, message: `Copied ${me.code}. Send it to a friend!`, state: shopState() }; } return { error: 'Couldn’t get a friend code. Check you’re online.', state: shopState() }; }
  return { ok: true, state: shopState() };
});

// ---------- monthly events ----------
function checkEvents() {
  const key = monthKey();
  const due = Object.values(ITEMS).filter(i => i.pack.events && i.month === key && !(settings.claimed || []).includes(i.id));
  if (!due.length) return;
  settings.claimed = [...(settings.claimed || []), ...due.map(i => i.id)];
  saveSettings(); buildTrayMenu(); ach('event-buddy');  const it = due[0];
  if (Notification.isSupported()) {
    const n = new Notification({ title: `🎉 ${it.event} event: meet ${it.name}!`, body: `This month's limited buddy is yours for good. Click to bring ${it.name} out.`, icon: path.join(__dirname, '..', 'assets', 'tray.png') });
    n.on('click', () => openShopWindow('events'));
    n.show();
  }
  if (settings.adventPopup !== false) {
    if (settings.things.length < MAX_THINGS) send('spawn', it.id);
    setTimeout(() => openShopWindow('events', { quiet: true }), 1500);
  }
  pushCentre();
}
// What's on right now, for the banner in Bitty Hub: the advent calendar in December, else this month's event buddy.
function eventNow() {
  const d = new Date();
  const adv = PACKS.find(p => p.advent && packUnlocked(p));
  if (adv && d.getMonth() === 11 && d.getDate() <= 25) {
    const opened = Object.values(ITEMS).filter(i => i.pack === adv && dayOpen(i)).length;
    return { kind: 'advent', title: `${adv.name}: door ${d.getDate()} is open`, text: `A new festive buddy behind every door until Christmas Day. ${opened} of 25 opened so far, all free.`, until: new Date(d.getFullYear(), 11, 26).getTime(), open: 'advent' };
  }
  const it = Object.values(ITEMS).find(i => i.pack.events && i.month === monthKey());
  if (it) {
    const have = itemUnlocked(it.id);
    return { kind: 'month', title: `${it.event} event`, text: have ? `${it.name} is yours for good. Bring them out from Spawn.` : `This month's limited buddy is free while the event lasts. Open the app this month to get them.`, until: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(), open: 'events' };
  }
  return null;
}
function eventsState() {
  const key = monthKey();
  return Object.values(ITEMS).filter(i => i.pack.events).sort((a, b) => a.month.localeCompare(b.month)).map(i => {
    const have = itemUnlocked(i.id);
    const when = new Date(Number(i.month.slice(0, 4)), Number(i.month.slice(5)) - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const status = have ? 'claimed' : i.month === key ? 'now' : i.month > key ? 'soon' : 'missed';
    return { id: i.id, name: have ? i.name : '', blurb: have ? i.blurb : '', event: i.event, month: i.month, when, status };
  });
}

// ---------- Discord perks ----------
// Being in our Discord (with Discord linked to your account) unlocks Bitty Bot for good,
// and each week you're a member adds that week's Discord hat.
// Steam perk: link Steam on your website account to get the Gamer cap.
function steamPerkCheck(linked) {
  if (!linked || settings.steamPerk) return;
  settings.steamPerk = true; saveSettings(); buildTrayMenu(); pushCentre();
  if (Notification.isSupported()) new Notification({ title: '🎮 Steam linked!', body: 'Thanks for linking Steam. Your buddies can wear the new Gamer cap (Hats and outfits).', icon: path.join(__dirname, '..', 'assets', 'tray.png') }).show();
}
function discordPerkCheck(member) {
  settings.discordMemberNow = member;
  let changed = false;
  if (member) ach('discord');
  if (member && !settings.discordPerk) {
    settings.discordPerk = true; changed = true;
    refreshUnlocks();
    if (Notification.isSupported()) new Notification({ title: '💬 Thanks for joining the Discord!', body: 'Bitty Bot is now in your Spawn list, and you get a new Discord hat every week.', icon: path.join(__dirname, '..', 'assets', 'tray.png') }).show();
  }
  if (member) {
    const h = weekHat().id;
    if (!(settings.discordHats || []).includes(h)) { settings.discordHats = [...(settings.discordHats || []), h]; changed = true; }
  }
  if (changed) { saveSettings(); buildTrayMenu(); }
  pushCentre();
}

// ---------- streamer window ----------
function openStream() {
  ach('streamer');
  if (streamWin) { streamWin.show(); streamWin.focus(); return; }
  streamWin = new BrowserWindow({
    width: 1280, height: 420, minWidth: 480, minHeight: 200, title: 'Bitty Buddies stream window', autoHideMenuBar: true,
    backgroundColor: settings.streamBg || '#00FF00', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
  });
  streamWin.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: { stream: '1' } });
  streamWin.webContents.on('did-finish-load', () => {
    streamWin.webContents.send('init', { ...initData(), hidden: false, mischief: false, windowGrab: false, stream: true, streamBg: settings.streamBg || '#00FF00' });
    streamWin.webContents.send('set-friends', Object.fromEntries(Object.entries(wallet.friends).map(([k, m]) => [k, bucks.level(m)])));
    streamWin.show();
  });
  streamWin.on('closed', () => { streamWin = null; twitch.stop(); pushCentre(); });
  if (settings.twitch) watchChat();
  pushCentre();
}
function watchChat() {
  twitch.watch(settings.twitch || '', {
    onCommand: play => (play === 'wave' ? send('react', 'wave') : send('play', play)),   // no Buddy Bucks from chat
    onState: () => pushCentre()
  });
}
const STREAM_BGS = ['#00FF00', '#FF00FF', '#0000FF', '#000000', '#FFFFFF'];
ipcMain.handle('stream:do', (_e, { what, value } = {}) => {
  if (what === 'open') openStream();
  else if (what === 'close') { if (streamWin) streamWin.close(); }
  else if (what === 'bg' && STREAM_BGS.includes(value)) { settings.streamBg = value; saveSettings(); if (streamWin) { streamWin.setBackgroundColor(value); streamWin.webContents.send('stream-bg', value); } }
  else if (what === 'twitch') {
    const ch = String(value || '').trim().toLowerCase().replace(/^#|^https?:\/\/(www\.)?twitch\.tv\//g, '').replace(/\/.*$/, '');
    settings.twitch = /^[a-z0-9_]{3,25}$/.test(ch) ? ch : '';
    saveSettings();
    if (streamWin) watchChat();
  }
  return shopState();
});

ipcMain.handle('skins:do', async (_e, { what, value } = {}) => {
  if (what === 'add') { const r = await addSkin(); return { ...r, state: shopState() }; }
  if (what === 'remove') removeSkin(String(value || ''));
  return { ok: true, state: shopState() };
});


// ======================= 1.4.3: Bitty Hub =======================
// A launcher-style window: your library (with Bitty Buddies' achievements), the store, friends with chat,
// "now playing" and pet invites, and your profile. Chat, presence and invites go through our server, and only
// between mutual friends (you've both added each other's friend code).
const SOCIAL_API = ACCOUNT_API ? `${ACCOUNT_API}/social` : '';
let hubWin = null, social = { friends: {}, last: 0, ok: false };
function logActivity(text) {
  settings.activity = [{ text, at: new Date().toISOString() }, ...(settings.activity || [])].slice(0, 30);
}
const myName = () => settings.friendName || (account && account.username) || 'A friend';
let rolesSentAt = 0, rolesFor = null;
async function socialPost(route, body) {
  const me = await friendCode();
  if (!me || !SOCIAL_API) throw new Error('Friends aren’t available right now. Check you’re online.');
  const headers = { 'content-type': 'application/json' };
  // Every 10 minutes (or after signing in or out) the server checks your account and shows friends your role badges.
  const who = account ? account.token : '';
  if (route === 'sync' && (Date.now() - rolesSentAt > 600000 || rolesFor !== who)) {
    body = { ...body, roles: true }; if (who) headers.authorization = `Bearer ${who}`;
    rolesSentAt = Date.now(); rolesFor = who;
  }
  const res = await net.fetch(`${SOCIAL_API}/${route}`, { method: 'POST', headers, body: JSON.stringify({ code: me.code, secret: me.secret, ...body }) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || 'The friends server said no.');
  return d;
}
let syncing2 = false;
async function socialSync() {
  if (syncing2) return;
  syncing2 = true;
  try {
    const share = settings.sharePresence !== false;
    const now = share ? (reactions.nowPlaying() || { kind: 'app', title: 'Bitty Buddies' }) : null;
    const d = await socialPost('sync', { name: myName(), friends: settings.friends || [], now, share, since: settings.chatSince || 0, badges: myBadges() });
    social = { friends: d.friends || {}, ok: true };
    settings.chats = settings.chats || {};
    const me = settings.friend && settings.friend.code;
    let fresh = 0, from = null;
    for (const m of d.msgs || []) {
      const other = m.a === me ? m.b : m.a;
      const list = settings.chats[other] = settings.chats[other] || [];
      if (list.some(x => x.id === m.id)) continue;
      list.push({ id: m.id, me: m.a === me, text: m.text, at: m.at });
      if (list.length > 200) list.splice(0, list.length - 200);
      if (m.a !== me) { fresh++; from = other; settings.unread = settings.unread || {}; settings.unread[other] = (settings.unread[other] || 0) + 1; }
    }
    settings.chatSince = Math.max(settings.chatSince || 0, ...(d.msgs || []).map(m => m.id));
    if (fresh && (!hubWin || !hubWin.isFocused()) && Notification.isSupported()) {
      const who = (social.friends[from] && social.friends[from].name) || 'A friend';
      const last = settings.chats[from][settings.chats[from].length - 1];
      const n = new Notification({ title: `💬 ${who}`, body: last ? last.text : 'Sent you a message', icon: path.join(__dirname, '..', 'assets', 'tray.png') });
      n.on('click', () => openHub({ chat: from }));
      n.show();
    }
    for (const inv of d.invites || []) startVisit(inv.from, { card: inv.card, invited: true });
    if (fresh || (d.msgs || []).length) saveSettings();
    pushHub();
  } catch { social.ok = false; pushHub(); }
  finally { syncing2 = false; }
}
// Achievement badges friends can see: the count and the 3 most recent.
// 1.5: Bitty Buddies became Bitty Hub. "Start with computer" pointed at the old Bitty Buddies.exe, so point it at Bitty Hub.
function migrateToHub() {
  if (process.platform !== 'win32' || settings.hubMigrated) return;
  try {
    const oldExe = path.join(path.dirname(process.execPath), 'Bitty Buddies.exe');
    if (path.basename(process.execPath) !== 'Bitty Buddies.exe' && app.getLoginItemSettings({ path: oldExe }).openAtLogin) {
      app.setLoginItemSettings({ openAtLogin: false, path: oldExe });
      app.setLoginItemSettings({ openAtLogin: true, args: ['--login'] });
    }
  } catch { /* leave it: they can switch it on again in Settings */ }
  settings.hubMigrated = true; saveSettings();
}

// Discord Rich Presence: the app ID comes from the server once, then is kept.
let presenceT = null;
async function startPresence() {
  if (settings.discordPresence === false || process.platform !== 'win32') return;
  // Ask every start, so a change of Discord app (Bitty Admin → Bitty Hub) reaches everyone. Offline: keep the last one.
  if (ACCOUNT_API) {
    try {
      const r = await net.fetch(`${ACCOUNT_API}/app/config`, { signal: AbortSignal.timeout(8000) }); const d = await r.json();
      const id = /^\d{15,22}$/.test(d.discordApp || '') ? d.discordApp : '';
      if (id !== (settings.discordApp || '')) { settings.discordApp = id; saveSettings(); }
    } catch { /* try again next start */ }
  }
  if (settings.discordApp === '1570452686875262996') { settings.discordApp = ''; saveSettings(); }   // that's Bitty Admin, never show it
  if (!settings.discordApp) return;
  presence.start(settings.discordApp);
  const tick = () => {
    if (settings.discordPresence === false) return;
    const n = live.length, got = Object.keys(settings.achievements || {}).length;
    presence.set({
      details: settings.hidden ? 'Buddies having a nap' : n === 1 ? '1 buddy on the desktop' : `${n} buddies on the desktop`,
      state: hubWin && !hubWin.isDestroyed() && hubWin.isFocused() ? 'Hanging out in Bitty Hub' : `${got} of ${achievements.LIST.length} achievements`
    });
  };
  tick(); clearInterval(presenceT); presenceT = setInterval(tick, 15000);
}
function myBadges() {
  const got = achievements.view(settings.achievements || {}).filter(a => !a.locked).sort((a, b) => (b.at || 0) - (a.at || 0));
  return { n: got.length, show: got.slice(0, 3).map(a => a.id) };
}
function badgeView(b) {
  if (!b) return null;
  const all = achievements.LIST || achievements.list || [];
  return { n: b.n || 0, show: (b.show || []).map(id => all.find(a => a.id === id)).filter(Boolean).map(a => ({ id: a.id, icon: a.icon, name: a.name })) };
}
function hubState() {
  const fr = (settings.friends || []).map(code => {
    const sv = social.friends[code] || {}, card = friendCards[code];
    return { code, name: sv.name || (card && card.by) || code, mutual: !!sv.mutual, online: !!sv.online, now: sv.now || null, seen: sv.seen || null,
      buddy: card ? { id: card.id, name: card.name } : null, badges: badgeView(sv.badges), roles: Array.isArray(sv.roles) ? sv.roles : [], profile: sv.profile || null, unread: (settings.unread || {})[code] || 0, chat: (settings.chats || {})[code] || [] };
  });
  const earned = Object.values(wallet.earned || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  return {
    me: { name: myName(), code: settings.friend ? settings.friend.code : '', signedIn: !!account, roles: (account && account.roles) || [], pics: (account && account.pics) || null, discordAvatar: (account && account.discordAvatar) || '', imgBase: ACCOUNT_API, display: (account && account.name) || '', steam: (account && account.steam) || null, discord: !!(account && account.discordLinked), look: (account && account.look) || settings.localLook || null, username: account ? account.username : '', share: settings.sharePresence !== false, now: settings.sharePresence === false ? null : reactions.nowPlaying() },
    version: app.getVersion(), ready: readyVersion, online: social.ok,
    bitty: { hours: Math.round((settings.minutesUsed || 0) / 6) / 10, days: settings.daysUsed || 0, live: live.length, earned, balance: bucks.balance(wallet) },
    gift: bucks.streakInfo(wallet),
    event: eventNow(),
    tour: !settings.hubTourDone,
    lang: langSetting(), langs: i18n.LANGS,
    invite: account && account.invite ? account.invite : null,
    sale: saleNow && Date.parse(saleNow.until) > Date.now() ? saleNow : null,
    achievements: achievements.view(settings.achievements || {}),
    packs: PAID_PACKS.filter(p => p.url).map(p => ({ id: p.id, name: p.name, price: p.price, blurb: p.blurb, owned: paidOwned(p) })),
    friends: fr, activity: settings.activity || [],
    visitor: visitorId(), pets: Object.values(ITEMS).filter(i => i.kind === 'pet' && itemUnlocked(i.id) && !i.pack.hidden).slice(0, 60).map(i => ({ id: i.id, name: wallet.names[i.id] || i.name })),
    skins: settings.skins || [], packFiles: unlockedPackFiles(), apps: apps ? apps.hubApps() : null
  };
}
let hubPushT = null;
function pushHub() {
  if (!hubWin || hubPushT) return;
  hubPushT = setTimeout(() => { hubPushT = null; if (hubWin && !hubWin.isDestroyed()) hubWin.webContents.send('hub:update', hubState()); }, 200);
}
// The current sale (set in the Admin Tool), for the store. Checked when the app starts and every few hours.
let saleNow = null;
async function checkSale() {
  if (!ACCOUNT_API) return;
  try { const r = await net.fetch(`${ACCOUNT_API}/app/sale`, { signal: AbortSignal.timeout(8000) }); if (r.ok) { saleNow = (await r.json()).sale || null; pushHub(); } } catch { /* next time */ }
}
setTimeout(checkSale, 8000); setInterval(checkSale, 3 * 3600000);
// After Play: close Bitty Hub (a moment later, so the app's window is already up). The app keeps running on its own.
function closeHubSoon() { setTimeout(() => { if (hubWin && !hubWin.isDestroyed()) hubWin.close(); }, 600); }
function openHub({ chat = null } = {}) {
  if (hubWin) { hubWin.show(); hubWin.focus(); if (chat) hubWin.webContents.send('hub:chat', chat); return; }
  hubWin = new BrowserWindow({
    width: 1280, height: 820, minWidth: 900, minHeight: 600, title: 'Bitty Hub', autoHideMenuBar: true, show: false, backgroundColor: '#1B2130',
    webPreferences: { preload: path.join(__dirname, 'hub', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  hubWin.loadFile(path.join(__dirname, 'hub', 'hub.html'), { query: withLang(chat ? { chat } : {}) });
  hubWin.once('ready-to-show', () => hubWin.show());
  hubWin.on('focus', () => socialSync());
  hubWin.on('closed', () => { hubWin = null; });
  socialSync();
}
ipcMain.handle('hub:state', () => hubState());
ipcMain.handle('hub:do', async (_e, { what, value, to } = {}) => {
  const v = typeof value === 'object' ? '' : String(value ?? '').trim(), dest = String(to || '');
  try {
    if (what === 'send') {
      if (!v) return { error: 'Type a message first.' };
      const d = await socialPost('send', { to: dest, text: v.slice(0, 500) });
      settings.chats = settings.chats || {};
      (settings.chats[dest] = settings.chats[dest] || []).push({ id: d.id, me: true, text: v.slice(0, 500), at: Date.now() });
      saveSettings(); socialSync();
      return { ok: true, state: hubState() };
    }
    if (what === 'invite') {
      const card = myCard();
      await socialPost('invite', { to: dest, card });
      const who = (social.friends[dest] && social.friends[dest].name) || 'your friend';
      logActivity(`You sent ${card.name} to visit ${who}`); saveSettings();
      return { ok: true, message: `${card.name} is on the way to ${who}'s desktop!`, state: hubState() };
    }
    if (what === 'read') { if (settings.unread) { delete settings.unread[dest]; saveSettings(); } return { ok: true, state: hubState() }; }
    if (what === 'share') { settings.sharePresence = !!value; saveSettings(); socialSync(); return { ok: true, state: hubState() }; }
    if (what === 'call') return { error: 'Voice calls are coming in a later version.' };
    // Play: the app opens as its own window and Bitty Hub closes, so you can get on with it.
    if (what === 'app') { if (apps) apps.open(v); closeHubSoon(); return { ok: true }; }
    // Steam: link from the Hub. Steam's sign-in opens in the browser; the app checks back for the result.
    if (what === 'steam-link') {
      if (!account) return { error: 'Sign in first, then link Steam.' };
      try {
        const res = await net.fetch(`${ACCOUNT_API}/account/steam/link`, { method: 'POST', headers: { authorization: `Bearer ${account.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: 'app' }) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !/^https:\/\/steamcommunity\.com\/openid\/login\?/.test(d.url || '')) return { error: d.error || 'Couldn’t start linking Steam. Try again in a minute.' };
        shell.openExternal(d.url);
        let n = 0; const poll = setInterval(() => { if (++n > 40 || (account && account.steam)) { clearInterval(poll); pushHub(); return; } syncAccount(); }, 6000);
        return { ok: true, message: 'Sign in to Steam in your browser. Bitty Hub updates by itself when it’s linked.' };
      } catch { return { error: 'Couldn’t reach the Bitty Buddies server. Check your internet connection.' }; }
    }
    if (what === 'lang') { setLang(String(v || 'auto')); return { ok: true }; }
    if (what === 'tour-done') { settings.hubTourDone = true; saveSettings(); return { ok: true }; }
    if (what === 'invite-copy') { if (!account || !account.invite) return { error: 'Sign in to get your invite code.' }; require('electron').clipboard.writeText(`Get Bitty Buddies free and use my invite code ${account.invite.code} for 100 Buddy Bucks: https://bitty-buddies.github.io/?invite=${account.invite.code}`); return { ok: true, message: 'Invite copied! Paste it to a friend.' }; }
    if (what === 'invite-use') {
      if (!account) return { error: 'Sign in first.' };
      try {
        const res = await net.fetch(`${ACCOUNT_API}/account/invite/use`, { method: 'POST', headers: { authorization: `Bearer ${account.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ code: String(v || '') }) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) return { error: d.error || 'That code didn’t work.' };
        await syncAccount(); deviceCheck().then(applyDevice).then(() => setTimeout(syncAccount, 4000));
        return { ok: true, message: d.message, state: hubState() };
      } catch { return { error: 'Couldn’t reach the Bitty Buddies server. Check your internet connection.' }; }
    }
    if (what === 'steam-unlink') {
      if (!account) return { error: 'Sign in first.' };
      try {
        const res = await net.fetch(`${ACCOUNT_API}/account/steam/unlink`, { method: 'POST', headers: { authorization: `Bearer ${account.token}`, 'content-type': 'application/json' }, body: '{}' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) return { error: d.error || 'Couldn’t unlink Steam.' };
        account.steam = null; saveAccount(); syncAccount();
        return { ok: true, message: 'Steam unlinked.', state: hubState() };
      } catch { return { error: 'Couldn’t reach the Bitty Buddies server. Check your internet connection.' }; }
    }
    if (what === 'app-get') { const r = apps ? await apps.install(v) : { error: 'Not ready yet.' }; buildTrayMenu(); return { ...r, state: hubState() }; }
    if (what === 'app-remove') { const r = apps ? apps.uninstall(v) : { error: 'Not ready yet.' }; buildTrayMenu(); return { ...r, state: hubState() }; }
    if (what === 'centre' && v === 'account-page') { shell.openExternal('https://bitty-buddies.github.io/account.html'); return { ok: true, message: 'Opening your account page in your browser…' }; }
    if (what === 'centre' && v === 'redeem') { openLicenceWindow('redeem'); return { ok: true }; }
    if (what === 'centre' && (v === 'advent' || v === 'events')) { openShopWindow(v); return { ok: true }; }
    if (what === 'centre') { openShopWindow(['play', 'spawn', 'shop', 'packs', 'achievements', 'friends', 'settings', 'account'].includes(v) ? v : 'play'); return { ok: true }; }
    if (what === 'pack') { const p = PAID_PACKS.find(x => x.id === v && x.url); if (p) shell.openExternal(p.url); return { ok: true }; }
    if (what === 'update') { checkForUpdates(true); return { ok: true }; }
    if (what === 'restart') { if (readyVersion) setImmediate(() => installUpdate()); return { ok: true }; }
    // Play Bitty Buddies: buddies out, and its dashboard (the Control Centre) opens as its own window.
    if (what === 'show') { if (settings.hidden) SETTERS.hidden(false); saveSettings(); openShopWindow('play'); closeHubSoon(); return { ok: true, message: 'Your buddies are out on your desktop.' }; }
    if (what === 'sync') { await socialSync(); return { ok: true, state: hubState() }; }
    if (what === 'look') {   // profile picture and banner: saved to your account, so the website shows the same
      const look = value && typeof value === 'object' ? value : {};
      const bg = /^#[0-9a-f]{6}$/i.test(look.bg || '') ? look.bg : '#8FCBF0';
      const avatar = ['upload', 'discord', 'pet'].includes(look.avatar) ? look.avatar : 'pet';
      const body = { pet: typeof look.pet === 'string' ? look.pet : undefined, bg, banner: typeof look.banner === 'string' ? look.banner : 'meadow', avatar };
      if (!account || !ACCOUNT_API) { settings.localLook = { pet: body.pet, bg: body.bg, banner: body.banner === 'custom' ? 'meadow' : body.banner }; saveSettings(); return { ok: true, message: 'Saved on this PC. Sign in to show it on your website profile too.', state: hubState() }; }
      const res = await net.fetch(`${ACCOUNT_API}/account/look`, { method: 'POST', headers: { authorization: `Bearer ${account.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return { error: d.error || 'Couldn’t save your profile.', state: hubState() };
      account.look = (d.user && d.user.look) || body; account.pics = (d.user && d.user.pics) || account.pics; rolesSentAt = 0; saveAccount();
      return { ok: true, message: 'Profile saved. It shows on your website profile too.', state: hubState() };
    }
    if (what === 'signin') { openSignInWindow(); return { ok: true }; }
  } catch (e) { return { error: e.message, state: hubState() }; }
  return { ok: true, state: hubState() };
});

// ---------- lifecycle ----------
// Security: every window only shows our own pages. Links to websites open in the real browser,
// nothing can navigate a window somewhere unexpected, and no page gets camera, mic or other permissions.
const NAV_OK = url => {
  try {
    const u = new URL(url);
    if (u.protocol === 'file:') return true;
    if (u.protocol !== 'https:') return false;
    return (ACCOUNT_API && u.origin === ACCOUNT_API) || u.hostname === 'discord.com';   // sign-in window only
  } catch { return false; }
};
app.on('web-contents-created', (_e, wc) => {
  wc.on('will-navigate', (ev, url) => { if (!NAV_OK(url)) ev.preventDefault(); });
  wc.on('will-redirect', (ev, url) => { if (!NAV_OK(url)) ev.preventDefault(); });
  wc.on('will-attach-webview', ev => ev.preventDefault());
  wc.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.session.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  wc.session.setPermissionCheckHandler(() => false);
});

// ---------- device lock (HWID) ----------
// Accounts and licence keys are locked to the computers they're used on (2 each). A new computer over the limit
// waits until the team approves it, after the owner opens a Key help ticket on the Discord. The team can
// also block a computer completely (Admin Tool > Devices), e.g. one that's been reported as a work computer.
const device = require('./device');
let lastDevice = null;
const TICKET_URL = 'https://discord.com/channels/1570126208270860429/1570128257305542747';   // 🔑 Key help tickets
async function deviceCheck({ work = null, timeout = 10000 } = {}) {
  if (!ACCOUNT_API) return null;
  try {
    const hw = await device.hwid(app.getPath('userData'));
    const res = await net.fetch(`${ACCOUNT_API}/device/check`, {
      method: 'POST', signal: AbortSignal.timeout(timeout),
      headers: { 'content-type': 'application/json', ...(account ? { authorization: `Bearer ${account.token}` } : {}) },
      body: JSON.stringify({ hwid: hw, ver: app.getVersion(), keys: licence.ids(), name: require('os').hostname().slice(0, 40), work, integrity: await integrity.report(),
        parts: await device.parts(app.getPath('userData')),
        packs: settings ? PACKS.filter(p => p.licensed && packUnlocked(p)).map(p => p.id) : [],          // anti-cheat: the server checks keys cover these
        wallet: wallet ? { dev: wallet.device, earned: wallet.earned[wallet.device] || 0, minutes: settings.minutesUsed || 0 } : null })
    });
    const d = await res.json().catch(() => null);
    if (!res.ok || !d) return null;
    lastDevice = d;
    return d;
  } catch { return null; }   // offline: keep the last answer
}
function blockedDialog(reason) {
  dialog.showMessageBoxSync({ type: 'error', title: 'Bitty Hub', noLink: true, message: 'This computer has been blocked from using Bitty Hub',
    detail: `${reason || 'The Bitty Buddies team has blocked this computer.'}\n\nIf you think this is a mistake, open a Help ticket on the Bitty Buddies Discord.`, buttons: ['Close'] });
}
// Act on the server's answer. Returns true if this computer is blocked (and the app is closing).
function applyDevice(d) {
  if (!d) return false;
  if (d.blocked) {
    settings.deviceBlock = { reason: d.reason || '', at: Date.now() }; saveSettings();
    blockedDialog(d.reason); app.quit(); return true;
  }
  if (settings.deviceBlock) { delete settings.deviceBlock; saveSettings(); }
  // Too old a version: update now.
  if (d.tooOld && !applyDevice.toldOld) {
    applyDevice.toldOld = true;
    dialog.showMessageBox({ type: 'info', title: 'Bitty Hub', message: 'Bitty Hub needs to update', detail: `This version is too old to keep using. Bitty Hub is downloading version ${d.tooOld} or newer now, and will ask you to restart when it's ready.` });
    checkForUpdates(true);
  }
  // Buddy Bucks the server can't account for (an edited wallet): put this PC's earnings back to what's possible.
  if (d.bucksCap && wallet && d.bucksCap.dev === wallet.device && (wallet.earned[wallet.device] || 0) > d.bucksCap.allow) {
    wallet.earned[wallet.device] = Math.max(0, Math.floor(d.bucksCap.allow));
    walletChanged(); saveWallet(); updateBucksLabel();
  }
  if (account && (d.account === 'pending' || d.account === 'blocked')) {
    signOutRemote(account.token); account = null; saveAccount(); buildTrayMenu();
    const n = d.limits && d.limits.account || 2;
    dialog.showMessageBox({ type: 'warning', title: 'Bitty Hub', message: d.account === 'blocked' ? 'Your account is blocked on this computer' : 'Your account is already on too many computers',
      detail: d.account === 'blocked' ? 'The Bitty Buddies team has blocked your account on this computer. If you think it’s a mistake, open a Key help ticket on the Discord.'
        : `Each Bitty Buddies account works on up to ${n} computers, and yours is already on ${n}. To use it on this one too, open a Key help ticket on the Discord and the team will sort it out. Then sign in again.`,
      buttons: ['Open a ticket', 'OK'], defaultId: 0, cancelId: 1 }).then(r => { if (r.response === 0) shell.openExternal(TICKET_URL); });
  }
  const wasHeld = licence.held().map(k => k.id);
  if (licence.setHeld(d.held || [])) {
    refreshUnlocks();
    const nowHeld = licence.held(), newly = nowHeld.filter(k => !wasHeld.includes(k.id));
    if (newly.length) dialog.showMessageBox({ type: 'warning', title: 'Bitty Hub', message: 'A licence key is paused on this computer',
      detail: `Each licence key works on up to ${d.limits && d.limits.key || 2} computers, and this one is already in use on that many (or the team has paused it here). Its packs are paused on this computer. To use it here too, open a Key help ticket on the Discord.`,
      buttons: ['Open a ticket', 'OK'], defaultId: 0, cancelId: 1 }).then(r => { if (r.response === 0) shell.openExternal(TICKET_URL); });
  }
  return false;
}
// At start-up: check in (briefly). Offline, a computer that was blocked stays blocked.
async function deviceGate() {
  const d = await deviceCheck({ timeout: 6000 });
  if (d) return applyDevice(d);
  if (settings.deviceBlock) { blockedDialog(settings.deviceBlock.reason); app.quit(); return true; }
  return false;
}

// Work and school computers: Bitty Hub doesn't run (it's for personal computers).
async function blockWorkPc() {
  const r = await require('./workpc').check();
  if (!r.company) return false;
  await deviceCheck({ work: r.why, timeout: 4000 });     // lets the team see (and block) it in the Admin Tool
  const uninstaller = path.join(path.dirname(process.execPath), 'Uninstall Bitty Hub.exe');
  const canUninstall = app.isPackaged && fs.existsSync(uninstaller);
  const choice = dialog.showMessageBoxSync({
    type: 'warning', title: 'Bitty Hub', noLink: true,
    message: 'Bitty Hub can’t run on work or school computers',
    detail: `This computer is ${r.why}, so it belongs to a company, school or other organisation. Bitty Hub is only for personal computers.\n\nPlease don’t install it on a work or school computer: organisations often monitor what’s installed, so it may be picked up by their IT team and could break their rules.\n\nYou can install it on your own computer at bitty-buddies.github.io.`,
    buttons: canUninstall ? ['Uninstall Bitty Hub', 'Close'] : ['Close'], defaultId: 0, cancelId: canUninstall ? 1 : 0
  });
  if (canUninstall && choice === 0) { try { require('child_process').spawn(uninstaller, [], { detached: true, stdio: 'ignore' }).unref(); } catch { /* they can use Settings > Apps */ } }
  app.quit();
  return true;
}

app.whenReady().then(async () => {
  if (await blockWorkPc()) return;
  loadSettings();
  try { onBattery = powerMonitor.isOnBatteryPower(); } catch { /* desktop */ }
  // Graphics auto-optimise: the first time Bitty Hub starts and after every update, before the buddies come out.
  if (!settings.gfxFor) await gfxOptimise('first').catch(() => {});
  else if (settings.gfxFor !== app.getVersion()) await gfxOptimise('update').catch(() => {});
  powerMonitor.on('on-battery', () => { onBattery = true; applyGfx(false); });
  powerMonitor.on('on-ac', () => { onBattery = false; applyGfx(false); });
  licence.load();
  loadAccount();
  if (await deviceGate()) return;
  createWindow();
  createTray();
  setupUpdates();
  migrateToHub();
  apps = setupApps({
    BrowserWindow, ipcMain, screen, Notification, clipboard: require('electron').clipboard,
    settings: () => settings, save: saveSettings, earn: n => gained(bucks.add(wallet, n)), activity: logActivity, pushHub,
    pets: () => Object.values(ITEMS).filter(i => i.kind === 'pet' && itemUnlocked(i.id) && !i.pack.hidden).slice(0, 80).map(i => ({ id: i.id, name: wallet.names[i.id] || i.name })),
    packFiles: unlockedPackFiles, packs: () => PACKS, windows, reactions, twitch, homeDisplay, lang: langSetting, setLang, gfx: gfxTier, gfxData, gfxCheck: () => gfxOptimise('app').catch(() => {}), iconPath: path.join(__dirname, '..', 'assets', 'tray.png')
  });
  setTimeout(buildTrayMenu, 5000);   // the Apps menu lists the apps you've downloaded
  // Bitty Hub is the app's front door. Starting with Windows stays quiet: just the buddies and the tray.
  if (!LAUNCHED_AT_LOGIN) setTimeout(() => openHub(), 1200);

  // Device lock: check in every 3 hours.
  setInterval(() => deviceCheck().then(applyDevice), 3 * 60 * 60 * 1000);
  // Check the revoke list now and every 30 minutes; revoked packs lock and restored ones unlock again.
  const recheck = () => licence.revalidate().then(result => { if (result === 'changed') refreshUnlocks(); });
  recheck();
  setInterval(recheck, 30 * 60 * 1000);

  // Advent calendar doors: check now, every few minutes (so a door opens just after midnight) and after sleep.
  setTimeout(checkAdvent, 6000);
  // Seasons: switch snow on or off as the dates change, and set off fireworks at midnight on New Year.
  let lastSnow = null, lastNewYear = newYearTime();
  setInterval(() => {
    const now = new Date();
    const snow = snowOn();
    if (snow !== lastSnow) { lastSnow = snow; send('set-snow', snow); }
    const ny = newYearTime(now);
    if (ny !== lastNewYear) { lastNewYear = ny; buildTrayMenu(); }
    if (now.getMonth() === 0 && now.getDate() === 1 && now.getHours() === 0 && now.getMinutes() < 15 && settings.fireworksYear !== now.getFullYear()) {
      settings.fireworksYear = now.getFullYear();
      saveSettings();
      send('play', 'fireworks');
    }
  }, 10 * 1000);
  setInterval(checkAdvent, 5 * 60 * 1000);
  powerMonitor.on('resume', () => setTimeout(checkAdvent, 10000));

  // Signed in? Pick up any new packs on the account now, every 3 hours, and after waking from sleep.
  setTimeout(() => syncAccount(), 8000);
  setInterval(() => syncAccount(), 3 * 60 * 60 * 1000);
  powerMonitor.on('resume', () => setTimeout(() => syncAccount(), 30000));

  // Buddy Bucks: a minute timer for earning and friendship, the daily gift, and saving now and then.
  setInterval(bucksMinute, 60 * 1000);
  setInterval(saveWallet, 5 * 60 * 1000);
  setInterval(() => pushBucks(), 12 * 60 * 60 * 1000);   // plus straight after buying something
  setTimeout(checkDailyGift, 9000);
  setInterval(checkDailyGift, 10 * 60 * 1000);
  powerMonitor.on('resume', () => setTimeout(checkDailyGift, 12000));
  app.on('before-quit', saveWallet);
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { saveWallet(); app.quit(); });   // shutting down: don't lose Bucks
  updateBucksLabel();

  // 1.4: monthly events, friend visits and reactions.
  setTimeout(checkEvents, 7000);
  setInterval(checkEvents, 30 * 60 * 1000);
  powerMonitor.on('resume', () => setTimeout(checkEvents, 11000));
  setTimeout(() => { pushCard(); refreshFriends(); }, 15000);
  setInterval(() => { pushCard(); refreshFriends().then(maybeVisit); }, 15 * 60 * 1000);
  reactions.start(() => settings.reactions !== false && !settings.hidden && !!win, send);
  setTimeout(achTick, 20000);
  // Bitty Hub: friends' presence, messages and pet invites. Every 15 seconds while the Hub is open, else every minute.
  setTimeout(socialSync, 25000);
  setTimeout(startPresence, 8000);
  setInterval(() => { if (hubWin || Date.now() % 60000 < 15000) socialSync(); }, 15000);
  // First time Bitty Buddies runs: open the Control Centre with the tour.
  if (!hadSettings && !settings.toured) setTimeout(() => openShopWindow('play', { tour: true }), 4000);
  setInterval(achTick, 60 * 1000);

  // Count this PC once per day/week/month it's used (checked hourly so long sessions roll over).
  setTimeout(statsCheckIn, 20000);
  setInterval(statsCheckIn, 60 * 60 * 1000);
  powerMonitor.on('resume', () => setTimeout(statsCheckIn, 20000));
});

// Opening the app again (Start menu, desktop shortcut) brings up Bitty Hub.
app.on('second-instance', () => openHub());

app.on('window-all-closed', () => app.quit());
