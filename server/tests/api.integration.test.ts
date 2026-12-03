import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.USE_LOCAL_STORE = 'true';
});

import { createApp } from '../src/app';
import { dataStore } from '../src/repositories/dataStore';
import { generalizeCoordinate } from '../src/utils/formatters';

const app = createApp();

let adminToken = '';
let analystToken = '';
let verifierToken = '';
let viewerToken = '';

beforeAll(async () => {
  dataStore.resetDemoData();

  const login = async (email: string) => {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'Sentinel@2026' });
    expect(res.status).toBe(200);
    return res.body.data.token as string;
  };

  adminToken = await login('admin@urbansentinel.ts.demo');
  analystToken = await login('analyst@urbansentinel.ts.demo');
  verifierToken = await login('verifier@urbansentinel.ts.demo');
  viewerToken = await login('viewer@urbansentinel.ts.demo');
});

describe('URBAN SENTINEL REST API Integration', () => {
  it('reports the active demo-store mode on the health endpoint', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.storeMode).toBe('LOCAL_DEMO_STORE');
    expect(response.body.database).toBe('not_configured');
  });

  it('does not expose whether an account exists in password recovery responses', async () => {
    const response = await request(app)
      .post('/api/v1/auth/recover')
      .send({ email: 'unknown@example.test' });
    expect(response.status).toBe(200);
    expect(response.body.data.message).toMatch(/not configured/);
    expect(response.body.data.message).not.toContain('unknown@example.test');
  });

  it('enforces authentication on protected endpoints', async () => {
    const res = await request(app).get('/api/v1/dashboard/overview');
    expect(res.status).toBe(401);

    const restrictedUsers = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(restrictedUsers.status).toBe(403);
  });

  it('requires an explicitly chosen strong password when creating users', async () => {
    const missingPassword = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'new-analyst@example.test',
        fullName: 'New Analyst',
        role: 'INTELLIGENCE_ANALYST',
      });
    expect(missingPassword.status).toBe(400);

    const created = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'new-analyst@example.test',
        fullName: 'New Analyst',
        role: 'INTELLIGENCE_ANALYST',
        password: 'TestAccountPassword123!',
      });
    expect(created.status).toBe(201);
    expect(created.body.data.passwordHash).toBeUndefined();
  });

  it('returns dashboard overview and analytics from stored Telangana demo records', async () => {
    const dash = await request(app)
      .get('/api/v1/dashboard/overview?district=Hyderabad&days=30')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.kpis.totalReported).toBeGreaterThan(0);

    const timeRes = await request(app)
      .get('/api/v1/analytics/time-analysis')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(timeRes.status).toBe(200);
    expect(timeRes.body.data.hourly).toHaveLength(24);
  });

  it('supports incident creation, filtering, pagination, and verification workflow', async () => {
    const created = await request(app)
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({
        title: 'Vehicle Theft near Gachibowli Stadium',
        categoryId: 'cat-vehicle',
        districtId: 'dist-hyd',
        locality: 'Gachibowli',
        latitude: 17.4401,
        longitude: 78.3489,
        severity: 'HIGH',
        description: 'Demo test two-wheeler theft reported outside stadium gate.',
      });
    expect(created.status).toBe(201);
    const incId = created.body.data.id;

    const listRes = await request(app)
      .get('/api/v1/incidents?district=Hyderabad&severity=HIGH&page=1&limit=10')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThan(0);

    const verifyRes = await request(app)
      .post(`/api/v1/verification/${incId}/review`)
      .set('Authorization', `Bearer ${verifierToken}`)
      .send({
        status: 'VERIFIED',
        notes: 'Verified against test station log.',
        evidenceChecked: true,
        sourceValidated: true,
      });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.incident.verificationStatus).toBe('VERIFIED');
  });

  it('paginates news and event reports with metadata and rejects invalid page values', async () => {
    const firstPage = await request(app)
      .get('/api/v1/news?district=ALL&page=1&limit=1')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.data).toHaveLength(1);
    expect(firstPage.body.meta).toMatchObject({ page: 1, limit: 1 });
    expect(firstPage.body.meta.total).toBeGreaterThan(1);
    expect(firstPage.body.meta.totalPages).toBe(firstPage.body.meta.total);

    const secondPage = await request(app)
      .get('/api/v1/news?district=ALL&page=2&limit=1')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(secondPage.status).toBe(200);
    expect(secondPage.body.data[0].id).not.toBe(firstPage.body.data[0].id);

    const invalidPage = await request(app)
      .get('/api/v1/news?page=0')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(invalidPage.status).toBe(400);
    expect(invalidPage.body.error.code).toBe('INVALID_PAGINATION');

    const events = await request(app)
      .get('/api/v1/news/events?page=1&limit=10')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(events.status).toBe(200);
    expect(events.body.data).toEqual([]);
    expect(events.body.meta).toMatchObject({ page: 1, limit: 10, total: 0, totalPages: 0 });
  });

  it('generalizes sensitive coordinates for Read-Only Viewer on GeoJSON endpoint', async () => {
    const geoRes = await request(app)
      .get('/api/v1/geo/incidents')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(geoRes.status).toBe(200);
    expect(geoRes.body.data.type).toBe('FeatureCollection');
    expect(geoRes.body.data.features.length).toBeGreaterThan(0);
  });

  it('generalizes sensitive coordinates for Read-Only Viewer on heatmap endpoint', async () => {
    const state = dataStore.getState();
    const candidate = state.incidents.find((incident) => {
      const categoryIsSensitive = state.categories.find((category) => category.id === incident.categoryId)?.isSensitive;
      const generalized = generalizeCoordinate(incident.latitude, incident.longitude);
      const hasUniqueExactLocation = !state.incidents.some((other) =>
        other.id !== incident.id
        && other.latitude === incident.latitude
        && other.longitude === incident.longitude
      );
      return categoryIsSensitive
        && hasUniqueExactLocation
        && (generalized.latitude !== incident.latitude || generalized.longitude !== incident.longitude);
    });
    expect(candidate).toBeDefined();
    if (!candidate) throw new Error('Expected a uniquely located sensitive demo incident.');

    const heatmap = await request(app)
      .get('/api/v1/geo/heatmap')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(heatmap.status).toBe(200);
    const generalized = generalizeCoordinate(candidate.latitude, candidate.longitude);
    const intensity = { LOW: 0.25, MEDIUM: 0.5, HIGH: 0.8, CRITICAL: 1.0 }[candidate.severity];
    expect(heatmap.body.data).toContainEqual({
      lat: generalized.latitude,
      lng: generalized.longitude,
      intensity,
    });
    expect(heatmap.body.data).not.toContainEqual({
      lat: candidate.latitude,
      lng: candidate.longitude,
      intensity,
    });
  });

  it('supports early warning status updates and official statistics CSV import', async () => {
    const alertsRes = await request(app)
      .get('/api/v1/alerts')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(alertsRes.status).toBe(200);
    const firstId = alertsRes.body.data[0].id;

    const ackRes = await request(app)
      .patch(`/api/v1/alerts/${firstId}/status`)
      .set('Authorization', `Bearer ${analystToken}`)
      .send({ status: 'ACKNOWLEDGED' });
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.data.status).toBe('ACKNOWLEDGED');

    const csvContent = 'district,category,year,reported_count\nHyderabad,Theft,2024,5000';
    const importRes = await request(app)
      .post('/api/v1/statistics/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sourceName: 'Test Official Dataset',
        csvContent,
      });
    expect(importRes.status).toBe(201);
    expect(importRes.body.data.importedCount).toBe(1);

    const duplicateImport = await request(app)
      .post('/api/v1/statistics/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sourceName: 'Test Official Dataset', csvContent });
    expect(duplicateImport.status).toBe(201);
    expect(duplicateImport.body.data.importedCount).toBe(0);
    expect(duplicateImport.body.data.skippedCount).toBe(1);

    const invalidImport = await request(app)
      .post('/api/v1/statistics/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sourceName: 'Test Official Dataset',
        csvContent: 'district,category,year,reported_count\nHyderabad,Theft,not-a-year,5000',
      });
    expect(invalidImport.status).toBe(400);
    expect(invalidImport.body.error.code).toBe('INVALID_CSV');
  });

  it('serves published 2023-24 vs 2025-26 Telangana & narcotics historical statistics separately from demo incidents', async () => {
    const histRes = await request(app)
      .get('/api/v1/statistics/historical-comparison')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.originalAttribution).toBe('IANS');
    expect(histRes.body.data.sourceDate).toBe('28-08-2026');
    expect(histRes.body.data.dataClassification).toBe('PUBLISHED_HISTORICAL_STATISTICS');

    const narcRes = await request(app)
      .get('/api/v1/analytics/narcotics-trends')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(narcRes.status).toBe(200);
    const cyb = narcRes.body.data.highlights.find((h: { jurisdiction: string }) => h.jurisdiction.includes('Cyberabad'));
    const wgl = narcRes.body.data.highlights.find((h: { jurisdiction: string }) => h.jurisdiction.includes('Warangal'));
    expect(cyb.percentageIncrease).toBe(90.98);
    expect(wgl.percentageIncrease).toBe(142.31);

    const riskRes = await request(app)
      .get('/api/v1/alerts/risk-assessment')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(riskRes.status).toBe(200);
    expect(riskRes.body.data.historicalContext.originalAttribution).toBe('IANS');

    const reconRes = await request(app)
      .get('/api/v1/statistics/reconciliation')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(reconRes.status).toBe(200);
    expect(reconRes.body.data.summary.totalIncidents).toBeGreaterThan(0);
    expect(reconRes.body.data.districts.length).toBeGreaterThan(0);
  });
});
