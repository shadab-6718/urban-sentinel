import { Router } from 'express';
import { hasPermission } from '../config/rbac';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { dataStore } from '../repositories/dataStore';
import { findDatabaseIncidents } from '../repositories/incidentsRepository';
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

router.get('/incidents', asyncHandler(async (req, res) => {
  const canExact = req.user ? hasPermission(req.user.role, 'geo:exact_coords') : false;
  const state = dataStore.getState();
  const list = dataStore.prisma
    ? await findDatabaseIncidents(dataStore.prisma, req.query as Record<string, unknown>)
    : filterGeoIncidents(req.query as Record<string, unknown>);

  const features = list.map((inc) => {
    let lat = inc.latitude;
    let lng = inc.longitude;
    let generalized = false;
    const categoryIsSensitive = inc.categoryIsSensitive
      ?? state.categories.find((category) => category.id === inc.categoryId)?.isSensitive;
    if (!canExact && categoryIsSensitive) {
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
}));

router.get('/heatmap', asyncHandler(async (req, res) => {
  const list = dataStore.prisma
    ? await findDatabaseIncidents(dataStore.prisma, req.query as Record<string, unknown>)
    : filterGeoIncidents(req.query as Record<string, unknown>);
  const weights: Record<string, number> = { LOW: 0.25, MEDIUM: 0.5, HIGH: 0.8, CRITICAL: 1.0 };
  const canExact = req.user ? hasPermission(req.user.role, 'geo:exact_coords') : false;
  const state = dataStore.getState();
  const points = list.map((incident) => {
    let { latitude, longitude } = incident;
    const categoryIsSensitive = incident.categoryIsSensitive
      ?? state.categories.find((category) => category.id === incident.categoryId)?.isSensitive;
    if (!canExact && categoryIsSensitive) {
      const generalized = generalizeCoordinate(latitude, longitude);
      latitude = generalized.latitude;
      longitude = generalized.longitude;
    }
    return {
      lat: latitude,
      lng: longitude,
      intensity: weights[incident.severity] ?? 0.5,
    };
  });
  return sendSuccess(res, points);
}));

router.get('/risk-zones', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  if (dataStore.prisma) {
    const zones = await dataStore.prisma.riskZone.findMany({
      where: district && district !== 'ALL'
        ? {
          OR: [
            { districtId: district },
            { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
          ],
        }
        : {},
      include: { district: { select: { name: true } } },
      orderBy: { riskScore: 'desc' },
    });
    return sendSuccess(res, zones.map((zone) => ({
      ...zone,
      districtName: zone.district.name,
      calculatedAt: zone.calculatedAt.toISOString(),
    })));
  }
  const zones = dataStore.getState().riskZones.filter(
    (z) => !district || district === 'ALL' || z.districtId === district || z.districtName?.toLowerCase() === district.toLowerCase()
  );
  return sendSuccess(res, zones);
}));

router.get('/district-boundaries', asyncHandler(async (_req, res) => {
  if (dataStore.prisma) {
    const districts = await dataStore.prisma.district.findMany({
      select: {
        id: true,
        name: true,
        code: true,
        headquarters: true,
        centerLat: true,
        centerLng: true,
        boundaryGeoJson: true,
      },
      orderBy: { name: 'asc' },
    });
    return sendSuccess(res, {
      type: 'FeatureCollection',
      features: districts.map((district) => ({
        type: 'Feature',
        properties: {
          id: district.id,
          name: district.name,
          code: district.code,
          headquarters: district.headquarters,
          centerLat: district.centerLat,
          centerLng: district.centerLng,
        },
        geometry: district.boundaryGeoJson,
      })),
    });
  }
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
}));

router.get('/area-summary', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  if (dataStore.prisma) {
    const areas = await dataStore.prisma.area.findMany({
      where: district && district !== 'ALL'
        ? {
          OR: [
            { districtId: district },
            { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
          ],
        }
        : {},
      include: {
        district: { select: { name: true } },
        _count: { select: { incidents: true } },
        riskZones: { orderBy: { calculatedAt: 'desc' }, take: 1 },
      },
      orderBy: { name: 'asc' },
    });
    return sendSuccess(res, areas.map((area) => ({
      id: area.id,
      name: area.name,
      districtId: area.districtId,
      districtName: area.district.name,
      mandalId: area.mandalId,
      policeStationId: area.policeStationId,
      latitude: area.latitude,
      longitude: area.longitude,
      zoneType: area.zoneType,
      incidentCount: area._count.incidents,
      riskScore: area.riskZones[0]?.riskScore ?? 0,
      riskLevel: area.riskZones[0]?.riskLevel ?? 'LOW',
    })).sort((a, b) => b.incidentCount - a.incidentCount));
  }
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
}));

router.get('/media-districts', asyncHandler(async (req, res) => {
  const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
  if (!dataStore.prisma) {
    return sendSuccess(res, { type: 'FeatureCollection', features: [] });
  }
  const [districts, resolvedNews] = await Promise.all([
    dataStore.prisma.district.findMany({
      where: district && district !== 'ALL'
        ? { OR: [{ id: district }, { name: { equals: district, mode: 'insensitive' } }] }
        : {},
      orderBy: { name: 'asc' },
    }),
    dataStore.prisma.newsArticle.findMany({
      where: {
        stateCode: 'TS',
        districtId: { not: null },
        ...(district && district !== 'ALL'
          ? {
            OR: [
              { districtId: district },
              { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
            ],
          }
          : {}),
      },
      select: {
        districtId: true,
        categoryLabel: true,
        category: { select: { name: true } },
      },
    }),
  ]);
  const counts = new Map<string, { total: number; topCats: Map<string, number> }>();
  for (const item of resolvedNews) {
    if (!item.districtId) continue;
    const cur = counts.get(item.districtId) ?? { total: 0, topCats: new Map<string, number>() };
    cur.total += 1;
    const cat = item.category?.name ?? item.categoryLabel ?? 'Other';
    cur.topCats.set(cat, (cur.topCats.get(cat) ?? 0) + 1);
    counts.set(item.districtId, cur);
  }
  const features = districts
    .filter((d) => counts.has(d.id))
    .map((d) => {
      const agg = counts.get(d.id)!;
      const topCategories = Array.from(agg.topCats.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, c]) => `${name} (${c})`)
        .join(', ');
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [d.centerLng, d.centerLat] },
        properties: {
          id: `media-dist-${d.id}`,
          districtId: d.id,
          districtName: d.name,
          articleCount: agg.total,
          topCategories,
          recordClass: 'UNVERIFIED_MEDIA_DISTRICT_CENTROID',
        },
      };
    });
  return sendSuccess(res, { type: 'FeatureCollection', features });
}));

export default router;
