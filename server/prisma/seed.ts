import { PrismaClient } from '@prisma/client';
import { ROLE_PERMISSIONS, RoleName } from '../src/config/rbac';
import { generateTelanganaDemoDataset } from '../src/repositories/demoDataset';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding URBAN SENTINEL PostgreSQL/PostGIS database with Telangana DEMO DATA...');
  const bundle = generateTelanganaDemoDataset();

  const roles: RoleName[] = [
    'SUPER_ADMIN',
    'POLICE_ADMIN',
    'INTELLIGENCE_ANALYST',
    'VERIFICATION_OFFICER',
    'READ_ONLY_VIEWER',
  ];

  const roleMap = new Map<RoleName, string>();
  for (const r of roles) {
    const upserted = await prisma.role.upsert({
      where: { name: r },
      update: { permissions: ROLE_PERMISSIONS[r] },
      create: {
        name: r,
        description: `${r} role for URBAN SENTINEL`,
        permissions: ROLE_PERMISSIONS[r],
      },
    });
    roleMap.set(r, upserted.id);
  }

  for (const d of bundle.districts) {
    await prisma.district.upsert({
      where: { id: d.id },
      update: { centerLat: d.centerLat, centerLng: d.centerLng, population: d.population },
      create: {
        id: d.id,
        name: d.name,
        code: d.code,
        state: d.state,
        headquarters: d.headquarters,
        centerLat: d.centerLat,
        centerLng: d.centerLng,
        population: d.population,
        boundaryGeoJson: (d.boundaryGeoJson ?? {}) as object,
      },
    });
  }

  for (const m of bundle.mandals) {
    await prisma.mandal.upsert({
      where: { id: m.id },
      update: {},
      create: { id: m.id, name: m.name, districtId: m.districtId, centerLat: m.centerLat, centerLng: m.centerLng },
    });
  }

  for (const ps of bundle.policeStations) {
    await prisma.policeStation.upsert({
      where: { id: ps.id },
      update: {},
      create: {
        id: ps.id,
        name: ps.name,
        code: ps.code,
        districtId: ps.districtId,
        mandalId: ps.mandalId ?? null,
        phone: ps.phone ?? null,
        latitude: ps.latitude,
        longitude: ps.longitude,
      },
    });
  }

  for (const a of bundle.areas) {
    await prisma.area.upsert({
      where: { id: a.id },
      update: {},
      create: {
        id: a.id,
        name: a.name,
        districtId: a.districtId,
        mandalId: a.mandalId ?? null,
        policeStationId: a.policeStationId ?? null,
        latitude: a.latitude,
        longitude: a.longitude,
        zoneType: a.zoneType,
      },
    });
  }

  for (const c of bundle.categories) {
    await prisma.crimeCategory.upsert({
      where: { id: c.id },
      update: {},
      create: {
        id: c.id,
        name: c.name,
        code: c.code,
        description: c.description,
        defaultSeverityWeight: c.defaultSeverityWeight,
        isSensitive: c.isSensitive,
        isActive: c.isActive,
      },
    });
  }

  for (const u of bundle.users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        id: u.id,
        email: u.email,
        passwordHash: u.passwordHash,
        fullName: u.fullName,
        badgeNumber: u.badgeNumber ?? null,
        phone: u.phone ?? null,
        roleId: roleMap.get(u.role)!,
        assignedDistrictId: u.assignedDistrictId ?? null,
        isActive: u.isActive,
        themePreference: u.themePreference,
      },
    });
  }

  for (const inc of bundle.incidents) {
    await prisma.incident.upsert({
      where: { incidentCode: inc.incidentCode },
      update: {},
      create: {
        id: inc.id,
        incidentCode: inc.incidentCode,
        firNumber: inc.firNumber ?? null,
        categoryId: inc.categoryId,
        title: inc.title,
        description: inc.description,
        incidentAt: new Date(inc.incidentAt),
        reportedAt: new Date(inc.reportedAt),
        districtId: inc.districtId,
        mandalId: inc.mandalId ?? null,
        policeStationId: inc.policeStationId ?? null,
        areaId: inc.areaId ?? null,
        locality: inc.locality,
        latitude: inc.latitude,
        longitude: inc.longitude,
        severity: inc.severity,
        verificationStatus: inc.verificationStatus,
        dataSourceType: inc.dataSourceType,
        isDemo: inc.isDemo,
        sourceName: inc.sourceName,
        assignedOfficerId: inc.assignedOfficerId ?? null,
        createdById: inc.createdById ?? null,
      },
    });
  }

  for (const n of bundle.newsArticles) {
    await prisma.newsArticle.upsert({
      where: { contentHash: n.contentHash },
      update: {},
      create: {
        id: n.id,
        externalId: n.externalId ?? null,
        title: n.title,
        summary: n.summary,
        url: n.url,
        sourceName: n.sourceName,
        publishedAt: new Date(n.publishedAt),
        districtId: n.districtId ?? null,
        locality: n.locality ?? null,
        categoryId: n.categoryId ?? null,
        relevanceScore: n.relevanceScore,
        trustLevel: n.trustLevel,
        isCorroborated: n.isCorroborated,
        linkedIncidentId: n.linkedIncidentId ?? null,
        contentHash: n.contentHash,
        isDemo: n.isDemo,
      },
    });
  }

  for (const s of bundle.officialStatistics) {
    await prisma.officialStatistic.upsert({
      where: { id: s.id },
      update: {},
      create: {
        id: s.id,
        sourceName: s.sourceName,
        publicationYear: s.publicationYear,
        districtId: s.districtId ?? null,
        categoryId: s.categoryId ?? null,
        reportedCount: s.reportedCount,
        chargeSheetedCount: s.chargeSheetedCount ?? null,
        convictionRate: s.convictionRate ?? null,
        sourceUrl: s.sourceUrl ?? null,
        isOfficial: s.isOfficial,
        notes: s.notes ?? null,
      },
    });
  }

  console.log(`Seeded ${bundle.incidents.length} demo incidents, ${bundle.newsArticles.length} news articles, ${bundle.districts.length} districts.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
