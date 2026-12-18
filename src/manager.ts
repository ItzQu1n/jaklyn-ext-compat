import * as fs from 'fs';
import * as path from 'path';
import { CompatReport, ExtensionInfo } from './types';
import { analyzeExtension } from './compat';
import { ExtensionError, readManifest, resolveName } from './manifest';
import { patchExtension } from './patch';
import { unpackExtension } from './unpack';

export interface ExtensionManagerOptions {
  /** Where unpacked extensions are stored. */
  extensionsDir: string;
  /** JSON file holding the installed records. */
  stateFile: string;
  /** Loads an unpacked extension into a session and resolves its id. */
  load: (dir: string) => Promise<string>;
  /** Unloads an extension from the session. */
  unload: (id: string) => void;
  onChange?: (extensions: ExtensionInfo[]) => void;
}

interface StoredRecord {
  id: string;
  name: string;
  version: string;
  path: string;
  enabled: boolean;
  report: CompatReport;
}

/** Installs, persists and manages unpacked Chromium extensions. */
export class ExtensionManager {
  private readonly options: ExtensionManagerOptions;
  private records = new Map<string, StoredRecord>();

  constructor(options: ExtensionManagerOptions) {
    this.options = options;
    this.loadState();
  }

  list(): ExtensionInfo[] {
    return [...this.records.values()].map(toInfo);
  }

  /** Re-load every enabled extension (call once at startup). */
  restore(): void {
    for (const record of this.records.values()) {
      if (!record.enabled) continue;
      this.options.load(record.path).catch((error) => {
        console.error(`Failed to restore extension ${record.name}:`, error);
      });
    }
    this.emit();
  }

  async install(source: string): Promise<ExtensionInfo> {
    const stagingDir = path.join(this.options.extensionsDir, '.unpacking');
    await unpackExtension(source, stagingDir);

    // Archives often wrap the extension in a single top-level folder.
    const root = findManifestRoot(stagingDir);
    const manifest = readManifest(root);
    const name = resolveName(root, manifest);
    const dir = path.join(
      this.options.extensionsDir,
      `${slugify(name)}-${slugify(manifest.version)}`,
    );

    fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(root, dir);
    fs.rmSync(stagingDir, { recursive: true, force: true });

    // Best effort: a shim failure must not block installing the extension.
    try {
      patchExtension(dir);
    } catch (error) {
      console.error('Failed to apply compatibility shims:', error);
    }

    const report = analyzeExtension(dir);

    let id: string;
    try {
      id = await this.options.load(dir);
    } catch (error) {
      fs.rmSync(dir, { recursive: true, force: true });
      const detail = error instanceof Error ? error.message : String(error);
      throw new ExtensionError(`Failed to load extension: ${detail}`);
    }

    const previous = this.records.get(id);
    if (previous && previous.path !== dir) {
      fs.rmSync(previous.path, { recursive: true, force: true });
    }

    const record: StoredRecord = {
      id,
      name,
      version: manifest.version,
      path: dir,
      enabled: true,
      report,
    };
    this.records.set(id, record);
    this.save();
    this.emit();
    return toInfo(record);
  }

  remove(id: string): void {
    const record = this.records.get(id);
    if (!record) return;

    try {
      this.options.unload(id);
    } catch (error) {
      console.error(`Failed to unload extension ${id}:`, error);
    }

    this.records.delete(id);
    fs.rmSync(record.path, { recursive: true, force: true });
    this.save();
    this.emit();
  }

  setEnabled(id: string, enabled: boolean): void {
    const record = this.records.get(id);
    if (!record || record.enabled === enabled) return;

    if (enabled) {
      this.options.load(record.path).catch((error) => {
        console.error(`Failed to enable extension ${id}:`, error);
      });
    } else {
      try {
        this.options.unload(id);
      } catch (error) {
        console.error(`Failed to unload extension ${id}:`, error);
      }
    }

    record.enabled = enabled;
    this.save();
    this.emit();
  }

  private loadState(): void {
    try {
      const raw = JSON.parse(fs.readFileSync(this.options.stateFile, 'utf8')) as StoredRecord[];
      if (!Array.isArray(raw)) return;
      for (const record of raw) {
        if (!record || typeof record.id !== 'string' || typeof record.path !== 'string') continue;
        if (!fs.existsSync(record.path)) continue;
        this.records.set(record.id, record);
      }
    } catch {
      // First run or unreadable state: start empty.
    }
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.options.stateFile), { recursive: true });
      fs.writeFileSync(
        this.options.stateFile,
        JSON.stringify([...this.records.values()], null, 2),
      );
    } catch (error) {
      console.error('Failed to save extensions:', error);
    }
  }

  private emit(): void {
    this.options.onChange?.(this.list());
  }
}

function toInfo(record: StoredRecord): ExtensionInfo {
  return {
    id: record.id,
    name: record.name,
    version: record.version,
    enabled: record.enabled,
    report: record.report,
  };
}

function findManifestRoot(dir: string): string {
  if (fs.existsSync(path.join(dir, 'manifest.json'))) return dir;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(dir, entry.name);
    if (fs.existsSync(path.join(candidate, 'manifest.json'))) return candidate;
  }
  return dir;
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'extension';
}
