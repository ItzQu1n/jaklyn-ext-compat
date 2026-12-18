import * as fs from 'fs';
import * as path from 'path';
import { ExtensionManifest, readManifest } from './manifest';

export interface PatchResult {
  /** Names of the shims that were injected. */
  shims: string[];
}

const SHIM_FILE = 'jaklyn-shims.js';
const WRAPPER_FILE = 'jaklyn-sw.js';

interface ShimDefinition {
  name: string;
  file: string;
  applies: (manifest: ExtensionManifest) => boolean;
}

const SHIMS: ShimDefinition[] = [
  {
    name: 'action',
    file: 'action.js',
    applies: (manifest) => !!(manifest.action || manifest.browser_action),
  },
  {
    name: 'contextMenus',
    file: 'context-menus.js',
    applies: (manifest) => hasPermission(manifest, 'contextMenus'),
  },
  {
    name: 'gaps',
    file: 'gaps.js',
    applies: (manifest) => !!manifest.background,
  },
  {
    name: 'webNavigation',
    file: 'web-navigation.js',
    applies: (manifest) => hasPermission(manifest, 'webNavigation'),
  },
  {
    name: 'notifications',
    file: 'notifications.js',
    applies: (manifest) => hasPermission(manifest, 'notifications'),
  },
  {
    name: 'declarativeNetRequest',
    file: 'declarative-net-request.js',
    applies: (manifest) =>
      ['declarativeNetRequest', 'declarativeNetRequestWithHostAccess', 'declarativeNetRequestFeedback'].some(
        (permission) => hasPermission(manifest, permission),
      ),
  },
];

/**
 * Inject compatibility shims for extension APIs Electron does not provide.
 * The shims are prepended to the extension's background context.
 */
export function patchExtension(dir: string): PatchResult {
  const manifest = readManifest(dir);
  const shims = SHIMS.filter((shim) => shim.applies(manifest));
  if (shims.length === 0) return { shims: [] };

  let source = '';
  if (shims.some((shim) => shim.name === 'declarativeNetRequest')) {
    source += `globalThis.__jaklynStaticDnrRules = ${JSON.stringify(staticDnrRules(dir, manifest))};\n`;
    ensureDnrPermissions(manifest);
  }
  for (const shim of shims) {
    source += fs.readFileSync(path.join(__dirname, 'shims', shim.file), 'utf8') + '\n';
  }
  fs.writeFileSync(path.join(dir, SHIM_FILE), source);

  injectBackground(dir, manifest);
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

  return { shims: shims.map((shim) => shim.name) };
}

function hasPermission(manifest: ExtensionManifest, permission: string): boolean {
  return (
    (manifest.permissions ?? []).includes(permission) ||
    (manifest.optional_permissions ?? []).includes(permission)
  );
}

function staticDnrRules(dir: string, manifest: ExtensionManifest): unknown[] {
  const resources = (manifest as { declarative_net_request?: { rule_resources?: unknown } })
    .declarative_net_request?.rule_resources;
  if (!Array.isArray(resources)) return [];

  const rules: unknown[] = [];
  for (const resource of resources as Array<{ path?: string }>) {
    if (!resource?.path) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dir, resource.path), 'utf8'));
      if (Array.isArray(parsed)) rules.push(...parsed);
    } catch {
      // Skip unreadable rulesets.
    }
  }
  return rules;
}

function ensureDnrPermissions(manifest: ExtensionManifest): void {
  const permissions = new Set(manifest.permissions ?? []);
  permissions.add('webRequest');
  permissions.add('webRequestBlocking');
  if (manifest.manifest_version === 2) permissions.add('<all_urls>');
  manifest.permissions = [...permissions];

  if (manifest.manifest_version === 3) {
    const hosts = new Set(manifest.host_permissions ?? []);
    hosts.add('<all_urls>');
    manifest.host_permissions = [...hosts];
  }
}

function injectBackground(dir: string, manifest: ExtensionManifest): void {
  const background = manifest.background;
  if (!background) return;

  if (Array.isArray(background.scripts)) {
    if (!background.scripts.includes(SHIM_FILE)) background.scripts.unshift(SHIM_FILE);
    return;
  }

  if (background.service_worker) {
    const original = background.service_worker;
    const isModule = (background as { type?: string }).type === 'module';
    const wrapper = isModule
      ? `import './${SHIM_FILE}';\nimport './${original}';\n`
      : `importScripts('${SHIM_FILE}', '${original}');\n`;
    fs.writeFileSync(path.join(dir, WRAPPER_FILE), wrapper);
    background.service_worker = WRAPPER_FILE;
    return;
  }

  if (background.page) {
    const pagePath = path.join(dir, background.page);
    let html = fs.readFileSync(pagePath, 'utf8');
    if (html.includes(SHIM_FILE)) return;

    const tag = `<script src="${SHIM_FILE}"></script>`;
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, (match) => `${match}\n    ${tag}`);
    } else if (/<body[^>]*>/i.test(html)) {
      html = html.replace(/<body[^>]*>/i, (match) => `${match}\n    ${tag}`);
    } else {
      html = `${tag}\n${html}`;
    }
    fs.writeFileSync(pagePath, html);
  }
}
