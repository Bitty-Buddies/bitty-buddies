// Reads a Twitch channel's chat, anonymously and read-only (no Twitch account or password). Nothing is ever posted.
// Streamer mode (1.4) uses the module itself (watch/stop); Bitty Stream makes its own reader with create(),
// which also passes on every chat message and subs, resubs, gift subs, raids and bits.
const COMMANDS = { '!feed': 'treats', '!treats': 'treats', '!ball': 'ball', '!party': 'party', '!dance': 'party', '!conga': 'conga', '!battle': 'battle', '!hi': 'wave', '!wave': 'wave' };
const COOLDOWN = 10 * 1000;   // one play command every 10 seconds, so a busy chat can't spam the buddies

function tagsOf(raw) {
  const t = {};
  for (const kv of raw.split(';')) { const i = kv.indexOf('='); t[kv.slice(0, i)] = kv.slice(i + 1).replace(/\\s/g, ' ').replace(/\\:/g, ';').replace(/\\\\/g, '\\'); }
  return t;
}

function create(handlers = {}) {
  let ws = null, channel = '', retry = null, last = 0, state = 'off';
  const setState = s => { state = s; if (handlers.onState) handlers.onState(s); };
  function connect() {
    clearTimeout(retry);
    if (!channel || typeof WebSocket === 'undefined') { setState(channel ? 'unsupported' : 'off'); return; }
    setState('connecting');
    const sock = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    ws = sock;
    sock.onopen = () => {
      if (handlers.onChat || handlers.onEvent) sock.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      sock.send('PASS SCHMOOPIIE');
      sock.send(`NICK justinfan${10000 + Math.floor(Math.random() * 89999)}`);
      sock.send(`JOIN #${channel}`);
    };
    sock.onmessage = e => {
      for (let line of String(e.data).split('\r\n')) {
        if (!line) continue;
        if (line.startsWith('PING')) { sock.send('PONG :tmi.twitch.tv'); continue; }
        if (/ 366 /.test(line)) setState('connected');
        let tags = {};
        if (line[0] === '@') { const sp = line.indexOf(' '); tags = tagsOf(line.slice(1, sp)); line = line.slice(sp + 1); }
        const pm = line.match(/^:([^!]+)![^ ]+ PRIVMSG #[^ ]+ :(.*)$/);
        if (pm) {
          const user = pm[1], text = pm[2].trim();
          const msg = { user, name: tags['display-name'] || user, color: /^#[0-9a-f]{6}$/i.test(tags.color || '') ? tags.color : '', text, bits: Number(tags.bits || 0), mod: tags.mod === '1' || /broadcaster/.test(tags.badges || '') };
          if (handlers.onChat) handlers.onChat(msg);
          if (msg.bits > 0 && handlers.onEvent) handlers.onEvent({ type: 'bits', name: msg.name, amount: msg.bits });
          const play = COMMANDS[text.split(/\s+/)[0].toLowerCase()];
          if (play && Date.now() - last > COOLDOWN && handlers.onCommand) { last = Date.now(); handlers.onCommand(play, msg); }
          continue;
        }
        if (/ USERNOTICE #/.test(line) && handlers.onEvent) {
          const id = tags['msg-id'] || '', name = tags['msg-param-displayName'] || tags['display-name'] || tags.login || 'Someone';
          if (id === 'sub' || id === 'resub') handlers.onEvent({ type: 'sub', name, months: Number(tags['msg-param-cumulative-months'] || 1) });
          else if (id === 'subgift' || id === 'submysterygift') handlers.onEvent({ type: 'gift', name: tags['display-name'] || name, amount: Number(tags['msg-param-mass-gift-count'] || 1) });
          else if (id === 'raid') handlers.onEvent({ type: 'raid', name, viewers: Number(tags['msg-param-viewerCount'] || 0) });
        }
      }
    };
    sock.onclose = () => { if (ws === sock) { ws = null; setState('connecting'); retry = setTimeout(connect, 15000); } };
    sock.onerror = () => { try { sock.close(); } catch { /* closing anyway */ } };
  }
  // Start (or change channel), or stop with an empty channel.
  function watch(name) {
    const clean = String(name || '').trim().toLowerCase().replace(/^#/, '').replace(/^https?:\/\/(www\.)?twitch\.tv\//, '').split(/[/?]/)[0];
    const valid = /^[a-z0-9_]{3,25}$/.test(clean) ? clean : '';
    if (valid === channel && ws) return;
    channel = valid;
    if (ws) { const old = ws; ws = null; try { old.close(); } catch { /* gone */ } }
    clearTimeout(retry);
    if (channel) connect(); else setState('off');
  }
  return { watch, stop: () => watch(''), state: () => state, channel: () => channel };
}

// The original single reader (streamer mode).
let main = null, mainHandlers = {};
function watch(name, handlers = {}) {
  mainHandlers.onCommand = handlers.onCommand || mainHandlers.onCommand; mainHandlers.onState = handlers.onState || mainHandlers.onState;
  if (!main) main = create({ onCommand: (p) => mainHandlers.onCommand && mainHandlers.onCommand(p), onState: s => mainHandlers.onState && mainHandlers.onState(s) });
  main.watch(name);
}
module.exports = { watch, stop: () => main && main.stop(), state: () => (main ? main.state() : 'off'), COMMANDS, create };
