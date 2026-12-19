// Monthly events (1.4): one limited buddy each month. Open Bitty Buddies at any time during that month
// and the buddy is yours for good. Miss the month and it's gone (until it comes round again, maybe).
// Sprites face RIGHT; state = { pose: 'walk'|'idle'|'sit'|'sleep', frame: 0|1, blink: bool }
(function (root, pack) {
  if (typeof module === 'object' && module.exports) module.exports = pack;
  else (root.BBPacks = root.BBPacks || []).push(pack);
})(typeof self !== 'undefined' ? self : this, (function () {
  const DARK = '#1B1B1B';
  const eye = (P, x, y, s, lid) => P.p(x, y, s.blink || s.pose === 'sleep' ? lid : DARK);

  return {
    id: 'events',
    name: 'Monthly events',
    events: true,   // each item's `month` (YYYY-MM) is when it can be claimed
    items: {
      popper: {
        name: 'Pop', blurb: 'party popper who throws confetti', move: 'hop', speed: 22, month: '2027-01', event: 'New Year',
        draw(P, s) {
          const c = { cone: '#F2A93B', coneS: '#C9822A', band: '#5AA8FF', face: '#FFF3D6', c1: '#FF5A8A', c2: '#5AD06A', c3: '#FFE066', c4: '#B07CFF' };
          const low = s.pose === 'sit' || s.pose === 'sleep', y = low ? 2 : 0;
          // a cone, point down, with a face
          P.r(4, 4 + y, 9, 2, c.cone); P.r(5, 6 + y, 7, 2, c.cone); P.r(6, 8 + y, 5, 2, c.cone); P.r(7, 10 + y, 3, 2, c.cone); P.r(8, 12 + y, 1, 1, c.coneS);
          P.r(4, 4 + y, 1, 2, c.coneS); P.r(5, 6 + y, 1, 2, c.coneS); P.r(6, 8 + y, 1, 2, c.coneS);
          P.r(5, 7 + y, 7, 1, c.band);
          P.r(7, 5 + y, 4, 2, c.face); eye(P, 9, 5 + y, s, c.coneS); P.p(10, 6 + y, '#E05A6A');
          P.r(8, 13, 1, 1, c.coneS);
          // confetti bursting from the top
          const f = s.frame;
          const bits = f ? [[3, 1, c.c1], [7, 0, c.c2], [11, 1, c.c3], [13, 3, c.c4], [5, 2, c.c3]] : [[4, 2, c.c4], [8, 1, c.c1], [12, 2, c.c2], [2, 3, c.c3], [10, 0, c.c4]];
          if (s.pose !== 'sleep') for (const [x, yy, col] of bits) P.p(x, yy + y, col);
        }
      },
      lovebird: {
        name: 'Lovey', blurb: 'pink lovebird with a heart on its chest', move: 'walk', speed: 30, month: '2027-02', event: 'Valentine’s',
        draw(P, s) {
          const c = { body: '#F59BC8', bodyS: '#D9709F', wing: '#E27DB0', beak: '#F2A93B', leg: '#C9822A', heart: '#E8394A', cheek: '#FFD1E3' };
          const low = s.pose === 'sit' || s.pose === 'sleep', y = low ? 2 : 0, step = s.pose === 'walk' && s.frame === 1;
          P.r(4, 6 + y, 8, 6, c.body); P.r(5, 5 + y, 6, 1, c.body); P.r(4, 11 + y, 8, 1, c.bodyS);
          P.r(9, 2 + y, 5, 5, c.body); P.r(10, 1 + y, 3, 1, c.body);   // head
          P.r(14, 4 + y, 2, 1, c.beak); P.p(14, 5 + y, c.beak);
          eye(P, 12, 3 + y, s, c.bodyS); P.p(11, 5 + y, c.cheek);
          P.r(4, 7 + y + (s.frame && s.pose === 'walk' ? 1 : 0), 4, 3, c.wing);   // wing
          P.r(2, 8 + y, 2, 2, c.bodyS); P.p(1, 9 + y, c.bodyS);                    // tail
          P.p(9, 8 + y, c.heart); P.p(11, 8 + y, c.heart); P.r(9, 9 + y, 3, 1, c.heart); P.p(10, 10 + y, c.heart);
          if (!low) { P.r(step ? 6 : 7, 12, 1, 2, c.leg); P.r(step ? 10 : 9, 12, 1, 2, c.leg); }
        }
      },
      chick: {
        name: 'Peep', blurb: 'spring chick still wearing its eggshell', move: 'hop', speed: 20, month: '2027-03', event: 'Spring hatch',
        draw(P, s) {
          const c = { fluff: '#FFE066', fluffS: '#E8C040', shell: '#FAF6EC', shellS: '#D9D2C0', beak: '#F08A1C', crack: '#B8AE96' };
          const low = s.pose === 'sit' || s.pose === 'sleep', y = low ? 1 : 0;
          P.r(5, 3 + y, 6, 5, c.fluff); P.r(6, 2 + y, 4, 1, c.fluff); P.p(8, 1 + y, c.fluffS);   // head tuft
          eye(P, 9, 4 + y, s, c.fluffS); P.r(11, 5 + y, 2, 1, c.beak);
          P.p(4, 6 + y + (s.frame && s.pose !== 'sleep' ? -1 : 0), c.fluffS);                   // flapping wing nub
          // bottom half of the eggshell, zig-zag top
          P.r(4, 8, 8, 5, c.shell); P.r(5, 13, 6, 1, c.shellS); P.r(4, 12, 1, 1, c.shellS);
          [[4, 7], [6, 7], [8, 7], [10, 7]].forEach(([x, yy]) => P.p(x, yy, c.shell));
          P.p(7, 10, c.crack); P.p(8, 11, c.crack);
        }
      },
      bloom: {
        name: 'Petal', blurb: 'flower sprite who leaves a trail of spring', move: 'walk', speed: 26, month: '2027-04', event: 'Blossom',
        draw(P, s) {
          const c = { petal: '#F06A8A', petalS: '#C94E6E', centre: '#FFD84A', skin: '#B9E59A', skinS: '#8CC56C', leaf: '#4E9A3C', leg: '#5E8A3A' };
          const low = s.pose === 'sit' || s.pose === 'sleep', y = low ? 2 : 0, step = s.pose === 'walk' && s.frame === 1;
          // petals around a face
          P.r(6, 0 + y, 4, 1, c.petal); P.r(4, 1 + y, 2, 3, c.petal); P.r(10, 1 + y, 2, 3, c.petal); P.r(6, 5 + y, 4, 1, c.petalS);
          P.r(5, 1 + y, 6, 4, c.skin); P.r(6, 2 + y, 4, 2, c.centre);
          eye(P, 9, 2 + y, s, c.skinS); P.p(9, 3 + y, '#E05A6A');
          P.r(7, 6 + y, 2, 5, c.leaf); P.r(5, 7 + y, 2, 1, c.leaf); P.r(9, 8 + y, 3, 1, c.leaf);   // stem body with leaves
          if (low) P.r(5, 13, 6, 1, c.leg);
          else { P.r(step ? 5 : 6, 11, 1, 3, c.leg); P.r(step ? 10 : 9, 11, 1, 3, c.leg); }
        }
      },
      pumpkin: {
        name: 'Gourdon', blurb: 'pumpkin head who loves a good fright', move: 'walk', speed: 24, month: '2027-10', event: 'Halloween',
        draw(P, s) {
          const c = { pump: '#F08A1C', pumpS: '#C46A12', stem: '#4E9A3C', glow: '#FFE066', cloak: '#3A2A4A', cloakS: '#281C34', boot: '#1E1E24' };
          const low = s.pose === 'sit' || s.pose === 'sleep', y = low ? 2 : 0, step = s.pose === 'walk' && s.frame === 1;
          P.r(4, 1 + y, 8, 6, c.pump); P.r(5, 0 + y, 6, 1, c.pump); P.r(4, 6 + y, 8, 1, c.pumpS); P.r(7, 1 + y, 1, 6, c.pumpS);
          P.r(8, -1 + y, 1, 2, c.stem);
          const lit = s.pose === 'sleep' ? c.pumpS : c.glow;
          P.p(9, 3 + y, lit); P.p(11, 3 + y, lit); P.r(8, 5 + y, 4, 1, lit); P.p(10, 4 + y, c.pumpS);
          P.r(5, 7 + y, 6, low ? 5 : 5, c.cloak); P.r(5, 7 + y, 1, 5, c.cloakS); P.r(4, 9 + y, 8, 1, c.cloak);
          if (!low) { P.r(step ? 5 : 6, 12, 2, 2, c.boot); P.r(step ? 9 : 8, 12, 2, 2, c.boot); }
        }
      }
    }
  };
})());
