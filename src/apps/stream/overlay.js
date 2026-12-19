// Bitty Stream overlay (an OBS browser source). Chatters type !join and walk on stream as a buddy, with a
// name tag in their chat colour and speech bubbles; subs, raids and bits get alerts. Everything comes from
// the Bitty Hub app on this PC over /events.
(() => {
  const PX = window.BBPixel, cv = document.getElementById('c'), c = cv.getContext('2d');
  const REG = {}, GRID = new Map();
  if (new URLSearchParams(location.search).has('preview')) document.body.classList.add('preview');
  let CFG = { size: 4, bubbles: true, maxBuddies: 30 }, W = 0, H = 0, pets = [];
  const buddies = new Map();        // user -> buddy
  const raiders = [];
  const fx = [];                    // confetti, treats, coins
  let banner = null, party = 0;

  function loadScript(src) { return new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = res; document.body.appendChild(s); }); }
  function grid(id, pose = 'idle', frame = 0) {
    const key = `${id}|${pose}|${frame}`;
    if (GRID.has(key)) return GRID.get(key);
    const def = REG[id] || REG['critters/pup']; if (!def) return null;
    let g; try { g = PX.drawItem(def, { pose, frame, blink: false, power: 'on', net: true }); } catch { g = PX.drawItem(def, { pose: 'idle', frame: 0, blink: false, power: 'on', net: true }); }
    const o = document.createElement('canvas'); o.width = def.w; o.height = def.h; const x = o.getContext('2d');
    g.forEach((row, y) => row.forEach((col, i) => { if (col) { x.fillStyle = col; x.fillRect(i, y, 1, 1); } }));
    const r = { cv: o, def }; GRID.set(key, r); return r;
  }
  function resize() { const d = window.devicePixelRatio || 1; W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); c.imageSmoothingEnabled = false; }
  addEventListener('resize', resize);

  const pick = want => {
    if (want) { const w = want.toLowerCase(); const hit = pets.find(p => p.name.toLowerCase() === w || p.id.split('/')[1] === w); if (hit) return hit.id; }
    return (pets[Math.floor(Math.random() * pets.length)] || { id: 'critters/pup' }).id;
  };
  function makeBuddy(o) { return { user: o.user, name: o.name, color: o.color || '#FFFFFF', pet: o.pet || pick(), x: Math.random() * (W - 80) + 20, dir: Math.random() < 0.5 ? -1 : 1, speed: 30 + Math.random() * 30, pose: 'walk', t: Math.random() * 3, frameT: 0, frame: 0, jump: 0, dance: 0, wave: 0, bubble: null }; }

  function handle(e) {
    if (e.type === 'config') { CFG = { ...CFG, ...e.config }; return; }
    if (e.type === 'join') {
      let b = buddies.get(e.user);
      if (!b) { if (buddies.size >= CFG.maxBuddies) { const oldest = [...buddies.values()].sort((a, z) => a.seen - z.seen)[0]; if (oldest) buddies.delete(oldest.user); } b = makeBuddy({ ...e, pet: pick(e.pet) }); buddies.set(e.user, b); b.jump = 0.5; }
      else if (e.pet) b.pet = pick(e.pet);
      b.seen = Date.now(); b.name = e.name; b.color = e.color || b.color; return;
    }
    if (e.type === 'leave') { buddies.delete(e.user); return; }
    if (e.type === 'clear') { buddies.clear(); return; }
    if (e.type === 'say') { const b = buddies.get(e.user); if (b) { b.seen = Date.now(); if (CFG.bubbles) b.bubble = { text: e.text.length > 60 ? e.text.slice(0, 59) + '…' : e.text, until: Date.now() + 6000 }; } return; }
    if (e.type === 'cmd') { const b = buddies.get(e.user); if (!b) return; b.seen = Date.now(); if (e.cmd === 'jump') b.jump = 0.6; if (e.cmd === 'dance') b.dance = Date.now() + 5000; if (e.cmd === 'wave') b.wave = Date.now() + 2500; return; }
    if (e.type === 'play') {
      if (e.play === 'party' || e.play === 'conga') party = Date.now() + 8000;
      if (e.play === 'treats') for (let i = 0; i < 14; i++) fx.push({ k: 'treat', x: 40 + Math.random() * (W - 80), y: -20 - Math.random() * 200, vy: 0 });
      if (e.play === 'wave') for (const b of buddies.values()) b.wave = Date.now() + 2500;
      if (e.play === 'ball') fx.push({ k: 'ball', x: 20, y: H * 0.5, vx: 380, vy: -200 });
      return;
    }
    if (e.type === 'alert') {
      const text = { sub: e.months > 1 ? `${e.name} resubscribed for ${e.months} months!` : `${e.name} just subscribed!`, gift: `${e.name} gifted ${e.amount} sub${e.amount === 1 ? '' : 's'}!`,
        raid: `Raid! ${e.name} is here with ${e.viewers} viewers!`, bits: `${e.name} cheered ${e.amount} bits!` }[e.kind] || e.text || '';
      const icon = { sub: '🎉', gift: '🎁', raid: '🚨', bits: '💎' }[e.kind] || '✨';
      banner = { text: `${icon} ${text}`, until: Date.now() + 7000, born: Date.now(), color: { sub: '#FF6B8B', gift: '#8E5BD8', raid: '#F2C14E', bits: '#66C2FF' }[e.kind] || '#6FCF4A' };
      party = Date.now() + 6000;
      for (let i = 0; i < 120; i++) fx.push({ k: e.kind === 'bits' ? 'coin' : 'confetti', x: Math.random() * W, y: -Math.random() * H * 0.6, vy: 60 + Math.random() * 120, vx: (Math.random() - 0.5) * 60, col: ['#FF6B8B', '#F2C14E', '#6FCF4A', '#66C2FF', '#FFFFFF'][i % 5], rot: Math.random() * 6 });
      if (e.kind === 'raid') for (let i = 0; i < Math.min(15, Math.max(3, Math.floor(e.viewers / 3))); i++) { const r = makeBuddy({ user: `raid${i}`, name: i === 0 ? e.name : '', color: '#F2C14E' }); r.x = -40 - i * 40; r.dir = 1; r.speed = 140; r.until = Date.now() + 25000; raiders.push(r); }
    }
  }

  function step(b, dt, now) {
    b.t -= dt; b.frameT += dt;
    const rate = b.speed > 100 ? 0.12 : 0.22;
    if (b.frameT > rate) { b.frameT = 0; b.frame ^= 1; }
    const dancing = now < party || now < b.dance;
    if (dancing) { b.pose = b.frame ? 'walk' : 'idle'; }
    else if (b.t <= 0) { const r = Math.random(); b.pose = r < 0.6 ? 'walk' : r < 0.85 ? 'idle' : 'sit'; b.t = 2 + Math.random() * 4; if (Math.random() < 0.3) b.dir *= -1; }
    if (!dancing && (b.pose === 'walk' || b.until)) { b.x += b.dir * b.speed * dt; if (!b.until) { if (b.x < 10) { b.x = 10; b.dir = 1; } if (b.x > W - 70) { b.x = W - 70; b.dir = -1; } } }
    // run to the nearest treat
    const treat = fx.find(f => f.k === 'treat' && f.landed && Math.abs(f.x - b.x) < 300);
    if (treat && !dancing) { b.pose = 'walk'; b.dir = Math.sign(treat.x - b.x) || 1; b.x += b.dir * 90 * dt; if (Math.abs(treat.x - b.x) < 12) { treat.gone = true; b.jump = 0.4; } }
    if (b.jump > 0) b.jump -= dt;
  }
  function drawBuddy(b, now) {
    const s = CFG.size, gr = grid(b.pet, b.pose === 'sit' ? 'sit' : b.pose === 'walk' ? 'walk' : 'idle', b.frame); if (!gr) return;
    const dw = gr.def.w * s, dh = gr.def.h * s, ground = H - 6;
    const hop = b.jump > 0 ? Math.sin((b.jump / 0.6) * Math.PI) * 40 : (now < party || now < b.dance) ? Math.abs(Math.sin(now / 150 + b.x)) * 10 : 0;
    const y = ground - dh - hop;
    c.save(); if (b.dir < 0) { c.translate(b.x + dw, y); c.scale(-1, 1); c.drawImage(gr.cv, 0, 0, dw, dh); } else c.drawImage(gr.cv, b.x, y, dw, dh); c.restore();
    if (now < b.wave) { c.font = `${Math.round(s * 6)}px "Segoe UI Emoji", sans-serif`; c.fillText('👋', b.x + dw - 4, y + 4); }
    if (b.name) {
      c.font = `bold ${Math.max(12, s * 3.5)}px "Segoe UI", sans-serif`; c.textAlign = 'center'; c.lineJoin = 'round';
      c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(b.name, b.x + dw / 2, y - 6); c.fillStyle = b.color; c.fillText(b.name, b.x + dw / 2, y - 6);
      c.textAlign = 'left';
    }
    if (b.bubble && now < b.bubble.until) {
      c.font = `600 ${Math.max(13, s * 3.6)}px "Segoe UI", sans-serif`;
      const tw = Math.min(320, c.measureText(b.bubble.text).width) + 20, th = Math.max(26, s * 7), bx = Math.max(6, Math.min(W - tw - 6, b.x + dw / 2 - tw / 2)), by = y - 30 - th;
      c.fillStyle = '#FFFFFF'; c.fillRect(bx, by, tw, th); c.fillRect(b.x + dw / 2 - 4, by + th, 8, 6);
      c.fillStyle = '#14182A'; c.save(); c.beginPath(); c.rect(bx + 10, by, tw - 20, th); c.clip(); c.fillText(b.bubble.text, bx + 10, by + th * 0.68); c.restore();
    }
  }
  let last = 0;
  function frame(now) {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    const t = Date.now();
    c.clearRect(0, 0, W, H);
    for (const b of buddies.values()) step(b, dt, t);
    for (let i = raiders.length - 1; i >= 0; i--) { const r = raiders[i]; step(r, dt, t); if (t > r.until || r.x > W + 60) raiders.splice(i, 1); }
    // effects
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      if (f.k === 'treat') { if (!f.landed) { f.vy += 900 * dt; f.y += f.vy * dt; if (f.y > H - 14) { f.y = H - 14; f.landed = true; f.at = t; } } c.fillStyle = '#C8743A'; c.fillRect(f.x, f.y, 10, 6); c.fillStyle = '#F2C14E'; c.fillRect(f.x + 2, f.y + 1, 6, 2); if (f.gone || (f.landed && t - f.at > 20000)) fx.splice(i, 1); continue; }
      if (f.k === 'ball') { f.vy += 700 * dt; f.x += f.vx * dt; f.y += f.vy * dt; if (f.y > H - 16) { f.y = H - 16; f.vy *= -0.7; f.vx *= 0.92; } c.fillStyle = '#E2412F'; c.fillRect(f.x, f.y, 12, 12); c.fillStyle = '#FFFFFF'; c.fillRect(f.x + 2, f.y + 2, 3, 3); if (Math.abs(f.vx) < 10 || f.x > W + 20) fx.splice(i, 1); continue; }
      f.vy = (f.vy || 80) + (f.k === 'coin' ? 300 : 40) * dt; f.y += f.vy * dt; f.x += (f.vx || 0) * dt; f.rot += dt * 6;
      if (f.k === 'coin') { c.fillStyle = '#F2C14E'; const w = 10 * Math.abs(Math.cos(f.rot)); c.fillRect(f.x - w / 2, f.y, w + 1, 10); }
      else { c.fillStyle = f.col; c.fillRect(f.x, f.y, 6, 10 * Math.abs(Math.cos(f.rot)) + 2); }
      if (f.y > H + 20) fx.splice(i, 1);
    }
    for (const b of buddies.values()) drawBuddy(b, t);
    for (const r of raiders) drawBuddy(r, t);
    if (banner && t < banner.until) {
      const k = Math.min(1, (t - banner.born) / 300), out = Math.min(1, (banner.until - t) / 400), yy = 40 - (1 - Math.min(k, out)) * 120;
      c.font = 'bold 34px "Segoe UI", "Segoe UI Emoji", sans-serif';
      const tw = c.measureText(banner.text).width + 60, x = (W - tw) / 2;
      c.fillStyle = '#14182A'; c.fillRect(x - 6, yy - 6, tw + 12, 76); c.fillStyle = banner.color; c.fillRect(x, yy, tw, 64);
      c.fillStyle = '#14182A'; c.fillText(banner.text, x + 30, yy + 44);
    }
    requestAnimationFrame(frame);
  }

  (async () => {
    resize();
    const st = await (await fetch('/state.json')).json();
    CFG = { ...CFG, ...st.config };
    for (const f of st.packFiles) await loadScript(`/packs/${f}`);
    for (const p of window.BBPacks || []) for (const [k, it] of Object.entries(p.items)) REG[`${p.id}/${k}`] = PX.withDefaults(it);
    if (window.BBSkin) for (const sk of st.skins || []) if (BBSkin.valid(sk.parts)) REG[`skins/${sk.id}`] = PX.withDefaults(BBSkin.makeItem(sk.name, sk.parts));
    pets = st.pets.filter(p => REG[p.id]);
    for (const b of st.buddies || []) buddies.set(b.user, makeBuddy({ ...b, pet: REG[b.pet] ? b.pet : pick() }));
    requestAnimationFrame(frame);
    const es = new EventSource('/events');
    es.onmessage = m => { try { handle(JSON.parse(m.data)); } catch { /* ignore a bad message */ } };
  })();
})();
