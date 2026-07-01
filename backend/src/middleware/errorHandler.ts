import type { NextFunction, Request, Response } from 'express';

interface StorageError extends Error {
  name: string;
  $metadata?: { httpStatusCode?: number };
}

export function errorHandler(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  const error = err as StorageError;
  const notFound = error?.name === 'NoSuchKey' || error?.name === 'NotFound' || error?.name === 'NoSuchBucket';

  if (notFound) {
    res.status(404).json({ error: 'The requested object or bucket was not found' });
    return;
  }

  console.error('Unhandled error:', error?.name ?? error, error?.message ?? '');
  res.status(500).json({ error: 'Internal server error' });
}
