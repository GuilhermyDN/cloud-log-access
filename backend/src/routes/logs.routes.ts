import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { authenticate, requireRole } from '../auth/middleware';
import { getProvider, listProviders } from '../storage/provider';

const router = Router();

router.use(authenticate);

const listQuery = z.object({
  provider: z.string().default('aws'),
  bucket: z.string().default(config.defaultBucket),
  prefix: z.string().optional(),
});

const downloadQuery = z.object({
  provider: z.string().default('aws'),
  bucket: z.string().default(config.defaultBucket),
  key: z.string().min(1),
});

const presignBody = z.object({
  provider: z.string().default('aws'),
  bucket: z.string().default(config.defaultBucket),
  key: z.string().min(1),
  expiresInSeconds: z.coerce.number().int().min(30).max(3600).default(300),
});

function bucketAllowed(bucket: string): boolean {
  return config.allowedBuckets.includes(bucket);
}

router.get('/providers', (_req, res) => {
  res.json({ providers: listProviders() });
});

router.get('/', async (req, res, next) => {
  const parsed = listQuery.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid query parameters' });
  }

  const { provider: providerId, bucket, prefix } = parsed.data;
  if (!bucketAllowed(bucket)) {
    return res.status(403).json({ error: `Access to bucket "${bucket}" is not allowed` });
  }
  const provider = getProvider(providerId);
  if (!provider) {
    return res.status(404).json({ error: `Unknown provider: ${providerId}` });
  }

  try {
    const files = await provider.listLogs(bucket, prefix);
    return res.json({ provider: providerId, bucket, files });
  } catch (err) {
    return next(err);
  }
});

router.get('/download', async (req, res, next) => {
  const parsed = downloadQuery.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: 'key is required' });
  }

  const { provider: providerId, bucket, key } = parsed.data;
  if (!bucketAllowed(bucket)) {
    return res.status(403).json({ error: `Access to bucket "${bucket}" is not allowed` });
  }
  const provider = getProvider(providerId);
  if (!provider) {
    return res.status(404).json({ error: `Unknown provider: ${providerId}` });
  }

  try {
    const file = await provider.download(bucket, key);
    const filename = key.split('/').pop() ?? 'download';

    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    if (file.contentLength !== undefined) {
      res.setHeader('Content-Length', String(file.contentLength));
    }

    file.body.on('error', (streamErr) => {
      if (res.headersSent) {
        res.destroy(streamErr as Error);
      } else {
        next(streamErr);
      }
    });
    return file.body.pipe(res);
  } catch (err) {
    return next(err);
  }
});

router.post('/presign', requireRole('admin'), async (req, res, next) => {
  const parsed = presignBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'key is required' });
  }

  const { provider: providerId, bucket, key, expiresInSeconds } = parsed.data;
  if (!bucketAllowed(bucket)) {
    return res.status(403).json({ error: `Access to bucket "${bucket}" is not allowed` });
  }
  const provider = getProvider(providerId);
  if (!provider) {
    return res.status(404).json({ error: `Unknown provider: ${providerId}` });
  }

  try {
    const url = await provider.getPresignedUrl(bucket, key, expiresInSeconds);
    const expiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();
    return res.json({ url, expiresInSeconds, expiresAt });
  } catch (err) {
    return next(err);
  }
});

export default router;
