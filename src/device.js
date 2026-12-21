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
module.exports = { hwid };
