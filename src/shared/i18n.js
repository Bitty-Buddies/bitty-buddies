// Languages for every part of Bitty Hub: 13 of them. Pages are written in English; this swaps any text (and
// placeholders, titles and labels) that matches an entry, including text added later, so page code doesn't change.
// "{0}"-style holes match anything, and whatever's in them is translated too if it's an entry.
// Each page adds its own entries with BBI18N.add({ 'English': [es, fr, de, it, pt, pl, nl, ru, tr, ja, ko, zh] }).
// The language comes from ?lang= on the page's address (set by the app from Settings → Language), else Windows.
// Also used by the app itself (Node) for its pop-ups and notifications: require it and call t(text, lang).
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.BBI18N = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  const LANGS = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano', pt: 'Português (Brasil)', pl: 'Polski', nl: 'Nederlands', ru: 'Русский', tr: 'Türkçe', ja: '日本語', ko: '한국어', zh: '简体中文' };
  const ORDER = ['es', 'fr', 'de', 'it', 'pt', 'pl', 'nl', 'ru', 'tr', 'ja', 'ko', 'zh'];
  const D = {};
  const cache = {};            // lang -> { table, patterns }
  function add(entries) { Object.assign(D, entries); for (const k of Object.keys(cache)) delete cache[k]; }
  const norm = l => { l = String(l || '').toLowerCase().slice(0, 2); return LANGS[l] ? l : 'en'; };
  function tables(lang) {
    if (cache[lang]) return cache[lang];
    const i = ORDER.indexOf(lang), table = new Map(), patterns = [];
    if (i >= 0) for (const [en, list] of Object.entries(D)) {
      const tr = list[i]; if (!tr) continue;
      if (/\{\d\}/.test(en)) {
        const order = [...en.matchAll(/\{(\d)\}/g)].map(m => Number(m[1]));
        const rx = new RegExp('^' + en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\d\\\}/g, '([\\s\\S]*?)') + '$');
        // Patterns with little fixed text ("{0} of {1}", "{0} min") only fill their holes with numbers or with text
        // that is itself translated, so they can't chop up ordinary sentences.
        const fixed = en.replace(/\{\d\}/g, '').replace(/[^A-Za-z]/g, '').length;
        const strict = fixed < 6 ? (fixed < 4 ? 2 : 1) : 0;   // 2: numbers only; 1: numbers or Names Like This
        patterns.push({ rx, order, tr, strict });
      } else table.set(en, tr);
    }
    patterns.sort((a, b) => b.rx.source.length - a.rx.source.length);
    return (cache[lang] = { table, patterns });
  }
  const NUM = /^[\s\d.,:%+\-–\/·×]*\d[\s\d.,:%+\-–\/·×hm]*$/;
  const NAME = /^[A-Z0-9][\w'’.-]*( [A-Z0-9][\w'’.-]*){0,3}$/;
  function t(s, lang = current) {
    lang = norm(lang);
    if (lang === 'en' || s == null) return s;
    const { table, patterns } = tables(lang);
    const raw = String(s), trim = raw.trim();
    if (!trim) return raw;
    if (table.has(trim)) return raw.replace(trim, table.get(trim));
    for (const p of patterns) {
      const m = p.rx.exec(trim); if (!m) continue;
      const vals = {}; let ok = true;
      p.order.forEach((n, k) => {
        const v = m[k + 1], tv = table.has(v) ? table.get(v) : t(v, lang);
        if (p.strict && tv === v && !NUM.test(v) && !(p.strict === 1 && NAME.test(v))) ok = false;
        vals[n] = tv;
      });
      if (!ok) continue;
      return raw.replace(trim, p.tr.replace(/\{(\d)\}/g, (_, n) => vals[n] ?? ''));
    }
    return raw;
  }
  let current = 'en';
  function pick() {
    try { const q = new URLSearchParams(location.search).get('lang'); if (q && q !== 'auto') return norm(q); } catch { /* not a page */ }
    try { const l = localStorage.getItem('bb-lang'); if (l && l !== 'auto') return norm(l); } catch { /* fine */ }
    return norm(typeof navigator !== 'undefined' ? navigator.language : 'en');
  }
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  // Sentences with links or bold words in them ("Press <b>Redeem</b> and paste it in") are looked up whole, with
  // the inline bits written as <0>…</0>, <1/> and so on, so the translation can put them in a different order.
  const INLINE = /^(A|B|STRONG|EM|I|U|S|CODE|KBD|SPAN|SMALL|MARK|SUP|SUB|TIME|BR|IMG|ABBR|BUTTON)$/;
  function block(el) {
    if (!el || el.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|PRE|SELECT|OPTION)$/.test(el.nodeName) || !el.firstElementChild) return false;
    if (el.closest('[data-no-translate]')) return false;
    let key = '', parts = [], words = false;
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { key += n.nodeValue; if (/[A-Za-z]{2}/.test(n.nodeValue)) words = true; }
      else if (n.nodeType === 1) {
        if (!INLINE.test(n.nodeName) || n.firstElementChild || n.hasAttribute('data-no-translate')) return false;
        const i = parts.length; parts.push(n);
        key += (n.nodeName === 'BR' || n.nodeName === 'IMG' || !n.textContent) ? `<${i}/>` : `<${i}>${n.textContent}</${i}>`;
      } else if (n.nodeType !== 8) return false;
    }
    if (!words) return false;
    key = key.replace(/\s+/g, ' ').trim();
    const tr = t(key); if (tr === key) return false;
    const out = [], rx = /<(\d+)>([\s\S]*?)<\/\1>|<(\d+)\/>/g; let last = 0, m;
    while ((m = rx.exec(tr))) {
      if (m.index > last) out.push(document.createTextNode(tr.slice(last, m.index)));
      const node = parts[Number(m[1] != null ? m[1] : m[3])];
      if (node) { if (m[1] != null && node.textContent !== m[2]) node.textContent = m[2]; out.push(node); }
      last = rx.lastIndex;
    }
    if (last < tr.length) out.push(document.createTextNode(tr.slice(last)));
    busy = true; el.replaceChildren(...out); busy = false;
    for (const n of parts) for (const a of ATTRS) { const v = n.getAttribute(a); if (v) { const tv = t(v); if (tv !== v) n.setAttribute(a, tv); } }
    return true;
  }
  let busy = false;
  function apply(root) {
    if (current === 'en' || !root) return;
    if (root.nodeType === 1) { const done = new Set(); for (const e of [root, ...root.querySelectorAll('*')]) { if (done.has(e.parentNode)) { done.add(e); continue; } if (block(e)) done.add(e); } }
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
    for (const n of nodes) { if (n.parentNode && /^(SCRIPT|STYLE|TEXTAREA|CODE|PRE)$/.test(n.parentNode.nodeName)) continue; if (n.parentNode && n.parentNode.closest && n.parentNode.closest('[data-no-translate]')) continue; const v = t(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
    const els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title],[aria-label],[alt]') : [];
    for (const e of [root, ...els]) if (e.getAttribute) for (const a of ATTRS) { const v = e.getAttribute(a); if (v) { const tv = t(v); if (tv !== v) e.setAttribute(a, tv); } }
  }
  function start(lang) {
    current = lang ? norm(lang) : pick();
    if (typeof document === 'undefined' || current === 'en') return current;
    document.documentElement.lang = current;
    apply(document.body);
    new MutationObserver(list => {
      if (busy) return;
      for (const m of list) {
        if (m.type === 'childList' && block(m.target)) continue;
        if (m.type === 'characterData') { if (m.target.parentNode && /^(TEXTAREA)$/.test(m.target.parentNode.nodeName)) continue; const v = t(m.target.nodeValue); if (v !== m.target.nodeValue) m.target.nodeValue = v; }
        else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); if (v) { const tv = t(v); if (tv !== v) m.target.setAttribute(m.attributeName, tv); } }
        else for (const n of m.addedNodes) { if (n.nodeType === 3) { if (n.parentNode && n.parentNode.closest && n.parentNode.closest('[data-no-translate],textarea')) continue; const v = t(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; } else if (n.nodeType === 1) apply(n); }
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    const ti = document.querySelector('title');
    const fix = () => { const v = t(document.title); if (v !== document.title) document.title = v; };
    fix(); if (ti) new MutationObserver(fix).observe(ti, { childList: true });
    return current;
  }
  return { LANGS, ORDER, add, t, start, norm, get lang() { return current; } };
});
