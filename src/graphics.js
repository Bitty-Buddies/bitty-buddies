// Graphics auto-optimise. Picks how smooth and busy Bitty Hub's animations are for this PC:
//   high      60 frames a second, every effect
//   balanced  40 frames a second, every effect (how Bitty Hub always ran before)
//   low       30 frames a second, fewer particles and lighter snow
//   saver     20 frames a second, few particles, light snow, apps redraw less often
// It checks the PC the first time Bitty Hub starts, after every Bitty Hub update, and when an app (Farm, Focus,
// Stream) is downloaded or updated. On battery it drops one step. If the desktop can't keep up, it drops one step
// for the rest of that run. Players can pick a level themselves in Settings → Graphics, and then it's left alone.
const os = require('os');

const TIERS = {
  high: { fps: 60, fx: 1, snow: 1, appMs: 50 },
  balanced: { fps: 40, fx: 1, snow: 1, appMs: 66 },
  low: { fps: 30, fx: 0.5, snow: 0.6, appMs: 100 },
  saver: { fps: 20, fx: 0.25, snow: 0.35, appMs: 200 },
};
const ORDER = ['saver', 'low', 'balanced', 'high'];
const NAMES = { high: 'High', balanced: 'Balanced', low: 'Low', saver: 'Power saver' };
const down = t => ORDER[Math.max(0, ORDER.indexOf(t) - 1)];

// Look at the PC and pick a level. Never throws: if anything can't be read it settles on 'balanced'.
async function detect(app, screen) {
  const info = { cores: 0, memGB: 0, gpu: '', vendor: '', software: false, pixels: 0, hz: 0 };
  try { info.cores = os.cpus().length; info.memGB = Math.round(os.totalmem() / 2 ** 30); } catch { /* unknown */ }
  try {
    const g = await app.getGPUInfo('basic');
    const devs = (g && g.gpuDevice) || [];
    const d = devs.find(x => x.active) || devs[0] || {};
    info.vendor = { 0x10de: 'NVIDIA', 0x1002: 'AMD', 0x8086: 'Intel', 0x1414: 'Microsoft' }[d.vendorId] || '';
    info.gpu = String(d.deviceString || d.description || '').slice(0, 80);
    info.discrete = devs.some(x => x.vendorId === 0x10de || x.vendorId === 0x1002);
    if (d.vendorId === 0x1414) info.software = true;           // Microsoft Basic Render Driver: no real graphics card
  } catch { /* unknown */ }
  try { const f = app.getGPUFeatureStatus(); if (/disabled|software|unavailable/.test(String(f.gpu_compositing || ''))) info.software = true; } catch { /* unknown */ }
  try {
    for (const d of screen.getAllDisplays()) {
      info.pixels += Math.round(d.size.width * d.scaleFactor) * Math.round(d.size.height * d.scaleFactor);
      if (d.displayFrequency) info.hz = Math.max(info.hz, d.displayFrequency);
    }
  } catch { /* unknown */ }

  let tier;
  if (info.software) tier = 'saver';
  else {
    let score = 0;
    if (info.cores >= 8) score++; if (info.cores && info.cores <= 2) score--;
    if (info.memGB >= 16) score++; if (info.memGB && info.memGB <= 4) score--;
    if (info.discrete) score++;
    if (info.pixels > 3840 * 2160) score--;                    // lots of screen to draw on
    tier = score >= 2 ? 'high' : score >= 0 ? 'balanced' : score === -1 ? 'low' : 'saver';
    if (tier === 'high' && info.hz && info.hz < 60) tier = 'balanced';
  }
  return { tier, info };
}

module.exports = { TIERS, ORDER, NAMES, down, detect };
