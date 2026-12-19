// Streamer mode (1.4): reads a Twitch channel's chat, anonymously and read-only (no Twitch account or password),
// and turns a few chat commands into plays. Nothing is ever posted to chat.
const COMMANDS = { '!feed': 'treats', '!treats': 'treats', '!ball': 'ball', '!party': 'party', '!dance': 'party', '!conga': 'conga', '!battle': 'battle', '!hi': 'wave', '!wave': 'wave' };
const COOLDOWN = 10 * 1000;   // one command every 10 seconds, so a busy chat can't spam the buddies

let ws = null, channel = '', retry = null, last = 0, onCmd = null, onState = null, state = 'off';
const setState = s => { state = s; if (onState) onState(s); };

function connect() {
  clearTimeout(retry);
  if (!channel || typeof WebSocket === 'undefined') { setState(channel ? 'unsupported' : 'off'); return; }
  setState('connecting');
  const sock = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
  ws = sock;
  sock.onopen = () => {
    sock.send('PASS SCHMOOPIIE');
    sock.send(`NICK justinfan${10000 + Math.floor(Math.random() * 89999)}`);
    sock.send(`JOIN #${channel}`);
  };
  sock.onmessage = e => {
    for (const line of String(e.data).split('\r\n')) {
      if (!line) continue;
      if (line.startsWith('PING')) { sock.send('PONG :tmi.twitch.tv'); continue; }
      if (/ 366 /.test(line)) setState('connected');               // joined the channel
      const m = line.match(/ PRIVMSG #[^ ]+ :(.*)$/);
      if (!m) continue;
      const word = m[1].trim().split(/\s+/)[0].toLowerCase();
      const play = COMMANDS[word];
      if (play && Date.now() - last > COOLDOWN && onCmd) { last = Date.now(); onCmd(play); }
    }
  };
  sock.onclose = () => { if (ws === sock) { ws = null; setState('connecting'); retry = setTimeout(connect, 15000); } };
  sock.onerror = () => { try { sock.close(); } catch { /* closing anyway */ } };
}

// Start (or change channel), or stop with an empty channel.
function watch(name, handlers = {}) {
  const clean = String(name || '').trim().toLowerCase().replace(/^#/, '');
  onCmd = handlers.onCommand || onCmd; onState = handlers.onState || onState;
  const valid = /^[a-z0-9_]{3,25}$/.test(clean) ? clean : '';
  if (valid === channel && ws) return;
  channel = valid;
  if (ws) { const old = ws; ws = null; try { old.close(); } catch { /* gone */ } }
  clearTimeout(retry);
  if (channel) connect(); else setState('off');
}

module.exports = { watch, stop: () => watch(''), state: () => state, COMMANDS };
