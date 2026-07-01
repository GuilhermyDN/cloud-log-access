import express from 'express';
import cors from 'cors';
import { config } from './config';
import authRoutes from './routes/auth.routes';
import logsRoutes from './routes/logs.routes';
import { errorHandler } from './middleware/errorHandler';
import { registerProvider } from './storage/provider';
import { S3Provider } from './storage/s3Provider';

registerProvider(new S3Provider());

export function createApp() {
  const app = express();

  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  app.use('/api/auth', authRoutes);
  app.use('/api/logs', logsRoutes);

  app.use(errorHandler);

  return app;
}
