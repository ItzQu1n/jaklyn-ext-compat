export type CompatStatus = 'supported' | 'partial' | 'unsupported';

/** One extension API or manifest feature and how well the browser supports it. */
export interface CompatCapability {
  name: string;
  status: CompatStatus;
  detail?: string;
}

/** What an extension needs and what the browser can actually provide. */
export interface CompatReport {
  manifestVersion: number;
  name: string;
  version: string;
  permissions: string[];
  hostPermissions: string[];
  capabilities: CompatCapability[];
}

/** An installed extension as shown in the browser UI. */
export interface ExtensionInfo {
  id: string;
  name: string;
  version: string;
  enabled: boolean;
  report: CompatReport;
}
