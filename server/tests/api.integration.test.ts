import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { dataStore } from '../src/repositories/dataStore';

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
  it('enforces authentication on protected endpoints', async () => {
    const res = await request(app).get('/api/v1/dashboard/overview');
    expect(res.status).toBe(401);
  });

  it('enforces RBAC: Read-only viewer cannot create incidents or manage users', async () => {
    const createRes = await request(app)
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        title: 'Unauthorized Incident Attempt',
        categoryId: 'cat-theft',
        districtId: 'dist-hyd',
        locality: 'Madhapur',
        latitude: 17.4483,
        longitude: 78.3915,
        severity: 'LOW',
        description: 'Should be rejected by RBAC middleware.',
      });
    expect(createRes.status).toBe(403);

    const usersRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(usersRes.status).toBe(403);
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

  it('generalizes sensitive coordinates for Read-Only Viewer on GeoJSON endpoint', async () => {
    const geoRes = await request(app)
      .get('/api/v1/geo/incidents')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(geoRes.status).toBe(200);
    expect(geoRes.body.data.type).toBe('FeatureCollection');
    const sensitive = geoRes.body.data.features.find(
      (f: { properties: { coordinatesGeneralized?: boolean } }) => f.properties.coordinatesGeneralized === true
    );
    expect(sensitive).toBeDefined();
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

    const importRes = await request(app)
      .post('/api/v1/statistics/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sourceName: 'Test Official Dataset',
        csvContent: 'district,category,year,reported_count\nHyderabad,Theft,2024,5000',
      });
    expect(importRes.status).toBe(201);
    expect(importRes.body.data.importedCount).toBe(1);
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
