const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, dialog, shell, powerMonitor, net, safeStorage, Notification } = require('electron');
const os = require('os');
const path = require('path');
const fs = require('fs');
const pkg = require('../package.json');
const licence = require('./licence');
const windows = require('./windows');
const stats = require('./stats');
const bucks = require('./bucks');
const steam = require('./steam');   // does nothing unless this is the Steam build

const IS_MAC = process.platform === 'darwin';
const MAX_THINGS = 40;

if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}
steam.init();

// ---------- packs ----------
const PACK_FILES = require('./packs');
const PACKS = PACK_FILES.map(file => ({ file, ...require(path.join(__dirname, 'packs', file)) }));
const ITEMS = {};
for (const p of PACKS) {
  for (const [key, it] of Object.entries(p.items)) {
    ITEMS[`${p.id}/${key}`] = { id: `${p.id}/${key}`, pack: p, name: it.name, blurb: it.blurb || '', kind: it.kind || 'pet', day: it.day || 0, flies: !!it.flies, caster: !!it.caster, zombie: !!it.zombie, curer: !!it.curer, vehicle: !!it.vehicle };
  }
}

// Packs with `licensed: true` need a valid licence key that covers them.
// `testing: true` packs are open to Dev/Beta key holders until they're published.
// On Steam, a DLC the player owns unlocks its packs too.
const owns = id => licence.isUnlocked(id) || (steam.on && steam.ownsPack(id));
const packUnlocked = p => !p.licensed || owns(p.id) || (p.id === 'builds' && settings.keepBuilds) || (p.testing && licence.isUnlocked('tester'));
// Bitty Shop items (pack with `shop: true`) unlock one by one when bought with Buddy Bucks.
const SHOP_ITEM = Object.fromEntries(bucks.CATALOGUE.filter(c => c.item).map(c => [c.item, c.id]));
const shopOwned = id => !SHOP_ITEM[id] || (wallet && wallet.owned.includes(SHOP_ITEM[id]));
// Advent calendar packs (`advent: <year>`): each item's `day` opens on that day of December by this PC's
// clock and then stays open for good. Days missed while the app was closed all open together.
const opensAt = i => new Date(i.pack.advent, 11, i.day).getTime();
const dayOpen = i => !i.pack.advent || !i.day || Date.now() >= opensAt(i);
const itemUnlocked = id => !!ITEMS[id] && packUnlocked(ITEMS[id].pack) && dayOpen(ITEMS[id]) && (!ITEMS[id].pack.shop || shopOwned(id));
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

// ---------- overlay window ----------
let win = null;
let tray = null;

function fitToScreen() {
  if (!win) return;
  win.setBounds(screen.getPrimaryDisplay().workArea);
}

function createWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  win = new BrowserWindow({
    ...workArea,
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
  win.setAlwaysOnTop(true, 'screen-saver');
  if (IS_MAC) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.on('did-finish-load', () => {
    send('init', {
      packFiles: unlockedPackFiles(),
      things: settings.things.filter(t => itemUnlocked(t.id)),
      scale: settings.scale,
      hidden: settings.hidden,
      mischief: settings.mischief,
      gore: !!settings.gore,
      snow: snowOn(),
      windowGrab: windows.supported()
    });
    sendFriends();
    win.showInactive();
  });
  win.on('closed', () => { win = null; });

  // Windows doesn't always forward mouse movement to a click-through window, which meant
  // the overlay never noticed the pointer over a pet and clicks went straight through.
  // So we also tell the overlay where the cursor is, and it switches clicks on over a pet.
  let lastCursor = '';
  setInterval(() => {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    const key = `${p.x},${p.y}`;
    if (key === lastCursor) return;
    lastCursor = key;
    send('cursor', { x: p.x - b.x, y: p.y - b.y });
  }, 33);

  screen.on('display-metrics-changed', fitToScreen);
  screen.on('display-added', fitToScreen);
  screen.on('display-removed', fitToScreen);
}

function send(channel, data) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, data);
}

// ---------- IPC from the overlay ----------
ipcMain.on('set-ignore', (_e, ignore) => {
  if (!win) return;
  if (ignore) win.setIgnoreMouseEvents(true, { forward: true });
  else win.setIgnoreMouseEvents(false);
});

// Mischief: pets can grab the window you're using and tug it along a bit.
ipcMain.handle('grab-window', () => (win && settings.mischief ? windows.pickWindow(win.getBounds(), [process.pid]) : null));
ipcMain.handle('move-window', (_e, dx) => windows.moveWindow(Number(dx) || 0));
ipcMain.on('release-window', () => windows.release());

ipcMain.on('things-changed', (_e, things) => {
  if (!Array.isArray(things)) return;
  // The overlay only knows about unlocked packs, so keep any saved locked items as they were.
  const locked = settings.things.filter(t => ITEMS[t.id] && !itemUnlocked(t.id));
  const shown = things
    .filter(t => t && itemUnlocked(t.id))
    .map(t => (typeof t.x === 'number' ? { id: t.id, x: Math.max(0, Math.min(1, t.x)) }
      : Object.assign({ id: t.id }, t.hat && hatAllowed(t.hat, t.id) ? { hat: t.hat } : {}, t.zombie === true ? { zombie: true } : {})));
  settings.things = [...shown, ...locked].slice(0, MAX_THINGS);
  saveSettings();
  // What's on screen right now, with the overlay's ids, for the Control Centre's "On screen now".
  live = things.filter(t => t && itemUnlocked(t.id) && Number.isInteger(t.uid))
    .map(t => ({ uid: t.uid, id: t.id, hat: typeof t.hat === 'string' ? t.hat : null, zombie: t.zombie === true }));
  pushCentre();
});
let live = [];

// ---------- licence window ----------
let licenceWin = null;

function licenceStatus() {
  const s = licence.status();
  const nameOf = id => (PACKS.find(p => p.id === id) || {}).name || id;
  return { ...s, keys: s.keys.map(k => ({ ...k, packNames: k.packs.map(nameOf) })), configured: licence.configured() };
}

function openLicenceWindow() {
  if (licenceWin) { licenceWin.show(); licenceWin.focus(); return; }
  licenceWin = new BrowserWindow({
    width: 440, height: 420, resizable: false, minimizable: false, maximizable: false,
    fullscreenable: false, title: 'Bitty Buddies licence', alwaysOnTop: true, show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'licence-window', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  licenceWin.loadFile(path.join(__dirname, 'licence-window', 'licence.html'));
  licenceWin.once('ready-to-show', () => licenceWin.show());
  licenceWin.on('closed', () => { licenceWin = null; });
  if (IS_MAC) app.focus({ steal: true });
}

function refreshUnlocks() {
  buildTrayMenu();
  if (win && !win.isDestroyed()) win.reload(); // reloads with the newly unlocked (or locked) packs
}

ipcMain.handle('licence:status', () => licenceStatus());
ipcMain.handle('licence:activate', async (_e, key) => {
  try {
    const packs = await licence.activate(key);
    refreshUnlocks();
    const names = packs.map(id => (PACKS.find(p => p.id === id) || {}).name || id);
    return { ...licenceStatus(), unlocked: names.join(' and ') };
  }
  catch (e) { return { error: e.message }; }
});
ipcMain.handle('licence:remove', async (_e, id) => { await licence.remove(id); refreshUnlocks(); return licenceStatus(); });
ipcMain.on('licence:close', () => { if (licenceWin) licenceWin.close(); });

// ---------- report a problem ----------
const REPORT_URL = (pkg.bitty && pkg.bitty.reportUrl) || '';
const STATUS_PAGE = 'https://bitty-buddies.github.io/status.html';
let reportWin = null;

function openReportWindow() {
  if (reportWin) { reportWin.show(); reportWin.focus(); return; }
  reportWin = new BrowserWindow({
    width: 500, height: 700, resizable: false, minimizable: false, maximizable: false,
    fullscreenable: false, title: 'Report a problem', alwaysOnTop: true, show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'report-window', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  reportWin.loadFile(path.join(__dirname, 'report-window', 'report.html'));
  reportWin.once('ready-to-show', () => reportWin.show());
  reportWin.on('closed', () => { reportWin = null; });
  if (IS_MAC) app.focus({ steal: true });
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
// Asks the server whether reports (and the other online services) are working right now.
ipcMain.handle('report:status', async () => {
  if (!REPORT_URL) return { ok: false };
  try {
    const res = await net.fetch(REPORT_URL.replace(/\/report$/, '/status'), { cache: 'no-store' });
    return res.ok ? await res.json() : { ok: false };
  } catch { return { ok: false, offline: true }; }
});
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
    syncAccount({ announce: true }).finally(() => setTimeout(() => signInWin && !signInWin.isDestroyed() && signInWin.close(), 400));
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
    saveAccount();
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
function hatsFor(itemId) {
  const out = [{ id: 'santa', label: HAT_LABELS.santa }];
  for (const c of bucks.CATALOGUE) if (c.kind === 'hat' && wallet.owned.includes(c.id)) out.push({ id: c.id, label: c.name });
  if (owns('supporter')) out.push({ id: 'golden', label: HAT_LABELS.golden });
  if (itemId && bucks.level(wallet.friends[itemId] || 0) >= 5) out.push({ id: 'heart', label: HAT_LABELS.heart });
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
ipcMain.on('bucks-event', (_e, kind) => { if (['nap', 'ball', 'battle'].includes(kind)) gained(bucks.event(wallet, kind)); });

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
  const ups = bucks.friendMinute(wallet, out.filter(t => ITEMS[t.id].kind === 'pet').map(t => t.id));
  walletChanged();
  for (const u of ups) {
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
  if (tray) tray.setToolTip(`Bitty Buddies · ${b} Buddy Bucks`);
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
    if (behind) pushBucks(true);
  } catch { /* offline: next time */ }
}
function pushBucks(force = false) {
  if (!account || !ACCOUNT_API || (!force && wallet.updated <= lastPush)) return;
  lastPush = wallet.updated;
  net.fetch(`${ACCOUNT_API}/account/bucks`, {
    method: 'POST', headers: { authorization: `Bearer ${account.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ wallet: { ...wallet, keepBuilds: !!settings.keepBuilds } })   // lets the website's Buddy Book show Builds you kept free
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
    version: app.getVersion(), testing: testerOn(), canTest: !!tester && packUnlocked(tester), ready: readyVersion, isMac: IS_MAC,
    max: MAX_THINGS,
    live: live.map(t => {
      const it = ITEMS[t.id], lv = bucks.level(wallet.friends[t.id] || 0);
      return { uid: t.uid, id: t.id, name: it.name, nick: wallet.names[t.id] || '', kind: it.kind, pack: it.pack.name, hat: t.hat, zombie: t.zombie,
        level: it.kind === 'pet' ? lv : 0, levelName: it.kind === 'pet' ? bucks.LEVEL_NAMES[lv - 1] : '', acts: actionsFor(it, lv), hats: it.kind === 'pet' ? hatsFor(t.id) : [] };
    }),
    plays: playList(),
    advent: adventState(),
    hatList: hatsFor(null),
    settings: { adventPopup: settings.adventPopup !== false, mischief: !!settings.mischief, gore: !!settings.gore, goreShown: hasPack('outbreak'), snow: settings.snow || 'auto', hidden: !!settings.hidden,
      scale: settings.scale, sizes: SIZES, login: IS_MAC ? null : app.getLoginItemSettings().openAtLogin, shareStats: !!settings.shareStats, buddyNews: settings.buddyNews !== false },
    account: ACCOUNT_API ? (account ? { username: account.username || 'you' } : { signedOut: true }) : null,
    keys: licence.status().keys.length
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
  scale: v => { if (SIZES.some(x => x[1] === v)) { settings.scale = v; send('set-scale', v); } },
  login: v => { if (!IS_MAC) app.setLoginItemSettings({ openAtLogin: !!v }); },
  shareStats: v => { settings.shareStats = !!v; if (v) statsCheckIn(); },
  buddyNews: v => { settings.buddyNews = !!v; },
  adventPopup: v => { settings.adventPopup = !!v; }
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
  else if (action === 'remove' || (it.kind === 'pet' && (action === 'hat-off' || (action.startsWith('hat:') && hatAllowed(action.slice(4), t.id))))) send('thing-action', { uid, action });
  else return false;
  return true;
});
ipcMain.handle('centre:clear', (_e, kind) => { if (['pet', 'build', 'all'].includes(kind)) send('clear', kind); return true; });
ipcMain.handle('centre:do', (_e, what) => {
  if (what === 'report') openReportWindow();
  else if (what === 'status') shell.openExternal(STATUS_PAGE);
  else if (what === 'signin') openSignInWindow();
  else if (what === 'signout') signOut();
  else if (what === 'sync') syncAccount({ announce: true });
  else if (what === 'licence') openLicenceWindow();
  else if (what === 'redeem') shell.openExternal(ACCOUNT_PAGE);
  else if (what === 'restart' && readyVersion && autoUpdater) setImmediate(() => autoUpdater.quitAndInstall());
  else if (what === 'update') checkForUpdates(true);
  return true;
});
let shopWin = null;
// quiet: show the window without taking focus (used when an advent door opens, so it never interrupts a game or typing).
function openShopWindow(tab = 'shop', { quiet = false } = {}) {
  if (shopWin) {
    shopWin.webContents.send('shop:tab', tab);
    if (quiet) { if (!shopWin.isVisible() || shopWin.isMinimized()) shopWin.showInactive(); }
    else { shopWin.show(); shopWin.focus(); }
    return;
  }
  shopWin = new BrowserWindow({
    width: 1040, height: 720, minWidth: 780, minHeight: 560, resizable: true, minimizable: true, maximizable: true,
    fullscreenable: false, title: 'Bitty Buddies', show: false, autoHideMenuBar: true, backgroundColor: '#8FCBF0',
    webPreferences: { preload: path.join(__dirname, 'shop-window', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  shopWin.loadFile(path.join(__dirname, 'shop-window', 'shop.html'), { query: { tab } });
  shopWin.once('ready-to-show', () => (quiet ? shopWin.showInactive() : shopWin.show()));
  shopWin.on('closed', () => { shopWin = null; });
  if (IS_MAC && !quiet) app.focus({ steal: true });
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
      book.push({ id, pack: p.id, packName: p.name, file: p.file, name: i.name, blurb: i.blurb, kind: i.kind, have: itemUnlocked(id), shopId: SHOP_ITEM[id] || null, licensed: !!p.licensed });
    }
  }
  return {
    wallet: bucks.view(wallet), catalogue: bucks.CATALOGUE, book,
    hats: hatsFor(null).map(h => h.id), supporter: owns('supporter'), signedIn: !!account,
    store: steam.on ? 'steam' : 'web',
    centre: centreState(),
    // on Steam the packs are DLC (and a Steam bundle), listed in package.json "bitty.steam"
    paid: (steam.on ? steam.shopList().map(p => ({ ...p, price: 'On Steam' })) : PAID_PACKS)
      .map(p => ({ id: p.id, name: p.name, price: p.price, blurb: p.blurb, packs: p.packs, owned: paidOwned(p) }))
  };
}
ipcMain.handle('shop:state', () => shopState());
ipcMain.handle('shop:buy', (_e, id) => {
  try {
    const it = bucks.buy(wallet, String(id));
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
  walletChanged(); saveWallet();
  return shopState();
});
ipcMain.handle('shop:spawn', (_e, id) => { if (itemUnlocked(id)) send('spawn', id); return true; });
// Packs tab buttons. Only these fixed destinations can be opened, never a URL from the window.
ipcMain.handle('shop:open', (_e, what) => {
  const p = PAID_PACKS.find(x => x.id === what);
  if (steam.on && steam.shopList().some(x => x.id === what)) steam.openStore(shell, what);   // on Steam, packs are sold as DLC
  else if (p && !steam.on) shell.openExternal(p.url);
  else if (what === 'redeem') shell.openExternal(ACCOUNT_PAGE);
  else if (what === 'signin') openSignInWindow();
  else if (what === 'licence') openLicenceWindow();
  return true;
});
ipcMain.handle('shop:hats', (_e, hat) => { if (!hat || hatAllowed(hat, null)) send('set-hats', hat || null); return true; });

ipcMain.on('thing-menu', (_e, { uid, id }) => {
  const item = ITEMS[id];
  if (!item || !win) return;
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
      ...hatsFor(id).map(h => ({ label: h.label, click: () => send('thing-action', { uid, action: `hat:${h.id}` }) })),
      { type: 'separator' },
      { label: 'Take hat off', click: () => send('thing-action', { uid, action: 'hat-off' }) },
      { label: 'Get more in the Bitty Shop…', click: () => openShopWindow('shop') }
    ] });
    tpl.push({ type: 'separator' });
  }
  tpl.push({ label: `Remove ${item.name}`, click: () => send('thing-action', { uid, action: 'remove' }) });
  Menu.buildFromTemplate(tpl).popup({ window: win });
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

const playSend = what => { playEarn(); send('play', what); };

function buildTrayMenu() {
  // Short on purpose: everything else lives in the Control Centre window.
  const menu = Menu.buildFromTemplate([
    { label: `Bitty Buddies v${app.getVersion()}${testerOn() ? ' · testing' : ''}`, enabled: false },
    { label: 'Open Bitty Buddies…', click: () => openShopWindow('play') },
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
    ...(readyVersion ? [{ label: `🎉 Restart to update to v${readyVersion}`, click: () => setImmediate(() => autoUpdater.quitAndInstall()) }] : []),
    { label: 'Report a problem…', click: openReportWindow },
    { label: 'Quit', click: () => app.quit() }
  ]);
  tray.setContextMenu(menu);
  pushCentre();
}

function createTray() {
  const file = IS_MAC ? 'trayTemplate.png' : 'tray.png';
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', file));
  if (IS_MAC) icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip('Bitty Buddies');
  buildTrayMenu();
  // Left-click opens the Control Centre; right-click shows the short menu.
  if (!IS_MAC) tray.on('click', () => openShopWindow('play'));
}

// ---------- auto-update (GitHub Releases) ----------
const pub = (pkg.build && pkg.build.publish && pkg.build.publish[0]) || {};
const RELEASES_URL = 'https://bitty-buddies.github.io/';   // the website's download button, not the GitHub page
let manualCheck = false;
let autoUpdater = null;
let readyVersion = null;   // an update that has downloaded and is waiting for a restart
let lastAutoCheck = 0;

function setupUpdates() {
  if (!app.isPackaged || steam.on) return;   // Steam updates the Steam version itself
  autoUpdater = require('electron-updater').autoUpdater; // loaded lazily: only the installed app needs it
  // macOS can only install updates silently when the app is code-signed.
  // Unsigned Mac builds get a "download the new version" prompt instead.
  autoUpdater.autoDownload = !IS_MAC;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', async info => {
    manualCheck = false;
    if (!IS_MAC) return; // Windows downloads in the background
    const r = await dialog.showMessageBox({
      type: 'info', buttons: ['Download', 'Later'], defaultId: 0,
      message: `Bitty Buddies ${info.version} is out!`,
      detail: 'Open the download page to grab the new version.'
    });
    if (r.response === 0) shell.openExternal(RELEASES_URL);
  });
  autoUpdater.on('update-not-available', () => {
    if (manualCheck) dialog.showMessageBox({ type: 'info', message: "You're on the latest version.", detail: `v${app.getVersion()}` });
    manualCheck = false;
  });
  autoUpdater.on('update-downloaded', async info => {
    if (readyVersion === info.version) return; // already told them about this one
    readyVersion = info.version;
    buildTrayMenu();
    const r = await dialog.showMessageBox({
      type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0,
      message: `Bitty Buddies ${info.version} is ready`,
      detail: 'Restart to finish updating (or it will install next time you quit).'
    });
    if (r.response === 0) setImmediate(() => autoUpdater.quitAndInstall());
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
    if (manual) dialog.showMessageBox({ type: 'info', message: steam.on ? 'Steam keeps Bitty Buddies up to date for you.' : 'Updates only work in the installed app.' });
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

app.whenReady().then(() => {
  if (IS_MAC && app.dock) app.dock.hide();
  loadSettings();
  licence.load();
  loadAccount();
  createWindow();
  createTray();
  setupUpdates();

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

  // Count this PC once per day/week/month it's used (checked hourly so long sessions roll over).
  setTimeout(statsCheckIn, 20000);
  setInterval(statsCheckIn, 60 * 60 * 1000);
  powerMonitor.on('resume', () => setTimeout(statsCheckIn, 20000));
});

app.on('second-instance', () => {
  if (tray && !IS_MAC) tray.popUpContextMenu();
});

app.on('window-all-closed', () => app.quit());
