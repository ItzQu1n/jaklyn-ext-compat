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
  'youtube-cinema': ['Media', 'YouTube'],
  'reading-focus': ['Reading', 'Accessibility'],
  'grayscale': ['Accessibility', 'Appearance'],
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

  const iconPath = path.join(dir, 'icon.png');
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
    ...(fs.existsSync(iconPath)
      ? { icon: `data:image/png;base64,${fs.readFileSync(iconPath).toString('base64')}` }
      : {}),
  });
}

const extensions = [...native, ...external].sort((a, b) => a.name.localeCompare(b.name));
const indexJson = JSON.stringify({ version: 1, extensions }, null, 2) + '\n';
fs.writeFileSync(indexPath, indexJson);

// Sign the exact index bytes with the registry key (kept outside the repo).
const keyPath =
  process.env.JAKLYN_REGISTRY_KEY || path.join(process.env.HOME || '', '.config', 'jaklyn', 'registry-signing-key.pem');
const signaturePath = `${indexPath}.sig`;
if (fs.existsSync(keyPath)) {
  const { signRegistry } = require('../dist/registry.js');
  fs.writeFileSync(signaturePath, signRegistry(indexJson, fs.readFileSync(keyPath, 'utf8')));
  console.log('Registry signed:', signaturePath);
} else {
  fs.rmSync(signaturePath, { force: true });
  console.log('No signing key found - registry not signed');
}

console.log(`Registry rebuilt: ${native.length} native, ${external.length} external`);
