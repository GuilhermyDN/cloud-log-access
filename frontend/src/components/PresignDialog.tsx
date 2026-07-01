import { useState } from 'react';
import { requestPresignedUrl } from '../api/logs';
import { formatDate } from '../utils/format';
import type { PresignResponse } from '../types';

interface PresignDialogProps {
  provider: string;
  fileKey: string;
  onClose: () => void;
}

const EXPIRY_OPTIONS = [
  { label: '1 minute', value: 60 },
  { label: '5 minutes', value: 300 },
  { label: '15 minutes', value: 900 },
  { label: '1 hour', value: 3600 },
];

export function PresignDialog({ provider, fileKey, onClose }: PresignDialogProps) {
  const [expiresIn, setExpiresIn] = useState(300);
  const [result, setResult] = useState<PresignResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      setResult(await requestPresignedUrl(provider, fileKey, expiresIn));
    } catch {
      setError('Could not generate a temporary link.');
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    if (!result) return;
    try {
      if (!navigator.clipboard) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(result.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('Could not copy automatically. Select and copy the link manually.');
    }
  }

  function changeExpiry(value: number) {
    setExpiresIn(value);
    setResult(null);
    setError(null);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal" onClick={(e) => e.stopPropagation()}>
        <h2>Temporary access link</h2>
        <p className="subtitle mono">{fileKey}</p>

        <label htmlFor="expiry">Expires in</label>
        <select
          id="expiry"
          value={expiresIn}
          onChange={(e) => changeExpiry(Number(e.target.value))}
          disabled={loading}
        >
          {EXPIRY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        {error && <div className="alert alert-error">{error}</div>}

        {result && (
          <div className="presign-result">
            <div className="presign-url mono">{result.url}</div>
            <div className="presign-meta">Valid until {formatDate(result.expiresAt)}</div>
            <div className="presign-actions">
              <button className="btn btn-ghost btn-sm" onClick={copy}>
                {copied ? 'Copied' : 'Copy'}
              </button>
              <a
                className="btn btn-primary btn-sm"
                href={result.url}
                target="_blank"
                rel="noreferrer"
              >
                Open
              </a>
            </div>
          </div>
        )}

        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
          <button className="btn btn-primary" onClick={generate} disabled={loading}>
            {loading ? 'Generating...' : 'Generate link'}
          </button>
        </div>
      </div>
    </div>
  );
}
