import { useCallback, useEffect, useState } from 'react';
import { downloadLog, listLogs } from '../api/logs';
import { useAuthStore } from '../store/authStore';
import { formatBytes, formatDate } from '../utils/format';
import { PresignDialog } from '../components/PresignDialog';
import type { LogFile } from '../types';

const PROVIDER = 'aws';

export function LogsPage() {
  const isAdmin = useAuthStore((state) => state.user?.role === 'admin');

  const [files, setFiles] = useState<LogFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [presignKey, setPresignKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setFiles(await listLogs(PROVIDER));
    } catch {
      setError('Could not load log files. Is the storage backend reachable?');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDownload(key: string) {
    setBusyKey(key);
    try {
      await downloadLog(PROVIDER, key);
    } catch {
      setError(`Failed to download ${key}.`);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="logs-page">
      <div className="page-heading">
        <div>
          <h1>Log files</h1>
          <p className="subtitle">Provider: AWS S3 · Bucket: app-logs</p>
        </div>
        <button className="btn btn-ghost" onClick={load} disabled={loading}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="empty">Loading...</div>
      ) : files.length === 0 ? (
        <div className="empty">No log files found in this bucket.</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Size</th>
              <th>Last modified</th>
              <th className="actions-col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {files.map((file) => (
              <tr key={file.key}>
                <td className="mono">{file.key}</td>
                <td>{formatBytes(file.size)}</td>
                <td>{formatDate(file.lastModified)}</td>
                <td className="actions-col">
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => handleDownload(file.key)}
                    disabled={busyKey === file.key}
                  >
                    {busyKey === file.key ? 'Downloading...' : 'Download'}
                  </button>
                  {isAdmin && (
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setPresignKey(file.key)}
                    >
                      Temporary link
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {presignKey && (
        <PresignDialog
          provider={PROVIDER}
          fileKey={presignKey}
          onClose={() => setPresignKey(null)}
        />
      )}
    </div>
  );
}
