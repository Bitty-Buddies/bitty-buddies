// Bitty Focus for Bitty Hub. Downloaded from the Hub's store (it isn't built into the app), then run by
// src/apps/index.js in the app's main process. Its window only draws and sends clicks.
const path = require('path');
const FocusL = require('./logic');
module.exports = function (k) {
  const { BrowserWindow, screen, clipboard, S, save, earn, activity, pushHub, pets, packFiles, packs, windows, reactions, twitch, notify, skins, ach, achView } = k;
  const ctx = { homeDisplay: k.homeDisplay };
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
    focusWin = new BrowserWindow({ width: mini ? 300 : 440, height: mini ? 170 : 780, minWidth: 280, minHeight: 150, title: 'Bitty Focus', autoHideMenuBar: true, alwaysOnTop: mini, backgroundColor: '#14182A', show: false,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    focusWin.loadURL(k.url('focus.html'));
    focusWin.once('ready-to-show', () => focusWin.show());
    focusWin.on('closed', () => { focusWin = null; });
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
  // A session that ended while the app was closed.
  k.later(() => { const ss = focus().session; if (ss && !ss.paused) { if (ss.ends <= Date.now()) finishPhase(); else schedule(); } }, 3000);

  k.later(() => { try { focusChecks(); } catch { /* next time */ } }, 6000);
  return {
    open: openFocus,
    view() { const fo = focus(); return { today: fo.days[FocusL.dayKey()] || 0, streak: FocusL.streak(fo), hours: Math.round(fo.minutes / 6) / 10, level: FocusL.level(fo.xp), sessions: fo.sessions, running: fo.session ? fo.session.mode : null, ends: fo.session && !fo.session.paused ? fo.session.ends : 0, open: !!focusWin, used: !!(S().appsUsed || {}).focus, ach: achView('focus') }; },
    stop() { clearTimeout(focusT); if (focusWin && !focusWin.isDestroyed()) focusWin.destroy(); }
  };
};
