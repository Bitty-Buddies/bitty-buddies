// This PC's machine ID (HWID), used to lock accounts and licence keys to the computers they're used on, and to
// block a computer. It comes from Windows' own machine ID, scrambled one way with a Bitty-only salt, so the raw
// Windows ID never leaves the PC and the HWID means nothing outside Bitty Buddies.
const { execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let cached = null;
const hash = s => crypto.createHash('sha256').update(`bitty-hwid:${s}`).digest('hex').slice(0, 32);

function machineGuid() {
  return new Promise(resolve => {
    if (process.platform !== 'win32') return resolve('');
    execFile('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'], { timeout: 5000, windowsHide: true }, (err, out = '') => {
      const m = /MachineGuid\s+REG_SZ\s+([0-9a-f-]{20,})/i.exec(out);
      resolve(!err && m ? m[1].toLowerCase() : '');
    });
  });
}

// userData: where to keep a fallback ID if Windows' one can't be read.
async function hwid(userData) {
  if (cached) return cached;
  const guid = await machineGuid();
  if (guid) return (cached = hash(guid));
  const file = path.join(userData, 'device.id');
  try { const s = fs.readFileSync(file, 'utf8').trim(); if (/^[0-9a-f]{32}$/.test(s)) return (cached = s); } catch { /* make one */ }
  const made = crypto.randomBytes(16).toString('hex');
  try { fs.writeFileSync(file, made); } catch { /* fine for this run */ }
  return (cached = made);
}
// Hardware parts, for spotting a banned PC that comes back with a reset Windows ID: the motherboard's ID, the
// main drive's serial number and the network card's address. Each is scrambled one way (16 characters), read
// once a week with PowerShell and kept in device.parts.
let partsCached = null;
function readParts() {
  return new Promise(resolve => {
    if (process.platform !== 'win32') return resolve({});
    const ps = "$ErrorActionPreference='SilentlyContinue';" +
      "$b=(Get-CimInstance Win32_ComputerSystemProduct).UUID;" +
      "$d=(Get-CimInstance Win32_DiskDrive | Sort-Object Index | Select-Object -First 1).SerialNumber;" +
      "$m=(Get-CimInstance Win32_NetworkAdapter -Filter 'PhysicalAdapter=True' | Where-Object { $_.MACAddress -and $_.PNPDeviceID -like 'PCI*' } | Sort-Object DeviceID | Select-Object -First 1).MACAddress;" +
      "Write-Output \"$b|$d|$m\"";
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 15000, windowsHide: true }, (err, out = '') => {
      const [b, d, m] = String(out).trim().split('|').map(x => (x || '').trim());
      const h = (k, v) => crypto.createHash('sha256').update(`bitty-${k}:${v.toLowerCase()}`).digest('hex').slice(0, 16);
      const junk = v => !v || /^(0+|f+|none|to be filled.*|default string|0{8}-0{4}-0{4}-0{4}-0{12}|ffffffff-ffff-ffff-ffff-ffffffffffff)$/i.test(v);
      const out2 = {};
      if (!junk(b)) out2.bios = h('bios', b);
      if (!junk(d)) out2.disk = h('disk', d);
      if (!junk(m)) out2.mac = h('mac', m);
      resolve(err ? {} : out2);
    });
  });
}
async function parts(userData) {
  if (partsCached) return partsCached;
  const file = path.join(userData, 'device.parts');
  try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); if (s && Date.now() - s.at < 7 * 86400000) return (partsCached = s.parts || {}); } catch { /* read them */ }
  const p = await readParts();
  try { fs.writeFileSync(file, JSON.stringify({ at: Date.now(), parts: p })); } catch { /* fine */ }
  return (partsCached = p);
}
module.exports = { hwid, parts };
