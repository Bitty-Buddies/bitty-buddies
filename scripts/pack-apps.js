// Packs the Bitty Hub apps (src/apps/farm, focus, stream) into one-file bundles for the release, and writes
// src/apps/catalog.json with each bundle's fingerprint, so Bitty Hub only installs the exact files it was built
// with. The apps' folders are left out of the installer (see "files" in package.json): people download the
// ones they want from the Hub's store. Run before electron-builder: node scripts/pack-apps.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const APPS = path.join(ROOT, 'src', 'apps');
const OUT = path.join(ROOT, 'dist', 'apps');
const ver = require(path.join(ROOT, 'package.json')).version;
const walk = (d, pre = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name), pre + e.name + '/') : [pre + e.name]);
fs.mkdirSync(OUT, { recursive: true });
const catalog = { ver, apps: {} };
for (const id of ['farm', 'focus', 'stream']) {
  const dir = path.join(APPS, id), files = {};
  for (const rel of walk(dir).sort()) files[rel] = fs.readFileSync(path.join(dir, rel)).toString('base64');
  const buf = Buffer.from(JSON.stringify({ id, ver, files }));
  fs.writeFileSync(path.join(OUT, `bitty-${id}.json`), buf);
  catalog.apps[id] = { sha256: crypto.createHash('sha256').update(buf).digest('hex'), size: buf.length };
  console.log(`bitty-${id}.json  ${(buf.length / 1024).toFixed(0)} KB  ${Object.keys(files).length} files`);
}
fs.writeFileSync(path.join(APPS, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
