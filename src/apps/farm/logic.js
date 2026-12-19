// Bitty Farm rules: crops grow in real time (even while the app is closed), you sell what you pick,
// and buddies you hire as farmhands pick ripe crops for you. Shared by the app (which keeps the save)
// and the farm window (which only draws it).
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.BBFarm = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  const MIN = 60 * 1000;
  const CROPS = [
    { id: 'carrot', name: 'Carrot', grow: 1 * MIN, cost: 1, sell: 3, unlock: 0, color: '#F28C28' },
    { id: 'wheat', name: 'Wheat', grow: 3 * MIN, cost: 3, sell: 10, unlock: 0, color: '#E8C547' },
    { id: 'tomato', name: 'Tomato', grow: 8 * MIN, cost: 8, sell: 28, unlock: 150, color: '#E2412F' },
    { id: 'pumpkin', name: 'Pumpkin', grow: 20 * MIN, cost: 20, sell: 80, unlock: 800, color: '#F07F1A' },
    { id: 'strawberry', name: 'Strawberry', grow: 45 * MIN, cost: 50, sell: 200, unlock: 2500, color: '#E0518E' },
    { id: 'golden', name: 'Golden apple', grow: 120 * MIN, cost: 150, sell: 700, unlock: 8000, color: '#F2C14E' }
  ];
  const CROP = Object.fromEntries(CROPS.map(c => [c.id, c]));
  const MAX_PLOTS = 12, START_PLOTS = 4, MAX_HANDS = 3, PER_HAND = 4;
  const UPGRADES = {
    sprinkler: { name: 'Sprinklers', desc: 'Crops grow 10% faster per level.', max: 5, cost: l => 120 * Math.pow(3, l) },
    market: { name: 'Market stall', desc: 'Crops sell for 15% more per level.', max: 5, cost: l => 180 * Math.pow(3, l) },
    replant: { name: 'Seed box', desc: 'Farmhands replant the same crop after picking it.', max: 1, cost: () => 600 }
  };
  const plotCost = n => 40 * Math.pow(2, n - START_PLOTS);        // the 5th plot costs 40, then doubling
  const handCost = n => [250, 1500, 6000][n];
  const MAX_CATCHUP = 12 * 60 * MIN;                                 // farmhands work for up to 12 hours while you're away

  function fresh(now = Date.now()) {
    return { v: 1, coins: 10, plots: Array.from({ length: START_PLOTS }, () => ({ crop: null, at: 0 })), up: { sprinkler: 0, market: 0, replant: 0 }, hands: [], seed: 'carrot',
      stats: { harvests: 0, earned: 0, golden: 0, best: 0 }, last: now, bucksFrac: 0 };
  }
  function normalise(f, now = Date.now()) {
    const s = f && f.v === 1 ? f : fresh(now);
    s.plots = (s.plots || []).slice(0, MAX_PLOTS).map(p => ({ crop: CROP[p && p.crop] ? p.crop : null, at: Number(p && p.at) || 0 }));
    while (s.plots.length < START_PLOTS) s.plots.push({ crop: null, at: 0 });
    s.up = { sprinkler: 0, market: 0, replant: 0, ...(s.up || {}) };
    s.hands = (s.hands || []).filter(h => typeof h === 'string').slice(0, MAX_HANDS);
    s.stats = { harvests: 0, earned: 0, golden: 0, best: 0, ...(s.stats || {}) };
    s.coins = Math.max(0, Math.floor(Number(s.coins) || 0));
    if (!CROP[s.seed]) s.seed = 'carrot';
    return s;
  }
  const growTime = (s, c) => Math.round(CROP[c].grow * Math.pow(0.9, s.up.sprinkler));
  const price = (s, c) => Math.round(CROP[c].sell * (1 + 0.15 * s.up.market));
  const unlocked = (s, c) => s.stats.earned >= CROP[c].unlock;
  const ripe = (s, p, now) => !!p.crop && now >= p.at + growTime(s, p.crop);
  const progress = (s, p, now) => (p.crop ? Math.min(1, (now - p.at) / growTime(s, p.crop)) : 0);

  function sell(s, crop) {
    const n = price(s, crop);
    s.coins += n; s.stats.harvests++; s.stats.earned += n; s.stats.best = Math.max(s.stats.best, n);
    if (crop === 'golden') s.stats.golden++;
    return n;
  }
  // Catch up: farmhands pick ripe crops (and replant with the seed box) for the time that's passed.
  function advance(s, now = Date.now()) {
    let picked = 0, coins = 0;
    if (s.hands.length) {
      const from = Math.max(s.last || now, now - MAX_CATCHUP);
      // Each farmhand looks after 4 plots.
      for (const p of s.plots.slice(0, s.hands.length * 4)) {
        let guard = 0;
        if (p.crop && p.at < from - growTime(s, p.crop)) p.at = Math.max(p.at, from - growTime(s, p.crop));
        while (p.crop && ripe(s, p, now) && guard++ < 1000) {
          const c = p.crop, doneAt = p.at + growTime(s, c);
          coins += sell(s, c); picked++;
          if (s.up.replant && s.coins >= CROP[c].cost) { s.coins -= CROP[c].cost; p.at = doneAt; }
          else { p.crop = null; p.at = 0; }
        }
      }
    }
    s.last = now;
    return { picked, coins };
  }

  // Everything you can do. Returns { ok, message?, coins? } or { error }.
  function act(s, a, now = Date.now()) {
    const p = s.plots[a.plot];
    switch (a.act) {
      case 'seed': if (!CROP[a.crop]) return { error: 'That seed doesn’t exist.' }; if (!unlocked(s, a.crop)) return { error: `Earn ${CROP[a.crop].unlock.toLocaleString('en-GB')} coins in total to unlock ${CROP[a.crop].name.toLowerCase()} seeds.` }; s.seed = a.crop; return { ok: true };
      case 'plot': {
        if (!p) return { error: 'That plot isn’t there.' };
        if (p.crop && ripe(s, p, now)) { const c = p.crop; const n = sell(s, c); p.crop = null; p.at = 0; if (s.up.replant && s.coins >= CROP[c].cost) { s.coins -= CROP[c].cost; p.crop = c; p.at = now; } return { ok: true, coins: n, picked: c }; }
        if (p.crop) { const left = p.at + growTime(s, p.crop) - now; return { ok: true, message: `${CROP[p.crop].name} ready in ${fmt(left)}.` }; }
        const c = CROP[s.seed];
        if (s.coins < c.cost) return { error: `${c.name} seeds cost ${c.cost} coins.` };
        s.coins -= c.cost; p.crop = c.id; p.at = now; return { ok: true, planted: c.id };
      }
      case 'harvest-all': { let n = 0, k = 0; for (let i = 0; i < s.plots.length; i++) { const q = s.plots[i]; if (q.crop && ripe(s, q, now)) { const r = act(s, { act: 'plot', plot: i }, now); n += r.coins || 0; k++; } } return k ? { ok: true, coins: n, message: `Picked ${k} and earned ${n} coins.` } : { ok: true, message: 'Nothing’s ready yet.' }; }
      case 'plant-all': { const c = CROP[s.seed]; let k = 0; for (const q of s.plots) if (!q.crop && s.coins >= c.cost) { s.coins -= c.cost; q.crop = c.id; q.at = now; k++; } return k ? { ok: true, message: `Planted ${k} ${c.name.toLowerCase()}${k > 1 ? 's' : ''}.` } : { error: s.plots.some(q => !q.crop) ? `${c.name} seeds cost ${c.cost} coins.` : 'Every plot is planted.' }; }
      case 'buy-plot': { if (s.plots.length >= MAX_PLOTS) return { error: 'Your farm is as big as it gets.' }; const cost = plotCost(s.plots.length); if (s.coins < cost) return { error: `A new plot costs ${cost.toLocaleString('en-GB')} coins.` }; s.coins -= cost; s.plots.push({ crop: null, at: 0 }); return { ok: true, message: 'New plot dug!' }; }
      case 'upgrade': { const u = UPGRADES[a.id]; if (!u) return { error: 'That upgrade doesn’t exist.' }; const l = s.up[a.id] || 0; if (l >= u.max) return { error: 'That’s fully upgraded.' }; const cost = u.cost(l); if (s.coins < cost) return { error: `That costs ${cost.toLocaleString('en-GB')} coins.` }; s.coins -= cost; s.up[a.id] = l + 1; return { ok: true, message: `${u.name} upgraded!` }; }
      case 'hire': { if (s.hands.length >= MAX_HANDS) return { error: 'You have all the farmhands you can house.' }; if (!a.pet) return { error: 'Pick a buddy to hire.' }; if (s.hands.includes(a.pet)) return { error: 'They already work here.' }; const cost = handCost(s.hands.length); if (s.coins < cost) return { error: `Hiring costs ${cost.toLocaleString('en-GB')} coins.` }; s.coins -= cost; s.hands.push(a.pet); return { ok: true, message: 'Your new farmhand gets to work!' }; }
      case 'fire': { s.hands = s.hands.filter(h => h !== a.pet); return { ok: true }; }
      default: return { error: 'Unknown action.' };
    }
  }
  function fmt(ms) { const m = Math.ceil(ms / MIN); return m < 60 ? `${Math.max(1, m)} min` : `${Math.floor(m / 60)} h ${m % 60} min`; }
  return { PER_HAND, CROPS, CROP, UPGRADES, MAX_PLOTS, MAX_HANDS, plotCost, handCost, fresh, normalise, advance, act, growTime, price, unlocked, ripe, progress, fmt };
});
