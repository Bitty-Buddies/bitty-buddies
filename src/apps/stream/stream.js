// Bitty Stream setup window.
(() => {
  const $ = id => document.getElementById(id);
  let S = null, toastT = 0;
  const toast = m => { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2500); };
  async function act(what, value) { const r = await window.stream.act(what, value); if (r && r.state) { S = r.state; render(); } if (r && (r.error || r.message)) toast(r.error || r.message); return r; }
  function render() {
    if (!S) return;
    const st = $('status');
    st.textContent = { connected: `Connected to ${S.channel}`, connecting: 'Connecting…', off: 'Not connected', unsupported: 'Can’t connect on this PC' }[S.twitch] || S.twitch;
    st.className = 'pill' + (S.twitch === 'connected' ? ' on' : S.twitch === 'connecting' ? ' wait' : '');
    $('count').textContent = S.overlays ? `Overlay open in ${S.overlays} place${S.overlays > 1 ? 's' : ''}` : 'Overlay not open in OBS yet';
    if (document.activeElement !== $('channel')) $('channel').value = S.channel || '';
    $('connect').textContent = S.channel ? 'Disconnect' : 'Connect';
    $('url').value = S.url || 'Starting…';
    if (S.url && $('prev').dataset.src !== S.url) { $('prev').dataset.src = S.url; $('prev').src = `${S.url}?preview=1`; }
    const o = S.config;
    $('o-join').checked = o.join; $('o-bubbles').checked = o.bubbles; $('o-plays').checked = o.plays; $('o-alerts').checked = o.alerts;
    $('o-size').value = String(o.size); if (document.activeElement !== $('o-max')) $('o-max').value = o.maxBuddies; if (document.activeElement !== $('o-idle')) $('o-idle').value = o.idleMin;
    const w = $('who'); w.textContent = '';
    for (const b of S.buddies) { const r = document.createElement('div'); r.className = 'who'; const n = document.createElement('b'); n.textContent = b.name; n.style.color = b.color || '#fff'; const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Send home'; x.onclick = () => act('kick', b.user); r.append(n, x); w.append(r); }
    if (!S.buddies.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Nobody yet. Chatters type !join to get a buddy.'; w.append(p); }
  }
  $('connect').onclick = () => act('channel', S.channel ? '' : $('channel').value);
  $('channel').onkeydown = e => { if (e.key === 'Enter') act('channel', $('channel').value); };
  $('copy').onclick = async () => { await act('copy'); };
  for (const b of document.querySelectorAll('[data-test]')) b.onclick = () => act('test', b.dataset.test);
  const save = () => act('config', { join: $('o-join').checked, bubbles: $('o-bubbles').checked, plays: $('o-plays').checked, alerts: $('o-alerts').checked, size: Number($('o-size').value), maxBuddies: Number($('o-max').value), idleMin: Number($('o-idle').value) });
  for (const id of ['o-join', 'o-bubbles', 'o-plays', 'o-alerts', 'o-size', 'o-max', 'o-idle']) $(id).onchange = save;
  $('clear').onclick = () => act('clear');
  window.stream.onUpdate(s => { S = s; render(); });
  window.stream.state().then(s => { S = s; render(); });
})();
