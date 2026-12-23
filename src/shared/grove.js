// The Grove: what Bitty Focus grows. Focusing, finishing tasks, ticking habits and catching fish earn growth;
// growth levels up the grove, and each level unlocks something for Bitty Farm's grove (animals, village
// buildings, treehouse looks, outfits for your buddies, better fishing rods and more). Shared by Bitty Focus
// (which earns it) and Bitty Farm (which shows it). All the art is drawn here, in code.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.BBGrove = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  // ---------- growth ----------
  const EARN = { minute: 1, clean: 10, task: 8, habit: 5, goal: 25, fish: 10, allHabits: 15 };
  const need = l => 20 + 6 * l;                                   // growth from level l to l+1
  function levelOf(g) { let l = 1, left = Math.max(0, g); while (left >= need(l)) { left -= need(l); l++; } return { level: l, into: left, need: need(l) }; }

  // ---------- what each level unlocks (in order) ----------
  const ANIMALS = {
    chicken: { name: 'Chicken', body: '#FFFFFF', shade: '#DDD6C8', accent: '#E0453A', leg: '#F2A93B', shape: 'bird' },
    rabbit: { name: 'Rabbit', body: '#C8B49A', shade: '#A38F76', accent: '#F4D4D4', leg: '#A38F76', shape: 'rabbit' },
    sheep: { name: 'Sheep', body: '#F4F1E8', shade: '#D8D2C2', accent: '#3A3A3A', leg: '#3A3A3A', shape: 'fluffy' },
    duck: { name: 'Duck', body: '#F7D44A', shade: '#D9B12A', accent: '#F28C28', leg: '#F28C28', shape: 'bird' },
    pig: { name: 'Pig', body: '#F2A7B5', shade: '#D98799', accent: '#C9667A', leg: '#D98799', shape: 'round' },
    hedgehog: { name: 'Hedgehog', body: '#8A6A4A', shade: '#5E4630', accent: '#E8CFA6', leg: '#5E4630', shape: 'spiky' },
    goat: { name: 'Goat', body: '#E6E0D4', shade: '#BDB4A3', accent: '#8A7A64', leg: '#6E6250', shape: 'horned' },
    squirrel: { name: 'Squirrel', body: '#C2622D', shade: '#94461C', accent: '#F2D3B0', leg: '#94461C', shape: 'squirrel' },
    cow: { name: 'Cow', body: '#FFFFFF', shade: '#2E2E2E', accent: '#F2B5C0', leg: '#2E2E2E', shape: 'spotted' },
    snail: { name: 'Snail', body: '#E5C79A', shade: '#B36B3A', accent: '#7A3F1E', leg: '#E5C79A', shape: 'snail' },
    deer: { name: 'Deer', body: '#B87A45', shade: '#8C5A30', accent: '#F4E6D0', leg: '#6E4524', shape: 'horned' },
    goose: { name: 'Goose', body: '#ECECEC', shade: '#BDBDBD', accent: '#F28C28', leg: '#F28C28', shape: 'bird' },
    turtle: { name: 'Turtle', body: '#6DAE5A', shade: '#3F7A34', accent: '#A07A3A', leg: '#6DAE5A', shape: 'turtle' },
    alpaca: { name: 'Alpaca', body: '#EBD9BC', shade: '#CDB58F', accent: '#3A3A3A', leg: '#CDB58F', shape: 'fluffy' },
    redpanda: { name: 'Red panda', body: '#C4502A', shade: '#7A2E16', accent: '#F4E6D0', leg: '#3A2216', shape: 'squirrel' },
    capybara: { name: 'Capybara', body: '#9C7450', shade: '#76553A', accent: '#5A4030', leg: '#76553A', shape: 'round' },
    fox: { name: 'Fox', body: '#E9792B', shade: '#B9581A', accent: '#FFFFFF', leg: '#3A2216', shape: 'squirrel' },
    owl: { name: 'Owl', body: '#9A7A56', shade: '#6E5638', accent: '#F2C14E', leg: '#F2A93B', shape: 'bird' },
    panda: { name: 'Panda', body: '#FFFFFF', shade: '#222222', accent: '#222222', leg: '#222222', shape: 'round' },
    unicorn: { name: 'Unicorn', body: '#FFFFFF', shade: '#E2D8F2', accent: '#F2C14E', leg: '#E2D8F2', shape: 'horned', magic: true }
  };
  const BUILDINGS = {
    bench: { name: 'Bench', w: 12 }, well: { name: 'Well', w: 12 }, flowers: { name: 'Flower beds', w: 14 }, cottage: { name: 'Cottage', w: 18 },
    lamps: { name: 'Lampposts', w: 6 }, beehive: { name: 'Beehive', w: 8 }, bakery: { name: 'Bakery', w: 18 }, campfire: { name: 'Campfire', w: 10 },
    market: { name: 'Market stall', w: 16 }, greenhouse: { name: 'Greenhouse', w: 18 }, mushroomhouse: { name: 'Mushroom house', w: 14 },
    fountain: { name: 'Fountain', w: 14 }, library: { name: 'Library', w: 18 }, bridge: { name: 'Bridge', w: 18 }, belltower: { name: 'Bell tower', w: 12 },
    windchimes: { name: 'Wind chimes', w: 6 }, observatory: { name: 'Observatory', w: 16 }
  };
  const TREEHOUSES = {
    oak: { name: 'Oak treehouse', leaf: '#4FA83A', leaf2: '#3C8A2C', trunk: '#7C573A', wall: '#B8875A', roof: '#8C3A2A' },
    blossom: { name: 'Blossom treehouse', leaf: '#F4A6C8', leaf2: '#E07FA8', trunk: '#6E4A32', wall: '#F4E6D0', roof: '#C9667A' },
    autumn: { name: 'Autumn treehouse', leaf: '#E8892B', leaf2: '#C4502A', trunk: '#6E4A32', wall: '#C9A06A', roof: '#7A2E16' },
    snowy: { name: 'Snowy treehouse', leaf: '#EAF4FA', leaf2: '#9FC5DA', trunk: '#5A4030', wall: '#B8875A', roof: '#3C74E0' },
    mushroom: { name: 'Mushroom treehouse', leaf: '#D9453A', leaf2: '#B32F26', trunk: '#F4E6D0', wall: '#F4E6D0', roof: '#B32F26', dots: true },
    lantern: { name: 'Lantern treehouse', leaf: '#2F6B4A', leaf2: '#1F4A33', trunk: '#4A3424', wall: '#6E4A32', roof: '#2E345C', glow: true },
    crystal: { name: 'Crystal treehouse', leaf: '#8FE3F0', leaf2: '#56B8D6', trunk: '#6E5A9A', wall: '#C7B8F0', roof: '#6E5A9A', glow: true },
    candy: { name: 'Candy treehouse', leaf: '#FFB3D9', leaf2: '#9BE1C9', trunk: '#F4E6D0', wall: '#FFFFFF', roof: '#E04A7A' }
  };
  const OUTFITS = {
    strawhat: { name: 'Straw hat' }, beanie: { name: 'Beanie' }, flowercrown: { name: 'Flower crown' }, cap: { name: 'Cap' },
    headphones: { name: 'Headphones' }, bow: { name: 'Bow' }, party: { name: 'Party hat' }, gradcap: { name: 'Graduation cap' },
    wizard: { name: 'Wizard hat' }, witch: { name: 'Witch hat' }, tophat: { name: 'Top hat' }, santa: { name: 'Santa hat' },
    viking: { name: 'Viking helmet' }, crown: { name: 'Crown' }, halo: { name: 'Halo' }, frog: { name: 'Frog hat' }
  };
  const RODS = { rod1: { name: 'Sturdy rod', bonus: 1 }, rod2: { name: 'Lucky rod', bonus: 2 }, rod3: { name: 'Golden rod', bonus: 3 } };
  const PERKS = { bait: { name: 'Bait box', desc: '+1 bait for every focus session' }, sounds: { name: 'Ambient sound: campfire' }, weather: { name: 'Weather in your grove' } };

  // Level 2 onwards, one thing per level. After the list runs out, every level is a bonus chest (Buddy Bucks).
  const TRACK = [
    ['animal', 'chicken'], ['outfit', 'strawhat'], ['building', 'bench'], ['animal', 'rabbit'], ['building', 'well'], ['outfit', 'beanie'],
    ['treehouse', 'blossom'], ['animal', 'sheep'], ['building', 'flowers'], ['rod', 'rod1'], ['outfit', 'flowercrown'], ['animal', 'duck'],
    ['building', 'cottage'], ['outfit', 'cap'], ['animal', 'pig'], ['building', 'lamps'], ['treehouse', 'autumn'], ['animal', 'hedgehog'],
    ['outfit', 'headphones'], ['building', 'beehive'], ['animal', 'goat'], ['perk', 'bait'], ['outfit', 'bow'], ['building', 'bakery'],
    ['animal', 'squirrel'], ['treehouse', 'snowy'], ['outfit', 'party'], ['building', 'campfire'], ['animal', 'cow'], ['rod', 'rod2'],
    ['outfit', 'gradcap'], ['building', 'market'], ['animal', 'snail'], ['treehouse', 'mushroom'], ['outfit', 'wizard'], ['building', 'greenhouse'],
    ['animal', 'deer'], ['perk', 'weather'], ['outfit', 'witch'], ['building', 'mushroomhouse'], ['animal', 'goose'], ['treehouse', 'lantern'],
    ['outfit', 'tophat'], ['building', 'fountain'], ['animal', 'turtle'], ['outfit', 'santa'], ['building', 'library'], ['animal', 'alpaca'],
    ['treehouse', 'candy'], ['outfit', 'viking'], ['building', 'bridge'], ['animal', 'redpanda'], ['rod', 'rod3'], ['outfit', 'frog'],
    ['building', 'belltower'], ['animal', 'capybara'], ['treehouse', 'crystal'], ['outfit', 'crown'], ['building', 'windchimes'], ['animal', 'fox'],
    ['animal', 'owl'], ['building', 'observatory'], ['animal', 'panda'], ['outfit', 'halo'], ['animal', 'unicorn']
  ].map(([kind, id], i) => ({ level: i + 2, kind, id }));
  const CAT = { animal: ANIMALS, building: BUILDINGS, treehouse: TREEHOUSES, outfit: OUTFITS, rod: RODS, perk: PERKS };
  const KIND = { clothes: 'Clothes', crop: 'New crop', plot: 'Garden plot', animal: 'New animal', building: 'New building', treehouse: 'Treehouse look', outfit: 'Outfit', rod: 'Fishing rod', perk: 'Perk', chest: 'Bonus chest' };
  const itemAt = level => TRACK.find(t => t.level === level) || (level > 1 ? { level, kind: 'chest', id: 'chest' } : null);
  const nameOf = t => (t.kind === 'chest' ? 'Bonus chest: 25 Buddy Bucks' : t.kind === 'clothes' ? CLOTHES[t.id].name : t.kind === 'crop' ? CROPS[t.id].name : t.kind === 'plot' ? 'Another garden plot' : (CAT[t.kind][t.id] || {}).name || t.id);
  const unlocked = level => TRACK.filter(t => t.level <= level);
  const has = (level, kind, id) => (kind === 'treehouse' && id === 'oak') || TRACK.some(t => t.level <= level && t.kind === kind && t.id === id);

  // ---------- fishing ----------
  // rarity: c common, u uncommon, r rare, l legendary, j junk. when: day | night | any. months: [from, to] (1-12).
  const FISH = [
    { id: 'minnow', name: 'Minnow', r: 'c', size: [3, 8], col: '#9FB4C4' }, { id: 'perch', name: 'Perch', r: 'c', size: [12, 30], col: '#9BB84A', stripe: '#3F5A24' },
    { id: 'roach', name: 'Roach', r: 'c', size: [10, 25], col: '#C9CED6', fin: '#D9453A' }, { id: 'carp', name: 'Carp', r: 'c', size: [25, 70], col: '#B89A5A' },
    { id: 'boot', name: 'Old boot', r: 'j', size: [20, 30], col: '#5A4030', junk: true }, { id: 'tin', name: 'Rusty tin', r: 'j', size: [8, 12], col: '#8A8F96', junk: true },
    { id: 'bream', name: 'Bream', r: 'u', size: [20, 50], col: '#C9B27A' }, { id: 'trout', name: 'Brown trout', r: 'u', size: [20, 55], col: '#A88A5A', spots: '#5A3A22' },
    { id: 'pike', name: 'Pike', r: 'u', size: [40, 110], col: '#6D8A4A', stripe: '#C9D68A' }, { id: 'catfish', name: 'Catfish', r: 'u', size: [30, 90], col: '#5A5048', when: 'night' },
    { id: 'tench', name: 'Tench', r: 'u', size: [20, 50], col: '#5E7A3A' }, { id: 'eel', name: 'Eel', r: 'r', size: [40, 100], col: '#4A4A3A', when: 'night', long: true },
    { id: 'goldfish', name: 'Goldfish', r: 'r', size: [5, 20], col: '#F28C28' }, { id: 'koi', name: 'Koi', r: 'r', size: [30, 70], col: '#FFFFFF', spots: '#E0453A' },
    { id: 'salmon', name: 'Salmon', r: 'r', size: [50, 110], col: '#E58A7A', months: [9, 11] }, { id: 'rainbow', name: 'Rainbow trout', r: 'r', size: [25, 60], col: '#B8C4D4', stripe: '#E07FA8', months: [3, 5] },
    { id: 'icefish', name: 'Ice fish', r: 'r', size: [10, 30], col: '#DDF2FA', months: [12, 2] }, { id: 'sunfish', name: 'Sunfish', r: 'r', size: [10, 25], col: '#F2C14E', stripe: '#3C74E0', months: [6, 8], when: 'day' },
    { id: 'firefly', name: 'Firefly fish', r: 'r', size: [5, 12], col: '#C9F27A', when: 'night', glow: true },
    { id: 'moonfish', name: 'Moonfish', r: 'l', size: [40, 90], col: '#E8ECFF', when: 'night', glow: true }, { id: 'goldcarp', name: 'Golden carp', r: 'l', size: [50, 100], col: '#F2C14E', glow: true },
    { id: 'starfish', name: 'Lake star', r: 'l', size: [10, 25], col: '#C792EA', glow: true, star: true }, { id: 'kingpike', name: 'The Old King Pike', r: 'l', size: [120, 160], col: '#4A6A34', stripe: '#C9D68A', months: [10, 2] },
    { id: 'chest', name: 'Sunken treasure', r: 'l', size: [30, 40], col: '#8C5A30', junk: true, treasure: true }
  ];
  const RARITY = { c: 'Common', u: 'Uncommon', r: 'Rare', l: 'Legendary', j: 'Junk' };
  const inMonths = (m, [a, b]) => (a <= b ? m >= a && m <= b : m >= a || m <= b);
  function fishable(now = new Date()) {
    const h = now.getHours(), night = h >= 20 || h < 6, m = now.getMonth() + 1;
    return FISH.filter(f => (!f.when || f.when === 'any' || (f.when === 'night') === night) && (!f.months || inMonths(m, f.months)));
  }
  function rollFish(rod = 0, rnd = Math.random, now = new Date()) {
    const pool = fishable(now), W = { j: 10, c: 50, u: 26 + rod * 2, r: 11 + rod * 2, l: 2 + rod };
    const tiers = Object.keys(W).filter(t => pool.some(f => f.r === t));
    let x = rnd() * tiers.reduce((a, t) => a + W[t], 0), tier = tiers[0];
    for (const t of tiers) { if ((x -= W[t]) < 0) { tier = t; break; } }
    const list = pool.filter(f => f.r === tier), f = list[Math.floor(rnd() * list.length)];
    const size = Math.round((f.size[0] + (f.size[1] - f.size[0]) * Math.pow(rnd(), 1.6)) * 10) / 10;
    return { id: f.id, size };
  }

  // ---------- tips from your grove keeper ----------
  const TIPS = [
    'Pick one small thing to start with. Starting is the hardest part.', 'Put your phone in another room for this session. Out of sight, out of mind.',
    'A break means away from the screen: stand up, stretch, get some water.', 'Write the next step of your task, not the whole task.',
    'Finished early? Note what you did. Small wins add up.', 'Same time every day makes focusing feel easier.',
    'Tidy desk, tidy mind. Clear one thing off your desk.', 'Stuck? Explain the problem out loud to your buddy.',
    'Three important things a day is plenty.', 'Hard task first, while your brain is fresh.', 'If a task takes two minutes, do it now.',
    'Rest is part of the work. Long breaks are earned.', 'Habits stick when they’re tiny. One page, one push-up, one glass of water.',
    'Notice when you wander off, then come back. That’s the whole skill.', 'Plan tomorrow before you finish today.',
    'Music without words helps some people focus. Try the rain.', 'Missed a day? Start again today. Your grove waits for you.',
    'Turn off notifications you don’t need while you focus.', 'Celebrate finishing, not just starting.', 'Your buddy is proud of you. Keep going!'
  ];
  const tipFor = (d = new Date()) => TIPS[(d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate()) % TIPS.length];

  // ---------- art (drawn on a canvas 2D context; x, y = bottom-left, in pixels) ----------
  function drawAnimal(c, id, x, y, frame = 0, flip = false) {
    const a = ANIMALS[id]; if (!a) return;
    c.save(); if (flip) { c.translate(x * 2 + 12, 0); c.scale(-1, 1); }
    const R = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(x + dx, y - dy - h, w, h); };
    const step = frame % 2;
    switch (a.shape) {
      case 'bird':
        R(2, 1, 1, 1 + step, a.leg); R(5, 1, 1, 2 - step, a.leg);
        R(1, 2, 7, 4, a.body); R(0, 4, 2, 2, a.shade); R(6, 5, 4, 4, a.body); R(10, 6, 2, 1, a.accent);
        R(8, 7, 1, 1, '#1B1B1B'); if (id === 'chicken') R(7, 9, 2, 1, a.accent); if (id === 'owl') { R(6, 5, 5, 5, a.body); R(7, 7, 1, 1, a.accent); R(9, 7, 1, 1, a.accent); }
        break;
      case 'rabbit':
        R(1, 0, 2, 1, a.shade); R(6, 0, 2, 1, a.shade); R(1, 1, 7, 4, a.body); R(0, 3, 1, 1, '#FFFFFF');
        R(6, 4, 5, 4, a.body); R(7, 8, 1, 3 + step, a.body); R(9, 8, 1, 3, a.body); R(7, 9, 1, 1, a.accent); R(9, 6, 1, 1, '#1B1B1B');
        break;
      case 'fluffy':
        R(2, 0, 1, 2 + step, a.leg); R(7, 0, 1, 3 - step, a.leg); R(1, 2, 8, 5, a.body); R(2, 7, 6, 1, a.shade);
        R(8, 4, 3, 4, id === 'alpaca' ? a.body : a.accent); if (id === 'alpaca') { R(9, 8, 2, 4, a.body); R(10, 12, 1, 1, a.shade); R(10, 10, 1, 1, '#1B1B1B'); } else R(9, 6, 1, 1, '#FFFFFF');
        break;
      case 'round':
        R(2, 0, 2, 1 + step, a.leg); R(7, 0, 2, 2 - step, a.leg); R(1, 1, 9, 5, a.body); R(1, 1, 9, 1, a.shade);
        R(9, 3, 3, 3, a.body); R(11, 3, 1, 2, a.accent); R(10, 5, 1, 1, '#1B1B1B');
        if (id === 'panda') { R(9, 5, 2, 2, a.shade); R(2, 4, 2, 2, a.shade); R(8, 6, 1, 1, a.shade); }
        if (id === 'pig') R(1, 4, 1, 2, a.accent);
        break;
      case 'spiky':
        R(2, 0, 1, 1, a.leg); R(6, 0, 1, 1, a.leg); R(1, 1, 8, 3, a.body); for (let i = 1; i < 9; i += 2) R(i, 4, 1, 1, a.shade);
        R(8, 1, 3, 2, a.accent); R(11, 1, 1, 1, '#1B1B1B'); R(9, 2, 1, 1, '#1B1B1B');
        break;
      case 'horned':
        R(2, 0, 1, 3 + step, a.leg); R(4, 0, 1, 3 - step, a.leg); R(7, 0, 1, 3, a.leg); R(9, 0, 1, 3 + step, a.leg);
        R(1, 3, 10, 4, a.body); R(1, 3, 10, 1, a.shade); R(9, 7, 3, 4, a.body); R(11, 8, 1, 1, '#1B1B1B');
        R(9, 11, 1, 2, a.accent); if (id === 'deer') { R(8, 13, 1, 1, a.accent); R(11, 11, 1, 2, a.accent); } if (a.magic) { R(10, 11, 1, 3, a.accent); R(1, 7, 2, 2, '#F4A6C8'); R(0, 5, 1, 2, '#9AD1FF'); }
        if (id === 'deer') R(3, 5, 1, 1, a.accent);
        break;
      case 'squirrel':
        R(2, 0, 2, 1 + step, a.leg); R(6, 0, 2, 1, a.leg); R(1, 1, 8, 4, a.body); R(8, 3, 4, 4, a.body); R(10, 4, 1, 1, '#1B1B1B'); R(11, 3, 1, 1, a.accent);
        R(8, 7, 1, 1, a.shade); R(11, 7, 1, 1, a.shade); R(-2, 2, 3, 6, a.body); R(-2, 7, 2, 2, id === 'fox' ? a.accent : a.shade);
        if (id === 'redpanda') { R(-2, 4, 3, 1, a.shade); R(9, 5, 2, 1, a.accent); }
        break;
      case 'spotted':
        R(2, 0, 1, 3 + step, a.leg); R(4, 0, 1, 3 - step, a.leg); R(7, 0, 1, 3, a.leg); R(9, 0, 1, 3 + step, a.leg);
        R(1, 3, 10, 5, a.body); R(3, 5, 2, 2, a.shade); R(7, 4, 2, 2, a.shade); R(9, 7, 4, 4, a.body); R(11, 7, 2, 2, a.accent); R(10, 9, 1, 1, '#1B1B1B'); R(9, 11, 1, 1, '#E6D8B0'); R(12, 11, 1, 1, '#E6D8B0');
        break;
      case 'snail':
        R(0, 0, 11, 2, a.body); R(9, 2, 2, 3, a.body); R(9, 5, 1, 1, '#1B1B1B'); R(2, 2, 6, 5, a.shade); R(4, 4, 2, 1, a.accent); R(3, 3, 1, 2, a.accent);
        break;
      case 'turtle':
        R(2, 0, 2, 1, a.body); R(7, 0, 2, 1, a.body); R(1, 1, 9, 3, a.accent); R(2, 4, 7, 1, a.accent); R(3, 2, 2, 1, a.shade); R(6, 2, 2, 1, a.shade);
        R(10, 1, 2, 2, a.body); R(11, 2, 1, 1, '#1B1B1B');
        break;
    }
    c.restore();
  }

  function drawBuilding(c, id, x, y, t = 0, night = false) {
    const R = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(x + dx, y - dy - h, w, h); };
    const win = night ? '#FFD98A' : '#9AD1FF';
    switch (id) {
      case 'bench': R(1, 0, 1, 3, '#5A3A22'); R(10, 0, 1, 3, '#5A3A22'); R(0, 3, 12, 1, '#8C5A30'); R(0, 6, 12, 1, '#8C5A30'); R(1, 4, 1, 2, '#5A3A22'); R(10, 4, 1, 2, '#5A3A22'); break;
      case 'well': R(1, 0, 10, 5, '#9A9A9A'); R(1, 4, 10, 1, '#7A7A7A'); R(2, 5, 1, 6, '#6E4A32'); R(9, 5, 1, 6, '#6E4A32'); R(0, 11, 12, 2, '#8C3A2A'); R(5, 6, 2, 2, '#7A5A3A'); break;
      case 'flowers': for (let i = 0; i < 7; i++) { R(i * 2, 0, 1, 3, '#3C8A2C'); R(i * 2, 3, 1, 1, ['#F4A6C8', '#F2C14E', '#FFFFFF', '#C792EA'][i % 4]); } R(0, 0, 14, 1, '#5A3A22'); break;
      case 'cottage': R(1, 0, 16, 9, '#F4E6D0'); R(0, 9, 18, 2, '#8C3A2A'); R(2, 11, 14, 2, '#8C3A2A'); R(4, 13, 10, 2, '#8C3A2A'); R(7, 0, 4, 6, '#6E4A32'); R(2, 4, 3, 3, win); R(13, 4, 3, 3, win); R(14, 14, 2, 3, '#7A7A7A'); break;
      case 'lamps': R(2, 0, 1, 12, '#2E2E2E'); R(1, 12, 3, 3, night ? '#FFD98A' : '#E8ECF2'); if (night) { c.fillStyle = 'rgba(255,217,138,.18)'; c.fillRect(x - 3, y - 17, 10, 17); } break;
      case 'beehive': R(1, 0, 1, 4, '#6E4A32'); R(5, 0, 1, 4, '#6E4A32'); R(0, 4, 7, 6, '#F2C14E'); R(0, 6, 7, 1, '#C9A03A'); R(0, 8, 7, 1, '#C9A03A'); R(3, 5, 1, 1, '#3A2216'); if (Math.floor(t / 300) % 2) R(8, 9, 1, 1, '#1B1B1B'); else R(-1, 11, 1, 1, '#1B1B1B'); break;
      case 'bakery': R(1, 0, 16, 10, '#E8C9A0'); R(0, 10, 18, 3, '#C9667A'); for (let i = 0; i < 18; i += 2) R(i, 10, 1, 3, '#FFFFFF'); R(7, 0, 4, 6, '#6E4A32'); R(2, 3, 4, 4, win); R(12, 3, 4, 4, win); R(3, 13, 12, 1, '#8C5A30'); R(13, 14, 2, 4, '#7A7A7A'); break;
      case 'campfire': { R(1, 0, 8, 1, '#6E4A32'); R(2, 1, 6, 1, '#5A3A22'); const f = Math.floor(t / 150) % 3; R(3, 2, 4, 3, '#F28C28'); R(4, 5 + (f === 1 ? 1 : 0), 2, 2, '#F2C14E'); R(3 + f % 2, 7, 1, 1, '#FFE680'); if (night) { c.fillStyle = 'rgba(242,140,40,.16)'; c.fillRect(x - 4, y - 12, 18, 12); } break; }
      case 'market': R(1, 0, 1, 10, '#6E4A32'); R(14, 0, 1, 10, '#6E4A32'); R(0, 4, 16, 2, '#8C5A30'); for (let i = 0; i < 16; i += 4) { R(i, 10, 2, 3, '#E0453A'); R(i + 2, 10, 2, 3, '#FFFFFF'); } R(2, 6, 2, 2, '#E0453A'); R(5, 6, 2, 2, '#F2C14E'); R(9, 6, 2, 2, '#6FCF4A'); R(12, 6, 2, 2, '#F28C28'); break;
      case 'greenhouse': R(0, 0, 18, 9, 'rgba(180,230,255,.55)'); R(2, 9, 14, 3, 'rgba(180,230,255,.55)'); for (let i = 0; i <= 18; i += 6) R(i, 0, 1, 10, '#E8ECF2'); R(0, 9, 18, 1, '#E8ECF2'); R(2, 1, 3, 3, '#4FA83A'); R(8, 1, 3, 4, '#6FCF4A'); R(13, 1, 3, 2, '#F4A6C8'); break;
      case 'mushroomhouse': R(4, 0, 6, 8, '#F4E6D0'); R(6, 0, 2, 4, '#6E4A32'); R(5, 5, 1, 1, win); R(0, 8, 14, 3, '#D9453A'); R(2, 11, 10, 2, '#D9453A'); R(4, 13, 6, 1, '#D9453A'); R(2, 9, 2, 1, '#FFFFFF'); R(9, 11, 2, 1, '#FFFFFF'); R(6, 12, 1, 1, '#FFFFFF'); break;
      case 'fountain': { R(0, 0, 14, 3, '#9A9A9A'); R(1, 3, 12, 1, '#7A7A7A'); R(6, 3, 2, 6, '#9A9A9A'); R(4, 9, 6, 1, '#9A9A9A'); const f = Math.floor(t / 200) % 2; R(2 + f, 4, 1, 3, '#9AD1FF'); R(11 - f, 4, 1, 3, '#9AD1FF'); R(6, 10, 2, 2, '#9AD1FF'); R(2, 1, 10, 1, '#56B8D6'); break; }
      case 'library': R(0, 0, 18, 12, '#B8875A'); R(0, 12, 18, 2, '#5A3A22'); R(3, 14, 12, 2, '#5A3A22'); R(1, 0, 2, 12, '#E8ECF2'); R(15, 0, 2, 12, '#E8ECF2'); R(7, 0, 4, 7, '#3A2216'); R(4, 7, 2, 3, win); R(12, 7, 2, 3, win); R(8, 9, 2, 2, '#F2C14E'); break;
      case 'bridge': R(0, 0, 2, 4, '#6E4A32'); R(16, 0, 2, 4, '#6E4A32'); R(0, 4, 18, 2, '#8C5A30'); R(2, 6, 1, 3, '#6E4A32'); R(15, 6, 1, 3, '#6E4A32'); R(2, 9, 14, 1, '#6E4A32'); break;
      case 'belltower': R(2, 0, 8, 20, '#C9B8A0'); R(1, 20, 10, 2, '#5A3A22'); R(3, 22, 6, 2, '#5A3A22'); R(5, 24, 2, 2, '#5A3A22'); R(4, 13, 4, 5, '#3A2216'); R(5, 14 + (Math.floor(t / 600) % 2 ? 0 : 1), 2, 3, '#F2C14E'); R(5, 0, 2, 4, '#6E4A32'); break;
      case 'windchimes': R(0, 12, 6, 1, '#6E4A32'); for (let i = 0; i < 3; i++) R(1 + i * 2, 6 + ((Math.floor(t / 250) + i) % 2), 1, 5, ['#C792EA', '#9AD1FF', '#F2C14E'][i]); R(2, 0, 1, 12, '#6E4A32'); break;
      case 'observatory': R(1, 0, 14, 9, '#E8ECF2'); R(0, 9, 16, 1, '#9A9A9A'); R(2, 10, 12, 3, '#9A9A9A'); R(4, 13, 8, 2, '#9A9A9A'); R(10, 12, 6, 2, '#3A3F5A'); R(6, 0, 4, 5, '#3C74E0'); if (night) R(15, 16, 1, 1, '#FFF6C8'); break;
    }
  }

  function drawTreehouse(c, id, x, y, t = 0, night = false) {
    const k = TREEHOUSES[id] || TREEHOUSES.oak;
    const R = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(x + dx, y - dy - h, w, h); };
    R(12, 0, 6, 22, k.trunk); R(10, 0, 2, 2, k.trunk); R(18, 0, 3, 2, k.trunk);
    R(0, 22, 30, 8, k.leaf2); R(2, 30, 26, 6, k.leaf); R(5, 36, 20, 5, k.leaf); R(9, 41, 12, 3, k.leaf);
    if (k.dots) { R(4, 31, 3, 2, '#FFFFFF'); R(14, 37, 3, 2, '#FFFFFF'); R(21, 32, 3, 2, '#FFFFFF'); R(9, 25, 2, 2, '#FFFFFF'); }
    R(6, 12, 18, 8, k.wall); R(4, 20, 22, 2, k.roof); R(8, 12, 3, 4, '#3A2216');
    const lit = night || k.glow; R(15, 15, 4, 3, lit ? '#FFD98A' : '#9AD1FF');
    if (lit) { c.fillStyle = 'rgba(255,217,138,.14)'; c.fillRect(x + 10, y - 24, 14, 14); }
    R(13, 0, 1, 12, '#C9A06A'); for (let i = 1; i < 12; i += 2) R(12, i, 3, 1, '#C9A06A');   // ladder
    if (k.glow) { const f = Math.floor(t / 400) % 3; R(3 + f * 8, 24, 1, 1, '#FFF6C8'); R(26 - f * 5, 34, 1, 1, '#FFF6C8'); }
  }

  // Outfits sit on the top of a buddy's head. cx = middle of the head, top = top of the head (pixels).
  function drawOutfit(c, id, cx, top, s = 1) {
    const R = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(cx + dx * s, top + dy * s, w * s, h * s); };
    switch (id) {
      case 'strawhat': R(-5, -1, 10, 1, '#E8C46A'); R(-3, -3, 6, 2, '#E8C46A'); R(-3, -2, 6, 1, '#C9667A'); break;
      case 'beanie': R(-3, -3, 6, 3, '#3C74E0'); R(-3, -1, 6, 1, '#2A56A8'); R(-1, -4, 2, 1, '#FFFFFF'); break;
      case 'flowercrown': R(-4, -1, 8, 1, '#3C8A2C'); R(-4, -2, 2, 1, '#F4A6C8'); R(-1, -2, 2, 1, '#FFFFFF'); R(2, -2, 2, 1, '#F2C14E'); break;
      case 'cap': R(-3, -3, 6, 3, '#E0453A'); R(2, -1, 4, 1, '#B32F26'); R(-1, -3, 1, 1, '#FFFFFF'); break;
      case 'headphones': R(-4, -2, 8, 1, '#2E2E2E'); R(-5, -1, 2, 3, '#E0453A'); R(3, -1, 2, 3, '#E0453A'); break;
      case 'bow': R(-2, -2, 2, 2, '#F4A6C8'); R(1, -2, 2, 2, '#F4A6C8'); R(0, -1, 1, 1, '#E07FA8'); break;
      case 'party': R(-2, -2, 4, 2, '#C792EA'); R(-1, -4, 2, 2, '#9AD1FF'); R(0, -5, 1, 1, '#F2C14E'); break;
      case 'gradcap': R(-4, -2, 8, 1, '#1B1B1B'); R(-2, -1, 4, 1, '#1B1B1B'); R(3, -1, 1, 2, '#F2C14E'); break;
      case 'wizard': R(-3, -2, 6, 2, '#3B2F6B'); R(-2, -4, 4, 2, '#3B2F6B'); R(-1, -6, 2, 2, '#3B2F6B'); R(0, -7, 1, 1, '#3B2F6B'); R(-1, -3, 1, 1, '#F2C14E'); R(-4, 0, 8, 1, '#3B2F6B'); break;
      case 'witch': R(-5, 0, 10, 1, '#1B1B1B'); R(-3, -2, 6, 2, '#1B1B1B'); R(-2, -4, 4, 2, '#1B1B1B'); R(0, -6, 2, 2, '#1B1B1B'); R(-3, -1, 6, 1, '#6E5A9A'); break;
      case 'tophat': R(-4, 0, 8, 1, '#1B1B1B'); R(-3, -5, 6, 5, '#1B1B1B'); R(-3, -1, 6, 1, '#B32F26'); break;
      case 'santa': R(-3, -1, 6, 1, '#FFFFFF'); R(-3, -3, 6, 2, '#E0453A'); R(0, -4, 3, 1, '#E0453A'); R(3, -4, 1, 1, '#FFFFFF'); break;
      case 'viking': R(-3, -3, 6, 3, '#9A9A9A'); R(-3, -1, 6, 1, '#7A5A3A'); R(-5, -4, 2, 2, '#F4E6D0'); R(3, -4, 2, 2, '#F4E6D0'); break;
      case 'crown': R(-3, -2, 6, 2, '#F2C14E'); R(-3, -3, 1, 1, '#F2C14E'); R(0, -3, 1, 1, '#F2C14E'); R(2, -3, 1, 1, '#F2C14E'); R(-1, -1, 1, 1, '#E0453A'); break;
      case 'halo': R(-3, -4, 6, 1, '#FFE680'); break;
      case 'frog': R(-3, -2, 6, 2, '#6FCF4A'); R(-3, -4, 2, 2, '#6FCF4A'); R(1, -4, 2, 2, '#6FCF4A'); R(-2, -3, 1, 1, '#1B1B1B'); R(2, -3, 1, 1, '#1B1B1B'); break;
    }
  }
  // Where a buddy's head is, from its pixel grid: the top row, and the middle of what's there.
  function headOf(grid) {
    for (let y = 0; y < grid.length; y++) {
      const xs = []; for (let yy = y; yy < Math.min(grid.length, y + 3); yy++) grid[yy].forEach((col, x) => { if (col) xs.push(x); });
      if (grid[y].some(Boolean)) return { top: y, cx: Math.round((Math.min(...xs) + Math.max(...xs) + 1) / 2) };
    }
    return { top: 0, cx: Math.floor((grid[0] || []).length / 2) };
  }

  function drawFish(c, f, x, y, s = 1) {
    const R = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(x + dx * s, y + dy * s, w * s, h * s); };
    const d = FISH.find(z => z.id === f) || FISH[0];
    if (d.id === 'boot') { R(2, 2, 5, 7, d.col); R(2, 7, 10, 3, d.col); R(2, 9, 10, 1, '#3A2216'); return; }
    if (d.id === 'tin') { R(4, 2, 7, 8, d.col); R(4, 2, 7, 1, '#B0B4BA'); R(5, 5, 5, 2, '#B32F26'); return; }
    if (d.treasure) { R(1, 3, 13, 8, d.col); R(1, 3, 13, 3, '#6E4524'); R(6, 6, 3, 2, '#F2C14E'); R(1, 6, 13, 1, '#F2C14E'); return; }
    if (d.star) { R(6, 1, 2, 12, d.col); R(1, 6, 12, 2, d.col); R(3, 3, 8, 8, d.col); R(6, 6, 2, 2, '#FFFFFF'); return; }
    if (d.long) { R(1, 6, 13, 3, d.col); R(12, 6, 2, 2, '#1B1B1B'); R(0, 7, 1, 1, d.col); return; }
    R(3, 4, 8, 6, d.col); R(1, 3, 2, 2, d.fin || d.col); R(1, 9, 2, 2, d.fin || d.col); R(0, 5, 2, 4, d.fin || d.col);
    R(11, 5, 2, 4, d.col); R(11, 6, 1, 1, '#1B1B1B'); R(5, 3, 4, 1, d.fin || d.col);
    if (d.stripe) { R(5, 4, 1, 6, d.stripe); R(8, 4, 1, 6, d.stripe); }
    if (d.spots) { R(4, 5, 1, 1, d.spots); R(7, 7, 2, 1, d.spots); R(9, 5, 1, 1, d.spots); }
    if (d.glow) { c.fillStyle = 'rgba(255,255,220,.35)'; c.fillRect(x + 2 * s, y + 3 * s, 10 * s, 8 * s); }
  }


  // ---------- clothes (a second outfit slot, alongside hats) ----------
  // Each unlocks at its own level, alongside whatever TRACK unlocks then. They follow the buddy's shape:
  // "front" clothes recolour the buddy's own pixels in a band of its body; "back" ones are drawn behind it.
  const CLOTHES = {
    scarf: { name: 'Cosy scarf', level: 3, band: [0.42, 0.52], cols: ['#E0453A', '#FFFFFF'], stripe: 'v' },
    overalls: { name: 'Overalls', level: 6, band: [0.55, 0.9], cols: ['#3C74E0', '#2A56A8'] },
    bowtie: { name: 'Bow tie', level: 9, bow: '#E0453A' },
    cape: { name: 'Hero cape', level: 12, back: '#D9453A' },
    sweater: { name: 'Stripy jumper', level: 15, band: [0.45, 0.82], cols: ['#6FCF4A', '#F4E6D0'], stripe: 'h' },
    raincoat: { name: 'Raincoat', level: 18, band: [0.42, 0.85], cols: ['#F2C14E', '#D9A92A'] },
    tutu: { name: 'Tutu', level: 21, band: [0.6, 0.78], cols: ['#F4A6C8', '#FFD1E3'], flare: 2 },
    backpack: { name: 'Backpack', level: 24, pack: '#8C5A30' },
    hoodie: { name: 'Hoodie', level: 27, band: [0.38, 0.84], cols: ['#6E5A9A', '#56467A'] },
    apron: { name: 'Gardening apron', level: 30, band: [0.5, 0.88], cols: ['#4FA83A', '#3C8A2C'], half: true },
    dress: { name: 'Summer dress', level: 33, band: [0.5, 0.92], cols: ['#66C2FF', '#FFFFFF'], stripe: 'd', flare: 1 },
    wings: { name: 'Fairy wings', level: 36, wings: '#BFE6FB' },
    suit: { name: 'Smart suit', level: 39, band: [0.45, 0.88], cols: ['#2E345C', '#FFFFFF'], shirt: true },
    sailor: { name: 'Sailor top', level: 42, band: [0.45, 0.78], cols: ['#FFFFFF', '#3C74E0'], stripe: 'h' },
    robe: { name: 'Wizard robe', level: 45, band: [0.42, 0.96], cols: ['#3B2F6B', '#F2C14E'], stars: true, flare: 1 },
    armour: { name: 'Knight armour', level: 48, band: [0.42, 0.86], cols: ['#B0B4BA', '#8A8F96'] },
    jumper: { name: 'Festive jumper', level: 51, band: [0.45, 0.84], cols: ['#B32F26', '#FFFFFF'], stars: true },
    ballgown: { name: 'Ball gown', level: 54, band: [0.5, 0.98], cols: ['#C792EA', '#E2C8F7'], flare: 2 },
    starcape: { name: 'Starry cape', level: 57, back: '#2E345C', stars: true },
    royal: { name: 'Royal robe', level: 60, band: [0.42, 0.96], cols: ['#B32F26', '#F2C14E'], trim: '#FFFFFF', flare: 1 }
  };
  // ---------- the garden in your grove (no-stress farming in Bitty Focus) ----------
  // Crops grow while you focus (one step a focused minute) and never wilt. Picking them earns growth and a few Buddy Bucks.
  const CROPS = {
    carrot: { name: 'Carrot', min: 10, level: 1, leaf: '#4FA83A', col: '#F28C28' },
    lettuce: { name: 'Lettuce', min: 15, level: 2, leaf: '#6FCF4A', col: '#9BE07A' },
    tomato: { name: 'Tomato', min: 20, level: 4, leaf: '#3C8A2C', col: '#E0453A' },
    berries: { name: 'Strawberries', min: 25, level: 7, leaf: '#3C8A2C', col: '#FF6B8B' },
    sunflower: { name: 'Sunflower', min: 30, level: 10, leaf: '#4FA83A', col: '#F2C14E', tall: true },
    corn: { name: 'Corn', min: 35, level: 13, leaf: '#6FCF4A', col: '#F7D44A', tall: true },
    pumpkin: { name: 'Pumpkin', min: 45, level: 16, leaf: '#3C8A2C', col: '#E8892B', big: true },
    melon: { name: 'Melon', min: 60, level: 20, leaf: '#3C8A2C', col: '#6DAE5A', big: true },
    lavender: { name: 'Lavender', min: 40, level: 24, leaf: '#5E8A4A', col: '#C792EA', tall: true },
    golden: { name: 'Golden apple', min: 90, level: 30, leaf: '#3C8A2C', col: '#F2C14E', tall: true, glow: true }
  };
  const cropGrowth = id => Math.max(3, Math.round(CROPS[id].min / 2.5));
  const cropBucks = id => Math.max(1, Math.floor(CROPS[id].min / 10));
  const plotsFor = level => Math.min(9, 3 + Math.floor(level / 5));
  // Everything a level unlocks: the TRACK item, plus any clothes and crops for that level.
  function itemsAt(level) {
    const out = [];
    const t = itemAt(level); if (t) out.push(t);
    for (const [id, c] of Object.entries(CLOTHES)) if (c.level === level) out.push({ level, kind: 'clothes', id });
    for (const [id, c] of Object.entries(CROPS)) if (c.level === level && level > 1) out.push({ level, kind: 'crop', id });
    if (level > 1 && plotsFor(level) > plotsFor(level - 1)) out.push({ level, kind: 'plot', id: 'plot' });
    return out;
  }
  // The rows of a buddy's pixel grid: where its pixels start and end on each row.
  function bodyOf(grid) {
    const rows = grid.map((r, y) => { let a = -1, b = -1; r.forEach((col, x) => { if (col) { if (a < 0) a = x; b = x; } }); return { y, a, b }; }).filter(r => r.a >= 0);
    return { rows, top: rows.length ? rows[0].y : 0, bottom: rows.length ? rows[rows.length - 1].y : 0, w: (grid[0] || []).length };
  }
  // Clothes behind the buddy (capes, wings, backpacks). x, top = the buddy's top-left; s = scale.
  function drawClothesBack(c, id, grid, x, top, s, flip) {
    const k = CLOTHES[id]; if (!k || !(k.back || k.wings || k.pack)) return;
    const b = bodyOf(grid), H = b.bottom - b.top + 1, R = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(x + (flip ? (b.w - dx - w) : dx) * s, top + dy * s, w * s, h * s); };
    const mid = b.rows[Math.floor(b.rows.length * 0.5)] || { a: 0, b: b.w - 1 };
    if (k.back) { const y0 = b.top + Math.round(H * 0.35), y1 = b.top + Math.round(H * 0.95); for (let y = y0; y <= y1; y++) { const ww = 2 + Math.round((y - y0) / Math.max(1, y1 - y0) * 3); R(Math.max(0, mid.a - ww + 1), y, ww, 1, k.back); } if (k.stars) { R(mid.a - 2, y0 + 3, 1, 1, '#FFF6C8'); R(mid.a - 3, y0 + 7, 1, 1, '#FFF6C8'); } }
    if (k.wings) { const y0 = b.top + Math.round(H * 0.3); R(mid.a - 4, y0, 4, 3, k.wings); R(mid.a - 3, y0 + 3, 3, 2, k.wings); R(mid.a - 5, y0 - 1, 2, 2, 'rgba(255,255,255,.8)'); }
    if (k.pack) { const y0 = b.top + Math.round(H * 0.4); R(mid.a - 3, y0, 3, 5, k.pack); R(mid.a - 3, y0 + 1, 3, 1, '#6E4524'); }
  }
  // Clothes on the buddy: recolour its own pixels in a band of its body, so they fit any shape.
  function drawClothesFront(c, id, grid, x, top, s, flip) {
    const k = CLOTHES[id]; if (!k) return;
    const b = bodyOf(grid), H = b.bottom - b.top + 1;
    const P = (gx, gy, col) => { c.fillStyle = col; c.fillRect(x + (flip ? (b.w - gx - 1) : gx) * s, top + gy * s, s, s); };
    if (k.bow) { const r = b.rows[Math.floor(b.rows.length * 0.45)]; if (r) { const cx = Math.round((r.a + r.b) / 2); P(cx - 1, r.y, k.bow); P(cx + 1, r.y, k.bow); P(cx, r.y, '#7A1F1A'); } return; }
    if (!k.band) return;
    const y0 = b.top + Math.floor(H * k.band[0]), y1 = Math.min(b.bottom - (k.band[1] > 0.95 ? 0 : 1), b.top + Math.floor(H * k.band[1]));
    for (let y = y0; y <= y1; y++) {
      const row = grid[y] || [];
      const r = b.rows.find(q => q.y === y); if (!r) continue;
      const half = k.half ? Math.floor((r.a + r.b) / 2) : -1;
      for (let gx = r.a; gx <= r.b; gx++) {
        if (!row[gx]) continue;
        if (k.half && gx < half) continue;
        let col = k.cols[0];
        if (k.stripe === 'h' && (y - y0) % 2) col = k.cols[1];
        if (k.stripe === 'v' && gx % 2) col = k.cols[1];
        if (k.stripe === 'd' && (gx + y) % 3 === 0) col = k.cols[1];
        if (k.shirt && Math.abs(gx - (r.a + r.b) / 2) < 1) col = k.cols[1];
        if (k.stars && (gx * 7 + y * 3) % 11 === 0) col = k.cols[1];
        if (!k.stripe && !k.shirt && !k.stars && y === y1) col = k.cols[1];
        if (k.trim && y === y0) col = k.trim;
        P(gx, y, col);
      }
      if (k.flare && y > y0 + (y1 - y0) / 2) { const f = Math.min(k.flare, Math.ceil((y - y0) / 3)); for (let i = 1; i <= f; i++) { P(r.a - i, y, k.cols[0]); P(r.b + i, y, k.cols[0]); } }
    }
  }
  function drawCrop(c, id, stage, x, y, t = 0) {
    const k = CROPS[id]; if (!k) return;
    const R = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(x + dx, y - dy - h, w, h); };
    if (stage < 0.25) { R(3, 0, 1, 2, k.leaf); R(5, 0, 1, 1, k.leaf); return; }
    if (stage < 0.6) { R(3, 0, 1, 4, k.leaf); R(2, 2, 1, 1, k.leaf); R(4, 3, 2, 1, k.leaf); return; }
    if (stage < 1) { R(3, 0, 1, k.tall ? 7 : 5, k.leaf); R(1, 2, 2, 1, k.leaf); R(4, 3, 2, 1, k.leaf); R(3, k.tall ? 7 : 5, 2, 1, k.col); return; }
    // ripe
    if (k.tall) { R(3, 0, 1, 9, k.leaf); R(1, 3, 2, 1, k.leaf); R(4, 5, 2, 1, k.leaf); R(2, 9, 4, 3, k.col); if (id === 'sunflower') R(3, 10, 2, 1, '#6E4524'); }
    else if (k.big) { R(3, 4, 1, 2, k.leaf); R(0, 0, 8, 4, k.col); R(1, 4, 6, 1, k.col); R(1, 1, 1, 2, 'rgba(0,0,0,.12)'); R(5, 1, 1, 2, 'rgba(0,0,0,.12)'); }
    else { R(2, 2, 4, 3, k.leaf); R(1, 4, 2, 2, k.leaf); R(5, 4, 2, 2, k.leaf); R(2, 0, 4, 2, k.col); if (id === 'carrot') R(3, 0, 2, 3, k.col); }
    if (k.glow && Math.floor(t / 400) % 2) { c.fillStyle = 'rgba(255,240,160,.35)'; c.fillRect(x - 1, y - 14, 10, 14); }
  }

  // ---------- the save ----------
  function normalise(g) {
    const s = g && typeof g === 'object' ? g : {};
    s.growth = Math.max(0, Number(s.growth) || 0);
    s.level = levelOf(s.growth).level;
    s.seen = Math.max(1, Number(s.seen) || 1);                    // highest level we've announced
    s.outfits = s.outfits && typeof s.outfits === 'object' ? s.outfits : {};
    s.clothes = s.clothes && typeof s.clothes === 'object' ? s.clothes : {};
    for (const [k, v] of Object.entries(s.clothes)) if (!CLOTHES[v] || CLOTHES[v].level > s.level) delete s.clothes[k];
    // The garden: plots of crops that grow while you focus.
    const n = plotsFor(s.level);
    s.garden = s.garden && typeof s.garden === 'object' ? s.garden : {};
    s.garden.plots = (Array.isArray(s.garden.plots) ? s.garden.plots : []).slice(0, n).map(p => (p && CROPS[p.crop] ? { crop: p.crop, grown: Math.max(0, Number(p.grown) || 0) } : null));
    while (s.garden.plots.length < n) s.garden.plots.push(null);
    s.garden.basket = s.garden.basket && typeof s.garden.basket === 'object' ? s.garden.basket : {};
    s.garden.picked = Math.max(0, Number(s.garden.picked) || 0);
    for (const [k, v] of Object.entries(s.outfits)) if (!OUTFITS[v] || !has(s.level, 'outfit', v)) delete s.outfits[k];
    if (!TREEHOUSES[s.treehouse] || !has(s.level, 'treehouse', s.treehouse)) s.treehouse = 'oak';
    s.bait = Math.max(0, Math.min(99, Math.floor(Number(s.bait) || 0)));
    s.album = s.album && typeof s.album === 'object' ? s.album : {};
    s.log = Array.isArray(s.log) ? s.log.slice(-30) : [];         // recent unlocks
    s.hidden = Array.isArray(s.hidden) ? s.hidden.filter(x => typeof x === 'string').slice(0, 100) : [];   // animals/buildings put away
    return s;
  }
  const rodBonus = level => Object.entries(RODS).filter(([id]) => has(level, 'rod', id)).reduce((a, [, r]) => Math.max(a, r.bonus), 0);

  return { CLOTHES, CROPS, cropGrowth, cropBucks, plotsFor, itemsAt, bodyOf, drawClothesBack, drawClothesFront, drawCrop, normalise, rodBonus, EARN, need, levelOf, ANIMALS, BUILDINGS, TREEHOUSES, OUTFITS, RODS, PERKS, TRACK, CAT, KIND, itemAt, nameOf, unlocked, has,
    FISH, RARITY, fishable, rollFish, TIPS, tipFor, drawAnimal, drawBuilding, drawTreehouse, drawOutfit, headOf, drawFish };
});
