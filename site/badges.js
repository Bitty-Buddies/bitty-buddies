// Draws a member badge: emoji + name on the badge's colour, with readable text.
window.BBBadge = (badge, opts = {}) => {
  const el = document.createElement('span');
  el.className = 'badge-chip' + (opts.big ? ' big' : '');
  const hex = /^#[0-9a-f]{6}$/i.test(badge.color || '') ? badge.color : '#2E345C';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  el.style.background = hex;
  el.style.color = (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#2E345C' : '#fff';
  el.textContent = `${badge.emoji || '🏅'} ${badge.label}`;
  if (badge.desc) el.title = badge.desc;
  return el;
};

// Profile pictures. Fills `box` with the Discord picture, or a chosen pixel buddy on a colour,
// or (if nothing's chosen) a critter picked from the username so it never changes.
(() => {
  const packs = () => Object.fromEntries((window.BBPacks || []).map(p => [p.id, p]));
  function petCanvas(id) {
    const [pack, key] = String(id || '').split('/');
    const item = (packs()[pack] || { items: {} }).items[key];
    if (!item || !window.BBPixel) return null;
    const grid = BBPixel.drawItem(BBPixel.withDefaults(item), { pose: 'idle', frame: 0, blink: false });
    const c = document.createElement('canvas'); c.width = grid[0].length; c.height = grid.length;
    const x = c.getContext('2d');
    grid.forEach((row, j) => row.forEach((col, i) => { if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); } }));
    return c;
  }
  function fallbackPet(name) {
    const items = (packs().critters || { items: {} }).items;
    const keys = Object.keys(items).filter(k => (items[k].kind || 'pet') === 'pet');
    let h = 0; for (const ch of String(name || 'buddy')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return keys.length ? `critters/${keys[h % keys.length]}` : null;
  }
  // m: { avatar, pet, bg, username }
  window.BBAvatar = (box, m) => {
    box.textContent = '';
    box.classList.remove('photo', 'chosen');
    box.style.background = '';
    if (m.avatar) {
      const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy';
      img.onerror = () => window.BBAvatar(box, { ...m, avatar: null });
      img.src = m.avatar; box.appendChild(img); box.classList.add('photo');
      return;
    }
    const c = petCanvas(m.pet) || petCanvas(fallbackPet(m.username));
    if (m.pet && m.bg) { box.style.background = m.bg; box.classList.add('chosen'); }
    if (c) box.appendChild(c);
  };
  window.BBPetCanvas = petCanvas;

  // Steam-style hover card: the member's hover picture (or banner) behind their picture, name and badges.
  // BBHoverCard(anchor, member, badgeCatalogue) wires it up for mouse and keyboard.
  let card = null, hideT = 0;
  function cardFor(m, cat) {
    const c = document.createElement('div'); c.className = 'hovercard'; c.setAttribute('role', 'tooltip');
    const bg = document.createElement('div'); bg.className = 'hovercard-bg';
    const B = (window.BBBanners || {})[m.banner] || (window.BBBanners || {}).meadow;
    if (m.hover) bg.style.background = `center / cover no-repeat url("${m.hover}")`;
    else if (m.bannerImg) bg.style.background = `center / cover no-repeat url("${m.bannerImg}")`;
    else if (B) bg.style.background = B.css;
    const top = document.createElement('div'); top.className = 'hovercard-top';
    const av = document.createElement('div'); av.className = 'hovercard-pic'; window.BBAvatar(av, m);
    const who = document.createElement('div');
    const n = document.createElement('strong'); n.textContent = m.name || m.username;
    const h = document.createElement('span'); h.textContent = '@' + m.username;
    who.append(n, h); top.append(av, who);
    const chips = document.createElement('div'); chips.className = 'hovercard-badges';
    for (const id of m.badges || []) { const b = (cat || []).find(x => x.id === id); if (b) chips.appendChild(window.BBBadge(b)); }
    c.append(bg, top, chips);
    return c;
  }
  window.BBHoverCard = (anchor, m, cat) => {
    const show = () => {
      clearTimeout(hideT); if (card) card.remove();
      card = cardFor(m, cat); document.body.appendChild(card);
      const r = anchor.getBoundingClientRect(), w = card.offsetWidth, hh = card.offsetHeight;
      let x = r.right + 10 + window.scrollX, y = r.top + window.scrollY;
      if (r.right + 10 + w > window.innerWidth) x = r.left - w - 10 + window.scrollX;
      if (x < 8) x = Math.max(8, r.left + window.scrollX);
      if (r.top + hh > window.innerHeight) y = Math.max(window.scrollY + 8, r.bottom + window.scrollY - hh);
      card.style.left = `${x}px`; card.style.top = `${y}px`;
      requestAnimationFrame(() => card && card.classList.add('on'));
    };
    const hide = () => { hideT = setTimeout(() => { if (card) { card.remove(); card = null; } }, 80); };
    anchor.addEventListener('mouseenter', show); anchor.addEventListener('mouseleave', hide);
    anchor.addEventListener('focusin', show); anchor.addEventListener('focusout', hide);
  };
})();
