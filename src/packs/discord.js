// Discord perks (1.4): Bitty Bot, for everyone who links Discord to their Bitty Buddies account and is in our server.
// Sprites face RIGHT; state = { pose: 'walk'|'idle'|'sit'|'sleep', frame: 0|1, blink: bool }
(function (root, pack) {
  if (typeof module === 'object' && module.exports) module.exports = pack;
  else (root.BBPacks = root.BBPacks || []).push(pack);
})(typeof self !== 'undefined' ? self : this, (function () {
  return {
    id: 'discord',
    name: 'Discord perks',
    perk: 'discord',   // unlocked by being in the Bitty Buddies Discord (with Discord linked to your account)
    items: {
      bittybot: {
        name: 'Bitty Bot', blurb: 'the Discord helper, out on your desktop', move: 'walk', speed: 32,
        draw(P, s) {
          const c = { shell: '#E8ECF2', shellS: '#B8C0CC', screen: '#2E345C', glow: '#6CBE4E', ant: '#3A3F4B', bulb: '#FFD84A', wheel: '#3A3F4B', hub: '#8A93A3' };
          const low = s.pose === 'sit' || s.pose === 'sleep', y = low ? 2 : 0, f = s.frame;
          P.r(7, 0 + y, 1, 2, c.ant); P.p(7, -1 + y + (f && s.pose !== 'sleep' ? 0 : 1), c.bulb);   // antenna
          P.r(3, 2 + y, 10, 7, c.shell); P.r(3, 8 + y, 10, 1, c.shellS); P.r(3, 2 + y, 1, 7, c.shellS);
          P.r(5, 3 + y, 7, 4, c.screen);
          if (s.pose === 'sleep' || s.blink) { P.r(7, 5 + y, 2, 1, c.glow); P.r(10, 5 + y, 1, 1, c.glow); }
          else { P.r(7, 4 + y, 1, 2, c.glow); P.r(10, 4 + y, 1, 2, c.glow); }
          P.r(8, 6 + y, 2, 1, c.glow);                               // a little smile
          P.r(4, 9 + y, 8, 2, c.shellS);                             // body
          P.p(2, 5 + y + (s.pose === 'walk' && f ? 1 : 0), c.shellS); P.p(13, 5 + y + (s.pose === 'walk' && !f ? 1 : 0), c.shellS);   // arms
          // wheels, turning when it rolls
          const spin = s.pose === 'walk' && f;
          P.r(4, 11 + y, 3, low ? 1 : 3, c.wheel); P.r(9, 11 + y, 3, low ? 1 : 3, c.wheel);
          if (!low) { P.p(spin ? 4 : 5, 12, c.hub); P.p(spin ? 10 : 11, 12, c.hub); }
        }
      }
    }
  };
})());
