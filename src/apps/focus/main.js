// Bitty Focus for Bitty Hub. Downloaded from the Hub's store (it isn't built into the app), then run by
// src/apps/index.js in the app's main process. Its window only draws and sends clicks.
const path = require('path');
const FocusL = require('./logic');
module.exports = function (k) {
  const G = require(path.join(k.coreDir, 'shared', 'grove.js'));
  const { BrowserWindow, screen, clipboard, S, save, earn, activity, pushHub, pets, packFiles, packs, windows, reactions, twitch, notify, skins, ach, achView } = k;
  const ctx = { homeDisplay: k.homeDisplay };
  let focusWin = null, focusT = null, distractedSince = 0, lastNudge = 0, distractedNow = '', justDone = '';
  const focus = () => { const st = S(); st.focus = FocusL.normalise(st.focus); return st.focus; };
  const grove = () => { const st = S(); st.grove = G.normalise(st.grove); return st.grove; };
  let cast = null;          // the line that's in the water: { id, at, bite }
  function groveView() {
    const g = grove(), lv = G.levelOf(g.growth), next = G.itemAt(lv.level + 1);
    return { growth: g.growth, level: lv.level, into: lv.into, need: lv.need, next: next ? { kind: G.KIND[next.kind], name: G.nameOf(next), level: next.level } : null,
      log: g.log.slice(-6).reverse(), outfits: g.outfits, treehouse: g.treehouse, bait: g.bait, album: g.album, rod: G.rodBonus(lv.level),
      have: { outfit: Object.keys(G.OUTFITS).filter(id => G.has(lv.level, 'outfit', id)), treehouse: Object.keys(G.TREEHOUSES).filter(id => G.has(lv.level, 'treehouse', id)),
        animal: Object.keys(G.ANIMALS).filter(id => G.has(lv.level, 'animal', id)).length, building: Object.keys(G.BUILDINGS).filter(id => G.has(lv.level, 'building', id)).length },
      tip: G.tipFor(),
      animals: Object.keys(G.ANIMALS).filter(id => G.has(lv.level, 'animal', id)), buildings: Object.keys(G.BUILDINGS).filter(id => G.has(lv.level, 'building', id)),
      clothes: g.clothes, haveClothes: Object.keys(G.CLOTHES).filter(id => G.CLOTHES[id].level <= lv.level),
      crops: Object.keys(G.CROPS).filter(id => G.CROPS[id].level <= lv.level), garden: g.garden, weather: G.has(lv.level, 'perk', 'weather') };
  }
  function focusState() {
    const f = focus(), d = FocusL.dayKey();
    return { ...f, today: f.days[d] || 0, streak: FocusL.streak(f), week: FocusL.week(f), month: monthDays(f), pets: pets(), packFiles: packFiles(), skins: skins(), distractedNow, justDone, mini: !!S().focusMini,
      habitsToday: f.habits.map(h => ({ ...h, done: !!h.days[d], streak: FocusL.habitStreak(h) })), goalHit: !!f.goalDone[d], grove: groveView(), casting: cast ? { id: cast.id, bite: cast.bite } : null, hasFarm: k.hasApp('farm'), full: !!(focusWin && !focusWin.isDestroyed() && focusWin.isFullScreen()) };
  }
  function monthDays(f) { const out = [], x = new Date(); x.setDate(x.getDate() - 27); for (let i = 0; i < 28; i++) { out.push({ d: FocusL.dayKey(x), min: f.days[FocusL.dayKey(x)] || 0 }); x.setDate(x.getDate() + 1); } return out; }
  // Growth for the grove in Bitty Farm. Each new level unlocks the next thing.
  function grow(n, why) {
    if (!(n > 0)) return;
    const g = grove(); g.growth += n;
    const lv = G.levelOf(g.growth).level;
    while (g.seen < lv) {
      g.seen++;
      const items = G.itemsAt(g.seen); if (!items.length) continue;
      for (const it of items) { if (it.kind === 'chest') earn(25); g.log.push({ level: g.seen, kind: G.KIND[it.kind], name: G.nameOf(it), at: Date.now() }); }
      g.log = g.log.slice(-30);
      const names = items.map(G.nameOf).join(', ');
      activity(`Your grove reached level ${g.seen}: ${names}`);
      notify(`🌳 Your grove grew to level ${g.seen}!`, items[0].kind === 'chest' ? 'A bonus chest: 25 Buddy Bucks.' : `New: ${names}.`, () => openFocus());
      if (!justDone) justDone = `🌳 Grove level ${g.seen}! ${names}`;
    }
    g.level = lv;
    if (lv >= 10) ach('focus', 'grove-10');
    if (lv >= 30) ach('focus', 'grove-30');
    save();
  }
  function goalCheck() {
    const f = focus(), d = FocusL.dayKey();
    if (!f.goalDone[d] && (f.days[d] || 0) >= f.goalMin) {
      f.goalDone[d] = true; grow(G.EARN.goal, 'goal'); ach('focus', 'goal');
      notify('🎉 Daily goal reached!', `${f.goalMin} minutes of focus today. Your grove got a big boost.`, () => openFocus());
    }
  }
  function pushFocus() { if (focusWin && !focusWin.isDestroyed()) focusWin.webContents.send('focus:update', focusState()); justDone = ''; pushHub(); }
  function credit(minutes, clean) {
    const f = focus(), d = FocusL.dayKey();
    f.days[d] = (f.days[d] || 0) + minutes; f.minutes += minutes; f.xp += minutes + (clean ? 10 : 0);
    if (f.cleanToday.day !== d) f.cleanToday = { day: d, n: 0 };
    grow(minutes * G.EARN.minute + (clean ? G.EARN.clean : 0), 'focus');
    { const gd = grove().garden; for (const p of gd.plots) if (p) p.grown += minutes; }       // the garden grows while you focus
    goalCheck();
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
      { const g = grove(); g.bait = Math.min(99, g.bait + 3 + (G.has(g.level, 'perk', 'bait') ? 1 : 0)); }
      const buddy = (pets().find(p => p.id === f.buddy) || { name: 'Your buddy' }).name;
      justDone = clean ? `Great focus! +${ss.minutes + 10} XP. Time for a break.` : `Done! +${ss.minutes} XP. Time for a break.`;
      activity(`You focused for ${ss.minutes} minutes`);
      focusChecks();
      const long = f.cycle % f.longEvery === 0;
      if (f.remind.breaks) notify('🎯 Focus session done!', `${buddy} is proud of you. Take a ${long ? f.longMin : f.breakMin}-minute break. You got 3 bait for fishing.`, () => openFocus());
      startPhase(long ? 'long' : 'break');
    } else {
      f.session = null; distractedNow = ''; save();
      if (f.remind.breaks) notify('☕ Break’s over', 'Ready for another focus session?', () => openFocus());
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
    if (f.tasksDone >= 25) ach('focus', 'tasks-25');
    if (f.habits.some(h => FocusL.habitStreak(h) >= 7)) ach('focus', 'habit-week');
    const al = grove().album, kinds = Object.keys(al).filter(id => !(G.FISH.find(x => x.id === id) || {}).junk);
    if (kinds.length >= 1) ach('focus', 'fish-first');
    if (kinds.length >= 15) ach('focus', 'fish-15');
    if (Object.keys(al).some(id => (G.FISH.find(x => x.id === id) || {}).r === 'l')) ach('focus', 'legend');
    save();
  }
  // Spot distractions while focusing (the window in front: its title and program).
  k.every(() => {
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
    focusWin = new BrowserWindow({ width: mini ? 300 : 440, height: mini ? 170 : 780, minWidth: 280, minHeight: 150, resizable: true, title: 'Bitty Focus', autoHideMenuBar: true, alwaysOnTop: mini, backgroundColor: '#14182A', show: false,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    focusWin.loadURL(k.url('focus.html'));
    focusWin.once('ready-to-show', () => focusWin.show());
    focusWin.on('closed', () => { focusWin = null; });
    focusWin.on('enter-full-screen', () => pushFocus()); focusWin.on('leave-full-screen', () => pushFocus());
    S().appsUsed = { ...(S().appsUsed || {}), focus: Date.now() }; save(); pushHub();
  }
  k.handle('focus:state', () => focusState());
  k.handle('focus:do', (_e, { what, value } = {}) => {
    const f = focus(), ss = f.session;
    if (what === 'start') startPhase('focus');
    else if (what === 'pause' && ss && !ss.paused) { ss.left = Math.max(0, ss.ends - Date.now()); ss.paused = true; clearTimeout(focusT); save(); }
    else if (what === 'resume' && ss && ss.paused) { ss.ends = Date.now() + ss.left; ss.paused = false; save(); schedule(); }
    else if (what === 'skip' && ss) { if (ss.mode === 'focus') { const done = Math.floor(((ss.paused ? ss.minutes * 60000 - ss.left : Date.now() - ss.started)) / 60000); if (done > 0) { credit(Math.min(done, ss.minutes), false); focusChecks(); } startPhase(f.cycle % f.longEvery === f.longEvery - 1 ? 'long' : 'break'); } else { f.session = null; save(); clearTimeout(focusT); } }
    else if (what === 'stop' && ss) { if (ss.mode === 'focus') { const done = Math.floor(((ss.paused ? ss.minutes * 60000 - ss.left : Date.now() - ss.started)) / 60000); if (done > 0) { credit(Math.min(done, ss.minutes), false); focusChecks(); } } f.session = null; distractedNow = ''; clearTimeout(focusT); save(); }
    else if (what === 'task-add') { const t = String(value || '').trim().slice(0, 120); if (t) f.tasks.push({ id: Math.random().toString(36).slice(2), text: t, done: false }); save(); }
    else if (what === 'task-done') { const t = f.tasks.find(x => x.id === (value && value.id)); if (t) { if (!t.done && value.done && !t.paid) { t.paid = true; f.tasksDone++; f.xp += 2; grow(G.EARN.task, 'task'); } t.done = !!value.done; focusChecks(); } save(); }
    else if (what === 'task-clear') { f.tasks = f.tasks.filter(x => !x.done); save(); }
    // ----- habits -----
    else if (what === 'habit-add' && value) { const n = String(value.name || '').trim().slice(0, 60); if (n && f.habits.length < 20) f.habits.push({ id: Math.random().toString(36).slice(2), name: n, icon: String(value.icon || '✅').slice(0, 4), remind: value.remind || '', days: {} }); S().focus = FocusL.normalise(f); save(); }
    else if (what === 'habit-edit' && value) { const h = f.habits.find(x => x.id === value.id); if (h) { h.name = String(value.name || h.name).trim().slice(0, 60) || h.name; h.icon = String(value.icon || h.icon).slice(0, 4); h.remind = value.remind || ''; } S().focus = FocusL.normalise(f); save(); }
    else if (what === 'habit-del') { f.habits = f.habits.filter(x => x.id !== value); save(); }
    else if (what === 'habit-tick' && value) {
      const h = f.habits.find(x => x.id === value.id), d = FocusL.dayKey();
      if (h) {
        if (value.done && !h.days[d]) { h.days[d] = true; f.habitTicks++; f.paid = f.paid || {}; const key = `${h.id}:${d}`; if (!f.paid[key]) { f.paid[key] = 1; grow(G.EARN.habit, 'habit'); { const g = grove(); g.bait = Math.min(99, g.bait + 1); } } }
        else if (!value.done) delete h.days[d];
        f.paid = Object.fromEntries(Object.entries(f.paid || {}).filter(([kk]) => kk.endsWith(d)));
        f.allDone = f.allDone || {};
        if (f.habits.length >= 2 && f.habits.every(x => x.days[d]) && !f.allDone[d]) { f.allDone = { [d]: true }; grow(G.EARN.allHabits, 'habits'); justDone = 'Every habit done today! Bonus growth for your grove 🌱'; }
        focusChecks();
      }
      save();
    }
    // ----- notepad -----
    else if (what === 'note-add') { if (f.notes.length < 12) { const id = Math.random().toString(36).slice(2); f.notes.push({ id, name: String(value || `Notes ${f.notes.length + 1}`).slice(0, 24), text: '' }); f.noteTab = id; } save(); }
    else if (what === 'note-del') { if (f.notes.length > 1) f.notes = f.notes.filter(n => n.id !== value); S().focus = FocusL.normalise(f); save(); }
    else if (what === 'note-rename' && value) { const n = f.notes.find(x => x.id === value.id); if (n) n.name = String(value.name || '').trim().slice(0, 24) || n.name; save(); }
    else if (what === 'note-tab') { if (f.notes.some(n => n.id === value)) f.noteTab = value; save(); }
    else if (what === 'note-text' && value) { const n = f.notes.find(x => x.id === value.id); if (n) { n.text = String(value.text || '').slice(0, 20000); save(); } return { ok: true }; }   // no redraw while typing
    // ----- layout, sounds, reminders, daily goal -----
    else if (what === 'preset') { if (FocusL.PRESETS[value]) { f.preset = value; f.layout = FocusL.PRESETS[value].map(p => ({ ...p })); const small = value === 'youtube'; S().focusMini = false; if (focusWin) { focusWin.setAlwaysOnTop(small); focusWin.setSize(small ? 340 : 440, small ? 360 : 780); } } save(); }
    else if (what === 'layout' && Array.isArray(value)) { f.layout = value; f.preset = 'custom'; S().focus = FocusL.normalise(f); save(); }
    else if (what === 'wide') { if (focusWin) focusWin.setSize(value ? 900 : 440, 780); }
    else if (what === 'sounds' && value) { f.sounds = { ...f.sounds, ...value }; S().focus = FocusL.normalise(f); save(); return { ok: true }; }
    else if (what === 'remind' && value) { f.remind = { ...f.remind, daily: value.daily || '', breaks: !!value.breaks }; S().focus = FocusL.normalise(f); save(); }
    else if (what === 'goal') { f.goalMin = value; S().focus = FocusL.normalise(f); goalCheck(); save(); }
    // ----- grove -----
    else if (what === 'outfit' && value) { const g = grove(); if (!value.outfit) delete g.outfits[value.pet]; else if (G.has(g.level, 'outfit', value.outfit) && pets().some(p => p.id === value.pet)) g.outfits[value.pet] = value.outfit; save(); }
    // ----- the garden: plant, and pick what's ripe -----
    else if (what === 'garden-plant' && value) {
      const g = grove(), c = G.CROPS[value.crop]; if (!c || c.level > g.level) return { error: 'That crop isn’t unlocked yet.', state: focusState() };
      const idx = value.i === 'all' ? g.garden.plots.map((p, i) => (p ? -1 : i)).filter(i => i >= 0) : [Number(value.i)];
      for (const i of idx) if (i >= 0 && i < g.garden.plots.length && !g.garden.plots[i]) g.garden.plots[i] = { crop: value.crop, grown: 0 };
      save();
    }
    else if (what === 'garden-pick') {
      const g = grove(); let n = 0, gr = 0, bucksN = 0;
      const idx = value === 'all' ? g.garden.plots.map((_, i) => i) : [Number(value)];
      for (const i of idx) { const p = g.garden.plots[i]; if (!p || p.grown < G.CROPS[p.crop].min) continue; g.garden.basket[p.crop] = (g.garden.basket[p.crop] || 0) + 1; gr += G.cropGrowth(p.crop); bucksN += G.cropBucks(p.crop); g.garden.plots[i] = null; n++; }
      if (n) { g.garden.picked += n; earn(bucksN); grow(gr, 'garden'); justDone = `🧺 Picked ${n}! +${gr} growth, +${bucksN} Buddy Bucks`; if (g.garden.picked >= 50) ach('focus', 'gardener'); }
      save();
    }
    else if (what === 'clothes' && value) { const g = grove(); if (!value.clothes) delete g.clothes[value.pet]; else if (G.CLOTHES[value.clothes] && G.CLOTHES[value.clothes].level <= g.level && pets().some(p => p.id === value.pet)) g.clothes[value.pet] = value.clothes; save(); }
    else if (what === 'lang') { k.setLang(value); return { ok: true }; }
    else if (what === 'reload') { if (focusWin && !focusWin.isDestroyed()) setTimeout(() => focusWin.webContents.reload(), 50); return { ok: true }; }
    else if (what === 'fullscreen') { if (focusWin && !focusWin.isDestroyed()) focusWin.setFullScreen(!!value); }
    else if (what === 'open-farm') { if (!k.hasApp('farm')) return { error: 'Download Bitty Farm from the Bitty Hub store to see your grove.', state: focusState() }; k.openApp('farm'); }
    else if (what === 'treehouse') { const g = grove(); if (G.has(g.level, 'treehouse', value)) g.treehouse = value; save(); }
    // ----- fishing (on breaks, with bait from focus sessions and habits) -----
    else if (what === 'fish-cast') {
      if (ss && ss.mode === 'focus' && !ss.paused) return { error: 'Fishing is for breaks. Finish your focus session first!', state: focusState() };
      const g = grove(); if (g.bait < 1) return { error: 'No bait left. Finish a focus session (3 bait) or tick a habit (1 bait).', state: focusState() };
      g.bait--; cast = { id: Math.random().toString(36).slice(2), at: Date.now(), bite: 2500 + Math.floor(Math.random() * 6000) }; save();
      return { ok: true, cast: { id: cast.id, bite: cast.bite }, state: focusState() };
    }
    else if (what === 'fish-reel') {
      const c0 = cast; cast = null;
      if (!c0 || c0.id !== value) return { ok: true, missed: true, state: focusState() };
      const dt = Date.now() - c0.at;
      if (dt < c0.bite - 200) return { ok: true, missed: true, early: true, state: focusState() };
      if (dt > c0.bite + 1600) return { ok: true, missed: true, state: focusState() };
      const g = grove(), r = G.rollFish(G.rodBonus(g.level)), def = G.FISH.find(x => x.id === r.id);
      const a = g.album[r.id], isNew = !a;
      g.album[r.id] = { n: (a ? a.n : 0) + 1, best: Math.max(a ? a.best : 0, r.size), first: a ? a.first : Date.now() };
      if (isNew && !def.junk) grow(G.EARN.fish, 'fish');
      if (def.treasure) earn(50);
      activity(isNew ? `You caught your first ${def.name.toLowerCase()} (${r.size} cm)` : `You caught a ${def.name.toLowerCase()}`);
      focusChecks(); save();
      return { ok: true, caught: { id: r.id, name: def.name, rarity: G.RARITY[def.r], size: r.size, isNew, best: !isNew && r.size > a.best }, state: focusState() };
    }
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
  // Gentle reminders: your daily focus time, and habits you asked to be reminded about.
  k.every(() => {
    const f = focus(), now = new Date(), d = FocusL.dayKey(now), hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (f.remindSent.day !== d) f.remindSent = { day: d };
    if (f.remind.daily && hm >= f.remind.daily && !f.remindSent.daily && !(f.session && f.session.mode === 'focus') && (f.days[d] || 0) < f.goalMin) {
      f.remindSent.daily = true; save();
      const buddy = (pets().find(p => p.id === f.buddy) || { name: 'Your buddy' }).name;
      notify('🌱 Time to grow your grove', `${buddy} is ready when you are. ${(f.days[d] || 0)} of ${f.goalMin} minutes so far today.`, () => openFocus());
    }
    for (const h of f.habits) if (h.remind && hm >= h.remind && !h.days[d] && !f.remindSent[h.id]) { f.remindSent[h.id] = true; save(); notify(`${h.icon} ${h.name}`, 'A gentle reminder for today’s habit.', () => openFocus()); }
  }, 30000);
  // A session that ended while the app was closed.
  k.later(() => { const ss = focus().session; if (ss && !ss.paused) { if (ss.ends <= Date.now()) finishPhase(); else schedule(); } }, 3000);

  k.later(() => { try { focusChecks(); } catch { /* next time */ } }, 6000);
  return {
    open: openFocus,
    view() { const fo = focus(); return { grove: grove().level, habits: fo.habits.length, today: fo.days[FocusL.dayKey()] || 0, streak: FocusL.streak(fo), hours: Math.round(fo.minutes / 6) / 10, level: FocusL.level(fo.xp), sessions: fo.sessions, running: fo.session ? fo.session.mode : null, ends: fo.session && !fo.session.paused ? fo.session.ends : 0, open: !!focusWin, used: !!(S().appsUsed || {}).focus, ach: achView('focus') }; },
    stop() { clearTimeout(focusT); if (focusWin && !focusWin.isDestroyed()) focusWin.destroy(); }
  };
};
