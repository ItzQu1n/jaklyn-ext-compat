import { createHash, sign, verify } from 'crypto';
import { ExtensionError } from './manifest';

export type RegistrySource = 'native' | 'external';

/** One extension listed in the registry index. */
export interface RegistryEntry {
  id: string;
  name: string;
  version: string;
  description: string;
  source: RegistrySource;
  license?: string;
  /** Relative package path (native entries). */
  package?: string;
  /** SHA-256 of the package file (native entries). */
  sha256?: string;
  downloadUrl?: string;
  homepage?: string;
  permissions?: string[];
  /** Free-form categories for browsing the store. */
  categories?: string[];
  /** Size of the hosted package in bytes. */
  size?: number;
  /** Icon as an image data URL. */
  icon?: string;
}

export interface RegistryIndex {
  version: number;
  extensions: RegistryEntry[];
}

const SHA256_RE = /^[0-9a-f]{64}$/i;

/** Parse and validate a registry index JSON document. */
export function parseRegistry(json: string): RegistryIndex {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ExtensionError('Registry index is not valid JSON');
  }

  const data = raw as Partial<RegistryIndex> | null;
  if (!data || typeof data !== 'object' || !Array.isArray(data.extensions)) {
    throw new ExtensionError('Registry index is malformed');
  }

  return {
    version: typeof data.version === 'number' ? data.version : 1,
    extensions: data.extensions.map(validateEntry),
  };
}

function validateEntry(raw: RegistryEntry): RegistryEntry {
  if (!raw || typeof raw.id !== 'string' || !raw.id) {
    throw new ExtensionError('Registry entry is missing an id');
  }
  if (typeof raw.name !== 'string' || !raw.name) {
    throw new ExtensionError(`Registry entry ${raw.id} is missing a name`);
  }
  if (raw.source !== 'native' && raw.source !== 'external') {
    throw new ExtensionError(`Registry entry ${raw.id} has an invalid source`);
  }
  if (raw.source === 'native') {
    if (typeof raw.package !== 'string' || !raw.package) {
      throw new ExtensionError(`Registry entry ${raw.id} is missing its package path`);
    }
    if (typeof raw.sha256 !== 'string' || !SHA256_RE.test(raw.sha256)) {
      throw new ExtensionError(`Registry entry ${raw.id} is missing a valid sha256`);
    }
  } else if (typeof raw.downloadUrl !== 'string' && typeof raw.homepage !== 'string') {
    throw new ExtensionError(`Registry entry ${raw.id} needs a downloadUrl or homepage`);
  }

  return {
    id: raw.id,
    name: raw.name,
    version: typeof raw.version === 'string' ? raw.version : '0',
    description: typeof raw.description === 'string' ? raw.description : '',
    source: raw.source,
    license: typeof raw.license === 'string' ? raw.license : undefined,
    package: typeof raw.package === 'string' ? raw.package : undefined,
    sha256: typeof raw.sha256 === 'string' ? raw.sha256.toLowerCase() : undefined,
    downloadUrl: typeof raw.downloadUrl === 'string' ? raw.downloadUrl : undefined,
    homepage: typeof raw.homepage === 'string' ? raw.homepage : undefined,
    permissions: Array.isArray(raw.permissions)
      ? raw.permissions.filter((permission) => typeof permission === 'string')
      : [],
    categories: Array.isArray(raw.categories)
      ? raw.categories.filter((category) => typeof category === 'string')
      : [],
    size: typeof raw.size === 'number' && raw.size >= 0 ? raw.size : undefined,
    icon:
      typeof raw.icon === 'string' && /^data:image\//.test(raw.icon) ? raw.icon : undefined,
  };
}

/** Absolute URL of a native entry's package, relative to the index URL. */
export function resolvePackageUrl(entry: RegistryEntry, registryBaseUrl: string): string | null {
  if (entry.source !== 'native' || !entry.package) return null;
  const base = registryBaseUrl.endsWith('/') ? registryBaseUrl : `${registryBaseUrl}/`;
  return new URL(entry.package, base).toString();
}

/** Sign the exact index JSON bytes with an Ed25519 private key (PEM). */
export function signRegistry(indexJson: string, privateKeyPem: string): string {
  return sign(null, Buffer.from(indexJson, 'utf8'), privateKeyPem).toString('base64');
}

/** Verify an index against a detached signature and an Ed25519 public key (PEM). */
export function verifyRegistrySignature(
  indexJson: string,
  signatureBase64: string,
  publicKeyPem: string,
): boolean {
  try {
    return verify(
      null,
      Buffer.from(indexJson, 'utf8'),
      publicKeyPem,
      Buffer.from(signatureBase64, 'base64'),
    );
  } catch {
    return false;
  }
}

export function sha256Hex(data: Buffer | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

/** True when the downloaded package matches the index's pinned hash. */
export function verifyPackage(data: Buffer | Uint8Array, expectedSha256: string): boolean {
  return sha256Hex(data) === expectedSha256.toLowerCase();
}
