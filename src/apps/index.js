// Bitty Hub apps: Bitty Farm, Bitty Focus and Bitty Stream. They aren't built into Bitty Hub: people download
// the ones they want from the Hub's store. Each app is a small bundle on the same GitHub release as this version
// (bitty-<id>.json), checked against the fingerprint built into this version (catalog.json) before it's saved to
// <userData>/apps/<id>. When Bitty Hub updates, downloaded apps update with it. The apps share your buddies,
// Buddy Bucks and packs, and have their own achievements.
//
// App windows load from bitty-app://<id>/…, which serves the app's own files, plus /shared/ and /packs/ from
// Bitty Hub itself (so the apps' "../../shared/pixel.js" still works).
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { app, net, protocol } = require('electron');

const SCHEME = 'bitty-app';
const IDS = ['farm', 'focus', 'stream'];
const NAMES = { farm: 'Bitty Farm', focus: 'Bitty Focus', stream: 'Bitty Stream' };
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
    { id: 'tasks-25', icon: '✅', name: 'Ticked off', desc: 'Tick off 25 tasks.' },
    { id: 'goal', icon: '🎉', name: 'Goal getter', desc: 'Reach your daily focus goal.' },
    { id: 'habit-week', icon: '📅', name: 'Habit hero', desc: 'Keep a habit going for 7 days in a row.' },
    { id: 'grove-10', icon: '🌳', name: 'Growing grove', desc: 'Grow your grove to level 10.' },
    { id: 'grove-30', icon: '🏡', name: 'Little village', desc: 'Grow your grove to level 30.' },
    { id: 'fish-first', icon: '🎣', name: 'First catch', desc: 'Catch your first fish on a break.' },
    { id: 'fish-15', icon: '📖', name: 'Keen angler', desc: 'Catch 15 different kinds of fish.' },
    { id: 'gardener', icon: '🧺', name: 'Green thumb', desc: 'Pick 50 crops in your grove’s garden.' },
    { id: 'legend', icon: '🐉', name: 'The one that didn’t get away', desc: 'Catch a legendary fish.' }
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

// Must run before the app is ready.
function registerScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
}

function readCatalog() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'catalog.json'), 'utf8')); } catch { return {}; }
}

module.exports = function setupApps(ctx) {
  const { ipcMain, Notification, settings, save, activity, pushHub, iconPath } = ctx;
  const S = () => settings();
  const coreDir = path.join(__dirname, '..');                 // src/
  const root = path.join(app.getPath('userData'), 'apps');
  const catalog = readCatalog();                              // { ver, apps: { farm: { sha256, size } } }
  const ver = app.getVersion();
  // Where bundles come from. BB_APPS_URL is only for testing a build before its release exists.
  const base = process.env.BB_APPS_URL || `https://github.com/Bitty-Buddies/bitty-buddies/releases/download/v${ver}`;
  const loaded = {};                                          // id -> { mod, handles, timers }
  const busy = {};                                            // id -> { pct, state: 'downloading' | 'error', error }
  const repaired = new Set();                                 // apps re-downloaded this run because their files were changed

  const notify = (title, body, onClick) => {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title, body, icon: iconPath }); if (onClick) n.on('click', onClick); n.show();
  };
  const installed = () => { const st = S(); st.apps = st.apps && typeof st.apps === 'object' && !Array.isArray(st.apps) ? st.apps : {}; return st.apps; };
  const dir = id => path.join(root, id);

  // ---------- achievements per app ----------
  function ach(id, a) {
    const def = ACH[id].find(x => x.id === a); if (!def) return;
    const st = S(); st.appAch = st.appAch || {}; st.appAch[id] = st.appAch[id] || {};
    if (st.appAch[id][a]) return;
    st.appAch[id][a] = new Date().toISOString();
    activity(`You unlocked ${def.name} in ${NAMES[id]}`); save(); pushHub();
    notify(`🏆 ${NAMES[id]}: ${def.name}`, def.desc, () => open(id));
  }
  const achView = id => ACH[id].map(a => { const at = ((S().appAch || {})[id] || {})[a.id]; return { ...a, locked: !at, at: at ? Date.parse(at) : 0 }; });

  // ---------- the bitty-app:// files ----------
  const inside = (parent, file) => { const r = path.relative(parent, file); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };
  protocol.handle(SCHEME, req => {
    const u = new URL(req.url), id = u.hostname, rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
    let file = null;
    if (/^(shared|packs)\//.test(rel)) { const f = path.join(coreDir, rel); if (inside(coreDir, f)) file = f; }
    else if (loaded[id]) { const f = path.join(dir(id), rel); if (inside(dir(id), f)) file = f; }
    if (!file || !fs.existsSync(file)) return new Response('Not found', { status: 404 });
    return net.fetch(require('url').pathToFileURL(file).toString());
  });

  // ---------- running an app ----------
  // Are the app's files exactly the ones this version of Bitty Hub was built with? (Anti-tamper.)
  function untouched(id) {
    const want = catalog.apps && catalog.apps[id] && catalog.apps[id].files;
    if (!want) return true;                                   // a developer copy without fingerprints
    try {
      const walk = (d, pre = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name), pre + e.name + '/') : [pre + e.name]);
      const have = walk(dir(id)).filter(f => f !== 'bundle.json');
      if (have.length !== Object.keys(want).length) return false;
      return have.every(rel => want[rel] && crypto.createHash('sha256').update(fs.readFileSync(path.join(dir(id), rel))).digest('hex') === want[rel]);
    } catch { return false; }
  }
  function load(id) {
    if (loaded[id]) return true;
    const entry = path.join(dir(id), 'main.js');
    if (!fs.existsSync(entry)) return false;
    if (!untouched(id)) {
      require('../integrity').flag('app-files');
      if (!repaired.has(id)) { repaired.add(id); console.error(`${id}: its files have been changed. Downloading a fresh copy.`); download(id, true).catch(() => { /* tried again next start */ }); }
      return false;
    }
    const rec = { handles: [], timers: [] };
    const k = {
      ...ctx, S, notify, coreDir,
      skins: () => S().skins || [],
      ach: a => ach(id, a), achView: () => achView(id),
      url: file => `${SCHEME}://${id}/${file}?lang=${encodeURIComponent(ctx.lang ? ctx.lang() : 'auto')}&gfx=${ctx.gfx ? ctx.gfx() : 'balanced'}`,
      graphics: () => (ctx.gfxData ? ctx.gfxData() : { tier: 'balanced' }),
      openApp: other => open(other), hasApp: other => !!installed()[other],
      handle: (name, fn) => { ipcMain.handle(name, fn); rec.handles.push(name); },
      every: (fn, ms) => { rec.timers.push(setInterval(fn, ms)); },
      later: (fn, ms) => { rec.timers.push(setTimeout(fn, ms)); }
    };
    // The app's achievements and views call ach('farm', …) with their own id; keep that working.
    k.ach = (a, b) => ach(id, b || a);
    k.achView = () => achView(id);
    try {
      for (const f of Object.keys(require.cache)) if (inside(dir(id), f)) delete require.cache[f];
      rec.mod = require(entry)(k);
      loaded[id] = rec;
      return true;
    } catch (e) {
      for (const n of rec.handles) ipcMain.removeHandler(n);
      for (const t of rec.timers) { clearInterval(t); clearTimeout(t); }
      console.error(`Couldn't start ${id}:`, e);
      return false;
    }
  }
  function unload(id) {
    const rec = loaded[id]; if (!rec) return;
    try { rec.mod && rec.mod.stop && rec.mod.stop(); } catch { /* closing anyway */ }
    for (const n of rec.handles) ipcMain.removeHandler(n);
    for (const t of rec.timers) { clearInterval(t); clearTimeout(t); }
    delete loaded[id];
  }

  // ---------- downloading ----------
  function writeBundle(id, bundle) {
    const tmp = dir(id) + '.new';
    fs.rmSync(tmp, { recursive: true, force: true });
    for (const [rel, b64] of Object.entries(bundle.files || {})) {
      if (!/^[\w.-]+(\/[\w.-]+)*$/.test(rel) || rel.split('/').includes('..')) throw new Error('Bad file in the download.');
      const f = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, Buffer.from(b64, 'base64'));
    }
    fs.writeFileSync(path.join(tmp, 'bundle.json'), JSON.stringify({ id, ver: bundle.ver, sha256: catalog.apps[id].sha256 }));
    unload(id);
    fs.rmSync(dir(id), { recursive: true, force: true });
    fs.renameSync(tmp, dir(id));
  }
  async function download(id, quiet) {
    const want = catalog.apps && catalog.apps[id];
    if (!want) throw new Error(`${NAMES[id]} isn't available in this version.`);
    busy[id] = { state: 'downloading', pct: 0 }; pushHub();
    try {
      const res = await net.fetch(`${base}/bitty-${id}.json`, { signal: AbortSignal.timeout(120000) });
      if (!res.ok) throw new Error(res.status === 404 ? 'The download isn’t ready yet. Try again in a few minutes.' : `The download failed (${res.status}).`);
      const total = Number(res.headers.get('content-length')) || want.size || 0, parts = [];
      let got = 0;
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        parts.push(Buffer.from(value)); got += value.length;
        const pct = total ? Math.min(99, Math.floor(got / total * 100)) : 50;
        if (pct !== busy[id].pct) { busy[id].pct = pct; pushHub(); }
      }
      const buf = Buffer.concat(parts);
      const sha = crypto.createHash('sha256').update(buf).digest('hex');
      if (sha !== want.sha256) throw new Error('The download didn’t match what we expected, so it wasn’t installed. Try again.');
      fs.mkdirSync(root, { recursive: true });
      writeBundle(id, JSON.parse(buf.toString('utf8')));
      installed()[id] = { ver, at: new Date().toISOString() }; save();
      delete busy[id];
      if (!load(id)) throw new Error(`${NAMES[id]} downloaded but wouldn’t start. Try removing it and downloading it again.`);
      if (ctx.gfxCheck) ctx.gfxCheck(id);                       // graphics auto-optimise for a new or updated app
      if (!quiet) { activity(`You added ${NAMES[id]} to your library`); notify(`✅ ${NAMES[id]} is ready`, 'Find it in your Bitty Hub library.', () => open(id)); }
      pushHub();
      return true;
    } catch (e) {
      busy[id] = { state: 'error', error: e.message || 'The download failed.' }; pushHub();
      throw e;
    }
  }
  const bundleSha = id => { try { return JSON.parse(fs.readFileSync(path.join(dir(id), 'bundle.json'), 'utf8')).sha256; } catch { return ''; } };

  async function install(id) {
    if (!IDS.includes(id)) return { error: 'Unknown app.' };
    if (busy[id] && busy[id].state === 'downloading') return { ok: true };
    try { await download(id); return { ok: true, message: `${NAMES[id]} is in your library.` }; }
    catch (e) { return { error: e.message }; }
  }
  function uninstall(id) {
    if (!IDS.includes(id)) return { error: 'Unknown app.' };
    unload(id);
    try { fs.rmSync(dir(id), { recursive: true, force: true }); } catch { /* it's gone from the library anyway */ }
    delete installed()[id]; delete busy[id]; save();
    activity(`You removed ${NAMES[id]}`); pushHub();
    return { ok: true, message: `${NAMES[id]} was removed. Your progress is kept if you download it again.` };
  }

  // Start the apps you've downloaded. After a Bitty Hub update, fetch each one's new version first.
  async function startInstalled() {
    for (const id of Object.keys(installed())) {
      if (!IDS.includes(id)) continue;
      const want = catalog.apps && catalog.apps[id];
      if (want && bundleSha(id) === want.sha256) { load(id); continue; }
      if (fs.existsSync(path.join(dir(id), 'main.js'))) load(id);        // keep the old one running while the new one downloads
      download(id, true).catch(() => { /* tried again next start; the old version keeps working */ });
    }
    pushHub();
  }
  setTimeout(startInstalled, 1500);

  // ---------- for Bitty Hub ----------
  function open(id) {
    if (loaded[id]) return loaded[id].mod.open();
    if (installed()[id]) load(id) && loaded[id].mod.open();
  }
  function hubApps() {
    const out = {};
    for (const id of IDS) {
      const rec = loaded[id], b = busy[id], avail = !!(catalog.apps && catalog.apps[id]);
      let view = {};
      try { view = rec ? rec.mod.view() : {}; } catch { view = {}; }
      out[id] = { ...view, ach: achView(id), installed: !!installed()[id], loaded: !!rec, available: avail, size: avail ? catalog.apps[id].size : 0,
        downloading: b && b.state === 'downloading' ? b.pct : null, error: b && b.state === 'error' ? b.error : '' };
    }
    return out;
  }
  return { open, hubApps, install, uninstall, ACH };
};
module.exports.registerScheme = registerScheme;
module.exports.IDS = IDS;
