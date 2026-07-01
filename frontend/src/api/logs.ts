import { api } from './client';
import type { LogFile, PresignResponse } from '../types';

interface ListResponse {
  provider: string;
  bucket: string;
  files: LogFile[];
}

export async function listLogs(provider: string, bucket?: string): Promise<LogFile[]> {
  const { data } = await api.get<ListResponse>('/api/logs', {
    params: { provider, bucket },
  });
  return data.files;
}

export async function downloadLog(provider: string, key: string, bucket?: string): Promise<void> {
  const response = await api.get('/api/logs/download', {
    params: { provider, key, bucket },
    responseType: 'blob',
  });

  const url = URL.createObjectURL(response.data as Blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = key.split('/').pop() ?? 'download.log';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function requestPresignedUrl(
  provider: string,
  key: string,
  expiresInSeconds: number,
  bucket?: string,
): Promise<PresignResponse> {
  const { data } = await api.post<PresignResponse>('/api/logs/presign', {
    provider,
    key,
    bucket,
    expiresInSeconds,
  });
  return data;
}
