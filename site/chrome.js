// The site's header (tabs) and footer, shared by every page.
// To add a page: make the .html file with <body data-page="yourid">, then add one line to TABS.
(() => {
  const DISCORD = 'https://discord.gg/aCHyjABJG7';
  const DOWNLOAD = 'https://github.com/Bitty-Buddies/bitty-buddies/releases/latest/download/Bitty-Buddies-Installer.exe';

  const TABS = [
    { id: 'home', label: 'Home', href: './' },
    { id: 'packs', label: 'Packs', href: 'packs.html' },
    { id: 'book', label: 'Buddy Book', href: 'buddybook.html' },
    { id: 'members', label: 'Members', href: 'members.html' },
    { id: 'account', label: 'Account', href: 'account.html' }
    // { id: 'faq', label: 'FAQ', href: 'faq.html' },
  ];
  const DONATE = 'https://www.paypal.me/BittyBuddies';
  const ELSEWHERE = [
    { label: 'Discord', href: DISCORD },
    { label: 'Donate with PayPal', href: DONATE }
  ];

  const page = document.body.dataset.page || '';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tab = t => `<a href="${t.href}"${t.id === page ? ' aria-current="page"' : ''}>${esc(t.label)}</a>`;
  const out = l => `<a href="${l.href}" rel="noopener">${esc(l.label)}</a>`;

  // ---------- header ----------
  const head = document.getElementById('site-header');
  if (head) {
    head.className = 'site-header';
    head.innerHTML = `
      <div class="bar">
        <a class="brand" href="./"><img src="icon.png" alt="" width="28" height="28">Bitty Buddies</a>
        <nav class="tabs" aria-label="Main">${TABS.map(tab).join('')}${ELSEWHERE.slice(0, 1).map(out).join('')}</nav>
        <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu-panel">Menu</button>
      </div>
      <nav class="menu-panel" id="menu-panel" aria-label="Main" hidden>
        ${TABS.map(tab).join('')}${ELSEWHERE.map(out).join('')}
      </nav>`;
    const btn = head.querySelector('.menu-btn');
    const panel = head.querySelector('.menu-panel');
    const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', () => { const open = panel.hidden; panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { close(); btn.focus(); } });
    matchMedia('(min-width: 1081px)').addEventListener('change', e => { if (e.matches) close(); });
  }

  // ---------- invite links: ?invite=CODE is remembered for the account page ----------
  try { const inv = new URLSearchParams(location.search).get('invite'); if (inv && /^[A-Za-z0-9]{6}$/.test(inv)) localStorage.setItem('bb-invite', inv.toUpperCase()); } catch { /* private mode */ }

  // ---------- sale banner (set in the Admin Tool) ----------
  // A strip under the header, and a "% off" tag on each pack in the sale (home page tiles and the packs page).
  (async () => {
    let sale = null;
    try { const r = await fetch('https://bitty-admin.reece-feetenby.workers.dev/app/sale'); if (r.ok) sale = (await r.json()).sale; } catch { return; }
    if (!sale || !head) return;
    const left = Math.max(0, Date.parse(sale.until) - Date.now()), days = Math.floor(left / 86400000), hrs = Math.floor(left / 3600000) % 24;
    const bar = document.createElement('a');
    bar.className = 'sale-bar'; bar.href = 'packs.html';
    const t = document.createElement('b'); t.textContent = sale.text;
    const w = document.createElement('span'); w.textContent = days ? `Ends in ${days} day${days === 1 ? '' : 's'}` : `Ends in ${hrs} hour${hrs === 1 ? '' : 's'}`;
    bar.append(t, w);
    head.after(bar);
    const tag = (host, pct) => { if (!host || host.querySelector('.sale-tag')) return; const s = document.createElement('span'); s.className = 'sale-tag'; s.textContent = `${pct}% off`; host.append(s); };
    const ready = () => {
      for (const [id, pct] of Object.entries(sale.packs || {})) {
        tag(document.querySelector(`#${CSS.escape(id)} .pack-card-head`), pct);
        const tile = document.querySelector(`a.wk-pack[href$="#${CSS.escape(id)}"] em`); tag(tile, pct);
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
  })();

  // ---------- footer ----------
  // The header script runs at the top of the page, before the footer exists, so wait for it.
  const footer = () => {
    const foot = document.getElementById('site-footer');
    if (!foot || foot.dataset.done) return;
    foot.dataset.done = '1';
    foot.classList.add('bedrock', 'site-footer');
    foot.innerHTML = `
      <div class="wrap foot-grid">
        <div class="foot-about">
          <a class="brand" href="./"><img src="icon.png" alt="" width="24" height="24">Bitty Buddies</a>
          <p>Tiny pixel pets for your Windows desktop. Free to download, with extra packs to unlock.</p>
          <a class="donate-btn" href="${DONATE}" rel="noopener" target="_blank">♥ Donate with PayPal</a>
          <p class="donate-note">Donations help fund Bitty Buddies, keep it going and could help bring it to the Play Store and App Store.</p>
        </div>
        <nav class="foot-col" aria-label="Pages"><h2>Pages</h2>${TABS.map(tab).join('')}</nav>
        <nav class="foot-col" aria-label="Community"><h2>Community</h2>${ELSEWHERE.map(out).join('')}</nav>
        <div class="foot-legal">
          <p>© 2026 Bitty Buddies. All rights reserved. The code is public to read, not to copy or re-upload. <a href="terms.html">Terms of use</a> · <a href="terms.html#cookies">Cookies</a> · <button type="button" class="linkish" data-cookie-settings>Cookie settings</button></p>
          <p>Privacy: the app sends an anonymous "+1" once a day so we can count users. No name, ID or files are sent, and you can turn it off in the tray menu. If you use “Report a problem…”, we only get what you type and, if you leave it ticked, basic app details like the version and your Windows version. If you make an account, we store your username, a scrambled copy of your password, and your Discord name and picture if you link Discord. You can delete your account at any time.</p>
        </div>
      </div>`;
  };
  footer();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', footer);

  // ---------- languages ----------
  // The same language engine as the app (js/i18n.js). It follows your browser's language unless you pick one
  // at the bottom of the page (remembered in this browser as bb-lang). Each page loads the words it needs.
  // The terms stay in English, with a note saying so.
  const WORDS = { home: 'home', packs: 'packs', account: 'account', book: 'book', members: 'book', terms: 'book' };
  (() => {
    const v = '202612240300';
    const files = ['js/i18n.js', 'js/i18n-ach.js', 'i18n/common.js'];
    if (WORDS[page]) files.push(`i18n/${WORDS[page]}.js`);
    let i = 0;
    const next = () => {
      if (i >= files.length) return ready();
      const s = document.createElement('script'); s.src = `${files[i++]}?v=${v}`; s.onload = next; s.onerror = next; document.head.appendChild(s);
    };
    const ready = () => {
      const B = window.BBI18N; if (!B) return;
      const go = () => {
        const lang = B.start();
        let saved = 'auto'; try { saved = localStorage.getItem('bb-lang') || 'auto'; } catch { /* private mode */ }
        const spot = document.querySelector('#site-footer .foot-about');
        if (spot && !spot.querySelector('.lang-pick')) {
          const wrap = document.createElement('label'); wrap.className = 'lang-pick';
          const cap = document.createElement('span'); cap.textContent = '🌐 ' + B.t('Language', lang);
          const sel = document.createElement('select'); sel.setAttribute('data-no-translate', '');
          sel.append(new Option(B.t('Same as my browser', lang), 'auto'));
          for (const [code, name] of Object.entries(B.LANGS)) sel.append(new Option(name, code));
          sel.value = saved;
          sel.addEventListener('change', () => {
            try { if (sel.value === 'auto') localStorage.removeItem('bb-lang'); else localStorage.setItem('bb-lang', sel.value); } catch { /* private mode */ }
            const u = new URL(location.href); u.searchParams.delete('lang'); location.href = u.toString();
          });
          wrap.append(cap, sel); spot.append(wrap);
        }
        if (page === 'terms' && lang !== 'en') {
          const h = document.querySelector('main h1, h1');
          if (h && !document.querySelector('.terms-lang-note')) { const n = document.createElement('p'); n.className = 'terms-lang-note'; n.textContent = 'These terms are in English, and the English version is the one that applies.'; h.after(n); }
        }
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    };
    next();
  })();

  // ---------- cookies and storage ----------
  // The site has no tracking or advertising cookies. Browser storage is only used to keep you
  // signed in (needed for accounts, so always allowed) and, if you say yes, to remember which
  // advent doors you've opened. Your choice is saved so the notice doesn't keep coming back.
  const CHOICE = 'bb-consent';
  const read = () => { try { return localStorage.getItem(CHOICE); } catch { return null; } };
  window.BB_EXTRAS_OK = () => read() === 'all';
  function choose(value) {
    try {
      localStorage.setItem(CHOICE, value);
      if (value !== 'all') Object.keys(localStorage).filter(k => k.startsWith('bb-advent-')).forEach(k => localStorage.removeItem(k));
    } catch { /* storage is off, so nothing is saved anyway */ }
    const bar = document.getElementById('cookie-bar');
    if (bar) bar.remove();
  }
  function showNotice() {
    if (document.getElementById('cookie-bar')) return;
    const bar = document.createElement('section');
    bar.id = 'cookie-bar';
    bar.className = 'cookie-bar';
    bar.setAttribute('aria-label', 'Cookies');
    bar.innerHTML = `
      <p><strong>Cookies on Bitty Buddies.</strong> We don't use tracking or advertising cookies. We only save what keeps you signed in, and, if you're happy, which advent doors you've opened. <a href="terms.html#cookies">What we save</a></p>
      <div class="cookie-actions">
        <button type="button" class="btn grass" data-choice="all">Accept</button>
        <button type="button" class="btn stone" data-choice="essential">Essential only</button>
      </div>`;
    bar.addEventListener('click', e => { const b = e.target.closest('[data-choice]'); if (b) choose(b.dataset.choice); });
    document.body.appendChild(bar);
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-cookie-settings]')) { document.getElementById('cookie-bar')?.remove(); showNotice(); document.querySelector('#cookie-bar button')?.focus(); } });
  const start = () => { if (!read()) showNotice(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
