import { IncidentSeverity, Prisma, PrismaClient, VerificationStatus } from '@prisma/client';
import { IncidentRecord } from '../types';
import { incidentLabels, toIncidentRecord } from './databaseRecords';

const severityOrder: Record<IncidentSeverity, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
};

function queryString(query: Record<string, unknown>, key: string): string {
  return typeof query[key] === 'string' ? query[key].trim() : '';
}

function isValueOf<T extends string>(values: readonly T[], value: string): value is T {
  return values.some((candidate) => candidate === value);
}

export async function findDatabaseIncidents(
  prisma: PrismaClient,
  query: Record<string, unknown>
): Promise<IncidentRecord[]> {
  const search = queryString(query, 'search');
  const district = queryString(query, 'district');
  const category = queryString(query, 'category');
  const severity = queryString(query, 'severity');
  const status = queryString(query, 'status');
  const from = queryString(query, 'from');
  const to = queryString(query, 'to');
  const filters: Prisma.IncidentWhereInput[] = [];

  const lat = Number(query.lat);
  const lng = Number(query.lng);
  const radiusMeters = Number(query.radiusMeters);
  if (
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180 &&
    Number.isFinite(radiusMeters) &&
    radiusMeters > 0
  ) {
    const nearby = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "incidents"
      WHERE "geom" IS NOT NULL
        AND ST_DWithin(
          "geom"::geography,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
          ${radiusMeters}
        )
    `;
    filters.push({ id: { in: nearby.map((incident) => incident.id) } });
  }

  if (search) {
    filters.push({
      OR: [
        { incidentCode: { contains: search, mode: 'insensitive' as const } },
        { title: { contains: search, mode: 'insensitive' as const } },
        { locality: { contains: search, mode: 'insensitive' as const } },
        { description: { contains: search, mode: 'insensitive' as const } },
        { district: { is: { name: { contains: search, mode: 'insensitive' as const } } } },
        { category: { is: { name: { contains: search, mode: 'insensitive' as const } } } },
      ],
    });
  }
  if (district && district !== 'ALL') {
    filters.push({
      OR: [
        { districtId: district },
        { district: { is: { name: { equals: district, mode: 'insensitive' as const } } } },
      ],
    });
  }
  if (category && category !== 'ALL') {
    filters.push({
      OR: [
        { categoryId: category },
        { category: { is: { name: { equals: category, mode: 'insensitive' as const } } } },
      ],
    });
  }
  if (severity && severity !== 'ALL') {
    filters.push(isValueOf(Object.values(IncidentSeverity), severity) ? { severity } : { id: '__no-match__' });
  }
  if (status && status !== 'ALL') {
    filters.push(isValueOf(Object.values(VerificationStatus), status) ? { verificationStatus: status } : { id: '__no-match__' });
  }

  const incidentAt: { gte?: Date; lte?: Date } = {};
  const fromDate = from ? new Date(from) : null;
  const toDate = to ? new Date(to) : null;
  if (fromDate && !Number.isNaN(fromDate.getTime())) incidentAt.gte = fromDate;
  if (toDate && !Number.isNaN(toDate.getTime())) incidentAt.lte = toDate;
  if (incidentAt.gte || incidentAt.lte) filters.push({ incidentAt });

  const records = await prisma.incident.findMany({
    where: { AND: filters },
    include: incidentLabels,
  });
  const mapped = records.map(toIncidentRecord);
  const sortBy = queryString(query, 'sortBy') || 'incidentAt';
  const direction = queryString(query, 'sortOrder') === 'asc' ? 1 : -1;
  return mapped.sort((left, right) => {
    if (sortBy === 'severity') return (severityOrder[left.severity] - severityOrder[right.severity]) * direction;
    return (new Date(left.incidentAt).getTime() - new Date(right.incidentAt).getTime()) * direction;
  });
}

export async function findDatabaseIncident(
  prisma: PrismaClient,
  identifier: string
): Promise<IncidentRecord | null> {
  const record = await prisma.incident.findFirst({
    where: { OR: [{ id: identifier }, { incidentCode: identifier }] },
    include: incidentLabels,
  });
  return record ? toIncidentRecord(record) : null;
}
