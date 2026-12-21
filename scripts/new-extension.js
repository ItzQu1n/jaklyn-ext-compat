// Scaffolds a new first-party extension.
// Usage: npm run new-extension -- <id> "<Name>"
const fs = require('fs');
const path = require('path');

const [id, name] = process.argv.slice(2);
if (!id || !/^[a-z0-9-]+$/.test(id) || !name) {
  console.log('Usage: npm run new-extension -- <id> "<Name>"');
  process.exit(1);
}

const dir = path.join(__dirname, '..', 'extensions', id);
if (fs.existsSync(dir)) {
  console.error('Extension already exists:', dir);
  process.exit(1);
}
fs.mkdirSync(dir, { recursive: true });

const manifest = {
  manifest_version: 3,
  name,
  version: '1.0.0',
  description: '',
  license: 'MIT',
  content_scripts: [
    { matches: ['<all_urls>'], js: ['content.js'], run_at: 'document_idle' },
  ],
};
fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
fs.writeFileSync(
  path.join(dir, 'content.js'),
  `// ${name}\n(() => {\n  // Content script logic goes here.\n})();\n`,
);

console.log('Created', dir);
console.log('Next: add an optional icon.png, then run: npm run registry');
