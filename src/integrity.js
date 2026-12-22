// Anti-tamper. Bitty Hub is built so Windows refuses to run it if its own files (app.asar) have been changed
// (Electron's asar integrity check), and so it can't be started as plain Node or with a debugger attached.
// On top of that, this reports to our server, with each check-in:
//  - a fingerprint (SHA-256) of app.asar, which the server compares with the release we built
//  - anything odd noticed while running: DevTools opened, a debugger or remote debugging switched on, Node
//    options injected, or changed files in a downloaded app (Farm, Focus, Stream)
// The team sees these in the Admin Tool and can ban the computer. Nothing personal is sent.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { app } = require('electron');
const { execFile } = require('child_process');

const flags = new Set();
let asarHash = '', hashing = Promise.resolve();
let started = false;

function flag(f) { flags.add(f); }

function hashFile(file) {
  return new Promise(resolve => {
    try {
      const h = crypto.createHash('sha256'), s = fs.createReadStream(file);
      s.on('data', d => h.update(d)); s.on('end', () => resolve(h.digest('hex'))); s.on('error', () => resolve(''));
    } catch { resolve(''); }
  });
}

function start() {
  if (started) return; started = true;
  if (!app.isPackaged) return;                       // a developer copy: nothing to check
  const sw = n => app.commandLine.hasSwitch(n);
  if (sw('inspect') || sw('inspect-brk') || sw('remote-debugging-port') || sw('remote-debugging-pipe') || sw('js-flags')) flag('debugger');
  if (process.execArgv.some(a => /^--(inspect|debug)/.test(a))) flag('debugger');
  if (process.env.NODE_OPTIONS || process.env.ELECTRON_RUN_AS_NODE) flag('node-options');
  // DevTools aren't for players: close them straight away, and note it.
  app.on('browser-window-created', (_e, w) => {
    w.webContents.on('devtools-opened', () => { flag('devtools'); try { w.webContents.closeDevTools(); } catch { /* closed */ } });
  });
  app.on('web-contents-created', (_e, wc) => {
    wc.on('devtools-opened', () => { flag('devtools'); try { wc.closeDevTools(); } catch { /* closed */ } });
  });
  const asar = path.join(process.resourcesPath, 'app.asar');
  hashing = hashFile(asar).then(h => { asarHash = h; });
  if (process.platform === 'win32') {
    setTimeout(checkSigner, 20000);
    setTimeout(scanTools, 60000); setInterval(scanTools, 10 * 60000);
  }
}

// Is Bitty Hub.exe still signed by us? Unsigned is fine (a build where signing failed); signed by someone else isn't.
function checkSigner() {
  const ps = `$s=Get-AuthenticodeSignature -LiteralPath '${process.execPath.replace(/'/g, "''")}'; if ($s.SignerCertificate) { $s.SignerCertificate.Subject } else { 'UNSIGNED' }`;
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 20000, windowsHide: true }, (err, out = '') => {
    const subj = String(out).trim();
    if (!err && subj && subj !== 'UNSIGNED' && !/O=Bitty Buddies/i.test(subj) && !/CN=Bitty Buddies/i.test(subj)) flag('other-signer');
  });
}
// Well-known cheat and memory-editing tools running alongside Bitty Hub.
const TOOLS = /^(cheatengine.*|cheat engine.*|x64dbg|x32dbg|x96dbg|ollydbg|dnspy|dnspy-x86|ida|ida64|idaq|idaq64|artmoney.*|squalr|scylla.*|extremeinjector.*)\.exe$/i;
function scanTools() {
  execFile('tasklist', ['/fo', 'csv', '/nh'], { timeout: 15000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, out = '') => {
    if (err) return;
    for (const line of String(out).split(/\r?\n/)) { const name = (line.split('","')[0] || '').replace(/^"/, ''); if (TOOLS.test(name)) { flag('cheat-tool'); return; } }
  });
}

// Sent with each device check-in.
async function report() {
  await Promise.race([hashing, new Promise(r => setTimeout(r, 3000))]);
  return { asar: asarHash, arch: process.arch === 'arm64' ? 'arm64' : 'x64', flags: [...flags] };
}

module.exports = { start, flag, report, hashFile };
