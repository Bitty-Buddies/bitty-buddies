// Buddies react to what you're doing (1.4). Everything is worked out on this PC and nothing is sent anywhere:
//  - music playing (Spotify, or a music site in your browser): buddies dance now and then
//  - a game starts: everyone cheers
//  - it's late (11pm to 5am): buddies yawn and doze more
// Low battery is handled in the overlay itself (it can see the battery level).
// nowPlaying() is what Bitty Hub shows your friends ("Playing …", "Listening to …"), and only if you let it.
const windows = require('./windows');

const BROWSERS = /^(chrome|msedge|firefox|opera|brave|vivaldi)\.exe$/;
const MUSIC_SITES = /youtube music|soundcloud|spotify|apple music|deezer|tidal|bandcamp/i;
const LAUNCHERS = /^(steam|steamwebhelper|epicgameslauncher|riotclientservices|battle\.net|eadesktop|galaxyclient|upc)\.exe$/;
const GAME_EXES = /^(robloxplayerbeta|minecraft\.windows|fortniteclient-win64-shipping|valorant-win64-shipping|leagueclient|league of legends|r5apex|cs2|overwatch|rocketleague|gta5|fallguys_client)\.exe$/;

function isMusic(w) {
  if (w.exe === 'spotify.exe') return / - /.test(w.title) && !/^spotify( premium| free)?$/i.test(w.title.trim());
  if (BROWSERS.test(w.exe)) return MUSIC_SITES.test(w.title);
  if (/^(itunes|applemusic|foobar2000|musicbee|aimp)\.exe$/.test(w.exe)) return / - /.test(w.title);
  return false;
}
function isGame(w) {
  if (!w.exe || LAUNCHERS.test(w.exe)) return false;
  const p = w.path.toLowerCase();
  if (p.includes('\\steamapps\\common\\') || p.includes('\\epic games\\') || p.includes('\\riot games\\')) return true;
  if (w.exe === 'javaw.exe' && /minecraft/i.test(w.title)) return true;
  return GAME_EXES.test(w.exe);
}

let timer = null, games = new Set(), lastSleepy = 0, first = true;
function check(send) {
  const list = windows.listWindows();
  if (list.some(isMusic)) send('react', 'music');
  const now = new Set(list.filter(isGame).map(w => w.exe));
  if (!first && [...now].some(g => !games.has(g))) send('react', 'game');
  games = now; first = false;
  const h = new Date().getHours();
  if ((h >= 23 || h < 5) && Date.now() - lastSleepy > 15 * 60 * 1000) { lastSleepy = Date.now(); send('react', 'sleepy'); }
}

// enabled(): whether to react right now (setting on, buddies not hidden). send(channel, data): to the overlay.
function start(enabled, send) {
  if (timer) return;
  timer = setInterval(() => { if (enabled()) { try { check(send); } catch { /* never let this break the app */ } } }, 20 * 1000);
}

// What you're doing right now, for Bitty Hub: a game (and the launcher it came from), or a song on Spotify.
function nowPlaying() {
  let list = [];
  try { list = windows.listWindows(); } catch { return null; }
  const g = list.find(isGame);
  if (g) {
    const p = g.path.toLowerCase();
    const via = p.includes('\\steamapps\\') ? 'Steam' : p.includes('\\epic games\\') ? 'Epic Games' : p.includes('\\riot games\\') ? 'Riot' : '';
    return { kind: 'game', title: g.title.trim().slice(0, 80), via };
  }
  const sp = list.find(w => w.exe === 'spotify.exe' && isMusic(w));
  if (sp) { const [artist, ...rest] = sp.title.split(' - '); return { kind: 'music', app: 'Spotify', artist: artist.trim(), song: rest.join(' - ').trim() }; }
  const m = list.find(isMusic);
  if (m) return { kind: 'music', app: 'Music', artist: '', song: m.title.replace(/ - (Google Chrome|Microsoft Edge|Mozilla Firefox|Opera|Brave)$/i, '').trim().slice(0, 80) };
  return null;
}

module.exports = { nowPlaying, start, supported: () => windows.supported(), isGame, _test: { isMusic, isGame } };
