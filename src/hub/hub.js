// Bitty Hub: library, store, community and profile, plus a docked friends list with chat, "now playing", badges and pet invites.
(() => {
  const PX = window.BBPixel, $ = id => document.getElementById(id);
  const REG = {};
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  let S = null, view = 'library', appId = 'bitty', chatWith = null, editing = false, draft = null, toastT = 0, allAch = false;
  let narrow = window.innerWidth < 1150, dockOpen = !narrow;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (label, cls, fn) => { const b = el('button', cls || 'btn', label); b.type = 'button'; b.onclick = fn; return b; };
  const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
  const ICON = {
    x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', play: 'M7 4l13 8-13 8z',
    call: 'M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2z',
    paw: 'M8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 14a2 2 0 1 0 0-3M19 14a2 2 0 1 0 0-3M12 13c-3 0-5 3-5 5s2 2 5 2 5 0 5-2-2-5-5-5z'
  };
  const iconBtn = (label, d, fn, cls) => { const b = btn('', cls || 'btn icon', fn); b.append(svg(d)); b.setAttribute('aria-label', label); b.title = label; return b; };
  function toast(msg, bad) { const t = $('toast'); t.textContent = msg; t.style.borderLeftColor = bad ? 'var(--berry)' : ''; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 4200); }
  const result = r => { if (r && r.state) { S = r.state; render(); } if (r && (r.error || r.message)) toast(r.error || r.message, !!r.error); return r; };
  // friends:do answers with the Control Centre's state, so refresh the Hub's own state afterwards.
  const fr = async (what, value) => { const r = await window.hub.friends(what, value); if (r && (r.error || r.message)) toast(r.error || r.message, !!r.error); result(await window.hub.act('sync')); return r; };

  // ---------- sprites ----------
  function loadScript(src) { return new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = res; document.body.appendChild(s); }); }
  async function loadPacks(files) {
    for (const f of files) await loadScript('../packs/' + f);
    for (const pack of window.BBPacks || []) for (const [k, item] of Object.entries(pack.items)) REG[`${pack.id}/${k}`] = PX.withDefaults(item);
  }
  const GRID = new Map();
  function grid(id, pose = 'idle', frame = 0) {
    const key = `${id}|${pose}|${frame}`;
    if (GRID.has(key)) return GRID.get(key);
    const def = REG[id] || REG['critters/pup']; if (!def) return null;
    let g; try { g = PX.drawItem(def, { pose, frame, blink: false, power: 'on', net: true }); } catch { g = PX.drawItem(def, { pose: 'idle', frame: 0, blink: false, power: 'on', net: true }); }
    const cv = document.createElement('canvas'); cv.width = def.w; cv.height = def.h;
    const c = cv.getContext('2d');
    g.forEach((row, y) => row.forEach((col, x) => { if (col) { c.fillStyle = col; c.fillRect(x, y, 1, 1); } }));
    const out = { cv, def }; GRID.set(key, out); return out;
  }
  function draw(cv, id) {
    const g = grid(id); if (!g) return cv;
    cv.width = g.def.w; cv.height = g.def.h; const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); c.drawImage(g.cv, 0, 0);
    return cv;
  }
  const sprite = (id, size) => { const cv = el('canvas'); draw(cv, id); if (size) { cv.style.width = size + 'px'; cv.style.height = size + 'px'; } cv.setAttribute('aria-hidden', 'true'); return cv; };
  function avatar(look, size, pres) {
    const a = el('span', 'ava' + (pres ? '' : ' pix')); a.style.width = a.style.height = size + 'px';
    a.style.background = (look && look.bg) || '#A8DEF7';
    if (look && look.url) {
      const img = el('img'); img.alt = ''; img.src = look.url; img.referrerPolicy = 'no-referrer';
      img.onerror = () => { img.remove(); a.prepend(sprite((look && look.pet) || 'critters/pup', Math.round(size * 0.78))); };
      a.append(img);
    } else a.append(sprite((look && look.pet) || 'critters/pup', Math.round(size * 0.78)));
    if (pres) { a.style.overflow = 'visible'; a.append(el('span', 'pd ' + pres)); }
    return a;
  }
  const friendLook = f => {
    const p = f.profile || {};
    return { url: p.avatar || null, pet: p.pet && REG[p.pet] ? p.pet : f.buddy && REG[f.buddy.id] ? f.buddy.id : 'critters/pup', bg: p.bg || '#3A4566' };
  };
  // Your own picture: an uploaded or Discord picture when you've picked one, else your buddy.
  const myLook = () => ({ ...(S.me.look || {}), url: S.me.pics && S.me.pics.avatar || null });
  const myName = () => S.me.display || S.me.name;

  // ---------- hover cards (like Steam's mini profile) ----------
  let hcard = null, hT = 0;
  function cardBg(p) {
    const B = window.BBBanners || {};
    if (p.hover) return `url("${p.hover}")`;
    if (p.banner) return `url("${p.banner}")`;
    return (B[p.bannerId] || B.meadow || {}).css || '#2E345C';
  }
  function showCard(anchor, data) {
    clearTimeout(hT); if (hcard) hcard.remove();
    const c = el('div', 'hcard pix'); c.setAttribute('role', 'tooltip');
    const bg = el('div', 'bg'); const css = cardBg(data.profile || {});
    if (css.startsWith('url(')) bg.style.backgroundImage = css; else bg.style.background = css;
    const inn = el('div', 'in'); const row = el('div', 'row');
    const t = el('div'); t.append(el('b', null, data.name));
    if (data.pres) t.append(el('span', 'pres ' + data.pres.cls, data.pres.text));
    row.append(avatar(data.look, 72), t); inn.append(row);
    const rs = roleStrip(data.roles, true); if (rs) inn.append(rs);
    const meta = el('div', 'meta');
    if (data.badges && data.badges.n) meta.append(el('span', null, `🏆 ${data.badges.n} achievements`));
    if (data.steam) meta.append(el('span', null, '🎮 On Steam'));
    if (data.code) meta.append(el('span', null, `Code ${data.code}`));
    if (meta.children.length) inn.append(meta);
    c.append(bg, inn); document.body.append(c); hcard = c;
    const r = anchor.getBoundingClientRect(), w = c.offsetWidth, h = c.offsetHeight;
    let x = r.left - w - 10; if (x < 8) x = Math.min(window.innerWidth - w - 8, r.right + 10);
    let y = Math.min(r.top, window.innerHeight - h - 8); if (y < 8) y = 8;
    c.style.left = `${x}px`; c.style.top = `${y}px`;
    requestAnimationFrame(() => c.classList.add('on'));
  }
  function hideCard() { hT = setTimeout(() => { if (hcard) { hcard.remove(); hcard = null; } }, 60); }
  function withCard(anchor, data) {
    anchor.addEventListener('mouseenter', () => showCard(anchor, data())); anchor.addEventListener('mouseleave', hideCard);
    anchor.addEventListener('focus', () => showCard(anchor, data())); anchor.addEventListener('blur', hideCard);
  }
  const friendCard = f => () => ({ name: (f.profile && f.profile.name) || f.name, look: friendLook(f), pres: presence(f), roles: f.roles, badges: f.badges, steam: !!(f.profile && f.profile.steam), profile: f.profile || {} });
  const meCard = () => ({ name: myName(), look: myLook(), pres: { text: 'Online', cls: 'on' }, roles: S.me.roles, badges: myBadges(), steam: !!S.me.steam, code: S.me.code,
    profile: { hover: S.me.pics && S.me.pics.hover, banner: S.me.pics && S.me.pics.banner, bannerId: (S.me.look || {}).banner } });

  // A small strip of achievement badges: up to 3 icons plus the total.
  function badgeStrip(b, big) {
    const s = el('span', 'bstrip' + (big ? ' big' : ''));
    if (!b || !b.n) return null;
    for (const a of b.show || []) { const i = el('span', 'bi pix', a.icon); i.title = a.name; i.setAttribute('aria-hidden', 'true'); s.append(i); }
    const n = el('span', 'bn', `${b.n}`); n.title = `${b.n} achievements`; s.append(n);
    s.setAttribute('aria-label', `${b.n} achievements${(b.show || []).length ? `, showing ${b.show.map(a => a.name).join(', ')}` : ''}`);
    s.setAttribute('role', 'img');
    return s;
  }
  // Role badges from the account server (Founder, Admin, Dev, Mod, Supporter…). Small = icon squares; big = labelled pills.
  const inkFor = hex => { const n = parseInt(String(hex || '#3A4566').slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#14182A' : '#FFFFFF'; };
  function roleStrip(roles, big) {
    if (!roles || !roles.length) return null;
    const s = el('span', 'roles' + (big ? ' big' : ''));
    for (const r of roles) {
      const p = el('span', 'role pix', big ? `${r.emoji} ${r.label}` : r.emoji);
      p.style.background = r.color; p.style.color = inkFor(r.color); p.title = r.label;
      if (!big) p.setAttribute('aria-hidden', 'true');
      s.append(p);
    }
    if (!big) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', roles.map(r => r.label).join(', ')); }
    return s;
  }
  function myBadges() {
    const got = S.achievements.filter(a => !a.locked).sort((a, z) => (z.at || 0) - (a.at || 0));
    return { n: got.length, show: got.slice(0, 3) };
  }

  // ---------- presence ----------
  function presence(f) {
    if (!f.mutual) return { text: 'Waiting for them to add you back', cls: 'off' };
    if (!f.online) return { text: f.seen ? `Last online ${ago(f.seen)}` : 'Offline', cls: 'off' };
    const n = f.now;
    if (n && n.kind === 'game') return { text: `Playing ${n.title}${n.via ? ` (via ${n.via})` : ''}`, cls: 'game' };
    if (n && n.kind === 'music') return { text: `♫ ${n.song}${n.artist ? ` by ${n.artist}` : ''}${n.app ? ` on ${n.app}` : ''}`, cls: 'music' };
    if (n && n.kind === 'app') return { text: `In ${n.title}`, cls: 'on' };
    return { text: 'Online', cls: 'on' };
  }
  function ago(t) { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; }

  // ---------- live hero: your buddies wander across the banner ----------
  const hero = { cv: null, walkers: [], raf: 0, last: 0 };
  function setupHero(cv) {
    hero.cv = cv;
    const ids = (S.pets || []).map(p => p.id).filter(id => REG[id]);
    const pick = (ids.length ? ids : ['critters/pup']).slice(0, 6);
    const same = hero.walkers.length === pick.length && hero.walkers.every((w, i) => w.id === pick[i]);
    if (!same) hero.walkers = pick.map((id, i) => ({ id, x: 0.04 + i * 0.11 + Math.random() * 0.04, dir: Math.random() < 0.5 ? -1 : 1, speed: 0.025 + Math.random() * 0.03, pose: 'walk', frame: 0, t: Math.random() * 2, ft: 0, depth: i % 3 }));
    cancelAnimationFrame(hero.raf); hero.last = 0;
    if (RM.matches) { for (const w of hero.walkers) w.pose = 'idle'; paintHero(); } else hero.raf = requestAnimationFrame(stepHero);
  }
  function stepHero(now) {
    if (!hero.cv || !hero.cv.isConnected) return;
    const dt = hero.last ? Math.min(0.1, (now - hero.last) / 1000) : 0; hero.last = now;
    for (const w of hero.walkers) {
      w.t -= dt; w.ft += dt;
      if (w.ft > 0.22) { w.ft = 0; w.frame ^= 1; }
      if (w.t <= 0) { const r = Math.random(); w.pose = r < 0.62 ? 'walk' : r < 0.85 ? 'idle' : 'sit'; w.t = 1.5 + Math.random() * 3.5; if (Math.random() < 0.3) w.dir *= -1; }
      if (w.pose === 'walk') { w.x += w.dir * w.speed * dt; if (w.x < 0.02) { w.x = 0.02; w.dir = 1; } if (w.x > 0.7) { w.x = 0.7; w.dir = -1; } }
    }
    paintHero();
    hero.raf = requestAnimationFrame(stepHero);
  }
  function paintHero() {
    const cv = hero.cv; if (!cv) return;
    const W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, W, H);
    const horizon = Math.round(H * 0.5), scale = 4;
    c.fillStyle = 'rgba(255,255,255,.85)';
    for (const [cx, cy, cw] of [[0.12, 0.14, 18], [0.46, 0.08, 26], [0.74, 0.18, 14]]) { const x = Math.round(cx * W), y = Math.round(cy * H); c.fillRect(x, y, cw * scale, 4 * scale); c.fillRect(x + 4 * scale, y - 3 * scale, (cw - 8) * scale, 3 * scale); }
    const b = REG['builds/windmill'] ? grid('builds/windmill') : null;
    if (b) { const s = 6; c.drawImage(b.cv, Math.round(W * 0.86 - b.def.w * s / 2), horizon + 10 - b.def.h * s + 2 * s, b.def.w * s, b.def.h * s); }
    c.fillStyle = '#4E9A33';
    for (let x = 6; x < W; x += 38) c.fillRect(x, horizon + 6 + ((x * 7) % 18), 8, 4);
    for (const w of [...hero.walkers].sort((a, z) => a.depth - z.depth)) {
      const g = grid(w.id, w.pose, w.frame); if (!g) continue;
      const s = scale + (w.depth === 2 ? 1 : 0), dw = g.def.w * s, dh = g.def.h * s;
      const x = Math.round(w.x * W), feet = horizon + 16 + w.depth * 10, y = feet - (g.def.feet + 1) * s;
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x + s * 2, feet - s, dw - s * 4, s * 2);
      c.save(); if (w.dir < 0) { c.translate(x + dw, y); c.scale(-1, 1); c.drawImage(g.cv, 0, 0, dw, dh); } else c.drawImage(g.cv, x, y, dw, dh); c.restore();
    }
  }
  if (RM.addEventListener) RM.addEventListener('change', () => { if (hero.cv) setupHero(hero.cv); });
  window.addEventListener('resize', () => {
    const n = window.innerWidth < 1150;
    if (n !== narrow) { narrow = n; dockOpen = !n; if (S) renderDock(); }
    layoutDock(); if (RM.matches) paintHero();
  });

  // ---------- library ----------
  // ---------- the new apps (Farm, Focus, Stream) ----------
  const APPS = {
    farm: { name: 'Bitty Farm', tag: 'Grow crops above your taskbar. Hire your buddies as farmhands and they pick for you, even while the app is closed.', bg: 'linear-gradient(180deg,#7CC8F2 0%,#CDEFFB 55%,#6CBE4E 55%,#4E9A33 100%)', art: ['builds/windmill', 'critters/pup', 'critters/kit'],
      packs: 'Farm packs are coming: seasonal crops, barns, animals and decorations.', play: 'Open the farm' },
    focus: { name: 'Bitty Focus', tag: 'A cosy focus timer with tasks, habits and a notepad. Everything you get done grows your own grove: a farm, a village, animals and outfits for your buddies. Full screen and 13 languages.', bg: 'linear-gradient(180deg,#2B2F57,#3B3F7A)', art: ['critters/owl', 'critters/pup'],
      packs: 'Focus packs are coming: cosy desks, themes and relaxing sounds.', play: 'Open Bitty Focus' },
    stream: { name: 'Bitty Stream', tag: 'Buddies on your Twitch stream. Chatters type !join to walk on screen as a buddy, and subs, raids and bits get alerts.', bg: 'linear-gradient(120deg,#3A2470,#6441A5)', art: ['critters/fox', 'critters/frog', 'critters/duck'],
      packs: 'Stream packs are coming: more avatars for your chat and new alert styles.', play: 'Set up the overlay' }
  };
  const has = id => !!(S.apps && S.apps[id] && S.apps[id].installed);
  const kb = n => n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  function cartLines() {
    const A = S.apps; if (!A) return;
    // Only the apps you've downloaded are on your shelf.
    for (const id of Object.keys(APPS)) { const b = document.querySelector(`.cart[data-app="${id}"]`); if (b) b.hidden = !has(id); }
    if (APPS[appId] && !has(appId)) appId = 'bitty';
    for (const id of Object.keys(APPS)) if (has(id) && !A[id].loaded) { const e = $('cart-' + id); if (e) e.textContent = A[id].downloading != null ? `Updating… ${A[id].downloading}%` : 'Starting…'; }
    
    const set = (id, t) => { const e = $(id); if (e) e.textContent = t; };
    if (A.farm.loaded) set('cart-farm', A.farm.ready ? `${A.farm.ready} ready to pick` : A.farm.used ? `${A.farm.coins.toLocaleString('en-GB')} coins` : 'New · idle farm game');
    if (A.focus.loaded) set('cart-focus', A.focus.running === 'focus' ? 'Focusing now' : A.focus.running ? 'On a break' : A.focus.used ? `${A.focus.today} min today` : 'New · focus timer');
    if (A.stream.loaded) set('cart-stream', A.stream.twitch === 'connected' ? `Live in ${A.stream.channel}` : A.stream.used ? 'Not connected' : 'New · stream overlay');
  }
  function renderApp(page) {
    const meta = APPS[appId], A = (S.apps || {})[appId] || {};
    cancelAnimationFrame(hero.raf); hero.cv = null;
    const h = el('div', 'hero pix'); h.style.background = meta.bg;
    const art = el('div'); art.style.cssText = 'position:absolute;right:6%;bottom:96px;display:flex;align-items:flex-end;gap:14px'; art.setAttribute('aria-hidden', 'true');
    meta.art.forEach((id, i) => art.append(sprite(id, i === 0 && appId === 'farm' ? 140 : 72)));
    const over = el('div', 'over'); const t = el('div'); t.style.maxWidth = '560px'; t.append(el('h2', null, meta.name), el('div', 'tag', meta.tag));
    const act = el('div', 'act'); const pb = btn('', 'play pix', () => window.hub.act('app', appId)); pb.append(svg(ICON.play), document.createTextNode(A.open ? 'Show' : meta.play));
    pb.disabled = !A.loaded; pb.title = 'Opens on its own and closes Bitty Hub';
    const id0 = appId; act.append(btn('Remove', 'btn pix', async () => { const r = await window.hub.act('app-remove', id0); result(r); }), pb);
    over.append(t, act); h.append(art, over);
    const chips = el('div', 'chips');
    const stats = appId === 'farm' ? [['Coins', (A.coins || 0).toLocaleString('en-GB')], ['Plots', `${A.plots || 4} of 12`], ['Ready to pick', String(A.ready || 0)], ['Crops picked', (A.harvests || 0).toLocaleString('en-GB')], ['Farmhands', String(A.hands || 0)]]
      : appId === 'focus' ? [['Grove level', String(A.grove || 1)], ['Today', `${A.today || 0} min`], ['Streak', `${A.streak || 0} days`], ['Total', `${A.hours || 0} hours`], ['Sessions', String(A.sessions || 0)], ['Buddy level', String(A.level || 1)]]
      : [['Chat', A.twitch === 'connected' ? `Connected to ${A.channel}` : 'Not connected'], ['Overlay', A.overlays ? 'Open in OBS' : 'Not open yet'], ['On stream now', String(A.live || 0)], ['Chatters joined', String(A.joined || 0)]];
    for (const [k, v] of stats) { const c = el('span', 'chip pix', k); c.prepend(el('b', null, v)); chips.append(c); }
    const cols = el('div', 'cols'), main = el('div'), side = el('div');
    const list = A.ach || [], got = list.filter(a => !a.locked);
    const ach = el('div', 'card pix'); const ah = el('h3', null, 'Achievements'); ah.append(el('small', null, `${got.length} of ${list.length} unlocked`)); ach.append(ah);
    const m = el('div', 'meter'); const f = el('span'); f.style.width = `${Math.round(got.length / Math.max(1, list.length) * 100)}%`; m.append(f); ach.append(m);
    const g = el('div', 'badges');
    for (const a of [...got, ...list.filter(x => x.locked)]) { const d = el('div', 'badge pix' + (a.locked ? ' locked' : '')); const tt = el('div'); tt.append(el('b', null, a.name), el('span', null, a.desc)); d.append(el('span', 'ic pix', a.icon), tt); g.append(d); }
    ach.append(g); main.append(ach);
    const how = el('div', 'card pix'); how.append(el('h3', null, 'How it works'));
    const steps = appId === 'farm' ? ['Pick a seed at the bottom of the farm and click an empty plot to plant it.', 'Click ripe crops (they sparkle) or press Pick all to sell them for coins.', 'Spend coins in the Shop on more plots, faster crops and better prices.', 'Hire a buddy as a farmhand: each one looks after 4 plots, even while you’re away.', 'Every 50 coins you earn is a Buddy Buck too.', 'Press Grove to see the grove you grow by focusing in Bitty Focus.']
      : appId === 'focus' ? ['Add what you’re working on, then press Start focus. Pick a layout (Focus, Study, Planning…) or make your own.', 'Focusing, finishing tasks and ticking habits grow your grove in Bitty Farm: animals, a village, treehouse looks and outfits for your buddies.', 'On breaks, go fishing with the bait you earned and fill your fish album.', 'Wander off to YouTube or a game? Your buddy notices and nudges you back.', 'Turn on rain, birds or a campfire, and set a daily goal and gentle reminders.']
      : ['Type your Twitch channel and press Connect. You don’t need to sign in.', 'Copy the overlay address into an OBS Browser source (1920 × 1080).', 'Chatters type !join to get a buddy with their name above it.', 'Their chat messages pop up as speech bubbles, and !jump, !dance and !wave work too.', 'Subs, gift subs, raids and bits get their own alerts.'];
    const ol = el('ol'); ol.style.cssText = 'margin:0;padding-left:20px;display:grid;gap:6px'; for (const x of steps) ol.append(el('li', null, x)); how.append(ol);
    side.append(how);
    const pk = el('div', 'card pix'); pk.append(el('h3', null, 'Packs'), el('p', 'muted', meta.packs)); side.append(pk);
    cols.append(main, side);
    page.append(h, chips, cols);
  }
  function renderLibrary() {
    for (const b of document.querySelectorAll('.cart')) b.setAttribute('aria-current', String(b.dataset.app === appId));
    cartLines();
    const page = $('appPage'); page.textContent = '';
    if (APPS[appId]) return renderApp(page);
    if (appId !== 'bitty') appId = 'bitty';
    const got = S.achievements.filter(a => !a.locked);
    const h = el('div', 'hero pix');
    const live = el('canvas', 'live'); live.setAttribute('aria-hidden', 'true');
    const over = el('div', 'over');
    const title = el('div', 'title'); const ic = avatar({ pet: 'critters/pup', bg: '#A8DEF7' }, 64);
    const tt = el('div'); tt.append(el('h2', null, 'Bitty Buddies'), el('div', 'tag', `${S.bitty.live} out on your desktop right now`));
    title.append(ic, tt);
    const act = el('div', 'act');
    const play = btn('', 'play pix', async () => result(await window.hub.act('show'))); play.append(svg(ICON.play), document.createTextNode('Play'));
    act.append(S.ready ? btn(`Restart to update to ${S.ready}`, 'btn go pix', () => window.hub.act('restart')) : btn('Check for updates', 'btn pix', () => { window.hub.act('update'); toast('Checking for updates…'); }), play);
    over.append(title, act); h.append(live, over);
    const chips = el('div', 'chips');
    for (const [k, v] of [['Play time', `${S.bitty.hours} hours`], ['Days used', String(S.bitty.days)], ['Achievements', `${got.length} of ${S.achievements.length}`], ['Buddy Bucks', S.bitty.balance.toLocaleString('en-GB')], ['Version', S.version]]) { const c = el('span', 'chip pix', k); c.prepend(el('b', null, v)); chips.append(c); }
    const cols = el('div', 'cols'), main = el('div'), side = el('div');
    const ach = el('div', 'card pix'); const ah = el('h3', null, 'Achievements'); ah.append(el('small', null, `${got.length} of ${S.achievements.length} unlocked`)); ach.append(ah);
    const m = el('div', 'meter'); const f = el('span'); f.style.width = `${Math.round(got.length / Math.max(1, S.achievements.length) * 100)}%`; m.append(f); ach.append(m);
    const list = [...got, ...S.achievements.filter(a => a.locked)], shown = allAch ? list : list.slice(0, 8);
    const g = el('div', 'badges');
    for (const a of shown) { const d = el('div', 'badge pix' + (a.locked ? ' locked' : '')); const t = el('div'); t.append(el('b', null, a.name), el('span', null, a.desc)); d.append(el('span', 'ic pix', a.icon), t); g.append(d); }
    ach.append(g);
    if (list.length > 8) ach.append(btn(allAch ? 'Show fewer' : `Show all ${list.length}`, 'btn more pix', () => { allAch = !allAch; renderLibrary(); }));
    const fa = el('div', 'card pix'); fa.append(el('h3', null, 'Activity'));
    const ul = el('ul', 'feed'); for (const a of (S.activity || []).slice(0, 8)) { const li = el('li'); li.append(el('span', 'dot'), el('span', null, a.text)); ul.append(li); }
    if (!(S.activity || []).length) ul.append(el('li', 'muted', 'Things you and your friends do show here.'));
    fa.append(ul);
    main.append(ach, fa);
    // What's on: the advent calendar or this month's event.
    if (S.event) {
      const ev = el('div', 'card pix event'), days = Math.max(0, Math.ceil((S.event.until - Date.now()) / 86400000));
      const eh = el('h3', null, S.event.kind === 'advent' ? '🎄 ' + S.event.title : '🎉 ' + S.event.title); eh.append(el('small', null, days > 1 ? `${days} days left` : 'Last day!'));
      ev.append(eh, el('p', 'muted', S.event.text), btn(S.event.kind === 'advent' ? 'Open the advent calendar' : 'See the event', 'btn go pix', () => window.hub.act('centre', S.event.open)));
      main.prepend(ev);
    }
    // The daily gift: a 7-day streak. Come back tomorrow for more.
    if (S.gift) {
      const gc = el('div', 'card pix gift'), G = S.gift, gh = el('h3', null, '🎁 Daily gift');
      gh.append(el('small', null, G.n ? `${G.n}-day streak${G.best > G.n ? ` · best ${G.best}` : ''}` : 'Start a streak today'));
      const row = el('div', 'gdays'), cur = G.today ? ((G.n - 1) % 7) + 1 : G.day;
      G.amounts.forEach((amt, i) => {
        const d = i + 1, got = G.today ? d <= cur : d < cur, now = d === cur;
        const c = el('div', 'gday pix' + (got ? ' got' : '') + (now ? ' now' : '')); c.append(el('span', null, `Day ${d}`), el('b', null, String(amt)));
        c.setAttribute('aria-label', `Day ${d}: ${amt} Buddy Bucks${got ? ', collected' : ''}`); row.append(c);
      });
      const tomorrow = G.amounts[(G.today ? cur : cur - 1) % 7];
      gc.append(gh, row, el('p', 'muted', G.today ? `Collected today. Come back tomorrow for ${tomorrow} Buddy Bucks.` : 'Your gift arrives when your buddies come out today.'));
      gc.lastChild.style.cssText = 'margin:8px 0 0;font-size:13px';
      main.prepend(gc);
    }
    const inv = el('div', 'card pix'); inv.append(el('h3', null, 'Invite a pet over'));
    const vis = el('div', 'visit'); const vAva = avatar({ pet: S.visitor, bg: '#A8DEF7' }, 64);
    const sel = el('select'); sel.id = 'visitorPick'; sel.setAttribute('aria-label', 'Who goes visiting');
    for (const p of S.pets) sel.append(new Option(p.name, p.id));
    sel.value = S.visitor; sel.onchange = () => fr('visitor', sel.value);
    const vt = el('div'); vt.style.cssText = 'flex:1;min-width:0'; const lab = el('div', 'muted', 'Who goes visiting'); lab.style.cssText = 'font-size:12px;margin-bottom:4px'; vt.append(lab, sel);
    vis.append(vAva, vt);
    const blurb = el('p', 'muted', 'They wave, leave a gift and walk home.'); blurb.style.cssText = 'margin:0 0 6px;font-size:13px';
    inv.append(vis, blurb);
    const on = S.friends.filter(x => x.mutual && x.online);
    for (const f2 of on) { const pr = presence(f2), r = el('div', 'who'); r.append(avatar(friendLook(f2), 32, pr.cls)); const t = el('div', 'grow'); t.append(el('b', null, f2.name), el('span', 'pres ' + pr.cls, pr.text)); r.append(t, btn('Send', 'btn go pix', async () => result(await window.hub.act('invite', '', f2.code)))); inv.append(r); }
    if (!on.length) inv.append(el('p', 'muted', 'None of your friends are online right now.'));
    const fu = el('div', 'card pix'); fu.append(el('h3', null, 'Friends who use this'));
    for (const f2 of S.friends) fu.append(friendRow(f2));
    if (!S.friends.length) fu.append(el('p', 'muted', 'Add friends with their friend code in the Friends panel.'));
    side.append(inv, fu);
    cols.append(main, side);
    page.append(h, chips, cols);
    requestAnimationFrame(() => setupHero(live));
  }

  // ---------- store ----------
  const PACK_ART = { builds: ['builds/windmill', '#A8DEF7'], fantasy: ['fantasy/wizard', '#3B2F6B'], serverroom: ['serverroom/sysadmin', '#1F2B3A'], outbreak: ['outbreak/shambler', '#3A1F1F'], bundle: ['critters/kit', '#F2C14E'], nightshift: ['nightshift/torch', '#10131F'] };
  function renderStore() {
    const p = $('storePage'); p.textContent = '';
    if (S.sale) {   // set in the Admin Tool
      const sb = el('div', 'salebar pix'), left = Math.max(0, Date.parse(S.sale.until) - Date.now()), d = Math.floor(left / 86400000);
      sb.append(el('b', null, `🏷️ ${S.sale.text}`), el('span', null, d ? `Ends in ${d} day${d === 1 ? '' : 's'}` : `Ends in ${Math.max(1, Math.floor(left / 3600000))} hours`));
      p.append(sb);
    }
    const ft = el('div', 'feature pix'); const pic = el('div', 'pic'); pic.append(sprite('builds/windmill', 200));
    const t = el('div', 'txt'); t.append(el('div', 'muted', 'Featured'), el('h2', null, 'Bitty Buddies'), el('p', 'muted', 'Tiny pixel pets that live on your desktop. Skin buddies, friend visits, streamer mode, monthly events and 32 achievements. Add Bitty Farm, Bitty Focus and Bitty Stream from Apps below, all free.'));
    const foot = el('div', 'foot'); foot.append(el('span', 'price pix', 'Free'), el('span', 'owned', 'In your library'), btn('Open', 'btn pix', () => { appId = 'bitty'; go('library'); }));
    t.append(foot); ft.append(pic, t); p.append(ft);
    // Apps: free downloads. They aren't built in, so you only get the ones you want.
    p.append(el('h2', 'sect', 'Apps'));
    const ag = el('div', 'packs');
    for (const [id, a] of Object.entries(APPS)) {
      const A = (S.apps || {})[id] || {};
      const c = el('div', 'pack pix'); const art = el('div', 'art'); art.style.background = a.bg;
      a.art.slice(0, 2).forEach(x => art.append(sprite(x, 64)));
      const body = el('div', 'body'); body.append(el('b', null, a.name), el('p', null, a.tag));
      const buy = el('div', 'buy');
      if (A.downloading != null) { buy.append(el('span', 'price pix', `Downloading… ${A.downloading}%`)); }
      else if (A.installed) buy.append(el('span', 'owned', 'In your library'), btn('Open', 'btn pix', () => { appId = id; go('library'); }));
      else if (!A.available) buy.append(el('span', 'price pix', 'Coming soon'));
      else {
        buy.append(el('span', 'price pix', `Free · ${kb(A.size || 0)}`), btn('Download', 'btn go pix', async e => {
          e.currentTarget.disabled = true; toast(`Downloading ${a.name}…`);
          const r = await window.hub.act('app-get', id); result(r);
        }));
      }
      body.append(buy);
      if (A.error) { const er = el('p', 'muted', A.error); er.style.color = 'var(--red, #ff7a7a)'; body.append(er); }
      c.append(art, body); ag.append(c);
    }
    p.append(ag);
    p.append(el('h2', 'sect', 'Packs for Bitty Buddies'));
    const g = el('div', 'packs');
    for (const k of S.packs) {
      const [spr, bg] = PACK_ART[k.id] || ['critters/pup', '#3A4566'];
      const c = el('div', 'pack pix'); const art = el('div', 'art'); art.style.background = bg; art.append(sprite(spr, 80));
      const body = el('div', 'body'); body.append(el('b', null, k.name), el('p', null, k.blurb));
      const buy = el('div', 'buy');
      if (k.owned) buy.append(el('span', 'owned', 'Owned'), btn('Spawn', 'btn pix', () => window.hub.act('centre', 'spawn')));
      else {
        const off = S.sale && S.sale.packs && S.sale.packs[k.id];
        if (off) buy.append(el('span', 'saletag pix', `${off}% off`));
        buy.append(el('span', 'price pix', k.price), btn('Buy', 'btn go pix', () => { window.hub.act('pack', k.id); toast('Opening the shop in your browser…'); }));
      }
      body.append(buy); c.append(art, body); g.append(c);
    }
    p.append(g);
    for (const [id, a] of Object.entries(APPS).filter(([x]) => has(x))) {
      const c = el('div', 'card pix'); c.style.marginBottom = '14px';
      const h3 = el('h3', null, `Packs for ${a.name}`); h3.append(el('small', null, 'Coming soon')); c.append(h3, el('p', 'muted', a.packs));
      c.append(btn(`Open ${a.name}`, 'btn pix', () => { appId = id; go('library'); }));
      p.append(c);
    }
    const help = el('div', 'card pix'); help.append(el('h3', null, 'Already bought a pack?'), el('p', 'muted', 'Redeem your purchase code in the Control Centre under Account and updates. You don’t need an account.'));
    const row = el('div'); row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap';
    row.append(btn('Redeem a purchase code', 'btn pix', () => window.hub.act('centre', 'redeem')), btn('Spend Buddy Bucks in the Bitty Shop', 'btn pix', () => window.hub.act('centre', 'shop')));
    help.append(row); p.append(help);
  }

  // ---------- community ----------
  function renderCommunity() {
    const p = $('commPage'); p.textContent = '';
    const on = S.friends.filter(f => f.mutual && f.online), rest = S.friends.filter(f => !(f.mutual && f.online));
    p.append(el('h2', 'sect', on.length ? `Online now (${on.length})` : 'Online now'));
    const grid = el('div', 'online');
    for (const f of on) {
      const pr = presence(f), c = el('div', 'pal pix');
      const row = el('div', 'row'); const t = el('div'); t.style.cssText = 'flex:1;min-width:0';
      t.append(el('b', null, f.name), el('span', 'pres ' + pr.cls, pr.cls === 'game' ? 'In a game' : pr.cls === 'music' ? 'Listening' : 'Online'));
      row.append(avatar(friendLook(f), 44, pr.cls), t); c.append(row);
      const rs = roleStrip(f.roles, true); if (rs) c.append(rs);
      if (f.now) c.append(el('div', 'np pres ' + pr.cls, pr.text));
      const bs = badgeStrip(f.badges, true); if (bs) c.append(bs);
      const acts = el('div', 'acts'); acts.append(btn('Message', 'btn pix', () => openChat(f.code)), btn('Send a pet', 'btn go pix', async () => result(await window.hub.act('invite', '', f.code))));
      c.append(acts); grid.append(c);
    }
    if (!on.length) grid.append(el('p', 'muted', S.friends.length ? 'Nobody’s online right now.' : 'No friends yet. Open the Friends panel and add one with their friend code.'));
    p.append(grid);
    if (rest.length) { const c = el('div', 'card pix'); c.append(el('h3', null, 'Everyone else')); for (const f of rest) c.append(friendRow(f)); p.append(c); }
    const a = el('div', 'card pix'); a.style.marginTop = '18px'; a.append(el('h3', null, 'Recent activity'));
    const ul = el('ul', 'feed'); for (const x of (S.activity || []).slice(0, 12)) { const li = el('li'); li.append(el('span', 'dot'), el('span', null, x.text)); ul.append(li); }
    if (!(S.activity || []).length) ul.append(el('li', 'muted', 'Nothing yet.'));
    a.append(ul); p.append(a);
  }

  // ---------- profile ----------
  function renderProfile() {
    const p = $('profPage'); p.textContent = '';
    const look = (editing && draft) ? draft : (S.me.look || {});
    const B = window.BBBanners || {};
    const head = el('div', 'phead pix');
    if (look.banner === 'custom' && S.me.pics && S.me.pics.banner) head.style.background = `center / cover no-repeat url("${S.me.pics.banner}")`;
    else head.style.background = (B[look.banner] || B.meadow || {}).css || '#2E345C';
    const mode = look.avatar || (look.useDiscord === false ? 'pet' : 'discord');
    const shownLook = { ...look, url: mode === 'upload' || mode === 'discord' ? (editing ? draftUrl(mode) : S.me.pics && S.me.pics.avatar) : null };
    const got = S.achievements.filter(x => !x.locked);
    const info = el('div'); info.append(el('h1', null, myName()), el('div', 'sub', S.me.signedIn ? `Signed in as ${S.me.username}` : 'Not signed in'));
    const rs = roleStrip(S.me.roles, true); if (rs) info.append(rs);
    const bs = badgeStrip(myBadges(), true); if (bs) info.append(bs); else info.append(el('span', 'lvl pix', 'No achievements yet'));
    const big = avatar(shownLook, 148); big.tabIndex = 0; big.setAttribute('aria-label', 'Your hover card'); withCard(big, meCard);
    head.append(big, info);
    head.append(btn(editing ? 'Cancel' : 'Edit profile', 'btn eb pix', () => { editing = !editing; const l = S.me.look || {}; draft = { pet: l.pet || 'critters/pup', bg: l.bg || '#8FCBF0', banner: l.banner || 'meadow', avatar: l.avatar || (l.useDiscord === false ? 'pet' : S.me.discord ? 'discord' : 'pet') }; render(); }));
    p.append(head);
    if (editing) p.append(editor());
    const cols = el('div', 'cols'), w = el('div'), sd = el('div');
    const sc = el('div', 'card pix'); const sh = el('h3', null, 'Achievements'); sh.append(el('small', null, `${got.length} of ${S.achievements.length}`)); sc.append(sh);
    const g = el('div', 'badges'); for (const a of [...got].sort((a, z) => (z.at || 0) - (a.at || 0))) { const d = el('div', 'badge pix'); const t = el('div'); t.append(el('b', null, a.name), el('span', null, a.at ? `Unlocked ${new Date(a.at).toLocaleDateString('en-GB')}` : '')); d.append(el('span', 'ic pix', a.icon), t); g.append(d); }
    if (!got.length) g.append(el('p', 'muted', 'Your first achievements show here.'));
    sc.append(g);
    const st = el('div', 'card pix'); st.append(el('h3', null, 'Stats'));
    for (const [k, v] of [['Buddy Bucks earned', S.bitty.earned.toLocaleString('en-GB')], ['Hours with Bitty Buddies', String(S.bitty.hours)], ['Days used', String(S.bitty.days)], ['Friend code', S.me.code || '…'], ['Steam', S.me.steam ? `Linked${S.me.steam.name ? ` (${S.me.steam.name})` : ''}` : 'Not linked']]) { const r = el('div', 'stat'); r.append(el('span', 'muted', k), el('b', null, v)); st.append(r); }
    // Link Steam right here (it opens Steam's own sign-in page in your browser).
    const sr = el('div'); sr.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px';
    if (!S.me.signedIn) sr.append(el('span', 'muted', 'Sign in to link your Steam account.'), btn('Sign in', 'btn pix', () => window.hub.act('signin')));
    else if (S.me.steam) sr.append(btn('Unlink Steam', 'btn pix', async () => result(await window.hub.act('steam-unlink'))));
    else sr.append(btn('🎮 Link Steam', 'btn go pix', async () => { const r = await window.hub.act('steam-link'); result(r); }));
    st.append(sr);
    w.append(sc, st);
    const fc = el('div', 'card pix'); const fh = el('h3', null, 'Friends'); fh.append(el('small', null, String(S.friends.length))); fc.append(fh); for (const f of S.friends) fc.append(friendRow(f));
    if (!S.friends.length) fc.append(el('p', 'muted', 'No friends yet.'));
    // Invite a friend: you both get Buddy Bucks.
    const ic = el('div', 'card pix'); ic.append(el('h3', null, '💌 Invite a friend'));
    if (!S.me.signedIn) ic.append(el('p', 'muted', 'Sign in to get your invite code. When a friend joins with it and plays, you both get 100 Buddy Bucks.'), btn('Sign in', 'btn pix', () => window.hub.act('signin')));
    else if (!S.invite) ic.append(el('p', 'muted', 'Getting your invite code…'));
    else {
      const I = S.invite;
      ic.append(el('p', 'muted', `When a friend joins with your code and plays on their computer, you both get ${I.reward} Buddy Bucks.`));
      const code = el('div', 'invcode pix', I.code); code.setAttribute('aria-label', `Your invite code: ${I.code.split('').join(' ')}`);
      const r1 = el('div'); r1.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0';
      r1.append(code, btn('Copy invite', 'btn go pix', async () => result(await window.hub.act('invite-copy'))));
      ic.append(r1, el('p', 'muted', I.count ? `${I.count} friend${I.count === 1 ? '' : 's'} joined with your code.` : 'No one’s used your code yet.'));
      if (I.by) ic.append(el('p', 'muted', I.by.paid ? `You joined with ${I.by.username}’s invite. Thanks!` : `You used ${I.by.username}’s invite. Your Buddy Bucks arrive once you’ve played on your computer.`));
      if (I.canUse) {
        const r2 = el('div'); r2.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px';
        const inp = el('input'); inp.type = 'text'; inp.maxLength = 8; inp.placeholder = 'Friend’s code'; inp.setAttribute('aria-label', 'A friend’s invite code'); inp.style.cssText = 'flex:1;min-width:120px;text-transform:uppercase';
        r2.append(inp, btn('Use code', 'btn pix', async () => { const v = inp.value.trim(); if (!v) return; result(await window.hub.act('invite-use', v)); }));
        ic.append(el('p', 'muted', 'New here? Got a code from a friend?'), r2);
      }
    }
    // Language for the whole of Bitty Hub: every window, app and pop-up.
    const lc = el('div', 'card pix'); lc.append(el('h3', null, '🌐 Language'));
    const ls = el('select'); ls.setAttribute('aria-label', 'Language'); ls.setAttribute('data-no-translate', ''); ls.style.cssText = 'width:100%';
    const auto = new Option('Same as Windows', 'auto'); auto.textContent = window.BBI18N ? window.BBI18N.t('Same as Windows') : 'Same as Windows'; ls.append(auto);
    for (const [code, name] of Object.entries(S.langs || {})) ls.append(new Option(name, code));
    ls.value = S.lang || 'auto';
    ls.onchange = () => window.hub.act('lang', ls.value);
    lc.append(ls, el('p', 'muted', 'Changes every window, app and pop-up.'));
    sd.append(fc, ic, lc);
    cols.append(w, sd); p.append(cols);
  }
  function draftUrl(mode) {
    const L = S.me.look || {};
    if (mode === 'upload') return L.avatarImg && S.me.imgBase ? `${S.me.imgBase}/img/${L.avatarImg}` : null;
    if (mode === 'discord') return S.me.discordAvatar || null;
    return null;
  }
  function editor() {
    const e = el('div', 'editor pix');
    const radio = (b, on, label) => { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-label', label); return b; };
    e.append(el('b', null, 'Profile picture'));
    const L = S.me.look || {};
    const modes = el('div', 'modes'); modes.setAttribute('role', 'radiogroup'); modes.setAttribute('aria-label', 'Which picture shows');
    for (const [v, label, ok] of [['upload', 'My own picture', !!L.avatarImg], ['discord', 'My Discord picture', !!S.me.discord], ['pet', 'A buddy', true]]) {
      if (!ok) continue;
      const lab = el('label'); const r = el('input'); r.type = 'radio'; r.name = 'pmode'; r.checked = draft.avatar === v; r.onchange = () => { draft.avatar = v; render(); };
      lab.append(r, document.createTextNode(label)); modes.append(lab);
    }
    e.append(modes);
    const pets = el('div', 'opts'); pets.setAttribute('role', 'radiogroup'); pets.setAttribute('aria-label', 'Profile picture');
    for (const pt of S.pets.filter(x => /^(critters|winter|fantasy|serverroom|outbreak)\//.test(x.id)).slice(0, 30)) { const b = radio(btn('', 'pix', () => { draft.pet = pt.id; draft.avatar = 'pet'; render(); }), draft.pet === pt.id, pt.name); b.append(sprite(pt.id, 40)); pets.append(b); }
    e.append(pets, el('b', null, 'Background'));
    const sw = el('div', 'opts sw'); sw.setAttribute('role', 'radiogroup'); sw.setAttribute('aria-label', 'Background');
    for (const c of ['#8FCBF0', '#6CBE4E', '#F2A93B', '#E0518E', '#8E5BD8', '#2E345C', '#C8392F', '#EEF3F7', '#2FA58B', '#7C573A']) { const b = radio(btn('', 'pix', () => { draft.bg = c; render(); }), String(draft.bg).toUpperCase() === c, `Background ${c}`); b.style.background = c; sw.append(b); }
    const any = el('input'); any.type = 'color'; any.value = /^#[0-9a-f]{6}$/i.test(draft.bg) ? draft.bg.toLowerCase() : '#8fcbf0'; any.setAttribute('aria-label', 'Any background colour'); any.title = 'Any colour';
    any.onchange = () => { draft.bg = any.value.toUpperCase(); render(); };
    sw.append(any);
    e.append(sw, el('b', null, 'Banner'));
    const bn = el('div', 'opts bn'); bn.setAttribute('role', 'radiogroup'); bn.setAttribute('aria-label', 'Banner');
    if (L.bannerImg && S.me.pics && S.me.pics.banner) { const b = radio(btn('', 'pix', () => { draft.banner = 'custom'; render(); }), draft.banner === 'custom', 'My banner'); b.style.background = `center / cover no-repeat url("${S.me.pics.banner}")`; b.title = 'My banner'; bn.append(b); }
    for (const [id, b0] of Object.entries(window.BBBanners || {})) { const b = radio(btn('', 'pix', () => { draft.banner = id; render(); }), draft.banner === id, b0.name); b.style.background = b0.css; b.title = b0.name; bn.append(b); }
    e.append(bn);
    const up = el('div'); up.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:4px 0 8px';
    up.append(btn('Upload a picture, banner or hover picture…', 'btn pix', () => window.hub.act('centre', 'account-page')), el('span', 'muted', 'Opens your account page. GIFs work too.'));
    up.lastChild.style.fontSize = '13px';
    if (S.me.signedIn) e.append(up);
    const row = el('div'); row.style.cssText = 'display:flex;gap:12px;align-items:center;flex-wrap:wrap';
    const note = el('span', 'muted', S.me.signedIn ? 'Saves to your Bitty Buddies account, so your website profile matches.' : 'Sign in (Control Centre → Account) to show it on your website profile too.'); note.style.fontSize = '13px';
    row.append(btn('Save profile', 'btn go pix', async () => { const r = await window.hub.act('look', draft); if (!r.error) { editing = false; toast(S.me.signedIn ? 'Saved. Your website profile shows it too.' : 'Saved on this PC.'); } result(r); }), note);
    e.append(row);
    return e;
  }

  // ---------- friends dock ----------
  function friendRow(f) {
    const pr = presence(f);
    const r = btn('', 'fr' + (f.online && f.mutual ? '' : ' off'), () => openChat(f.code));
    r.setAttribute('aria-label', `Chat with ${f.name}${(f.roles || []).length ? ` (${f.roles.map(x => x.label).join(', ')})` : ''}: ${pr.text}${f.unread ? `, ${f.unread} new` : ''}`);
    r.append(avatar(friendLook(f), 36, f.mutual ? pr.cls : 'off'));
    const t = el('span', 'grow'); const top = el('span', 'frtop'); top.append(el('b', null, f.name));
    const rs = roleStrip(f.roles); if (rs) { rs.removeAttribute('role'); rs.removeAttribute('aria-label'); top.append(rs); }
    if (f.unread) top.append(el('span', 'unread', String(f.unread)));
    t.append(top, el('span', 'pres ' + pr.cls, pr.text)); r.append(t);
    withCard(r, friendCard(f));
    return r;
  }
  function layoutDock() {
    const d = $('dock');
    d.hidden = !dockOpen; d.classList.toggle('float', narrow);
    $('friendsBtn').setAttribute('aria-expanded', String(dockOpen));
  }
  function renderDock() {
    const d = $('dock');
    const on = S.friends.filter(f => f.online && f.mutual).length, unread = S.friends.reduce((a, f) => a + (f.unread || 0), 0);
    const cnt = $('onlineCount'); cnt.hidden = !(on || unread); cnt.textContent = unread ? String(unread) : String(on); cnt.classList.toggle('ok', !unread);
    $('friendsBtn').setAttribute('aria-label', `Friends: ${on} online${unread ? `, ${unread} new messages` : ''}`);
    layoutDock();
    if (!dockOpen) return;
    if (chatWith) return renderChat();
    const focusId = document.activeElement && document.activeElement.id;
    const keep = $('addCode') ? $('addCode').value : '';
    d.textContent = '';
    const head = el('div', 'dhead'); const myAva = avatar(myLook(), 42, 'on'); myAva.tabIndex = 0; myAva.setAttribute('aria-label', 'Your hover card'); withCard(myAva, meCard); head.append(myAva);
    const me = el('div', 'grow'); const top = el('span', 'frtop'); top.append(el('b', null, myName()));
    const mr = roleStrip(S.me.roles); if (mr) top.append(mr);
    me.append(top, el('span', 'pres', `Friend code ${S.me.code || '…'}`));
    head.append(me, iconBtn('Close friends', ICON.x, () => { dockOpen = false; render(); }, 'x'));
    const mine = el('div', 'mine');
    const np = el('div', 'np-me pix'); const eq = el('span', 'eq pix', S.me.now && S.me.now.kind === 'music' ? '♫' : S.me.now && S.me.now.kind === 'game' ? '🎮' : '•'); eq.setAttribute('aria-hidden', 'true');
    const npT = el('div'); const lab = el('div', 'muted', 'Friends see'); lab.style.fontSize = '11px'; npT.append(lab);
    const mp = S.me.share ? (S.me.now ? presence({ mutual: true, online: true, now: S.me.now }) : { text: 'Online', cls: 'on' }) : { text: 'Just “Online” (sharing is off)', cls: 'on' };
    npT.append(el('span', 'pres ' + mp.cls, mp.text)); np.append(eq, npT);
    const shr = el('div', 'shr'); shr.append(el('span', null, 'Show what I’m playing and listening to'));
    const sw = btn('', 'switch', async () => result(await window.hub.act('share', !S.me.share))); sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(S.me.share)); sw.setAttribute('aria-label', 'Show what I’m playing and listening to'); shr.append(sw);
    const add = el('div', 'addrow'); const inp = el('input'); inp.type = 'text'; inp.id = 'addCode'; inp.placeholder = 'Friend’s code'; inp.maxLength = 8; inp.value = keep; inp.setAttribute('aria-label', 'Add a friend by their code');
    const addB = btn('Add', 'btn go pix', async () => { const r = await fr('add', inp.value); if (r && !r.error && $('addCode')) $('addCode').value = ''; });
    inp.onkeydown = e => { if (e.key === 'Enter') addB.click(); };
    add.append(inp, addB, btn('Copy mine', 'btn pix', () => fr('copy')));
    mine.append(np, shr, add);
    const list = el('div', 'flist');
    const groups = [['Online', S.friends.filter(f => f.mutual && f.online)], ['Offline', S.friends.filter(f => f.mutual && !f.online)], ['Waiting to add you back', S.friends.filter(f => !f.mutual)]];
    for (const [name, fs] of groups) { if (!fs.length) continue; list.append(el('div', 'grp', `${name} (${fs.length})`)); for (const f of fs) list.append(friendRow(f)); }
    if (!S.friends.length) list.append(el('p', 'note', 'No friends yet. Swap friend codes with someone and add each other.'));
    if (!S.online) list.append(el('p', 'note', 'Can’t reach the friends server right now. Chat and presence come back when you’re online.'));
    d.append(head, mine, list);
    if (focusId === 'addCode') { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
  function openChat(code) {
    chatWith = code; dockOpen = true;
    window.hub.act('read', '', code).then(result);
    render();
    setTimeout(() => { const i = $('chatInput'); if (i && !i.disabled) i.focus(); }, 30);
  }
  function renderChat() {
    const d = $('dock');
    const f = S.friends.find(x => x.code === chatWith); if (!f) { chatWith = null; return renderDock(); }
    const old = $('chatInput'), draftText = old ? old.value : '', hadFocus = !!old && document.activeElement === old;
    const oldMsgs = d.querySelector('.msgs'), atBottom = !oldMsgs || oldMsgs.scrollTop + oldMsgs.clientHeight >= oldMsgs.scrollHeight - 8;
    d.textContent = '';
    const pr = presence(f);
    const head = el('div', 'dhead');
    head.append(iconBtn('Back to friends', ICON.back, () => { chatWith = null; render(); }, 'x'), avatar(friendLook(f), 42, f.mutual ? pr.cls : 'off'));
    const t = el('div', 'grow'); const top = el('span', 'frtop'); top.append(el('b', null, f.name)); const rs = roleStrip(f.roles); if (rs) top.append(rs);
    t.append(top, el('span', 'pres ' + pr.cls, pr.text)); head.append(t);
    head.append(iconBtn('Close friends', ICON.x, () => { chatWith = null; dockOpen = false; render(); }, 'x'));
    const tools = el('div', 'ctools');
    const call = btn('', 'btn pix', async () => result(await window.hub.act('call', '', f.code))); call.append(svg(ICON.call), document.createTextNode('Voice call')); call.title = 'Voice calls are coming in a later version';
    const pet = btn('', 'btn pix', async () => result(await window.hub.act('invite', '', f.code))); pet.append(svg(ICON.paw), document.createTextNode('Send a pet')); pet.disabled = !(f.mutual && f.online);
    if (pet.disabled) pet.title = `${f.name} needs to be online`;
    tools.append(call, pet);
    const msgs = el('div', 'msgs'); msgs.setAttribute('role', 'log'); msgs.setAttribute('aria-label', `Chat with ${f.name}`);
    for (const m of f.chat) { const b = el('div', 'msg pix' + (m.me ? ' me' : ''), m.text); b.append(el('small', null, `${m.me ? 'You' : f.name} · ${new Date(m.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`)); msgs.append(b); }
    if (!f.chat.length) msgs.append(el('p', 'note', f.mutual ? `Say hi to ${f.name}!` : `${f.name} needs to add your friend code (${S.me.code}) before you can chat.`));
    const comp = el('div', 'compose');
    const inp = el('input'); inp.type = 'text'; inp.id = 'chatInput'; inp.maxLength = 500; inp.placeholder = `Message ${f.name}`; inp.setAttribute('aria-label', `Message ${f.name}`); inp.value = draftText; inp.disabled = !f.mutual;
    const send = btn('Send', 'btn go pix', async () => { const v = inp.value.trim(); if (!v) return; inp.value = ''; const r = await window.hub.act('send', v, f.code); if (r.error) { if ($('chatInput')) $('chatInput').value = v; toast(r.error, true); } else result(r); });
    send.disabled = !f.mutual;
    inp.onkeydown = e => { if (e.key === 'Enter') send.click(); };
    comp.append(inp, send);
    const chat = el('div', 'chat'); chat.append(tools, msgs, comp);
    d.append(head, chat);
    if (atBottom) msgs.scrollTop = msgs.scrollHeight;
    if (hadFocus) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }

  // ---------- frame ----------
  const TITLES = { library: 'Library', store: 'Store', community: 'Community', profile: 'Profile' };
  function go(v) {
    view = v; if (v !== 'profile') editing = false;
    for (const b of document.querySelectorAll('.rail [data-view]')) b.setAttribute('aria-current', b.dataset.view === v ? 'page' : 'false');
    for (const s of document.querySelectorAll('.view')) s.classList.toggle('on', s.id === `v-${v}`);
    if (v !== 'library') { cancelAnimationFrame(hero.raf); hero.cv = null; }
    render(true);
  }
  function render(full) {
    if (!S) return;
    $('pageTitle').textContent = TITLES[view];
    $('meName').textContent = myName();
    $('meBucks').textContent = `${S.bitty.balance.toLocaleString('en-GB')} Buddy Bucks`;
    const ma = $('meAva'); ma.textContent = ''; ma.style.background = (S.me.look && S.me.look.bg) || '#A8DEF7';
    if (S.me.pics && S.me.pics.avatar) { const im = el('img'); im.alt = ''; im.src = S.me.pics.avatar; im.style.cssText = 'width:100%;height:100%;object-fit:cover'; ma.append(im); } else ma.append(sprite((S.me.look && S.me.look.pet) || 'critters/pup', 26));
    const dl = $('downloads'); dl.textContent = S.ready ? `Update ${S.ready} is ready. Restart to install.` : `Bitty Buddies ${S.version} is up to date`; dl.classList.toggle('ready', !!S.ready);
    // Don't rebuild the page under someone using a picker or typing on it.
    const busy = !full && document.activeElement && document.activeElement.closest && document.activeElement.closest('.scrollv') && /SELECT|INPUT/.test(document.activeElement.tagName);
    if (!busy) { if (view === 'library') renderLibrary(); else if (view === 'store') renderStore(); else if (view === 'community') renderCommunity(); else renderProfile(); }
    renderDock();
  }
  for (const b of document.querySelectorAll('.rail [data-view]')) b.onclick = () => go(b.dataset.view);
  for (const b of document.querySelectorAll('.cart')) b.onclick = () => { appId = b.dataset.app; allAch = false; go('library'); };
  $('meChip').onclick = () => go('profile');
  $('friendsBtn').onclick = () => { dockOpen = !dockOpen; if (!dockOpen) chatWith = null; render(); };
  $('openCentre').onclick = () => window.hub.act('centre', 'play');
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (chatWith) { chatWith = null; render(); } else if (narrow && dockOpen) { dockOpen = false; render(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(hero.raf); else if (hero.cv && !RM.matches) { hero.last = 0; hero.raf = requestAnimationFrame(stepHero); } });
  const addSkins = s => { for (const sk of s.skins || []) if (BBSkin.valid(sk.parts)) REG[`skins/${sk.id}`] = PX.withDefaults(BBSkin.makeItem(sk.name, sk.parts)); };
  window.hub.onUpdate(s => { S = s; addSkins(s); render(); });
  window.hub.onChat(c => openChat(c));

  window.hub.state().then(async s => {
    S = s;
    // The store shows each public pack's art, owned or not (owning still decides what you can spawn).
    await loadPacks([...new Set(['critters.js', 'builds.js', 'fantasy.js', 'serverroom.js', 'outbreak.js', ...(s.packFiles || [])])]);
    addSkins(s);
    draw($('logo'), 'critters/pup'); $('logo').style.cssText = 'width:32px;height:32px';
    for (const cv of document.querySelectorAll('canvas[data-sprite]')) draw(cv, cv.dataset.sprite);
    render(true);
    const c = new URLSearchParams(location.search).get('chat'); if (c) openChat(c);
    if (s.tour) setTimeout(tour, 600);
  });

  // ---------- welcome tour (the first time Bitty Hub opens) ----------
  function tour() {
    const STEPS = [
      { art: 'critters/pup', h: 'Welcome to Bitty Hub!', p: 'Your first buddies are already out on your taskbar. Click one to say hello, or pick it up and throw it.' },
      { art: 'builds/fountain', h: 'A gift every day', p: 'Your buddies earn Buddy Bucks while they’re out, and there’s a free gift every day. Come back 7 days in a row for 100.' },
      { art: 'critters/fox', h: 'Free apps, same buddies', p: 'Get Bitty Focus (a study timer that grows a grove), Bitty Farm and Bitty Stream free from the Store. Your buddies come with you.', go: 'store', label: 'Show me the Store' },
      { art: 'fantasy/bard', h: 'Bring your friends', p: 'Add friends to chat and send your buddies to visit. Sign in to get an invite code: when a friend joins with it, you both get 100 Buddy Bucks.', go: 'profile', label: 'Get my invite code' }
    ];
    let i = 0;
    const bg = el('div', 'tour'), box = el('div', 'tourbox pix'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'tour-h');
    bg.append(box); document.body.append(bg);
    const done = to => { bg.remove(); window.hub.act('tour-done'); if (to) go(to); };
    const show = () => {
      const st = STEPS[i]; box.textContent = '';
      const art = el('div', 'tourart'); art.append(sprite(st.art, 96));
      const h = el('h2', null, st.h); h.id = 'tour-h';
      const dots = el('div', 'tourdots'); STEPS.forEach((_, k) => { const d = el('i'); if (k === i) d.className = 'on'; dots.append(d); });
      const row = el('div', 'tourrow');
      row.append(btn('Skip', 'btn pix', () => done()));
      if (st.go) row.append(btn(st.label, 'btn pix', () => done(st.go)));
      row.append(btn(i === STEPS.length - 1 ? 'Let’s go!' : 'Next', 'btn go pix', () => { if (i === STEPS.length - 1) done(); else { i++; show(); } }));
      box.append(art, h, el('p', 'muted', st.p), dots, row);
      row.lastChild.focus();
    };
    bg.addEventListener('keydown', e => { if (e.key === 'Escape') done(); });
    show();
  }
})();
