// Bitty Buddies accounts: sign in or sign up (username + password, or Discord), then see
// and copy the licence keys an admin has added to the account. Talks to the Bitty Admin server.
(() => {
  const API = 'https://bitty-admin.reece-feetenby.workers.dev';
  const $ = id => document.getElementById(id);
  let token = null;
  let current = null;

  // The sign-in is remembered in this browser only. If storage is blocked, it lasts until the tab closes.
  const store = {
    get() { try { return localStorage.getItem('bb-account'); } catch { return null; } },
    set(v) { try { v ? localStorage.setItem('bb-account', v) : localStorage.removeItem('bb-account'); } catch { /* memory only */ } }
  };

  function say(text, good) {
    const m = $('msg');
    m.textContent = text || '';
    m.className = 'account-msg' + (good ? ' good' : '');
    m.hidden = !text;
  }

  async function call(path, method = 'GET', body) {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    let res;
    try { res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
    catch { throw new Error("Couldn't reach the account server. Check you're online, or see the Status page."); }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token) { signOutLocal(); }
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }

  const busy = async (btn, fn) => {
    btn.disabled = true;
    try { await fn(); } catch (e) { say(e.message); } finally { btn.disabled = false; }
  };

  // ---------- views ----------
  function showSignedOut() {
    current = null;
    $('signed-in').hidden = true;
    $('signed-out').hidden = false;
    $('account-lede').hidden = false;
  }

  // Achievements from the app (1.4+), with the Buddy Bucks backup.
  function showAchievements() {
    const A = window.BBAchievements;
    if (!A) return;
    call('/account/bucks').then(b => {
      const got = ((b.wallet || {}).app || {}).achievements || {};
      const n = Object.keys(got).filter(k => A.BY_ID[k]).length;
      document.getElementById('ach-count').textContent = n ? `${n} of ${A.LIST.length} unlocked.` : 'None yet. Open the Bitty Buddies app while signed in and they\'ll show here.';
      const ul = document.getElementById('ach-list'); ul.textContent = '';
      for (const a of A.view(got)) {
        const li = document.createElement('li'); if (a.locked) li.className = 'locked';
        const i = document.createElement('span'); i.setAttribute('aria-hidden', 'true'); i.textContent = a.icon;
        const t = document.createElement('div'); const bb = document.createElement('b'); bb.textContent = a.name; const d = document.createElement('small'); d.textContent = a.at ? `${a.desc} · ${new Date(a.at).toLocaleDateString('en-GB')}` : a.desc;
        t.append(bb, d); li.append(i, t); ul.appendChild(li);
      }
      document.getElementById('ach-panel').hidden = false;
      // Badge strip on the profile card: the 3 most recent and the total, same as in Bitty Hub.
      const strip = document.getElementById('p-ach'); strip.textContent = '';
      const recent = Object.keys(got).filter(k => A.BY_ID[k]).sort((x, y) => (got[y] || 0) - (got[x] || 0));
      if (recent.length) {
        for (const k of recent.slice(0, 3)) { const i = document.createElement('span'); i.className = 'ach-icon'; i.textContent = A.BY_ID[k].icon; i.title = A.BY_ID[k].name; i.setAttribute('aria-hidden', 'true'); strip.appendChild(i); }
        const n = document.createElement('span'); n.className = 'ach-n'; n.textContent = String(recent.length); strip.appendChild(n);
        strip.setAttribute('role', 'img'); strip.setAttribute('aria-label', `${recent.length} achievements, latest: ${recent.slice(0, 3).map(k => A.BY_ID[k].name).join(', ')}`);
        strip.hidden = false;
      } else strip.hidden = true;
    }).catch(() => {});
  }
  function render(data) {
    showAchievements();
    current = data;
    const u = data.user;
    $('signed-out').hidden = true;
    $('signed-in').hidden = false;
    $('account-lede').hidden = true;
    $('must-change').hidden = !u.mustChange;

    $('p-name').textContent = u.discord ? u.discord.name : u.username;
    $('p-sub').textContent = `@${u.username}` + (u.created ? ` · joined ${new Date(u.created).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` : '');
    BBAvatar($('p-avatar'), lookOf(u));
    showBanner(u.look && u.look.banner, imgOf(u, u.look && u.look.bannerImg));

    const pb = $('p-badges');
    pb.textContent = '';
    for (const id of u.shownBadges || []) { const b = (data.badges || []).find(x => x.id === id); if (b) pb.appendChild(BBBadge(b)); }
    $('show-me').checked = !u.hidden;

    // Invite a friend
    const inv = data.invite;
    $('invite').hidden = !inv;
    if (inv) {
      $('inv-code').textContent = inv.code; $('inv-reward').textContent = inv.reward;
      $('inv-count').textContent = inv.count ? `${inv.count} friend${inv.count === 1 ? '' : 's'} joined with your code.` : 'No one has used your code yet.';
      $('inv-by').hidden = !inv.by;
      if (inv.by) $('inv-by').textContent = inv.by.paid ? `You joined with ${inv.by.username}'s invite. Thanks!` : `You used ${inv.by.username}'s invite. Your Buddy Bucks arrive once you've played Bitty Hub on your computer.`;
      $('inv-form').hidden = !inv.canUse;
      let saved = ''; try { saved = localStorage.getItem('bb-invite') || ''; } catch { /* fine */ }
      if (inv.canUse && saved && saved !== inv.code && !$('inv-in').value) $('inv-in').value = saved;
      $('inv-copy').onclick = async () => {
        const link = `${location.origin}/?invite=${inv.code}`;
        try { await navigator.clipboard.writeText(`Get Bitty Buddies free and use my invite code ${inv.code} for ${inv.reward} Buddy Bucks: ${link}`); say('Invite copied! Paste it to a friend.', true); } catch { say(`Your invite link: ${link}`, true); }
      };
    }
    const devs = data.devices || [], dl = $('dev-list');
    dl.textContent = '';
    $('dev-limit').textContent = data.deviceLimit || 2;
    $('no-devices').hidden = devs.length > 0;
    const DST = { ok: 'Allowed', pending: 'Waiting for a ticket', blocked: 'Blocked' };
    for (const d of devs) {
      const li = document.createElement('li');
      li.className = 'key-item' + (d.status === 'ok' ? '' : ' revoked');
      const top = document.createElement('div'); top.className = 'key-top';
      const name = document.createElement('strong'); name.textContent = `💻 ${d.name}`;
      const st = document.createElement('span'); st.className = 'key-state'; st.textContent = DST[d.status] || d.status;
      top.append(name, st);
      const when = document.createElement('p'); when.className = 'note';
      when.textContent = `Added ${new Date(d.first).toLocaleDateString()} · last used ${new Date(d.last).toLocaleDateString()}`;
      li.append(top, when); dl.appendChild(li);
    }

    const list = $('keys');
    list.textContent = '';
    $('no-keys').hidden = data.keys.length > 0;
    for (const k of data.keys) {
      const li = document.createElement('li');
      li.className = 'key-item' + (k.revoked ? ' revoked' : '');
      const top = document.createElement('div');
      top.className = 'key-top';
      const name = document.createElement('strong');
      name.textContent = k.packNames.join(', ');
      const state = document.createElement('span');
      state.className = 'key-state';
      state.textContent = k.revoked ? 'Cancelled' : 'Active';
      top.append(name, state);
      const row = document.createElement('div');
      row.className = 'key-row';
      const field = document.createElement('input');
      field.readOnly = true; field.value = k.key; field.setAttribute('aria-label', `Licence key for ${k.packNames.join(', ')}`);
      field.addEventListener('focus', () => field.select());
      const copy = document.createElement('button');
      copy.type = 'button'; copy.className = 'btn grass small'; copy.textContent = 'Copy';
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(k.key); } catch { field.select(); document.execCommand('copy'); }
        copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy'; }, 1800);
      });
      row.append(field, copy);
      const meta = document.createElement('p');
      meta.className = 'key-meta';
      meta.textContent = `Key ${k.id}` + (k.created ? ` · added ${new Date(k.created).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : '') +
        (k.revoked ? ' · This key has been cancelled. Ask on the Discord if you think that’s a mistake.' : '');
      li.append(top, row, meta);
      list.appendChild(li);
    }

    $('discord-state').textContent = u.discord ? `Linked as @${u.discord.username}` : 'Not linked. Link it to sign in with one click.';
    $('discord-link').hidden = !!u.discord;
    $('discord-unlink').hidden = !u.discord;
    $('steam-state').textContent = u.steam ? `Linked${u.steam.name ? ` as ${u.steam.name}` : ''}. Perk: the Steam linked badge and the Gamer cap in the app.` : 'Link it for the Steam linked badge and the Gamer cap in the app.';
    $('steam-link').hidden = !!u.steam;
    $('steam-unlink').hidden = !u.steam;
    $('pw-title').textContent = u.mustChange ? 'Set a new password' : u.hasPassword ? 'Change password' : 'Add a password';
    document.querySelector('.pw-current').hidden = !u.hasPassword;
    $('pw-current').required = !!u.hasPassword;
    document.querySelector('.pw-current').firstChild.textContent = u.mustChange ? 'Temporary password ' : 'Current password ';
  }

  // ---------- picture picker ----------
  const BGS = ['#8FCBF0', '#6CBE4E', '#F2A93B', '#E0518E', '#8E5BD8', '#2E345C', '#C8392F', '#EEF3F7', '#2FA58B', '#7C573A'];
  const PAID = { fantasy: 'fantasy', serverroom: 'serverroom', outbreak: 'outbreak' };   // pack -> licence pack needed
  const imgOf = (u, id) => id ? `${API}/img/${id}` : null;
  const modeOf = look => look.avatar || (look.useDiscord === false ? 'pet' : 'discord');
  const lookOf = (u, look = u.look || {}) => {
    const mode = modeOf(look);
    return { username: u.username, pet: look.pet || null, bg: look.bg || null,
      avatar: mode === 'upload' && look.avatarImg ? imgOf(u, look.avatarImg) : mode === 'discord' && u.discord && u.discord.avatar ? u.discord.avatar : null };
  };
  // Uploads go straight to the account (raw file, not JSON).
  async function upload(kind, file) {
    if (!file) return;
    const limit = kind === 'avatar' ? 1 : 3;
    if (file.size > limit * 1048576) throw new Error(`That file is too big. The limit is ${limit} MB.`);
    let res;
    try { res = await fetch(`${API}/account/image?kind=${kind}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': file.type || 'application/octet-stream' }, body: file }); }
    catch { throw new Error("Couldn't reach the account server. Check you're online."); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'That upload didn’t work.');
    return data;
  }
  let draft = null;
  // The banner shows behind the profile card at the top of the account page.
  function showBanner(id, img) {
    const el = $('p-banner'), b = (window.BBBanners || {})[id] || (window.BBBanners || {}).meadow;
    if (!el) return;
    if (id === 'custom' && img) { el.style.background = `center / cover no-repeat url("${img}")`; return; }
    if (b) el.style.background = b.css;
  }
  function openPicker() {
    const u = current.user;
    const owned = new Set(current.keys.filter(k => !k.revoked).flatMap(k => k.packs));
    const L = u.look || {};
    draft = { pet: L.pet || null, bg: L.bg || BGS[0], banner: L.banner || 'meadow', avatar: modeOf(L), avatarImg: L.avatarImg || null, bannerImg: L.bannerImg || null, hoverImg: L.hoverImg || null };
    if (draft.avatar === 'discord' && !(u.discord && u.discord.avatar)) draft.avatar = 'pet';
    const bn = $('pk-banners'); bn.textContent = '';
    for (const [id, b0] of Object.entries(window.BBBanners || {})) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'banner-pick'; b.style.background = b0.css; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', b0.name); b.title = b0.name; b.dataset.banner = id;
      b.onclick = () => { draft.banner = id; sync(); };
      bn.appendChild(b);
    }
    if (draft.bannerImg) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'banner-pick'; b.style.background = `center / cover no-repeat url("${imgOf(u, draft.bannerImg)}")`; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', 'My banner'); b.title = 'My banner'; b.dataset.banner = 'custom';
      b.onclick = () => { draft.banner = 'custom'; sync(); };
      bn.appendChild(b);
    }
    $('pk-mode-discord-row').hidden = !(u.discord && u.discord.avatar);
    const pets = $('pk-pets'); pets.textContent = '';
    let anyLocked = false;
    for (const pack of window.BBPacks || []) {
      if (!['critters', 'fantasy', 'serverroom', 'outbreak'].includes(pack.id)) continue;
      for (const [key, item] of Object.entries(pack.items)) {
        if ((item.kind || 'pet') !== 'pet') continue;
        const id = `${pack.id}/${key}`;
        const locked = PAID[pack.id] && !owned.has(PAID[pack.id]);
        anyLocked = anyLocked || locked;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'pet-pick' + (locked ? ' locked' : ''); b.setAttribute('role', 'radio');
        b.setAttribute('aria-label', item.name + (locked ? ' (comes with a paid pack)' : ''));
        b.title = locked ? `${item.name} comes with ${pack.name}` : item.name;
        b.disabled = locked;
        const c = BBPetCanvas(id); if (c) b.appendChild(c);
        if (locked) { const l = document.createElement('span'); l.className = 'lock-tag'; l.textContent = '🔒'; b.appendChild(l); }
        b.onclick = () => { draft.pet = id; draft.avatar = 'pet'; sync(); };
        b.dataset.id = id;
        pets.appendChild(b);
      }
    }
    $('pk-locked-note').hidden = !anyLocked;
    const sw = $('pk-bgs'); sw.textContent = '';
    for (const bg of BGS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.style.background = bg; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `Background ${bg}`); b.dataset.bg = bg;
      b.onclick = () => { draft.bg = bg; if (!draft.pet) draft.pet = 'critters/pup'; draft.avatar = 'pet'; sync(); };
      sw.appendChild(b);
    }
    $('picker').hidden = false;
    sync();
    $('picker').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function sync() {
    const u = current.user;
    if (draft.avatar === 'upload' && !draft.avatarImg) draft.avatar = 'pet';
    BBAvatar($('pk-preview'), lookOf(u, draft.avatar === 'pet' && !draft.pet ? { ...draft, pet: 'critters/pup' } : draft));
    for (const r of document.querySelectorAll('input[name="pk-mode"]')) r.checked = r.value === draft.avatar;
    $('pk-mode-upload').disabled = !draft.avatarImg; $('pk-mode-upload').parentElement.title = draft.avatarImg ? '' : 'Upload a picture first';
    $('pk-pet-box').hidden = draft.avatar !== 'pet';
    for (const b of $('pk-pets').children) b.setAttribute('aria-checked', String(b.dataset.id === draft.pet));
    for (const b of $('pk-bgs').children) b.setAttribute('aria-checked', String(b.dataset.bg.toUpperCase() === String(draft.bg).toUpperCase()));
    $('pk-bg-any').value = /^#[0-9a-f]{6}$/i.test(draft.bg) ? draft.bg.toLowerCase() : '#8fcbf0';
    for (const b of $('pk-banners').children) b.setAttribute('aria-checked', String(b.dataset.banner === draft.banner));
    $('inv-form').addEventListener('submit', e => { e.preventDefault(); const b = e.submitter || $('inv-form').querySelector('button'); busy(b, async () => { const d = await call('/account/invite/use', 'POST', { code: $('inv-in').value }); try { localStorage.removeItem('bb-invite'); } catch { /* fine */ } render(d); say(d.message, true); }); });
  $('pk-clear-banner').hidden = !draft.bannerImg; $('pk-clear-hover').hidden = !draft.hoverImg;
    const hp = $('pk-hover-preview'); hp.hidden = !draft.hoverImg; if (draft.hoverImg) hp.style.backgroundImage = `url("${imgOf(u, draft.hoverImg)}")`;
    showBanner(draft.banner, imgOf(u, draft.bannerImg));
  }
  // An upload saves at once; the picker then shows it, keeping the other choices in progress.
  const afterUpload = (d, kind) => {
    const keep = { ...draft }; render(d); const L = d.user.look || {};
    draft = { ...keep, avatarImg: L.avatarImg || null, bannerImg: L.bannerImg || null, hoverImg: L.hoverImg || null };
    if (kind === 'avatar') draft.avatar = 'upload';
    if (kind === 'banner') draft.banner = 'custom';
    openPickerKeep(); say(d.message, true);
  };
  function openPickerKeep() { const d0 = draft; openPicker(); draft = { ...draft, ...d0 }; sync(); }
  for (const kind of ['avatar', 'banner', 'hover']) {
    $(`pk-up-${kind}`).addEventListener('change', e => { const inp = e.currentTarget, f = inp.files[0]; inp.value = ''; busy(inp.parentElement, async () => afterUpload(await upload(kind, f), kind)); });
  }
  for (const r of document.querySelectorAll('input[name="pk-mode"]')) r.addEventListener('change', () => { draft.avatar = r.value; if (r.value === 'pet' && !draft.pet) draft.pet = 'critters/pup'; sync(); });
  $('pk-bg-any').addEventListener('input', e => { draft.bg = e.currentTarget.value.toUpperCase(); if (!draft.pet) draft.pet = 'critters/pup'; draft.avatar = 'pet'; sync(); });
  $('pk-clear-banner').addEventListener('click', e => busy(e.currentTarget, async () => { const d = await call('/account/look', 'POST', { pet: draft.pet || undefined, bg: draft.bg, banner: draft.banner === 'custom' ? 'meadow' : draft.banner, avatar: draft.avatar, clear: ['banner'] }); draft.bannerImg = null; if (draft.banner === 'custom') draft.banner = 'meadow'; render(d); openPickerKeep(); }));
  $('pk-clear-hover').addEventListener('click', e => busy(e.currentTarget, async () => { const d = await call('/account/look', 'POST', { pet: draft.pet || undefined, bg: draft.bg, banner: draft.banner, avatar: draft.avatar, clear: ['hover'] }); draft.hoverImg = null; render(d); openPickerKeep(); }));
  $('pic-open').addEventListener('click', openPicker);
  $('pk-cancel').addEventListener('click', () => { $('picker').hidden = true; });
  $('pk-save').addEventListener('click', e => busy(e.currentTarget, async () => {
    const d = await call('/account/look', 'POST', { pet: draft.pet || undefined, bg: draft.bg, banner: draft.banner, avatar: draft.avatar });
    $('picker').hidden = true; render(d); say(d.message, true);
  }));

  function signOutLocal() { token = null; store.set(null); showSignedOut(); }

  // ---------- sign in / sign up ----------
  const tabs = { in: [$('tab-in'), $('form-in')], up: [$('tab-up'), $('form-up')] };
  const pick = which => {
    for (const [k, [tab, form]] of Object.entries(tabs)) { tab.setAttribute('aria-selected', String(k === which)); form.hidden = k !== which; }
    say('');
  };
  $('tab-in').addEventListener('click', () => pick('in'));
  $('tab-up').addEventListener('click', () => pick('up'));
  $('discord-signin').href = `${API}/account/discord?for=web`;

  $('form-in').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.submitter || $('form-in').querySelector('button'), async () => {
      const d = await call('/account/login', 'POST', { username: $('in-user').value, password: $('in-pass').value });
      token = d.token; store.set(token); $('in-pass').value = ''; say(''); render(d);
    });
  });
  $('form-up').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.submitter || $('form-up').querySelector('button'), async () => {
      const d = await call('/account/signup', 'POST', { username: $('up-user').value, password: $('up-pass').value });
      token = d.token; store.set(token); $('up-pass').value = ''; say('Account created. Welcome!', true); render(d);
    });
  });

  // ---------- signed-in actions ----------
  $('sign-out').addEventListener('click', e => busy(e.currentTarget, async () => {
    try { await call('/account/logout', 'POST'); } catch { /* sign out locally anyway */ }
    signOutLocal(); say('Signed out.', true);
  }));
  $('discord-link').addEventListener('click', e => busy(e.currentTarget, async () => {
    const d = await call('/account/discord/link', 'POST');
    location.href = d.url;
  }));
  $('show-me').addEventListener('change', e => {
    const box = e.currentTarget;
    busy(box, async () => { const d = await call('/account/visibility', 'POST', { hidden: !box.checked }); render(d); say(d.message, true); });
  });
  $('steam-link').addEventListener('click', e => busy(e.currentTarget, async () => { const d = await call('/account/steam/link', 'POST'); location.href = d.url; }));
  $('steam-unlink').addEventListener('click', e => busy(e.currentTarget, async () => { const d = await call('/account/steam/unlink', 'POST'); render(d); say(d.message, true); }));
  $('discord-unlink').addEventListener('click', e => busy(e.currentTarget, async () => {
    const d = await call('/account/discord/unlink', 'POST');
    render(d); say(d.message, true);
  }));
  $('pw-form').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.submitter || $('pw-form').querySelector('button'), async () => {
      const d = await call('/account/password', 'POST', { current: $('pw-current').value, next: $('pw-next').value });
      $('pw-current').value = ''; $('pw-next').value = '';
      render(d); say(d.message, true);
    });
  });
  $('redeem-form').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.submitter || $('redeem-form').querySelector('button'), async () => {
      const d = await call('/account/redeem', 'POST', { code: $('redeem-code').value });
      $('redeem-code').value = '';
      render(d);
      say(d.again ? `That code was already redeemed. Your ${d.packNames.join(', ')} key is below.`
                  : `Thank you! Your ${d.packNames.join(', ')} key is below. If you're signed in to the app, it unlocks by itself.`, true);
    });
  });
  $('del-form').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.submitter || $('del-form').querySelector('button'), async () => {
      const d = await call('/account/delete', 'POST', { confirm: $('del-confirm').value });
      signOutLocal(); say(d.message, true);
    });
  });

  // ---------- start ----------
  // Coming back from Discord: the server puts the sign-in (or an error) after the # in the address.
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.has('token') || hash.has('error') || hash.has('steam')) history.replaceState(null, '', location.pathname);
  if (hash.get('error')) say(hash.get('error'));
  if (hash.get('steam') === 'linked') say('Steam is linked. Your badge and the Gamer cap are on their way.', true);
  token = hash.get('token') || store.get();
  if (hash.get('token')) store.set(token);

  if (!token) { showSignedOut(); return; }
  call('/account/me').then(render).catch(e => { if (token) say(e.message); else showSignedOut(); });
})();
