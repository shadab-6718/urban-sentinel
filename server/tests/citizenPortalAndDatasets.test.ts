import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.USE_LOCAL_STORE = 'true';
});

import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { dataStore } from '../src/repositories/dataStore';

const app = createApp();
let citizenToken = '';
let adminToken = '';

beforeAll(async () => {
  dataStore.resetDemoData();
  const adminRes = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'admin@urbansentinel.ts.demo', password: 'Sentinel@2026' });
  expect(adminRes.status).toBe(200);
  adminToken = adminRes.body.data.token;
});

describe('Citizen Registration, Public Routes, and Role Separation', () => {
  it('registers a citizen strictly with CITIZEN role even if elevated role is supplied', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Test Citizen One',
        email: 'citizen1@example.test',
        password: 'CitizenPassword@123',
        role: 'SUPER_ADMIN',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('CITIZEN');
    expect(res.body.data.permissions).toContain('citizen:reports:create');
    expect(res.body.data.permissions).not.toContain('users:manage');
    expect(res.body.data.permissions).not.toContain('incidents:verify');
    citizenToken = res.body.data.token;
  });

  it('rejects duplicate citizen email registration', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Duplicate Citizen',
        email: 'citizen1@example.test',
        password: 'CitizenPassword@123',
      });
    expect(res.status).toBe(409);
  });

  it('allows unauthenticated access to public safety overview, options, map, and resources', async () => {
    const [overview, options, resources, map] = await Promise.all([
      request(app).get('/api/v1/public/overview'),
      request(app).get('/api/v1/public/options'),
      request(app).get('/api/v1/public/safety-resources'),
      request(app).get('/api/v1/public/map'),
    ]);

    expect(overview.status).toBe(200);
    expect(options.status).toBe(200);
    expect(resources.status).toBe(200);
    expect(resources.body.data.emergencyHelplines.some((h: { number: string }) => h.number === '112')).toBe(true);
    expect(map.status).toBe(200);
  });

  it('blocks citizens from all administrator endpoints with 403 FORBIDDEN', async () => {
    const adminEndpoints = [
      { method: 'get', path: '/api/v1/dashboard/overview' },
      { method: 'get', path: '/api/v1/incidents' },
      { method: 'get', path: '/api/v1/verification/queue' },
      { method: 'get', path: '/api/v1/users' },
      { method: 'get', path: '/api/v1/audit-logs' },
      { method: 'get', path: '/api/v1/datasets/batches' },
      { method: 'get', path: '/api/v1/admin/citizen-reports' },
      { method: 'post', path: '/api/v1/statistics/import' },
      { method: 'post', path: '/api/v1/news/sync' },
    ] as const;

    for (const ep of adminEndpoints) {
      const res =
        ep.method === 'get'
          ? await request(app).get(ep.path).set('Authorization', `Bearer ${citizenToken}`)
          : await request(app).post(ep.path).set('Authorization', `Bearer ${citizenToken}`).send({});
      expect(res.status).toBe(403);
    }
  });

  it('allows administrators to access datasets audit and citizen moderation endpoints', async () => {
    const [datasets, reports] = await Promise.all([
      request(app).get('/api/v1/datasets/batches').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/v1/admin/citizen-reports').set('Authorization', `Bearer ${adminToken}`),
    ]);
    expect(datasets.status).toBe(200);
    expect(reports.status).toBe(200);
  });

  it('requires authentication on citizen reporting endpoints', async () => {
    const res = await request(app).get('/api/v1/citizen/reports');
    expect(res.status).toBe(401);
  });

  it('rejects invalid and expired JWT tokens and prevents role escalation via PATCH /auth/me', async () => {
    const badJwt = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badJwt.status).toBe(401);

    const expiredToken = jwt.sign(
      { sub: 'usr-super', email: 'admin@urbansentinel.ts.demo', role: 'SUPER_ADMIN' },
      env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);

    const escalateRes = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ fullName: 'Citizen Updated', role: 'SUPER_ADMIN' });
    expect(escalateRes.status).toBe(200);
    expect(escalateRes.body.data.role).toBe('CITIZEN');
  });

  it('rejects unsupported file types, oversized attachments, and invalid coordinates on report submission', async () => {
    const badFileType = await request(app)
      .post('/api/v1/citizen/reports')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        categoryId: 'cat-theft',
        title: 'Test invalid attachment',
        description: 'Testing unsupported attachment mime type.',
        incidentAt: new Date().toISOString(),
        locality: 'Madhapur',
        evidenceFiles: [
          {
            fileName: 'malware.exe',
            fileType: 'application/x-msdownload',
            sizeBytes: 1024,
          },
        ],
      });
    expect(badFileType.status).toBe(400);

    const oversized = await request(app)
      .post('/api/v1/citizen/reports')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        categoryId: 'cat-theft',
        title: 'Test oversized attachment',
        description: 'Testing oversized attachment rejection.',
        incidentAt: new Date().toISOString(),
        locality: 'Madhapur',
        evidenceFiles: [
          {
            fileName: 'huge.png',
            fileType: 'image/png',
            sizeBytes: 5_000_000,
          },
        ],
      });
    expect(oversized.status).toBe(400);

    const badCoords = await request(app)
      .post('/api/v1/citizen/reports')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        categoryId: 'cat-theft',
        title: 'Test out-of-bounds coordinates',
        description: 'Testing out-of-bounds coordinates rejection.',
        incidentAt: new Date().toISOString(),
        locality: 'Madhapur',
        latitude: 85.0,
        longitude: 10.0,
      });
    expect(badCoords.status).toBe(400);
  });

  it('includes security headers and safely handles SQL-injection-like search strings', async () => {
    const res = await request(app).get("/api/v1/public/news?search=' OR '1'='1");
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
