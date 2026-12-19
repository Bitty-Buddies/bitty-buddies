// Achievements (1.4). Unlocked on this PC, shown in the Control Centre, and backed up to your account
// (so they show on your profile on the website). `secret` ones stay hidden until you unlock them.
const LIST = [
  { id: 'first-buddy', icon: '🐾', name: 'Hello, friend', desc: 'Bring a buddy out onto your desktop.' },
  { id: 'crowd', icon: '👥', name: 'Busy desktop', desc: 'Have 10 buddies and builds out at once.' },
  { id: 'full-house', icon: '🏟️', name: 'Full house', desc: 'Have 40 buddies and builds out at once.' },
  { id: 'best-buddies', icon: '💞', name: 'Best buddies', desc: 'Reach friendship level 3 with a buddy.' },
  { id: 'forever-friend', icon: '💖', name: 'Forever friend', desc: 'Reach friendship level 5 with a buddy.' },
  { id: 'bucks-100', icon: '🪙', name: 'Pocket money', desc: 'Earn 100 Buddy Bucks.' },
  { id: 'bucks-1000', icon: '💰', name: 'Buddy banker', desc: 'Earn 1,000 Buddy Bucks.' },
  { id: 'bucks-5000', icon: '🏦', name: 'Bitty tycoon', desc: 'Earn 5,000 Buddy Bucks.' },
  { id: 'shopper', icon: '🛍️', name: 'Treat yourself', desc: 'Buy something in the Bitty Shop.' },
  { id: 'fashion', icon: '🎩', name: 'Dressed up', desc: 'Put a hat on a buddy.' },
  { id: 'named', icon: '🏷️', name: 'What\u2019s your name?', desc: 'Give a buddy a name.' },
  { id: 'party', icon: '🪩', name: 'Party time', desc: 'Start a dance party.' },
  { id: 'conga', icon: '🚂', name: 'Conga!', desc: 'Start a conga line.' },
  { id: 'battle', icon: '⚔️', name: 'Fight!', desc: 'Start a battle between two buddies.' },
  { id: 'battles-25', icon: '🏆', name: 'Arena regular', desc: 'See 25 battles.' },
  { id: 'naps-50', icon: '💤', name: 'Sleepyheads', desc: 'Your buddies have napped 50 times.' },
  { id: 'fetch-25', icon: '🎾', name: 'Good catch', desc: 'Your buddies have chased the ball 25 times.' },
  { id: 'pack-owner', icon: '📦', name: 'Supporter of the arts', desc: 'Unlock a paid pack.' },
  { id: 'collector', icon: '📚', name: 'Collector', desc: 'Have 50 buddies and builds to spawn.' },
  { id: 'skin', icon: '🧍', name: 'Mini me', desc: 'Make a buddy from a skin file.' },
  { id: 'friend-added', icon: '🤝', name: 'Pen pals', desc: 'Add a friend with their friend code.' },
  { id: 'friend-visit', icon: '👋', name: 'Knock knock', desc: 'Get a visit from a friend\u2019s buddy.' },
  { id: 'advent', icon: '🎄', name: 'All the doors', desc: 'Open all 25 doors of the advent calendar.' },
  { id: 'event-buddy', icon: '📅', name: 'Limited edition', desc: 'Claim a monthly event buddy.' },
  { id: 'discord', icon: '💬', name: 'Part of the gang', desc: 'Get Bitty Bot by joining the Discord.' },
  { id: 'streamer', icon: '📺', name: 'Going live', desc: 'Open the stream window.' },
  { id: 'regular', icon: '📆', name: 'Regular', desc: 'Use Bitty Buddies on 7 different days.' },
  { id: 'veteran', icon: '🎖️', name: 'Old friends', desc: 'Use Bitty Buddies on 30 different days.' },
  { id: 'outbreak', icon: '🧟', name: 'Patient zero', desc: 'Start a zombie outbreak.', secret: true },
  { id: 'server-down', icon: '🔥', name: 'Have you tried turning it off and on again?', desc: 'Break a server in the Server Room.', secret: true },
  { id: 'night-owl', icon: '🦉', name: 'Night owl', desc: 'Have your buddies out at 3 in the morning.', secret: true },
  { id: 'window-tug', icon: '🪟', name: 'Mischief managed', desc: 'Watch a buddy tug a window about.', secret: true }
];
const BY_ID = Object.fromEntries(LIST.map(a => [a.id, a]));

// What the Control Centre shows: unlocked ones with the date, locked ones (secret ones as ???).
function view(got) {
  return LIST.map(a => got[a.id]
    ? { id: a.id, icon: a.icon, name: a.name, desc: a.desc, at: got[a.id] }
    : a.secret ? { id: a.id, icon: '❔', name: 'Secret achievement', desc: 'Keep playing to find this one.', locked: true }
      : { id: a.id, icon: a.icon, name: a.name, desc: a.desc, locked: true });
}

const api = { LIST, BY_ID, view };
if (typeof module === 'object' && module.exports) module.exports = api;
else if (typeof self !== 'undefined') self.BBAchievements = api;   // the website's Buddy Book shows them too
