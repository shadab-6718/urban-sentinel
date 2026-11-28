import { Router } from 'express';
import { hasPermission } from '../config/rbac';
import { authenticate, requirePermission } from '../middleware/auth';
import { dataStore } from '../repositories/dataStore';
import { haversineMeters } from '../intelligence/engine';
import { generalizeCoordinate, sendSuccess } from '../utils/formatters';

const router = Router();
router.use(authenticate, requirePermission('geo:read'));

function filterGeoIncidents(query: Record<string, unknown>) {
  const state = dataStore.getState();
  const district = typeof query.district === 'string' ? query.district : '';
  const category = typeof query.category === 'string' ? query.category : '';
  const severity = typeof query.severity === 'string' ? query.severity : '';
  const status = typeof query.status === 'string' ? query.status : '';
  const source = typeof query.source === 'string' ? query.source : '';
  const lat = query.lat ? Number(query.lat) : null;
  const lng = query.lng ? Number(query.lng) : null;
  const radiusMeters = query.radiusMeters ? Number(query.radiusMeters) : null;

  return state.incidents.filter((i) => {
    if (district && district !== 'ALL') {
      if (i.districtId !== district && i.districtName?.toLowerCase() !== district.toLowerCase()) return false;
    }
    if (category && category !== 'ALL' && i.categoryId !== category && i.categoryName !== category) return false;
    if (severity && severity !== 'ALL' && i.severity !== severity) return false;
    if (status && status !== 'ALL' && i.verificationStatus !== status) return false;
    if (source && source !== 'ALL' && i.dataSourceType !== source) return false;
    if (lat !== null && lng !== null && radiusMeters !== null) {
      if (haversineMeters(lat, lng, i.latitude, i.longitude) > radiusMeters) return false;
    }
    return true;
  });
}

router.get('/incidents', (req, res) => {
  const canExact = req.user ? hasPermission(req.user.role, 'geo:exact_coords') : false;
  const state = dataStore.getState();
  const list = filterGeoIncidents(req.query as Record<string, unknown>);

  const features = list.map((inc) => {
    const cat = state.categories.find((c) => c.id === inc.categoryId);
    let lat = inc.latitude;
    let lng = inc.longitude;
    let generalized = false;
    if (!canExact && cat?.isSensitive) {
      const g = generalizeCoordinate(lat, lng);
      lat = g.latitude;
      lng = g.longitude;
      generalized = true;
    }
    return {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [lng, lat],
      },
      properties: {
        id: inc.id,
        incidentCode: inc.incidentCode,
        title: inc.title,
        categoryId: inc.categoryId,
        categoryName: inc.categoryName,
        districtId: inc.districtId,
        districtName: inc.districtName,
        locality: inc.locality,
        severity: inc.severity,
        verificationStatus: inc.verificationStatus,
        incidentAt: inc.incidentAt,
        sourceName: inc.sourceName,
        isDemo: inc.isDemo,
        description: inc.description,
        coordinatesGeneralized: generalized,
      },
    };
  });

  return sendSuccess(res, {
    type: 'FeatureCollection',
    features,
  });
});

router.get('/heatmap', (req, res) => {
  const list = filterGeoIncidents(req.query as Record<string, unknown>);
  const weights: Record<string, number> = { LOW: 0.25, MEDIUM: 0.5, HIGH: 0.8, CRITICAL: 1.0 };
  const points = list.map((i) => ({
    lat: i.latitude,
    lng: i.longitude,
    intensity: weights[i.severity] ?? 0.5,
  }));
  return sendSuccess(res, points);
});

router.get('/risk-zones', (req, res) => {
  const district = req.query.district as string | undefined;
  const zones = dataStore.getState().riskZones.filter(
    (z) => !district || district === 'ALL' || z.districtId === district || z.districtName?.toLowerCase() === district.toLowerCase()
  );
  return sendSuccess(res, zones);
});

router.get('/district-boundaries', (_req, res) => {
  const features = dataStore.getState().districts.map((d) => ({
    type: 'Feature',
    properties: {
      id: d.id,
      name: d.name,
      code: d.code,
      headquarters: d.headquarters,
      centerLat: d.centerLat,
      centerLng: d.centerLng,
    },
    geometry: d.boundaryGeoJson,
  }));
  return sendSuccess(res, {
    type: 'FeatureCollection',
    features,
  });
});

router.get('/area-summary', (req, res) => {
  const district = req.query.district as string | undefined;
  const state = dataStore.getState();
  const areas = state.areas
    .filter((a) => !district || district === 'ALL' || a.districtId === district)
    .map((a) => {
      const count = state.incidents.filter((i) => i.areaId === a.id).length;
      const rz = state.riskZones.find((r) => r.areaId === a.id);
      return {
        ...a,
        incidentCount: count,
        riskScore: rz?.riskScore ?? 0,
        riskLevel: rz?.riskLevel ?? 'LOW',
      };
    })
    .sort((a, b) => b.incidentCount - a.incidentCount);

  return sendSuccess(res, areas);
});

export default router;
