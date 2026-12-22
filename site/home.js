// The home page: sprite pictures, the "See it live" mode and speed buttons, and the buddy of the day.
// HUB_LIVE: flip to true when Bitty Hub is published to everyone. It swaps "Coming in the big update" for "New".
const HUB_LIVE = false;
(() => {
  document.body.dataset.hub = HUB_LIVE ? 'live' : 'pre';
  // The hero's sky follows the visitor's clock, and the taskbar shows the time.
  const hero = document.querySelector('.hx-hero');
  if (hero) {
    const h = new Date().getHours(); hero.dataset.time = h >= 21 || h < 6 ? 'night' : h >= 17 ? 'evening' : 'day';
    const clock = document.getElementById('hx-clock');
    const tick = () => { clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
    if (clock) { tick(); setInterval(tick, 15000); }
  }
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

// Discord panel: online and member counts from the invite (always works), plus the faces of who's
// online and the voice channels from the server widget (once it's switched on in Discord).
(async () => {
  const $ = id => document.getElementById(id);
  if (!$('dc-counts')) return;
  const fmt = n => Number(n).toLocaleString('en-GB');
  try {
    const inv = await (await fetch('https://discord.com/api/v10/invites/aCHyjABJG7?with_counts=true')).json();
    if (inv.approximate_member_count) $('dc-counts').textContent = `${fmt(inv.approximate_presence_count || 0)} online · ${fmt(inv.approximate_member_count)} members. Help, sneak peeks, giveaways and other players' desktops.`;
  } catch { /* keep the plain text */ }
  let w;
  try { const r = await fetch('https://discord.com/api/guilds/1570126208270860429/widget.json'); if (!r.ok) return; w = await r.json(); } catch { return; }
  const people = $('dc-people');
  const STATUS = { online: 'Online', idle: 'Away', dnd: 'Do not disturb' };
  for (const m of (w.members || []).slice(0, 18)) {
    const li = document.createElement('li');
    const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.src = m.avatar_url; img.referrerPolicy = 'no-referrer';
    const dot = document.createElement('span'); dot.className = `dc-dot ${m.status}`; dot.title = STATUS[m.status] || 'Online';
    const name = document.createElement('span'); name.className = 'dc-name'; name.textContent = m.username;
    const game = document.createElement('span'); game.className = 'dc-game'; game.textContent = m.game && m.game.name ? m.game.name : (STATUS[m.status] || 'Online');
    const t = document.createElement('div'); t.append(name, game);
    const pic = document.createElement('span'); pic.className = 'dc-pic'; pic.append(img, dot);
    li.append(pic, t); people.appendChild(li);
  }
  const extra = (w.presence_count || 0) - Math.min(18, (w.members || []).length);
  if (extra > 0) { $('dc-more').textContent = `and ${fmt(extra)} more`; $('dc-more').hidden = false; }
  const voice = (w.channels || []).sort((a, b) => a.position - b.position);
  for (const c of voice) {
    const li = document.createElement('li');
    const inside = (w.members || []).filter(m => m.channel_id === c.id).length;
    li.textContent = `🔊 ${c.name}`; if (inside) { const n = document.createElement('span'); n.textContent = ` ${inside} in`; li.appendChild(n); }
    $('dc-voice').appendChild(li);
  }
  $('dc-voice-box').hidden = !voice.length;
  if (w.instant_invite) $('dc-join').href = w.instant_invite;
  $('dc-body').hidden = !(w.members || []).length && !voice.length;
})();
