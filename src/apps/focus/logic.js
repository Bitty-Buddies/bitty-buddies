// Bitty Focus rules: XP and levels, streaks, the week's minutes, and which windows count as distractions.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.BBFocus = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  const DISTRACT = ['youtube', 'tiktok', 'netflix', 'twitch', 'reddit', 'instagram', 'facebook', 'x.com', 'twitter', 'disney+', 'prime video', 'snapchat', '9gag'];
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const level = xp => Math.floor(Math.sqrt(Math.max(0, xp) / 25)) + 1;           // 25 XP for level 2, 100 for 3, 225 for 4…
  const levelXp = l => 25 * (l - 1) * (l - 1);
  const TITLES = ['New starter', 'Getting going', 'Steady', 'Focused', 'In the zone', 'Study buddy', 'Deep worker', 'Focus master', 'Zen', 'Legend'];
  function fresh() {
    return { v: 1, focusMin: 25, breakMin: 5, longMin: 15, longEvery: 4, nudges: true, list: DISTRACT.join(', '), buddy: 'critters/pup', tasks: [], xp: 0,
      days: {}, sessions: 0, minutes: 0, cycle: 0, session: null, cleanToday: { day: '', n: 0 } };
  }
  function normalise(f) {
    const s = f && f.v === 1 ? f : fresh();
    const clamp = (v, a, b, d) => Math.min(b, Math.max(a, Math.round(Number(v) || d)));
    s.focusMin = clamp(s.focusMin, 5, 120, 25); s.breakMin = clamp(s.breakMin, 1, 30, 5); s.longMin = clamp(s.longMin, 5, 60, 15); s.longEvery = clamp(s.longEvery, 2, 8, 4);
    s.tasks = (Array.isArray(s.tasks) ? s.tasks : []).slice(0, 50).map(t => ({ id: String(t.id || Math.random().toString(36).slice(2)), text: String(t.text || '').slice(0, 120), done: !!t.done }));
    s.days = s.days && typeof s.days === 'object' ? s.days : {};
    const keep = Object.keys(s.days).sort().slice(-90); s.days = Object.fromEntries(keep.map(k => [k, s.days[k]]));
    if (typeof s.list !== 'string') s.list = DISTRACT.join(', ');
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
  return { DISTRACT, TITLES, dayKey, level, levelXp, fresh, normalise, distraction, streak, week };
});
