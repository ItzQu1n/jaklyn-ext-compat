// Packages extensions/ into registry/packages and rebuilds registry/index.json.
// External (non-hosted) entries already in the index are preserved.
const AdmZip = require('adm-zip');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const extensionsDir = path.join(root, 'extensions');
const registryDir = path.join(root, 'registry');
const packagesDir = path.join(registryDir, 'packages');
const indexPath = path.join(registryDir, 'index.json');

// Store categories per hosted extension id.
const CATEGORIES = {
  'always-dark': ['Appearance', 'Dark mode'],
  'hide-shorts': ['Media', 'YouTube'],
  'cookie-banner-hider': ['Privacy'],
  'video-speed': ['Media', 'Productivity'],
  'auto-scroll': ['Productivity', 'Accessibility'],
};

const existing = fs.existsSync(indexPath)
  ? JSON.parse(fs.readFileSync(indexPath, 'utf8'))
  : { version: 1, extensions: [] };
const external = (existing.extensions || []).filter((entry) => entry.source === 'external');

fs.rmSync(packagesDir, { recursive: true, force: true });
fs.mkdirSync(packagesDir, { recursive: true });

const native = [];
for (const id of fs.readdirSync(extensionsDir).sort()) {
  const dir = path.join(extensionsDir, id);
  if (!fs.statSync(dir).isDirectory()) continue;

  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const fileName = `${id}-${manifest.version}.zip`;
  const zip = new AdmZip();
  zip.addLocalFolder(dir);
  const buffer = zip.toBuffer();
  fs.writeFileSync(path.join(packagesDir, fileName), buffer);

  native.push({
    id,
    name: manifest.name,
    version: manifest.version,
    description: manifest.description || '',
    source: 'native',
    license: manifest.license || 'MIT',
    package: `packages/${fileName}`,
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    permissions: manifest.permissions || [],
    categories: CATEGORIES[id] || [],
    size: buffer.length,
  });
}

const extensions = [...native, ...external].sort((a, b) => a.name.localeCompare(b.name));
fs.writeFileSync(indexPath, JSON.stringify({ version: 1, extensions }, null, 2) + '\n');
console.log(`Registry rebuilt: ${native.length} native, ${external.length} external`);
