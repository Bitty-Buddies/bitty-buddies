// Bitty Focus window. The timer itself runs in the app, so it keeps going when this window is closed.
(() => {
  const L = window.BBFocus, PX = window.BBPixel, $ = id => document.getElementById(id);
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  const REG = {}, GRID = new Map();
  let S = null, bubbleT = 0;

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
    const r = { cv: o, def }; GRID.set(key, r); return r;
  }

  const addSkins = s => { if (!window.BBSkin) return; for (const sk of s.skins || []) if (BBSkin.valid(sk.parts)) REG[`skins/${sk.id}`] = PX.withDefaults(BBSkin.makeItem(sk.name, sk.parts)); };
  // ---------- the buddy ----------
  const cv = $('scene'), c = cv.getContext('2d');
  let bx = 40, bdir = 1;
  function drawScene() {
    if (!S) return;
    const now = Date.now(), W = cv.width, H = cv.height, mode = S.session ? S.session.mode : null, sad = S.distractedNow;
    c.clearRect(0, 0, W, H);
    if (mode === 'focus' || (!mode && !sad)) {
      // a little desk with a lamp
      c.fillStyle = '#6B4A2E'; c.fillRect(56, 36, 44, 3); c.fillRect(58, 39, 3, 9); c.fillRect(95, 39, 3, 9);
      c.fillStyle = '#2E345C'; c.fillRect(70, 26, 16, 10); c.fillStyle = mode === 'focus' ? '#9AD1FF' : '#3B4570'; c.fillRect(71, 27, 14, 8);
      c.fillStyle = '#F2C14E'; c.fillRect(92, 28, 2, 8); c.fillRect(89, 26, 7, 3);
      if (mode === 'focus' && !RM.matches) { c.fillStyle = 'rgba(242,193,78,.18)'; c.beginPath(); c.moveTo(90, 29); c.lineTo(80, 36); c.lineTo(100, 36); c.fill(); }
      const g = grid(S.buddy, mode === 'focus' ? 'sit' : 'idle'); if (g) { const s = Math.min(1, 22 / g.def.h); c.drawImage(g.cv, 40, 48 - g.def.h * s, g.def.w * s, g.def.h * s); }
    } else {
      // on a break (or sulking): walk about
      if (!RM.matches && !sad) { bx += bdir * 0.5; if (bx > W - 24) bdir = -1; if (bx < 4) bdir = 1; }
      const g = grid(S.buddy, sad ? 'idle' : 'walk', Math.floor(now / 220) % 2);
      if (g) { const s = Math.min(1, 22 / g.def.h), dw = g.def.w * s, dh = g.def.h * s, y = 48 - dh; c.save(); if (bdir < 0) { c.translate(bx + dw, y); c.scale(-1, 1); c.drawImage(g.cv, 0, 0, dw, dh); } else c.drawImage(g.cv, bx, y, dw, dh); c.restore(); }
    }
  }
  function say(text, ms = 6000) { const b = $('bubble'); b.textContent = text; b.hidden = false; clearTimeout(bubbleT); bubbleT = setTimeout(() => { b.hidden = true; }, ms); }

  // ---------- timer ----------
  const fmt = ms => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
  function tick() {
    if (!S) return;
    const ss = S.session;
    let left = S.focusMin * 60000;
    if (ss) left = ss.paused ? ss.left : ss.ends - Date.now();
    $('clock').textContent = fmt(left);
    document.title = ss && !ss.paused ? `${fmt(left)} · ${ss.mode === 'focus' ? 'Focus' : 'Break'}` : 'Bitty Focus';
    drawScene();
  }
  function render() {
    if (!S) return;
    const ss = S.session, mode = ss ? ss.mode : null;
    document.body.classList.toggle('break', mode === 'break' || mode === 'long');
    document.body.classList.toggle('ready', !mode);
    $('mode').textContent = !mode ? 'Ready' : mode === 'focus' ? (ss.paused ? 'Focus (paused)' : 'Focus') : mode === 'long' ? 'Long break' : 'Short break';
    $('start').hidden = !!mode && !ss.paused;
    $('start').textContent = !mode ? 'Start focus' : 'Carry on';
    $('pause').hidden = !mode || ss.paused; $('skip').hidden = !mode; $('stop').hidden = !mode;
    const dots = $('dots'); dots.textContent = '';
    for (let i = 0; i < S.longEvery; i++) { const d = document.createElement('i'); if (i < S.cycle % S.longEvery) d.className = 'on'; dots.append(d); }
    const lv = L.level(S.xp), a = L.levelXp(lv), b = L.levelXp(lv + 1);
    $('lvl').textContent = `Level ${lv}`; $('title').textContent = L.TITLES[Math.min(L.TITLES.length - 1, lv - 1)];
    $('xp').style.width = `${Math.round((S.xp - a) / (b - a) * 100)}%`;
    // tasks
    const ul = $('tasks'); ul.textContent = '';
    for (const t of S.tasks) {
      const li = document.createElement('li'); li.className = 'task' + (t.done ? ' done' : '');
      const lab = document.createElement('label'); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = t.done;
      cb.onchange = () => act('task-done', { id: t.id, done: cb.checked });
      const sp = document.createElement('span'); sp.textContent = t.text; lab.append(cb, sp);
      const del = document.createElement('button'); del.type = 'button'; del.textContent = '✕'; del.setAttribute('aria-label', `Delete ${t.text}`); del.onclick = () => act('task-del', t.id);
      li.append(lab, del); ul.append(li);
    }
    if (!S.tasks.length) { const li = document.createElement('li'); li.className = 'task'; li.style.color = 'var(--muted)'; li.textContent = 'Add what you’re working on, then press Start focus.'; ul.append(li); }
    const open = S.tasks.filter(t => !t.done).length; $('t-count').textContent = S.tasks.length ? `${open} to do` : '';
    // stats
    $('st-today').textContent = S.today; $('st-streak').textContent = S.streak; $('st-total').textContent = (S.minutes / 60).toFixed(1);
    const wk = $('week'); wk.textContent = ''; const max = Math.max(30, ...S.week.map(d => d.min));
    for (const d of S.week) { const col = document.createElement('div'); const bar = document.createElement('i'); bar.style.height = `${Math.round(d.min / max * 60)}px`; bar.title = `${d.min} minutes`; col.append(bar, document.createTextNode(d.day)); wk.append(col); }
    wk.setAttribute('aria-label', `Minutes focused this week: ${S.week.map(d => `${d.day} ${d.min}`).join(', ')}`);
    // settings (don't overwrite while typing)
    if (!document.activeElement || !document.activeElement.closest('details')) {
      $('fMin').value = S.focusMin; $('bMin').value = S.breakMin; $('lMin').value = S.longMin; $('nudges').checked = S.nudges; $('list').value = S.list;
      const sel = $('buddy'); sel.textContent = ''; for (const p of S.pets) sel.append(new Option(p.name, p.id)); sel.value = S.buddy;
    }
    $('mini').setAttribute('aria-pressed', String(!!S.mini)); document.body.classList.toggle('mini', !!S.mini);
    tick();
  }
  async function act(what, value) { const r = await window.bbfocus.act(what, value); if (r && r.state) { S = r.state; render(); } return r; }

  $('start').onclick = () => act(S.session && S.session.paused ? 'resume' : 'start');
  $('pause').onclick = () => act('pause');
  $('skip').onclick = () => act('skip');
  $('stop').onclick = () => act('stop');
  $('mini').onclick = () => act('mini', !S.mini);
  const add = () => { const v = $('newTask').value.trim(); if (!v) return; $('newTask').value = ''; act('task-add', v); };
  $('addTask').onclick = add; $('newTask').onkeydown = e => { if (e.key === 'Enter') add(); };
  $('saveSet').onclick = async () => { const r = await act('settings', { focusMin: $('fMin').value, breakMin: $('bMin').value, longMin: $('lMin').value, nudges: $('nudges').checked, list: $('list').value, buddy: $('buddy').value }); if (r && r.ok) say('Settings saved!', 2500); };

  window.bbfocus.onUpdate(s => {
    const wasSad = S && S.distractedNow;
    S = s; render();
    if (s.distractedNow && !wasSad) say(`👀 Is that ${s.distractedNow}? Back to it!`);
    if (s.justDone) say(s.justDone, 7000);
  });
  window.bbfocus.state().then(async s => {
    S = s; await loadPacks([...new Set(['critters.js', ...(s.packFiles || [])])]);
    addSkins(s); render(); setInterval(tick, RM.matches ? 1000 : 120);
  });
})();
