// The home page: sprite pictures, the "See it live" mode and speed buttons, and the buddy of the day.
(() => {
  const PX = window.BBPixel;
  const PACKS = {};
  for (const p of window.BBPacks || []) PACKS[p.id] = p;
  const defOf = id => { const [p, k] = id.split('/'); return PACKS[p] && PACKS[p].items[k] ? PX.withDefaults(PACKS[p].items[k]) : null; };

  function paint(cv, def, scale) {
    const g = PX.drawItem(def, { pose: 'idle', frame: 0, blink: false, power: 'on', net: true, step: 0, seed: 1 });
    cv.width = def.w; cv.height = def.h;
    const ctx = cv.getContext('2d');
    g.forEach((row, y) => row.forEach((c, x) => { if (c) { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); } }));
    cv.style.width = def.w * scale + 'px'; cv.style.height = def.h * scale + 'px';
  }
  for (const cv of document.querySelectorAll('canvas[data-sprite]')) {
    const def = defOf(cv.dataset.sprite);
    if (def) paint(cv, def, Number(cv.dataset.scale) || 4);
  }

  // ---------- See it live ----------
  const CAPTIONS = {
    calm: 'Buddies wander, nap and say hello when your cursor comes by.',
    party: 'Start a party from the Control Centre and everyone dances.',
    outbreak: 'Zombies bite, the army fights back, and only the medic can cure them.',
    office: 'Boot up the server, and the IT team fixes it when it breaks.'
  };
  const stage = document.getElementById('stage');
  const press = (box, btn) => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  const modes = document.getElementById('modes');
  if (modes) modes.addEventListener('click', e => {
    const b = e.target.closest('[data-mode]'); if (!b) return;
    press(modes, b);
    stage.dataset.mode = b.dataset.mode;
    document.getElementById('mode-caption').textContent = CAPTIONS[b.dataset.mode] || '';
    if (window.BBMeadow) window.BBMeadow.mode(b.dataset.mode);
  });
  const speed = document.getElementById('speed');
  if (speed) speed.addEventListener('click', e => {
    const b = e.target.closest('[data-speed]'); if (!b) return;
    press(speed, b);
    if (window.BBMeadow) window.BBMeadow.speed(Number(b.dataset.speed));
  });

  // ---------- buddy of the day: the same buddy for everyone all day, from the packs on this page ----------
  const pets = [];
  for (const p of Object.values(PACKS)) {
    if (p.hidden || p.advent) continue;
    for (const [k, it] of Object.entries(p.items)) if ((it.kind || 'pet') === 'pet') pets.push({ id: `${p.id}/${k}`, it, pack: p.name });
  }
  const art = document.getElementById('botd-art');
  if (art && pets.length) {
    const d = new Date(), day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
    const pick = pets[(day * 7919) % pets.length];
    paint(art, PX.withDefaults(pick.it), 9);
    document.getElementById('botd-name').textContent = `${pick.it.name}, from ${pick.pack}`;
    document.getElementById('botd-blurb').textContent = pick.it.blurb ? pick.it.blurb.charAt(0).toUpperCase() + pick.it.blurb.slice(1) + '.' : '';
  }
})();
