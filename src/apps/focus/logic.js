// Bitty Focus rules: XP and levels, streaks, the week's minutes, and which windows count as distractions.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.BBFocus = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  const DISTRACT = ['youtube', 'tiktok', 'netflix', 'twitch', 'reddit', 'instagram', 'facebook', 'x.com', 'twitter', 'disney+', 'prime video', 'snapchat', '9gag'];
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const level = xp => Math.floor(Math.sqrt(Math.max(0, xp) / 25)) + 1;           // 25 XP for level 2, 100 for 3, 225 for 4…
  const levelXp = l => 25 * (l - 1) * (l - 1);
  const TITLES = ['New starter', 'Getting going', 'Steady', 'Focused', 'In the zone', 'Study buddy', 'Deep worker', 'Focus master', 'Zen', 'Legend'];
  const PANELS = [
    { id: 'timer', name: 'Timer' }, { id: 'tasks', name: 'Tasks' }, { id: 'habits', name: 'Habits' }, { id: 'notes', name: 'Notepad' },
    { id: 'grove', name: 'Your grove' }, { id: 'fishing', name: 'Fishing' }, { id: 'stats', name: 'Stats' }, { id: 'sounds', name: 'Sounds' }
  ];
  const on = (...ids) => PANELS.map(p => ({ id: p.id, on: ids.includes(p.id) })).sort((a, b) => (b.on - a.on) || (ids.indexOf(a.id) - ids.indexOf(b.id)));
  const PRESETS = {
    focus: on('timer', 'tasks', 'grove', 'sounds'),
    study: on('timer', 'notes', 'tasks', 'sounds'),
    planning: on('tasks', 'habits', 'notes', 'stats'),
    youtube: on('timer', 'tasks'),
    everything: on('timer', 'tasks', 'habits', 'grove', 'fishing', 'notes', 'stats', 'sounds')
  };
  const PRESET_NAMES = { focus: 'Focus', study: 'Study', planning: 'Planning', youtube: 'Watching (small)', everything: 'Everything', custom: 'My layout' };
  const SOUNDS = [{ id: 'rain', name: 'Rain', icon: '🌧️' }, { id: 'forest', name: 'Forest birds', icon: '🐦' }, { id: 'stream', name: 'Stream', icon: '💧' },
    { id: 'wind', name: 'Wind', icon: '🍃' }, { id: 'fire', name: 'Campfire', icon: '🔥' }, { id: 'night', name: 'Night crickets', icon: '🦗' }];
  const clamp = (v, a, b, d) => Math.min(b, Math.max(a, Math.round(Number(v ?? d)))) || (Number(v) === 0 ? 0 : d);
  function habitStreak(h, now = new Date()) { let n = 0; const d = new Date(now); if (!h.days[dayKey(d)]) d.setDate(d.getDate() - 1); while (h.days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); } return n; }
  function fresh() {
    return { v: 1, focusMin: 25, breakMin: 5, longMin: 15, longEvery: 4, nudges: true, list: DISTRACT.join(', '), buddy: 'critters/pup', tasks: [], xp: 0,
      days: {}, sessions: 0, minutes: 0, cycle: 0, session: null, cleanToday: { day: '', n: 0 } };
  }
  function normalise(f) {
    const s = f && f.v === 1 ? f : fresh();
    s.focusMin = clamp(s.focusMin, 5, 120, 25); s.breakMin = clamp(s.breakMin, 1, 30, 5); s.longMin = clamp(s.longMin, 5, 60, 15); s.longEvery = clamp(s.longEvery, 2, 8, 4);
    s.tasks = (Array.isArray(s.tasks) ? s.tasks : []).slice(0, 50).map(t => ({ id: String(t.id || Math.random().toString(36).slice(2)), text: String(t.text || '').slice(0, 120), done: !!t.done }));
    s.days = s.days && typeof s.days === 'object' ? s.days : {};
    const keep = Object.keys(s.days).sort().slice(-90); s.days = Object.fromEntries(keep.map(k => [k, s.days[k]]));
    if (typeof s.list !== 'string') s.list = DISTRACT.join(', ');
    // Habits: tick them off each day.
    s.habits = (Array.isArray(s.habits) ? s.habits : []).slice(0, 20).map(h => ({ id: String(h.id || Math.random().toString(36).slice(2)), name: String(h.name || '').slice(0, 60), icon: String(h.icon || '✅').slice(0, 4),
      remind: /^([01]\d|2[0-3]):[0-5]\d$/.test(h.remind || '') ? h.remind : '', days: Object.fromEntries(Object.keys(h.days && typeof h.days === 'object' ? h.days : {}).sort().slice(-120).map(k => [k, true])) }));
    // Notepad with tabs.
    s.notes = (Array.isArray(s.notes) && s.notes.length ? s.notes : [{ id: 'n1', name: 'Notes', text: '' }]).slice(0, 12)
      .map(n => ({ id: String(n.id || Math.random().toString(36).slice(2)), name: String(n.name || 'Notes').slice(0, 24), text: String(n.text || '').slice(0, 20000) }));
    if (!s.notes.some(n => n.id === s.noteTab)) s.noteTab = s.notes[0].id;
    // Layout: which panels show, in what order.
    const ok = PANELS.map(p => p.id);
    const seen = new Set(); s.layout = (Array.isArray(s.layout) ? s.layout : PRESETS.focus).filter(p => ok.includes(p.id) && !seen.has(p.id) && seen.add(p.id)).map(p => ({ id: p.id, on: !!p.on }));
    for (const id of ok) if (!seen.has(id)) s.layout.push({ id, on: false });
    if (!PRESETS[s.preset] && s.preset !== 'custom') s.preset = 'focus';
    // Ambient sounds (0-100 each), reminders and the daily goal.
    s.sounds = { on: false, onlyFocus: true, ...(s.sounds || {}) };
    for (const k of SOUNDS.map(x => x.id)) s.sounds[k] = clamp(s.sounds[k], 0, 100, 0);
    s.remind = { daily: '', breaks: true, ...(s.remind || {}) };
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.remind.daily)) s.remind.daily = '';
    s.goalMin = clamp(s.goalMin, 10, 600, 60);
    s.goalDone = s.goalDone && typeof s.goalDone === 'object' ? Object.fromEntries(Object.keys(s.goalDone).sort().slice(-60).map(k => [k, true])) : {};
    s.tasksDone = Math.max(0, Number(s.tasksDone ?? s.ticked) || 0);
    s.habitTicks = Math.max(0, Number(s.habitTicks) || 0);
    s.remindSent = s.remindSent && typeof s.remindSent === 'object' ? s.remindSent : {};
    return s;
  }
  const words = s => s.list.split(',').map(w => w.trim().toLowerCase()).filter(w => w.length >= 2);
  // Is this window a distraction? Browser tabs say the site in the title ("Video – YouTube").
  function distraction(s, w, isGame) {
    if (!w || w.own) return '';
    const t = `${w.title || ''} ${w.exe || ''}`.toLowerCase();
    const hit = words(s).find(x => t.includes(x));
    const NICE = { youtube: 'YouTube', tiktok: 'TikTok', netflix: 'Netflix', twitch: 'Twitch', reddit: 'Reddit', instagram: 'Instagram', facebook: 'Facebook', 'x.com': 'X', twitter: 'X', 'disney+': 'Disney+', 'prime video': 'Prime Video', snapchat: 'Snapchat', '9gag': '9GAG' };
    if (hit) return NICE[hit] || hit.replace(/^\w/, ch => ch.toUpperCase());
    if (isGame && isGame(w)) return (w.title || 'a game').slice(0, 40);
    return '';
  }
  function streak(s, now = new Date()) {
    let n = 0; const d = new Date(now);
    if (!(s.days[dayKey(d)] > 0)) d.setDate(d.getDate() - 1);           // today doesn't break it until it's over
    while (s.days[dayKey(d)] > 0) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function week(s, now = new Date()) {
    const out = []; const d = new Date(now); d.setDate(d.getDate() - 6);
    for (let i = 0; i < 7; i++) { out.push({ day: d.toLocaleDateString('en-GB', { weekday: 'short' }), min: s.days[dayKey(d)] || 0 }); d.setDate(d.getDate() + 1); }
    return out;
  }
  return { PANELS, PRESETS, PRESET_NAMES, SOUNDS, habitStreak, DISTRACT, TITLES, dayKey, level, levelXp, fresh, normalise, distraction, streak, week };
});
