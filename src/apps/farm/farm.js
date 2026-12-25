// Bitty Farm window: draws the farm and sends what you click to the app, which keeps the save.
(() => {
  const F = window.BBFarm, PX = window.BBPixel, G = window.BBGrove, $ = id => document.getElementById(id);
  const cv = $('scene'), c = cv.getContext('2d');
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  const REG = {}, GRID = new Map();
  let S = null, tab = 'up', toastT = 0, view = 'fields';
  const critters = [];      // grove animals wandering about
  const floats = [];       // "+12" coins rising
  const hands = [];        // farmhands walking about
  const X0 = 50, PW = 16, GAP = 1, SOIL_Y = 39;

  // ---------- sprites ----------
  function loadScript(src) { return new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = res; document.body.appendChild(s); }); }
  async function loadPacks(files) {
    for (const f of files) await loadScript('../../packs/' + f);
    for (const p of window.BBPacks || []) for (const [k, it] of Object.entries(p.items)) REG[`${p.id}/${k}`] = PX.withDefaults(it);
  }
  function grid(id, pose = 'idle', frame = 0) {
    const key = `${id}|${pose}|${frame}`;
    if (GRID.has(key)) return GRID.get(key);
    const def = REG[id] || REG['critters/pup']; if (!def) return null;
    let g; try { g = PX.drawItem(def, { pose, frame, blink: false, power: 'on', net: true }); } catch { g = PX.drawItem(def, { pose: 'idle', frame: 0, blink: false, power: 'on', net: true }); }
    const o = document.createElement('canvas'); o.width = def.w; o.height = def.h; const x = o.getContext('2d');
    g.forEach((row, y) => row.forEach((col, i) => { if (col) { x.fillStyle = col; x.fillRect(i, y, 1, 1); } }));
    const r = { cv: o, def, head: G.headOf(g) }; GRID.set(key, r); return r;
  }

  const addSkins = s => { if (!window.BBSkin) return; for (const sk of s.skins || []) if (BBSkin.valid(sk.parts)) REG[`skins/${sk.id}`] = PX.withDefaults(BBSkin.makeItem(sk.name, sk.parts)); };
  // ---------- crops (drawn by hand, 4 stages) ----------
  function drawCrop(x, by, crop, stage, ctx = c) {
    const R = (dx, dy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x + dx, by - dy - h, w, h); };
    const leaf = '#4FA83A', leaf2 = '#3C8A2C';
    if (stage === 0) { R(5, 0, 1, 1, '#3B2416'); R(9, 0, 1, 1, '#3B2416'); R(7, 1, 1, 1, '#3B2416'); return; }
    if (stage === 1) { R(7, 0, 1, 2, leaf); R(6, 2, 1, 1, leaf); R(8, 2, 1, 1, leaf); return; }
    const col = F.CROP[crop].color;
    switch (crop) {
      case 'carrot':
        R(6, 0, 1, 4, leaf); R(8, 0, 1, 5, leaf2); R(5, 3, 1, 2, leaf); R(9, 4, 1, 2, leaf2);
        if (stage === 3) { R(6, 0, 3, 2, col); R(7, -1, 1, 1, col); }
        break;
      case 'wheat':
        for (const dx of [4, 7, 10]) { R(dx, 0, 1, stage === 3 ? 8 : 5, stage === 3 ? '#C9A43A' : leaf); if (stage === 3) R(dx - 1 + (dx % 2), 7, 2, 3, col); }
        break;
      case 'tomato':
        R(7, 0, 1, stage === 3 ? 9 : 6, leaf2); R(5, 3, 2, 1, leaf); R(8, 5, 2, 1, leaf); R(5, 7, 2, 1, leaf);
        if (stage === 3) { R(4, 4, 2, 2, col); R(9, 6, 2, 2, col); R(5, 8, 2, 2, col); }
        break;
      case 'pumpkin':
        R(3, 0, 2, 1, leaf); R(11, 0, 2, 1, leaf); R(7, 0, 1, 2, leaf2);
        if (stage === 3) { R(4, 0, 8, 5, col); R(5, 5, 6, 1, col); R(7, 0, 1, 5, '#C86410'); R(7, 6, 2, 1, '#5A3A1A'); } else { R(6, 0, 4, 3, '#9BC24A'); }
        break;
      case 'strawberry':
        R(4, 0, 8, 2, leaf2); R(5, 2, 6, 2, leaf); R(7, 4, 2, 1, leaf);
        if (stage === 3) { R(3, 0, 2, 2, col); R(11, 1, 2, 2, col); R(7, 0, 2, 2, col); R(3, 1, 1, 1, '#FFE3EE'); }
        break;
      case 'golden':
        R(7, 0, 2, stage === 3 ? 7 : 5, '#7C573A'); R(4, stage === 3 ? 7 : 5, 8, 4, leaf2); R(5, stage === 3 ? 11 : 9, 6, 2, leaf);
        if (stage === 3) { R(5, 8, 2, 2, col); R(9, 9, 2, 2, col); R(7, 11, 2, 2, col); }
        break;
    }
  }
  const stageOf = (p, now) => { if (!p.crop) return -1; const g = F.progress(S, p, now); return g >= 1 ? 3 : g >= 0.55 ? 2 : g >= 0.15 ? 1 : 0; };

  // ---------- scene ----------
  function sky(h) {
    if (h >= 21 || h < 6) return ['#1E2350', '#3B3F7A', true];
    if (h >= 18) return ['#F08A5D', '#FBD38D', false];
    if (h < 8) return ['#F7B9A0', '#CDEFFB', false];
    return ['#7CC8F2', '#CDEFFB', false];
  }
  function outfitOn(id, gr, x, top, s, flip) {
    const fit = S.grove && S.grove.outfits[id]; if (!fit) return;
    const hx = flip ? gr.def.w * s - gr.head.cx * s : gr.head.cx * s;
    G.drawOutfit(c, fit, x + hx, top + gr.head.top * s, s);
  }
  // ---------- the grove (grown by Bitty Focus) ----------
  function drawGrove(now, night) {
    const g = S.grove, W = cv.width;
    // the pond
    c.fillStyle = '#3C8FD0'; c.fillRect(206, 39, 50, 9); c.fillStyle = '#2A6FA8'; c.fillRect(208, 43, 46, 5); c.fillStyle = '#5DAA3F'; c.fillRect(204, 38, 54, 1);
    if (!RM.matches) { c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(210 + (now / 80) % 40, 41, 4, 1); }
    if (g.fish && !RM.matches) { const p = (now % 7000) / 700; if (p < 1) { const fx = 222 + p * 14, fy = 40 - Math.sin(p * Math.PI) * 7; c.fillStyle = '#F28C28'; c.fillRect(fx, fy, 4, 2); c.fillRect(fx - 1, fy, 1, 1); } }
    // buildings along the back
    const back = g.buildings.filter(b => b !== 'bridge');
    let bx = 44;
    c.save();
    for (const b of back) { const w = G.BUILDINGS[b].w; if (bx + w * 0.75 > 202) break; c.save(); c.translate(bx, 36); c.scale(0.75, 0.75); G.drawBuilding(c, b, 0, 0, now, night); c.restore(); bx += w * 0.75 + 3; }
    c.restore();
    if (g.buildings.includes('bridge')) G.drawBuilding(c, 'bridge', 222, 45, now, night);
    // treehouse and your focus buddy
    G.drawTreehouse(c, g.treehouse, 2, 48, now, night);
    const gr = grid(g.buddy, 'sit', 0);
    if (gr) { const s = Math.min(1, 14 / gr.def.h), dw = gr.def.w * s, dh = gr.def.h * s; c.drawImage(gr.cv, 32, 48 - dh, dw, dh); outfitOn(g.buddy, gr, 32, 48 - dh, s, false); }
    // animals wander about
    while (critters.length < g.animals.length) critters.push({ id: g.animals[critters.length], x: 44 + Math.random() * 150, dir: Math.random() < 0.5 ? -1 : 1, walk: 0, next: 0 });
    critters.length = g.animals.length;
    critters.forEach((a, i) => {
      a.id = g.animals[i];
      if (!RM.matches) {
        if (now > a.next) { a.walk = Math.random() < 0.6 ? 1 : 0; a.dir = Math.random() < 0.5 ? -1 : 1; a.next = now + 1500 + Math.random() * 4000; }
        if (a.walk) { a.x += a.dir * 0.35; if (a.x < 42) { a.x = 42; a.dir = 1; } if (a.x > 192) { a.x = 192; a.dir = -1; } }
      }
      G.drawAnimal(c, a.id, Math.round(a.x), 48 - (i % 3), a.walk ? Math.floor(now / 200) : 0, a.dir < 0);
    });
    // weather (a perk)
    if (g.weather && !RM.matches) {
      const m = new Date().getMonth(), snow = m === 11 || m <= 1, on = Math.floor(now / 90000) % 3 === 0;
      if (on) { c.fillStyle = snow ? 'rgba(255,255,255,.9)' : 'rgba(170,210,255,.7)'; for (let i = 0; i < 40; i++) { const x = (i * 37 + now / (snow ? 60 : 12)) % W, y = (i * 23 + now / (snow ? 40 : 6)) % 50; c.fillRect(x, y, 1, snow ? 1 : 2); } }
    }
    if (g.level <= 1 && !g.animals.length) {
      c.fillStyle = 'rgba(20,24,42,.7)'; c.fillRect(58, 8, 150, 17);
      c.fillStyle = '#FFFFFF'; c.font = 'bold 6px sans-serif'; c.fillText(g.hasFocus ? 'Focus in Bitty Focus to grow your grove!' : 'Get Bitty Focus to grow your grove!', 63, 15);
      c.fillStyle = '#CFEFC2'; c.font = '5px sans-serif'; c.fillText('Animals, a village, outfits and more unlock as it grows.', 63, 22);
    }
  }
  function draw() {
    if (!S) return;
    const now = Date.now(), W = cv.width, H = cv.height, hr = new Date().getHours();
    const [top, bot, night] = sky(hr);
    const g = c.createLinearGradient(0, 0, 0, 34); g.addColorStop(0, top); g.addColorStop(1, bot);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (night) { c.fillStyle = '#FFF6C8'; for (let i = 0; i < 30; i++) c.fillRect((i * 53) % W, (i * 17) % 26, 1, 1); c.fillStyle = '#F7F1C8'; c.fillRect(220, 5, 6, 6); }
    else { c.fillStyle = '#FFE680'; c.fillRect(226, 4, 7, 7); c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(30 + (now / 900) % 260 - 30, 6, 16, 3); c.fillRect(150, 10, 12, 3); }
    c.fillStyle = night ? '#2C4A3A' : '#8CCB5E'; c.beginPath(); c.moveTo(0, 30); for (let x = 0; x <= W; x += 10) c.lineTo(x, 28 - 3 * Math.sin(x / 23)); c.lineTo(W, 34); c.lineTo(0, 34); c.fill();
    c.fillStyle = night ? '#2F5E2A' : '#6CBE4E'; c.fillRect(0, 33, W, H - 33);
    c.fillStyle = night ? '#26501F' : '#5DAA3F'; for (let x = 2; x < W; x += 9) c.fillRect(x, 47 + (x % 3), 3, 1);
    if (view === 'grove' && S.grove) { drawGrove(now, night); return; }
    // farmhouse
    const house = grid('builds/windmill');
    if (house) { const s = Math.min(1, 34 / house.def.h); c.drawImage(house.cv, 4, 43 - house.def.h * s, house.def.w * s, house.def.h * s); }
    // plots
    S.plots.forEach((p, i) => {
      const x = X0 + i * (PW + GAP);
      const st = stageOf(p, now);
      c.fillStyle = p.crop ? '#5A3A22' : '#7A4E2D'; c.fillRect(x, SOIL_Y, PW, 6);
      c.fillStyle = p.crop ? '#4A2F1B' : '#6A4326'; c.fillRect(x + 2, SOIL_Y + 2, PW - 4, 1);
      if (i < S.hands.length * F.PER_HAND) { c.fillStyle = '#F2C14E'; c.fillRect(x, SOIL_Y + 6, PW, 1); }
      if (st >= 0) drawCrop(x, SOIL_Y + 1, p.crop, st);
      if (st === 3) { const b = Math.floor(now / 400) % 2; c.fillStyle = '#FFFFFF'; c.fillRect(x + 7, SOIL_Y - 16 - b, 2, 2); }
      else if (p.crop) { const pr = F.progress(S, p, now); c.fillStyle = '#2E345C'; c.fillRect(x + 1, SOIL_Y + 7, PW - 2, 2); c.fillStyle = '#6FCF4A'; c.fillRect(x + 1, SOIL_Y + 7, Math.round((PW - 2) * pr), 2); }
    });
    if (S.plots.length < F.MAX_PLOTS) { const x = X0 + S.plots.length * (PW + GAP); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x + 7, SOIL_Y + 1, 2, 4); c.fillRect(x + 5, SOIL_Y + 2, 6, 2); }
    // farmhands
    stepHands(now);
    for (const h of hands) {
      const gr = grid(h.id, h.walking ? 'walk' : 'idle', h.walking ? Math.floor(now / 220) % 2 : 0); if (!gr) continue;
      const s = Math.min(1, 18 / gr.def.h), dw = gr.def.w * s, dh = gr.def.h * s, y = SOIL_Y + 6 - dh;
      c.save(); if (h.dir < 0) { c.translate(h.x + dw, y); c.scale(-1, 1); c.drawImage(gr.cv, 0, 0, dw, dh); } else c.drawImage(gr.cv, h.x, y, dw, dh); c.restore();
      outfitOn(h.id, gr, h.x, y, s, h.dir < 0);
    }
    // floating coins
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i], age = (now - f.t) / 1000; if (age > 1.2) { floats.splice(i, 1); continue; }
      c.globalAlpha = 1 - age / 1.2; c.fillStyle = '#F2C14E'; c.font = 'bold 8px monospace'; c.fillText(`+${f.n}`, f.x, SOIL_Y - 14 - age * 12); c.globalAlpha = 1;
    }
  }
  function stepHands(now) {
    while (hands.length < S.hands.length) hands.push({ id: S.hands[hands.length], x: X0 + hands.length * 30, dir: 1, walking: false, next: 0 });
    hands.length = S.hands.length;
    hands.forEach((h, k) => {
      h.id = S.hands[k];
      const range = S.plots.slice(k * F.PER_HAND, (k + 1) * F.PER_HAND).map((p, j) => ({ p, i: k * F.PER_HAND + j }));
      const target = range.find(o => o.p.crop && F.ripe(S, o.p, now)) || range[Math.floor((now / 4000 + k) % Math.max(1, range.length))];
      const tx = target ? X0 + target.i * (PW + GAP) : X0;
      if (RM.matches) { h.x = tx; h.walking = false; return; }
      const d = tx - h.x;
      if (Math.abs(d) > 1) { h.dir = Math.sign(d); h.x += h.dir * 0.6; h.walking = true; } else h.walking = false;
    });
  }

  // ---------- UI ----------
  function toast(msg, bad) { const t = $('toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600); }
  async function act(a) {
    const r = await window.farm.act(a);
    if (r.state) S = r.state;
    if (r.error) toast(r.error, true); else if (r.message) toast(r.message);
    if (r.coins && a.plot != null) floats.push({ n: r.coins, x: X0 + a.plot * (PW + GAP) + 2, t: Date.now() });
    renderUI();
    return r;
  }
  function seedIcon(id) { const o = document.createElement('canvas'); o.width = 16; o.height = 16; drawCrop(0, 15, id, 3, o.getContext('2d')); o.setAttribute('aria-hidden', 'true'); return o; }
  function renderUI() {
    if (!S) return;
    $('coins').textContent = `${S.coins.toLocaleString('en-GB')} coins`;
    const box = $('seeds'); box.textContent = '';
    for (const cr of F.CROPS) {
      const ok = F.unlocked(S, cr.id), b = document.createElement('button');
      b.type = 'button'; b.className = 'seed'; b.disabled = !ok; b.setAttribute('aria-pressed', String(S.seed === cr.id));
      b.setAttribute('aria-label', ok ? `${cr.name} seeds, ${cr.cost} coins, ready in ${F.fmt(F.growTime(S, cr.id))}, sells for ${F.price(S, cr.id)}` : `${cr.name}: earn ${cr.unlock} coins in total to unlock`);
      b.title = ok ? `${cr.name}: ${cr.cost} coins, ${F.fmt(F.growTime(S, cr.id))}, sells for ${F.price(S, cr.id)}` : `Earn ${cr.unlock.toLocaleString('en-GB')} coins in total to unlock`;
      b.append(seedIcon(cr.id)); const n = document.createElement('span'); n.className = 'c'; n.textContent = ok ? cr.cost : '🔒'; b.append(n);
      b.onclick = () => act({ act: 'seed', crop: cr.id });
      box.append(b);
    }
    if (!$('shop').hidden) renderShop();
  }
  function row(icon, title, sub, btnLabel, fn, disabled) {
    const r = document.createElement('div'); r.className = 'row';
    if (icon) r.append(icon);
    const t = document.createElement('div'); t.className = 'grow'; const b = document.createElement('b'); b.textContent = title; t.append(b);
    if (sub) { if (typeof sub === 'string') { const s = document.createElement('small'); s.textContent = sub; t.append(s); } else t.append(sub); }
    r.append(t);
    if (btnLabel) { const k = document.createElement('button'); k.type = 'button'; k.className = btnLabel === 'Let go' ? 'act' : 'act go'; k.textContent = btnLabel; k.disabled = !!disabled; if (disabled) k.style.opacity = '.45'; k.onclick = fn; r.append(k); }
    return r;
  }
  function renderShop() {
    const p = $('pane'); p.textContent = '';
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    if (tab === 'up') {
      if (S.plots.length < F.MAX_PLOTS) { const cost = F.plotCost(S.plots.length); p.append(row(null, `Dig a new plot (${S.plots.length} of ${F.MAX_PLOTS})`, 'More room to grow.', `${cost.toLocaleString('en-GB')} coins`, () => act({ act: 'buy-plot' }), S.coins < cost)); }
      for (const [id, u] of Object.entries(F.UPGRADES)) {
        const l = S.up[id] || 0, pips = document.createElement('div'); pips.className = 'lvl';
        const sm = document.createElement('small'); sm.textContent = u.desc; const wrap = document.createElement('div'); wrap.append(sm);
        if (u.max > 1) { for (let i = 0; i < u.max; i++) { const e = document.createElement('i'); if (i < l) e.className = 'on'; pips.append(e); } wrap.append(pips); }
        p.append(row(null, u.name, wrap, l >= u.max ? 'Done' : `${u.cost(l).toLocaleString('en-GB')} coins`, () => act({ act: 'upgrade', id }), l >= u.max || S.coins < u.cost(l)));
      }
    } else if (tab === 'hands') {
      const sm = document.createElement('small'); sm.textContent = `Each farmhand looks after ${F.PER_HAND} plots (marked with a gold line) and picks ripe crops for you, even while the app is closed. You can hire any buddy you’ve unlocked in Bitty Buddies, including packs you’ve bought and your skin buddies.`;
      const intro = document.createElement('div'); intro.className = 'row'; intro.append(sm); p.append(intro);
      for (const id of S.hands) {
        const ic = document.createElement('canvas'); const g = grid(id); if (g) { ic.width = g.def.w; ic.height = g.def.h; ic.getContext('2d').drawImage(g.cv, 0, 0); }
        p.append(row(ic, (S.pets.find(x => x.id === id) || {}).name || 'Farmhand', 'Hard at work', 'Let go', () => act({ act: 'fire', pet: id })));
      }
      if (S.hands.length < F.MAX_HANDS) {
        const cost = F.handCost(S.hands.length);
        const sel = document.createElement('select'); sel.setAttribute('aria-label', 'Which buddy to hire');
        for (const pt of S.pets.filter(x => !S.hands.includes(x.id))) sel.append(new Option(pt.name, pt.id));
        const r = row(null, 'Hire a farmhand', sel, `${cost.toLocaleString('en-GB')} coins`, () => act({ act: 'hire', pet: sel.value }), S.coins < cost || !sel.options.length);
        p.append(r);
      }
    } else {
      for (const cr of F.CROPS) {
        const ok = F.unlocked(S, cr.id), ic = document.createElement('canvas'); ic.width = 16; ic.height = 16; drawCrop(0, 15, cr.id, 3, ic.getContext('2d'));
        p.append(row(ic, cr.name, ok ? `Costs ${cr.cost} · ready in ${F.fmt(F.growTime(S, cr.id))} · sells for ${F.price(S, cr.id)}` : `Unlocks after earning ${cr.unlock.toLocaleString('en-GB')} coins in total (you've earned ${S.stats.earned.toLocaleString('en-GB')}).`));
      }
    }
  }
  function plotAt(e) {
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * cv.width, y = (e.clientY - r.top) / r.height * cv.height;
    const i = Math.floor((x - X0) / (PW + GAP));
    if (y < 20 || i < 0 || x < X0) return -1;
    return i;
  }
  cv.addEventListener('click', e => {
    if (view === 'grove') { window.farm.win('focus'); return; }
    const i = plotAt(e); if (i < 0) return;
    if (i < S.plots.length) act({ act: 'plot', plot: i });
    else if (i === S.plots.length) { tab = 'up'; openShop(true); }
  });
  cv.addEventListener('mousemove', e => {
    const tip = $('tip');
    if (view === 'grove') {
      const g = S.grove; tip.textContent = `Grove level ${g.level} · ${g.animals.length} animals · ${g.buildings.length} buildings. ${g.hasFocus ? 'Click to open Bitty Focus.' : 'Grown by Bitty Focus.'}`;
      tip.hidden = false; tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 6)}px`; tip.style.top = `${Math.max(36, e.clientY - 30)}px`; return;
    }
    const i = plotAt(e);
    if (!S || i < 0 || i > S.plots.length) { tip.hidden = true; return; }
    const p = S.plots[i], now = Date.now(); let t;
    if (!p) t = `Dig a new plot: ${F.plotCost(S.plots.length).toLocaleString('en-GB')} coins`;
    else if (!p.crop) t = `Plant ${F.CROP[S.seed].name.toLowerCase()} (${F.CROP[S.seed].cost} coins)`;
    else if (F.ripe(S, p, now)) t = `${F.CROP[p.crop].name}: ready! Click to pick (+${F.price(S, p.crop)})`;
    else t = `${F.CROP[p.crop].name}: ready in ${F.fmt(p.at + F.growTime(S, p.crop) - now)}`;
    tip.textContent = t; tip.hidden = false; tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 6)}px`; tip.style.top = `${Math.max(36, e.clientY - 30)}px`;
  });
  cv.addEventListener('mouseleave', () => { $('tip').hidden = true; });
  function openShop(on) { $('shop').hidden = !on; $('shopBtn').setAttribute('aria-expanded', String(on)); $('shopBtn').textContent = on ? 'Back to farm' : 'Shop'; window.farm.win('shop', on); if (on) renderShop(); }
  $('shopBtn').onclick = () => openShop($('shop').hidden);
  $('groveBtn').onclick = () => { view = view === 'grove' ? 'fields' : 'grove'; $('groveBtn').setAttribute('aria-pressed', String(view === 'grove')); cv.setAttribute('aria-label', view === 'grove' ? 'Your grove. Grown by focusing in Bitty Focus.' : 'Your farm. Click a plot to plant or pick.'); for (const id of ['plantAll', 'pickAll']) $(id).hidden = view === 'grove'; $('seeds').hidden = view === 'grove'; draw(); };
  for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => { tab = b.dataset.tab; renderShop(); };
  $('plantAll').onclick = () => act({ act: 'plant-all' });
  $('pickAll').onclick = async () => { const before = S.plots.map((p, i) => (p.crop && F.ripe(S, p, Date.now()) ? i : -1)).filter(i => i >= 0); const r = await act({ act: 'harvest-all' }); if (r.coins) for (const i of before) floats.push({ n: F.price(S, S.plots[i] && S.plots[i].crop || 'carrot'), x: X0 + i * (PW + GAP) + 2, t: Date.now() }); };
  $('pinBtn').onclick = async () => { const on = $('pinBtn').getAttribute('aria-pressed') !== 'true'; $('pinBtn').setAttribute('aria-pressed', String(on)); await window.farm.win('pin', on); };
  $('minBtn').onclick = () => window.farm.win('min');
  $('closeBtn').onclick = () => window.farm.win('close');
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('shop').hidden) openShop(false); });

  window.farm.onUpdate(s => { S = s; renderUI(); });
  window.farm.state().then(async s => {
    S = s; $('pinBtn').setAttribute('aria-pressed', String(s.pinned !== false));
    await loadPacks([...new Set(['critters.js', 'builds.js', ...(s.packFiles || [])])]);
    addSkins(s); renderUI();
    setInterval(draw, RM.matches ? 1000 : ({ high: 50, balanced: 66, low: 100, saver: 200 }[new URLSearchParams(location.search).get('gfx')] || 66));   // graphics level from Bitty Hub
    draw();
  });
})();
