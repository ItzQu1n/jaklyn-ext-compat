// Validates every extension under extensions/ before it reaches the registry.
const fs = require('fs');
const path = require('path');

const extensionsDir = path.join(__dirname, '..', 'extensions');
const { readManifest } = require('../dist/manifest.js');

// Permissions that will not work in the browser (see the compatibility layer).
const KNOWN_UNSUPPORTED = new Set([
  'nativeMessaging',
  'identity',
  'debugger',
  'devtools',
  'management',
  'webstore',
]);

let problems = 0;
const fail = (message) => {
  problems += 1;
  console.error('  FAIL', message);
};
const warn = (message) => console.warn('  WARN', message);

for (const id of fs.readdirSync(extensionsDir).sort()) {
  const dir = path.join(extensionsDir, id);
  if (!fs.statSync(dir).isDirectory()) continue;
  console.log(id);

  let manifest;
  try {
    manifest = readManifest(dir);
  } catch (error) {
    fail(error.message);
    continue;
  }

  if (!/^\d+(\.\d+)*$/.test(manifest.version)) {
    fail(`version "${manifest.version}" must be numeric (e.g. 1.0.0)`);
  }
  if (!manifest.description) warn('no description');
  if (!fs.existsSync(path.join(dir, 'icon.png'))) warn('no icon.png (store card falls back to a letter)');

  const checkFile = (file) => {
    if (typeof file === 'string' && !fs.existsSync(path.join(dir, file))) {
      fail(`missing file: ${file}`);
    }
  };

  for (const entry of manifest.content_scripts || []) {
    for (const file of [...(entry.js || []), ...(entry.css || [])]) checkFile(file);
  }
  if (manifest.background?.scripts) manifest.background.scripts.forEach(checkFile);
  checkFile(manifest.background?.service_worker);
  checkFile(manifest.background?.page);
  checkFile(manifest.action?.default_popup);
  checkFile(manifest.browser_action?.default_popup);

  for (const permission of manifest.permissions || []) {
    if (permission.includes('://') || permission === '<all_urls>') continue;
    if (KNOWN_UNSUPPORTED.has(permission)) {
      warn(`permission "${permission}" is not supported by the browser`);
    }
  }
}

if (problems > 0) {
  console.error(`\n${problems} problem(s) found`);
  process.exit(1);
}
console.log('\nAll extension manifests look good');
