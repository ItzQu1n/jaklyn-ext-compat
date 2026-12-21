# jaklyn-ext-compat

Extension compatibility framework for Electron-based browsers.

It lets an Electron app install and manage Chromium extensions without being
tied to Electron itself: a `.crx`, `.zip` or folder is unpacked safely, its
manifest is validated, a compatibility report explains what the browser can and
cannot provide, and installed extensions are persisted, enabled, disabled and
removed. Loading and unloading are injected as callbacks, so the same framework
works with any Electron session (or a test double).

## Install

```sh
npm install jaklyn-ext-compat
```

## Usage

```ts
import { ExtensionManager } from 'jaklyn-ext-compat';
import { session } from 'electron';

const manager = new ExtensionManager({
  extensionsDir: '/path/to/userData/extensions',
  stateFile: '/path/to/userData/extensions.json',
  load: async (dir) => {
    const extension = await session.defaultSession.loadExtension(dir);
    return extension.id;
  },
  unload: (id) => {
    session.defaultSession.removeExtension(id);
  },
  onChange: (extensions) => {
    console.log(extensions);
  },
});

// Re-load enabled extensions after a restart.
manager.restore();

// Install from a .crx, .zip or directory.
const info = await manager.install('/path/to/extension.crx');
console.log(info.report);

// Manage installed extensions.
manager.setEnabled(info.id, false);
manager.remove(info.id);
```

### Lower-level pieces

```ts
import {
  unpackExtension,
  readManifest,
  resolveName,
  analyzeExtension,
} from 'jaklyn-ext-compat';

await unpackExtension('extension.crx', '/tmp/unpacked');
const manifest = readManifest('/tmp/unpacked');
const name = resolveName('/tmp/unpacked', manifest);
const report = analyzeExtension('/tmp/unpacked');
```

## Compatibility report

`analyzeExtension` maps an extension's permissions and manifest features to a
`CompatReport`: the manifest version, name, version, requested permissions and
host permissions, plus a list of capabilities. Each `CompatCapability` has a
`name`, a `status` of `supported`, `partial` or `unsupported`, and an optional
`detail` explaining the limitation. Unknown permissions are reported as
`unsupported` with a "may still work" note rather than being silently claimed
to work.

## API

- `unpackExtension(source, targetDir, options?)` - unpack a directory, `.zip`
  or `.crx` into `targetDir`, rejecting path traversal and oversized archives.
  `options.maxBytes` caps the total uncompressed size (200 MiB by default).
- `readManifest(dir)` - read and validate `manifest.json`; throws
  `ExtensionError` when it is missing, invalid or incomplete.
- `resolveName(dir, manifest)` - resolve a `__MSG_name__` manifest name through
  the extension's `_locales`.
- `analyzeExtension(dir)` - build a `CompatReport` for an unpacked extension.
- `ExtensionManager` - install, persist, restore, enable/disable and remove
  extensions through injected `load`/`unload` callbacks.

Exported types: `CompatStatus`, `CompatCapability`, `CompatReport`,
`ExtensionInfo`, `ExtensionManifest`, `UnpackOptions`, `ExtensionManagerOptions`.
`ExtensionError` is the error class thrown for user-facing extension problems.

## Development

```sh
npm install
npm run build
npm test
```

Tests use the Node test runner against fixtures in `tests/fixtures/extensions/`.

## License

MIT - see [LICENSE](LICENSE).

## Extension registry

This repository is also the extension registry the browser installs from:

- `registry/index.json` - the catalog (`native` = hosted here with a pinned SHA-256, `external` = a link to the official release)
- `registry/packages/` - hosted extension packages
- `extensions/<id>/` - source of first-party extensions

Add or update an extension under `extensions/<id>/`, then run:

```bash
npm run registry
```

That repackages everything into `registry/packages/` and rewrites `registry/index.json` (external entries are preserved).

Hosting policy: an extension is only hosted natively when its license permits redistribution **and** it can be maintained here. Everything else is listed as `external` and points at its official release.

Consumers use `parseRegistry`, `resolvePackageUrl` and `verifyPackage` to validate the index and the downloaded package hash before installing.


## Compatibility shims

`patchExtension(dir)` injects shims for extension APIs Electron does not provide
before the extension is loaded:

- `chrome.notifications` - backed by the web Notification API (clicks are forwarded to `onClicked`)
- `chrome.declarativeNetRequest` - rules are evaluated on top of `chrome.webRequest` (blocking),
  including static rulesets from `rule_resources`; the manifest gains the
  `webRequest`/`webRequestBlocking` permissions it needs

Only extensions that request those permissions are touched, and a shim failure
never blocks an install. DNR support is best effort: common conditions
(`urlFilter` with Chrome syntax, `regexFilter`, `resourceTypes`, domain
conditions) and actions (`block`, `allow`, `redirect`, `upgradeScheme`) work;
advanced rule types do not.


### Signing

`registry/index.json` is signed with an Ed25519 key; the browser verifies
`registry/index.json.sig` before trusting the index. The private key lives
outside the repo (`~/.config/jaklyn/registry-signing-key.pem` by default, or
`JAKLYN_REGISTRY_KEY`). The matching public key is embedded in the browser.

```bash
npm run build && npm run registry   # rebuilds, embeds icons and signs
```

## Authoring extensions

```bash
npm run new-extension -- my-extension "My Extension"   # scaffold under extensions/
# edit extensions/my-extension/ (manifest.json, content script, optional icon.png)
npm run lint:extensions                                # validate manifests and referenced files
npm run registry                                       # lint, package, embed icons, sign
```

`npm run registry` refuses to package when the linter finds a problem (missing files,
bad version, unsupported permissions are warnings).
