const $ = id => document.getElementById(id);

function message(text, good) {
  $('msg').textContent = text || '';
  $('msg').className = 'msg ' + (good ? 'good' : 'err');
}

function render(status) {
  const list = $('list');
  list.textContent = '';
  for (const k of status.keys || []) {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = `✔ ${k.packNames.join(', ')}`;
    const btn = document.createElement('button');
    btn.className = 'alt';
    btn.textContent = 'Remove';
    btn.onclick = async () => {
      btn.disabled = true;
      render(await window.licence.remove(k.id));
      message('Key removed from this computer.', true);
    };
    li.append(label, btn);
    list.appendChild(li);
  }
}

// Two jobs, one small window: paste a licence key, or redeem the purchase code from a shop receipt.
let mode = new URLSearchParams(location.search).get('mode') === 'redeem' ? 'redeem' : 'key';
function setMode(m) {
  mode = m === 'redeem' ? 'redeem' : 'key';
  const r = mode === 'redeem';
  $('title').textContent = r ? '🧾 Redeem a purchase code' : '🔑 Licence keys';
  $('intro').textContent = r
    ? 'Bought a pack? Paste the purchase code from your receipt email (like ABCDE-FGHIJ-KLMNO-PQRST) and the pack unlocks on this PC. No account needed.'
    : 'Already have a Bitty licence key (it starts with BITTY-)? Paste it here. One key holds every pack you own, and a newer key replaces your old one.';
  $('key').placeholder = r ? 'ABCDE-FGHIJ-KLMNO-PQRST' : 'BITTY-…';
  $('activate').textContent = r ? 'Redeem' : 'Unlock';
  $('list').hidden = r;
  document.title = r ? 'Redeem a purchase code' : 'Bitty Buddies licence';
  $('switch').textContent = '';
  const b = document.createElement('button'); b.type = 'button';
  b.textContent = r ? 'Have a BITTY- licence key instead?' : 'Have a purchase code from a receipt instead?';
  b.onclick = () => setMode(r ? 'key' : 'redeem');
  $('switch').append(b);
  $('key').value = ''; message('');
  $('key').focus();
}
$('activate').onclick = async () => {
  $('activate').disabled = true;
  message('Checking…', true);
  try {
    const r = mode === 'redeem' ? await window.licence.redeem($('key').value) : await window.licence.activate($('key').value);
    if (r.error) return message(r.error);
    $('key').value = '';
    render(r);
    message(r.again ? `${r.unlocked} is already unlocked here.` : `Unlocked ${r.unlocked}! Find it in Spawn and build.`, true);
  } finally { $('activate').disabled = false; }
};
window.licence.onMode(setMode);
setMode(mode);
$('key').onkeydown = e => { if (e.key === 'Enter') $('activate').click(); };
$('close').onclick = () => window.licence.close();

window.licence.status().then(s => {
  render(s);
  if (!s.configured) message('Licence keys aren’t set up in this build yet.');
});
