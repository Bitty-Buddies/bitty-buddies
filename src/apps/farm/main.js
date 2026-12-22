// Bitty Farm for Bitty Hub. Downloaded from the Hub's store (it isn't built into the app), then run by
// src/apps/index.js in the app's main process. Its window only draws and sends clicks.
const path = require('path');
const FarmL = require('./logic');
module.exports = function (k) {
  const { BrowserWindow, screen, clipboard, S, save, earn, activity, pushHub, pets, packFiles, packs, windows, reactions, twitch, notify, skins, ach, achView } = k;
  const ctx = { homeDisplay: k.homeDisplay };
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
  const G = require(path.join(k.coreDir, 'shared', 'grove.js'));
  // The grove is grown by Bitty Focus; the farm shows it.
  function groveState() {
    const g = G.normalise(S().grove), focus = S().focus || {};
    return { level: g.level, treehouse: g.treehouse, outfits: g.outfits, buddy: focus.buddy || 'critters/pup', hasFocus: k.hasApp('focus'),
      animals: Object.keys(G.ANIMALS).filter(id => G.has(g.level, 'animal', id)), buildings: Object.keys(G.BUILDINGS).filter(id => G.has(g.level, 'building', id)),
      weather: G.has(g.level, 'perk', 'weather'), fish: Object.keys(g.album).length };
  }
  function farmState() { const f = farm(); return { ...f, now: Date.now(), pets: pets(), packFiles: packFiles(), skins: skins(), pinned: S().farmPinned !== false, grove: groveState() }; }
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
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    farmWin.loadURL(k.url('farm.html'));
    farmWin.once('ready-to-show', () => farmWin.show());
    farmWin.on('closed', () => { farmWin = null; farmShop = false; });
    S().appsUsed = { ...(S().appsUsed || {}), farm: Date.now() }; save(); pushHub();
  }
  k.handle('farm:state', () => farmState());
  k.handle('farm:do', (_e, a = {}) => {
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
  k.handle('farm:win', (_e, { what, value } = {}) => {
    if (!farmWin) return {};
    if (what === 'pin') { S().farmPinned = !!value; save(); farmWin.setAlwaysOnTop(!!value); }
    if (what === 'min') farmWin.minimize();
    if (what === 'close') farmWin.close();
    if (what === 'focus') { if (k.hasApp('focus')) k.openApp('focus'); return {}; }
    if (what === 'shop') { farmShop = !!value; farmWin.setBounds(placeFarm(farmShop ? 560 : 236)); }
    return {};
  });
  k.every(farmTick, 5000);

  k.later(() => { try { farmChecks(); } catch { /* next time */ } }, 6000);
  return {
    open: openFarm,
    view() {
      const f = farm(), ready = f.plots.filter(p => p.crop && FarmL.ripe(f, p, Date.now())).length;
      return { coins: f.coins, plots: f.plots.length, ready, harvests: f.stats.harvests, earned: f.stats.earned, hands: f.hands.length, open: !!farmWin, used: !!(S().appsUsed || {}).farm, ach: achView('farm') };
    },
    stop() { if (farmWin && !farmWin.isDestroyed()) farmWin.destroy(); }
  };
};
