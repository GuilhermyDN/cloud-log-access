import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

const app = createApp();

async function login(username: string, password: string) {
  const res = await request(app).post('/api/auth/login').send({ username, password });
  return res;
}

describe('auth', () => {
  it('issues a token for valid credentials', async () => {
    const res = await login('admin', 'admin123');
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user.role).toBe('admin');
  });

  it('rejects invalid credentials with 401', async () => {
    const res = await login('admin', 'wrong-password');
    expect(res.status).toBe(401);
    expect(res.body.token).toBeUndefined();
  });

  it('does not distinguish unknown users from wrong passwords', async () => {
    const unknown = await login('ghost', 'whatever');
    const wrong = await login('admin', 'whatever');
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });
});

describe('logs access control', () => {
  let adminToken = '';
  let viewerToken = '';

  beforeAll(async () => {
    adminToken = (await login('admin', 'admin123')).body.token;
    viewerToken = (await login('viewer', 'viewer123')).body.token;
  });

  it('blocks unauthenticated requests', async () => {
    const res = await request(app).get('/api/logs');
    expect(res.status).toBe(401);
  });

  it('lists registered providers for an authenticated user', async () => {
    const res = await request(app)
      .get('/api/logs/providers')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.providers).toContain('aws');
  });

  it('rejects access to a bucket outside the allow-list', async () => {
    const res = await request(app)
      .get('/api/logs?bucket=some-other-bucket')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(res.status).toBe(403);
  });

  it('forbids viewers from requesting pre-signed URLs', async () => {
    const res = await request(app)
      .post('/api/logs/presign')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ key: 'app/service.log' });
    expect(res.status).toBe(403);
  });

  it('lets admins request a pre-signed URL', async () => {
    const res = await request(app)
      .post('/api/logs/presign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ key: 'app/service.log', expiresInSeconds: 120 });
    expect(res.status).toBe(200);
    expect(res.body.url).toContain('app/service.log');
    expect(res.body.expiresInSeconds).toBe(120);
  });
});
