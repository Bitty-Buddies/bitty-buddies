// Bitty Focus window. The timer, habits, notes and the grove live in the app (so they keep going when this
// window is closed); this draws them, plays the ambient sounds and runs the fishing.
(() => {
  const L = window.BBFocus, G = window.BBGrove, PX = window.BBPixel, $ = id => document.getElementById(id);
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  const REG = {}, GRID = new Map();
  let S = null, bubbleT = 0, editing = false;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = (label, cls, fn) => { const b = el('button', cls || 'btn small', label); b.type = 'button'; b.onclick = fn; return b; };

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
  // A buddy (with its outfit) at x, standing on y. Faces right unless flip.
  function drawBuddy(c, id, x, y, pose, frame, flip, maxH = 22) {
    const g = grid(id, pose, frame); if (!g) return;
    const s = Math.min(1, maxH / g.def.h), dw = g.def.w * s, dh = g.def.h * s, top = y - dh;
    c.save(); if (flip) { c.translate(x + dw, top); c.scale(-1, 1); c.drawImage(g.cv, 0, 0, dw, dh); } else c.drawImage(g.cv, x, top, dw, dh);
    const fit = S.grove.outfits[id];
    if (fit) { const hx = g.head.cx * s, hy = g.head.top * s; if (flip) G.drawOutfit(c, fit, hx, hy, s); else G.drawOutfit(c, fit, x + hx, top + hy, s); }
    c.restore();
  }

  // ---------- the scene ----------
  const cv = $('scene'), c = cv.getContext('2d');
  let bx = 40, bdir = 1;
  function drawScene() {
    if (!S) return;
    const now = Date.now(), W = cv.width, mode = S.session ? S.session.mode : null, sad = S.distractedNow;
    c.clearRect(0, 0, W, cv.height);
    if (mode === 'focus' || (!mode && !sad)) {
      c.fillStyle = '#6B4A2E'; c.fillRect(56, 36, 44, 3); c.fillRect(58, 39, 3, 9); c.fillRect(95, 39, 3, 9);
      c.fillStyle = '#2E345C'; c.fillRect(70, 26, 16, 10); c.fillStyle = mode === 'focus' ? '#9AD1FF' : '#3B4570'; c.fillRect(71, 27, 14, 8);
      c.fillStyle = '#F2C14E'; c.fillRect(92, 28, 2, 8); c.fillRect(89, 26, 7, 3);
      if (mode === 'focus' && !RM.matches) { c.fillStyle = 'rgba(242,193,78,.18)'; c.beginPath(); c.moveTo(90, 29); c.lineTo(80, 36); c.lineTo(100, 36); c.fill(); }
      drawBuddy(c, S.buddy, 40, 48, mode === 'focus' ? 'sit' : 'idle', 0, false);
    } else {
      if (!RM.matches && !sad) { bx += bdir * 0.5; if (bx > W - 24) bdir = -1; if (bx < 4) bdir = 1; }
      drawBuddy(c, S.buddy, bx, 48, sad ? 'idle' : 'walk', Math.floor(now / 220) % 2, bdir < 0);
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
    drawScene(); drawPond();
  }

  // ---------- layout ----------
  const PANEL_NAME = Object.fromEntries(L.PANELS.map(p => [p.id, p.name]));
  function applyLayout() {
    const main = $('main');
    S.layout.forEach((p, i) => { const sec = main.querySelector(`.panel[data-id="${p.id}"]`); if (!sec) return; sec.hidden = !p.on; sec.style.order = String(i); });
    main.querySelector('.panel[data-id="settings"]').style.order = '99';
    const sel = $('preset'); if (!sel.options.length) for (const [id, n] of Object.entries(L.PRESET_NAMES)) sel.append(new Option(n, id));
    sel.value = S.preset;
    if (editing) {
      const ul = $('layList'); ul.textContent = '';
      S.layout.forEach((p, i) => {
        const li = el('li'), lab = el('label'), cb = el('input'); cb.type = 'checkbox'; cb.checked = p.on;
        cb.onchange = () => { const l = S.layout.map(x => ({ ...x })); l[i].on = cb.checked; act('layout', l); };
        lab.append(cb, document.createTextNode(' ' + PANEL_NAME[p.id]));
        const up = button('↑', 'btn small', () => { if (!i) return; const l = S.layout.map(x => ({ ...x })); [l[i - 1], l[i]] = [l[i], l[i - 1]]; act('layout', l); }); up.disabled = !i; up.setAttribute('aria-label', `Move ${PANEL_NAME[p.id]} up`);
        const dn = button('↓', 'btn small', () => { if (i === S.layout.length - 1) return; const l = S.layout.map(x => ({ ...x })); [l[i + 1], l[i]] = [l[i], l[i + 1]]; act('layout', l); }); dn.disabled = i === S.layout.length - 1; dn.setAttribute('aria-label', `Move ${PANEL_NAME[p.id]} down`);
        li.append(lab, up, dn); ul.append(li);
      });
    }
  }

  // ---------- render ----------
  function render() {
    if (!S) return;
    const ss = S.session, mode = ss ? ss.mode : null, gv = S.grove;
    document.body.classList.toggle('break', mode === 'break' || mode === 'long');
    document.body.classList.toggle('ready', !mode);
    applyLayout();
    $('mode').textContent = !mode ? 'Ready' : mode === 'focus' ? (ss.paused ? 'Focus (paused)' : 'Focus') : mode === 'long' ? 'Long break' : 'Short break';
    $('start').hidden = !!mode && !ss.paused; $('start').textContent = !mode ? 'Start focus' : 'Carry on';
    $('pause').hidden = !mode || ss.paused; $('skip').hidden = !mode; $('stop').hidden = !mode;
    const dots = $('dots'); dots.textContent = '';
    for (let i = 0; i < S.longEvery; i++) { const d = el('i'); if (i < S.cycle % S.longEvery) d.className = 'on'; dots.append(d); }
    const lv = L.level(S.xp), a = L.levelXp(lv), b = L.levelXp(lv + 1);
    $('lvl').textContent = `Level ${lv}`; $('title').textContent = L.TITLES[Math.min(L.TITLES.length - 1, lv - 1)];
    $('xp').style.width = `${Math.round((S.xp - a) / (b - a) * 100)}%`;
    $('goalText').textContent = S.goalHit ? `🎉 Daily goal reached: ${S.today} of ${S.goalMin} minutes` : `Today: ${S.today} of ${S.goalMin} minutes`;
    $('goalBar').style.width = `${Math.min(100, Math.round(S.today / S.goalMin * 100))}%`;
    renderTasks(); renderHabits(); renderNotes(); renderGrove(gv); renderFishing(gv); renderStats(); renderSounds();
    if (!document.activeElement || !document.activeElement.closest('details')) {
      $('fMin').value = S.focusMin; $('bMin').value = S.breakMin; $('lMin').value = S.longMin; $('goalMin').value = S.goalMin; $('nudges').checked = S.nudges; $('list').value = S.list;
      $('rBreaks').checked = S.remind.breaks; $('rDaily').value = S.remind.daily;
      const sel = $('buddy'); sel.textContent = ''; for (const p of S.pets) sel.append(new Option(p.name, p.id)); sel.value = S.buddy;
    }
    $('mini').setAttribute('aria-pressed', String(!!S.mini)); document.body.classList.toggle('mini', !!S.mini);
    tick();
  }
  function renderTasks() {
    const ul = $('tasks'); ul.textContent = '';
    for (const t of S.tasks) {
      const li = el('li', 'row' + (t.done ? ' done' : ''));
      const lab = el('label'), cb = el('input'); cb.type = 'checkbox'; cb.checked = t.done;
      cb.onchange = () => act('task-done', { id: t.id, done: cb.checked });
      lab.append(cb, el('span', null, t.text));
      const del = button('✕', 'x', () => act('task-del', t.id)); del.setAttribute('aria-label', `Delete ${t.text}`);
      li.append(lab, del); ul.append(li);
    }
    if (!S.tasks.length) ul.append(el('li', 'row muted', 'Add what you’re working on. Each task you finish grows your grove.'));
    const open = S.tasks.filter(t => !t.done).length; $('t-count').textContent = S.tasks.length ? `${open} to do` : '';
    $('clearDone').hidden = !S.tasks.some(t => t.done);
  }
  function renderHabits() {
    const ul = $('habits'); ul.textContent = '';
    const days = []; const d = new Date(); d.setDate(d.getDate() - 6); for (let i = 0; i < 7; i++) { days.push(L.dayKey(d)); d.setDate(d.getDate() + 1); }
    for (const h of S.habitsToday) {
      const li = el('li', 'row' + (h.done ? ' done' : ''));
      const lab = el('label'), cb = el('input'); cb.type = 'checkbox'; cb.checked = h.done;
      cb.onchange = () => act('habit-tick', { id: h.id, done: cb.checked });
      lab.append(cb, el('span', null, `${h.icon} ${h.name}`));
      const wk = el('span', 'week7'); wk.setAttribute('aria-label', `Last 7 days: ${days.filter(k => h.days[k]).length} done`); for (const k of days) { const i = el('i'); if (h.days[k]) i.className = 'on'; wk.append(i); }
      const st = el('span', 'streak', h.streak ? `🔥 ${h.streak}` : '');
      const rem = el('span', 'muted', h.remind ? `⏰ ${h.remind}` : ''); rem.style.fontSize = '11px';
      const del = button('✕', 'x', () => act('habit-del', h.id)); del.setAttribute('aria-label', `Delete ${h.name}`);
      li.append(lab, rem, wk, st, del); ul.append(li);
    }
    if (!S.habits.length) ul.append(el('li', 'row muted', 'Add small things to do every day. Ticking them grows your grove and gives you bait.'));
    const done = S.habitsToday.filter(h => h.done).length; $('h-count').textContent = S.habits.length ? `${done} of ${S.habits.length} today` : '';
  }
  let noteT = 0, noteId = '';
  function renderNotes() {
    const tabs = $('noteTabs'); tabs.textContent = '';
    for (const n of S.notes) {
      const b = button(n.name, '', () => { flushNote(); act('note-tab', n.id); }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(n.id === S.noteTab)); tabs.append(b);
    }
    const plus = button('＋', '', () => { flushNote(); act('note-add'); }); plus.setAttribute('aria-label', 'New tab'); plus.disabled = S.notes.length >= 12; tabs.append(plus);
    const cur = S.notes.find(n => n.id === S.noteTab);
    if (noteId !== cur.id || document.activeElement !== $('note')) { $('note').value = cur.text; noteId = cur.id; }
    $('noteDel').disabled = S.notes.length < 2;
  }
  function flushNote() { if (!noteT) return; clearTimeout(noteT); noteT = 0; const n = S.notes.find(x => x.id === noteId); if (n) { n.text = $('note').value; window.bbfocus.act('note-text', { id: noteId, text: n.text }); } }
  $('note').addEventListener('input', () => { $('n-saved').textContent = 'Saving…'; clearTimeout(noteT); noteT = setTimeout(() => { noteT = 1; flushNote(); $('n-saved').textContent = 'Saved'; }, 600); });
  $('noteRename').onclick = () => {
    const cur = S.notes.find(n => n.id === S.noteTab), tabs = $('noteTabs'), b = [...tabs.children][S.notes.indexOf(cur)];
    const inp = el('input'); inp.type = 'text'; inp.value = cur.name; inp.maxLength = 24; inp.setAttribute('aria-label', 'Tab name'); inp.style.width = '120px';
    const done = () => { const v = inp.value.trim(); if (v && v !== cur.name) act('note-rename', { id: cur.id, name: v }); else render(); };
    inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = cur.name; inp.blur(); } }; inp.onblur = done;
    b.replaceWith(inp); inp.focus(); inp.select();
  };
  $('noteDel').onclick = () => { const cur = S.notes.find(n => n.id === S.noteTab); if (cur.text.trim() && !confirmDel(cur.name)) return; act('note-del', cur.id); };
  const confirmDel = name => { const b = $('noteDel'); if (b.dataset.sure === name) { delete b.dataset.sure; b.textContent = 'Delete tab'; return true; } b.dataset.sure = name; b.textContent = 'Press again to delete'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Delete tab'; }, 3000); return false; };

  function renderGrove(gv) {
    $('gLv').textContent = gv.level; $('gInto').textContent = `Level ${gv.level} · ${gv.into} of ${gv.need} growth to level ${gv.level + 1}`;
    $('gBar').style.width = `${Math.round(gv.into / gv.need * 100)}%`;
    $('gNext').textContent = gv.next ? `Next at level ${gv.next.level}: ${gv.next.kind}: ${gv.next.name}` : 'Every level from here is a bonus chest!';
    $('gTip').textContent = `🌿 ${gv.tip}`;
    const log = $('gLog'); log.textContent = '';
    for (const x of gv.log) log.append(el('li', null, `Level ${x.level}: ${x.kind}, ${x.name}`));
    if (!gv.log.length) log.append(el('li', null, 'Unlocks show here. The first one is a chicken at level 2.'));
    if (document.activeElement && ['oPet', 'oFit', 'tree'].includes(document.activeElement.id)) return;
    const ps = $('oPet'), pv = ps.value || S.buddy; ps.textContent = ''; for (const p of S.pets) ps.append(new Option(p.name, p.id)); ps.value = S.pets.some(p => p.id === pv) ? pv : S.buddy;
    const of = $('oFit'); of.textContent = ''; of.append(new Option('No outfit', ''));
    for (const id of gv.have.outfit) of.append(new Option(G.OUTFITS[id].name, id));
    of.value = gv.outfits[ps.value] || ''; of.disabled = !gv.have.outfit.length; of.title = gv.have.outfit.length ? '' : 'Your first outfit unlocks at grove level 3';
    const tr = $('tree'); tr.textContent = ''; for (const id of gv.have.treehouse) tr.append(new Option(G.TREEHOUSES[id].name, id)); tr.value = gv.treehouse;
    $('toFarm').textContent = S.hasFarm ? '🌳 See your grove in Bitty Farm' : '🌳 Get Bitty Farm to see your grove';
  }
  $('oPet').onchange = () => render();
  $('oFit').onchange = () => act('outfit', { pet: $('oPet').value, outfit: $('oFit').value });
  $('tree').onchange = () => act('treehouse', $('tree').value);
  $('toFarm').onclick = () => act('open-farm');

  // ---------- fishing ----------
  const pc = $('pond'), px = pc.getContext('2d');
  let line = null;       // { id, at, bite, state: 'wait' | 'bite' }
  let shown = null;      // the fish just caught: { id, t }
  function drawPond() {
    if (!S || $('pond').offsetParent === null) return;
    const now = Date.now(), W = pc.width, H = pc.height;
    px.clearRect(0, 0, W, H);
    drawBuddy(px, S.buddy, 10, 25, line ? 'sit' : 'idle', 0, false, 16);
    px.strokeStyle = '#5A3A22'; px.lineWidth = 1; px.beginPath(); px.moveTo(24, 12); px.lineTo(44, 2); px.stroke();
    if (line) {
      const bob = line.state === 'bite' ? 2 + Math.round(Math.sin(now / 50)) : Math.round(Math.sin(now / 400));
      px.strokeStyle = 'rgba(255,255,255,.6)'; px.beginPath(); px.moveTo(44, 2); px.lineTo(90, 32 + bob); px.stroke();
      px.fillStyle = '#E0453A'; px.fillRect(89, 30 + bob, 3, 2); px.fillStyle = '#FFFFFF'; px.fillRect(89, 32 + bob, 3, 1);
      if (line.state === 'bite') { px.fillStyle = 'rgba(255,255,255,.6)'; px.fillRect(84, 35, 13, 1); px.fillRect(86, 37, 9, 1); }
    }
    if (shown && now - shown.t < 3500) G.drawFish(px, shown.id, 64, 6 - Math.min(0, 0), 2);
    if (!RM.matches) { px.fillStyle = 'rgba(255,255,255,.25)'; px.fillRect((now / 60) % W, 40, 6, 1); px.fillRect((now / 90 + 60) % W, 50, 8, 1); }
  }
  function renderFishing(gv) {
    $('bait').textContent = `🪱 ${gv.bait} bait${gv.rod ? ` · rod +${gv.rod}` : ''}`;
    const focusing = S.session && S.session.mode === 'focus' && !S.session.paused;
    const cast = $('cast');
    if (!line) { cast.textContent = 'Cast'; cast.disabled = focusing || gv.bait < 1; cast.className = 'btn go'; }
    if (focusing && !line) $('fishMsg').textContent = '🎯 Fishing waits for your break. Keep focusing!';
    else if (!line && gv.bait < 1) $('fishMsg').textContent = 'No bait. Finish a focus session (3 bait) or tick a habit (1 bait).';
    if (!$('album').hidden) renderAlbum(gv);
  }
  function renderAlbum(gv) {
    const grid = $('albumGrid'); grid.textContent = '';
    const real = G.FISH.filter(f => !f.junk), got = real.filter(f => gv.album[f.id]).length;
    $('albumCount').textContent = `${got} of ${real.length} fish caught · some only bite at night or in certain months`;
    for (const f of G.FISH) {
      const a = gv.album[f.id], d = el('div', `r-${f.r}` + (a ? '' : ' no'));
      const cvs = el('canvas'); cvs.width = 15; cvs.height = 15; G.drawFish(cvs.getContext('2d'), f.id, 0, 0, 1);
      d.append(cvs, el('b', null, a ? f.name : '???'), el('span', null, a ? `${G.RARITY[f.r]} · ×${a.n} · best ${a.best} cm` : G.RARITY[f.r]));
      grid.append(d);
    }
  }
  $('albumBtn').onclick = () => { const a = $('album'); a.hidden = !a.hidden; $('albumBtn').setAttribute('aria-expanded', String(!a.hidden)); if (!a.hidden) renderAlbum(S.grove); };
  let biteT = 0, missT = 0;
  $('cast').onclick = async () => {
    if (line && line.state === 'bite') return reel();
    if (line) { clearTimeout(biteT); clearTimeout(missT); line = null; $('fishMsg').textContent = 'You pulled in too early. The bait’s gone.'; await act('fish-reel', '__early'); return; }
    const r = await act('fish-cast'); if (!r || !r.cast) return;
    line = { id: r.cast.id, state: 'wait' }; shown = null;
    $('fishMsg').textContent = 'Waiting for a bite…'; $('cast').textContent = 'Reel in'; $('cast').className = 'btn';
    biteT = setTimeout(() => {
      if (!line) return; line.state = 'bite'; $('fishMsg').textContent = '❗ Bite! Reel in now!'; $('cast').className = 'btn go'; $('cast').focus();
      missT = setTimeout(() => { if (line && line.state === 'bite') { $('fishMsg').textContent = 'It got away… try again.'; window.bbfocus.act('fish-reel', line.id); line = null; render(); } }, 1400);
    }, r.cast.bite);
  };
  async function reel() {
    clearTimeout(missT); const id = line.id; line = null;
    const r = await act('fish-reel', id);
    if (r && r.caught) {
      const f = r.caught; shown = { id: f.id, t: Date.now() };
      $('fishMsg').textContent = f.isNew ? `🎉 New! ${f.name} (${f.rarity}), ${f.size} cm${f.name === 'Sunken treasure' ? ' · +50 Buddy Bucks' : ''}` : `${f.name}, ${f.size} cm${f.best ? ' · a new best!' : ''}`;
    } else $('fishMsg').textContent = r && r.early ? 'Too early! It swam off.' : 'It got away… try again.';
    render();
  }

  function renderStats() {
    $('st-today').textContent = S.today; $('st-streak').textContent = S.streak; $('st-total').textContent = (S.minutes / 60).toFixed(1);
    $('st-sessions').textContent = S.sessions; $('st-tasks').textContent = S.tasksDone; $('st-habits').textContent = S.habitTicks;
    const wk = $('week'); wk.textContent = ''; const max = Math.max(30, ...S.week.map(d => d.min));
    for (const d of S.week) { const col = el('div'); const bar = el('i'); bar.style.height = `${Math.round(d.min / max * 60)}px`; bar.title = `${d.min} minutes`; col.append(bar, document.createTextNode(d.day)); wk.append(col); }
    wk.setAttribute('aria-label', `Minutes focused this week: ${S.week.map(d => `${d.day} ${d.min}`).join(', ')}`);
    const ht = $('heat'); ht.textContent = ''; const hm = Math.max(30, ...S.month.map(d => d.min));
    for (const d of S.month) { const i = el('i'); if (d.min) i.style.background = `rgba(111,207,74,${0.25 + 0.75 * d.min / hm})`; i.title = `${d.d}: ${d.min} minutes`; ht.append(i); }
    ht.setAttribute('aria-label', `Last 4 weeks: ${S.month.filter(d => d.min).length} days with focus`);
  }
  function renderSounds() {
    const box = $('snd');
    if (!box.children.length) for (const s of L.SOUNDS) {
      const r = el('input'); r.type = 'range'; r.min = 0; r.max = 100; r.id = `snd-${s.id}`; r.setAttribute('aria-label', `${s.name} volume`);
      r.oninput = () => { S.sounds[s.id] = Number(r.value); playSounds(); clearTimeout(r._t); r._t = setTimeout(() => window.bbfocus.act('sounds', { [s.id]: Number(r.value) }), 400); };
      box.append(el('span', null, s.icon), el('span', null, s.name), r);
    }
    for (const s of L.SOUNDS) { const r = $(`snd-${s.id}`); if (document.activeElement !== r) r.value = S.sounds[s.id]; }
    $('sOn').checked = S.sounds.on; $('sOnly').checked = S.sounds.onlyFocus;
    playSounds();
  }
  function playSounds() {
    const focusing = S.session && S.session.mode === 'focus' && !S.session.paused;
    const vols = Object.fromEntries(L.SOUNDS.map(s => [s.id, S.sounds[s.id]]));
    window.BBSounds.set(vols, S.sounds.on && (!S.sounds.onlyFocus || focusing));
  }
  $('sOn').onchange = () => { S.sounds.on = $('sOn').checked; if (S.sounds.on && !L.SOUNDS.some(s => S.sounds[s.id])) { S.sounds.rain = 50; S.sounds.forest = 30; } playSounds(); act('sounds', { on: S.sounds.on, rain: S.sounds.rain, forest: S.sounds.forest }); };
  $('sOnly').onchange = () => { S.sounds.onlyFocus = $('sOnly').checked; playSounds(); act('sounds', { onlyFocus: S.sounds.onlyFocus }); };

  async function act(what, value) { const r = await window.bbfocus.act(what, value); if (r && r.error) say(r.error, 4500); if (r && r.state) { S = r.state; render(); } return r; }

  $('start').onclick = () => act(S.session && S.session.paused ? 'resume' : 'start');
  $('pause').onclick = () => act('pause');
  $('skip').onclick = () => act('skip');
  $('stop').onclick = () => act('stop');
  $('mini').onclick = () => act('mini', !S.mini);
  $('wide').onclick = () => { const on = !document.body.classList.contains('wide'); document.body.classList.toggle('wide', on); $('wide').setAttribute('aria-pressed', String(on)); window.bbfocus.act('wide', on); try { localStorage.setItem('bbf-wide', on ? '1' : ''); } catch { /* fine */ } };
  $('preset').onchange = () => act('preset', $('preset').value);
  $('editLay').onclick = () => { editing = !editing; $('layPanel').hidden = !editing; $('editLay').setAttribute('aria-expanded', String(editing)); $('editLay').textContent = editing ? 'Done' : 'Edit'; render(); };
  const add = () => { const v = $('newTask').value.trim(); if (!v) return; $('newTask').value = ''; act('task-add', v); };
  $('addTask').onclick = add; $('newTask').onkeydown = e => { if (e.key === 'Enter') add(); };
  $('clearDone').onclick = () => act('task-clear');
  const addHabit = () => { const v = $('hName').value.trim(); if (!v) return; $('hName').value = ''; act('habit-add', { name: v, icon: $('hIcon').value, remind: $('hRemind').value }); $('hRemind').value = ''; };
  $('hAdd').onclick = addHabit; $('hName').onkeydown = e => { if (e.key === 'Enter') addHabit(); };
  $('saveSet').onclick = async () => {
    await act('remind', { daily: $('rDaily').value, breaks: $('rBreaks').checked });
    await act('goal', Number($('goalMin').value));
    const r = await act('settings', { focusMin: $('fMin').value, breakMin: $('bMin').value, longMin: $('lMin').value, nudges: $('nudges').checked, list: $('list').value, buddy: $('buddy').value });
    if (r && r.ok) say('Settings saved!', 2500);
  };
  window.addEventListener('beforeunload', flushNote);

  window.bbfocus.onUpdate(s => {
    const wasSad = S && S.distractedNow;
    S = s; render();
    if (s.distractedNow && !wasSad) say(`👀 Is that ${s.distractedNow}? Back to it!`);
    if (s.justDone) say(s.justDone, 7000);
  });
  window.bbfocus.state().then(async s => {
    S = s;
    try { if (localStorage.getItem('bbf-wide')) { document.body.classList.add('wide'); $('wide').setAttribute('aria-pressed', 'true'); } } catch { /* fine */ }
    await loadPacks([...new Set(['critters.js', ...(s.packFiles || [])])]);
    addSkins(s); render(); setInterval(tick, RM.matches ? 1000 : 120);
  });
})();
