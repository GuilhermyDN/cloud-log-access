import { Readable } from 'node:stream';

export interface LogObject {
  key: string;
  size: number;
  lastModified: string | null;
}

export interface DownloadResult {
  body: Readable;
  contentType: string;
  contentLength?: number;
}

export interface StorageProvider {
  readonly id: string;
  listLogs(bucket: string, prefix?: string): Promise<LogObject[]>;
  download(bucket: string, key: string): Promise<DownloadResult>;
  getPresignedUrl(bucket: string, key: string, expiresInSeconds: number): Promise<string>;
}

const registry = new Map<string, StorageProvider>();

export function registerProvider(provider: StorageProvider): void {
  registry.set(provider.id, provider);
}

export function getProvider(id: string): StorageProvider | undefined {
  return registry.get(id);
}

export function listProviders(): string[] {
  return [...registry.keys()];
}
