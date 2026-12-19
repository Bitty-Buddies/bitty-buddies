// Skin buddies (1.4): turns a 64x64 (or old 64x32) character skin file into a little front-facing buddy.
// Shared by the app (Node: reading the file), the overlay and the Control Centre (drawing it).
// A skin is kept as "parts": the face, a shortened body, arms and legs, as lists of colours (null = see-through).
(function (root, api) {
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BBSkin = api;
})(typeof self !== 'undefined' ? self : this, (function () {
  const SIZES = { head: [8, 8], body: [8, 6], armL: [2, 6], armR: [2, 6], legL: [4, 4], legR: [4, 4] };
  const HEX = /^#[0-9a-f]{6}$/i;

  // rgba: a function (x, y) -> [r, g, b, a] over the skin picture; h: 64 or 32.
  function partsFrom(rgba, h) {
    const modern = h === 64;
    const at = (x, y) => {
      const [r, g, b, a] = rgba(x, y);
      return a >= 128 ? '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('') : null;
    };
    // Pick a w x rows block from a part of the skin: cols and rows list which source pixels to use.
    const take = (ox, oy, cols, rows, over, mirror) => {
      const out = [];
      for (const ry of rows) for (let i = 0; i < cols.length; i++) {
        const cx = mirror ? cols[cols.length - 1 - i] : cols[i];
        let c = over && modern ? at(over[0] + cx, over[1] + ry) : null;   // the outer layer (hats, jackets) sits on top
        if (!c) c = at(ox + cx, oy + ry);
        out.push(c);
      }
      return out;
    };
    const R8 = [0, 1, 2, 3, 4, 5, 6, 7];
    const BODY_ROWS = [0, 2, 4, 6, 8, 10], ARM_ROWS = [0, 2, 4, 6, 9, 11], LEG_ROWS = [0, 4, 8, 11];
    const parts = {
      head: take(8, 8, R8, R8, [40, 8]),
      body: take(20, 20, R8, BODY_ROWS, [20, 36]),
      // the buddy faces you, so its right arm and leg are on your left
      armL: take(44, 20, [1, 2], ARM_ROWS, [44, 36]),
      armR: modern ? take(36, 52, [1, 2], ARM_ROWS, [52, 52]) : take(44, 20, [1, 2], ARM_ROWS, null, true),
      legL: take(4, 20, [0, 1, 2, 3], LEG_ROWS, [4, 36]),
      legR: modern ? take(20, 52, [0, 1, 2, 3], LEG_ROWS, [4, 52]) : take(4, 20, [0, 1, 2, 3], LEG_ROWS, null, true)
    };
    // A skin with no face at all isn't a skin.
    if (!parts.head.some(Boolean)) throw new Error('That picture doesn’t look like a skin: the face is empty.');
    return parts;
  }

  function valid(p) {
    if (!p || typeof p !== 'object') return false;
    return Object.entries(SIZES).every(([k, [w, h]]) => Array.isArray(p[k]) && p[k].length === w * h && p[k].every(v => v === null || (typeof v === 'string' && HEX.test(v))));
  }

  const dim = c => c && '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, '0')).join('');

  // An item definition the pack code understands (same shape as a pack's item).
  function makeItem(name, parts) {
    return {
      name, blurb: 'made from your skin', move: 'walk', speed: 34, w: 12, h: 19, feet: 18, skin: true,
      draw(P, s) {
        const low = s.pose === 'sit' || s.pose === 'sleep';
        const asleep = s.pose === 'sleep' || s.blink;
        const y0 = low ? 2 : 0;
        const blit = (list, w, x, y, rows, fx) => {
          for (let j = 0; j < list.length / w; j++) {
            if (rows && !rows.includes(j)) continue;
            const dy = rows ? rows.indexOf(j) : j;
            for (let i = 0; i < w; i++) { const c = list[j * w + i]; if (c) P.p(x + i, y + dy, fx ? fx(c, i, j) : c); }
          }
        };
        const step = s.pose === 'walk' && s.frame === 1;
        if (low) { blit(parts.legL, 4, 2, 16, [0, 3]); blit(parts.legR, 4, 6, 16, [0, 3]); }
        else if (step) { blit(parts.legL, 4, 2, 14, [0, 1, 3]); blit(parts.legR, 4, 6, 14); }
        else { blit(parts.legL, 4, 2, 14); blit(parts.legR, 4, 6, 14); }
        blit(parts.body, 8, 2, 8 + y0);
        blit(parts.armL, 2, 0, 8 + y0 + (step ? 1 : 0));
        blit(parts.armR, 2, 10, 8 + y0 + (s.pose === 'walk' && s.frame === 0 ? 1 : 0));
        // eyes are usually on face row 4: shut them (darker) when asleep or blinking
        blit(parts.head, 8, 2, y0, null, (c, i, j) => (asleep && j === 4 ? dim(c) : c));
      }
    };
  }

  return { partsFrom, makeItem, valid, SIZES };
})());
