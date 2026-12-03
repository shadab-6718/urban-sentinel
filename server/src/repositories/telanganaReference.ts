import { PrismaClient } from '@prisma/client';
import { ROLE_PERMISSIONS, RoleName } from '../config/rbac';
import { CrimeCategoryRecord, DistrictRecord } from '../types';
import { AREAS, CRIME_CATEGORIES, DISTRICTS, MANDALS, POLICE_STATIONS } from './demoDataset';

const ADDITIONAL_TELANGANA_DISTRICTS: DistrictRecord[] = [
  { id: 'dist-bkh', name: 'Bhadradri Kothagudem', code: 'BKH', state: 'Telangana', headquarters: 'Kothagudem', centerLat: 17.5515, centerLng: 80.6197, population: 1069261 },
  { id: 'dist-jgt', name: 'Jagtial', code: 'JGT', state: 'Telangana', headquarters: 'Jagtial', centerLat: 18.7909, centerLng: 78.9125, population: 985417 },
  { id: 'dist-jng', name: 'Jangaon', code: 'JNG', state: 'Telangana', headquarters: 'Jangaon', centerLat: 17.7254, centerLng: 79.1526, population: 566376 },
  { id: 'dist-jbp', name: 'Jayashankar Bhupalpally', code: 'JBP', state: 'Telangana', headquarters: 'Bhupalpally', centerLat: 18.4366, centerLng: 79.8655, population: 416763 },
  { id: 'dist-jgd', name: 'Jogulamba Gadwal', code: 'JGD', state: 'Telangana', headquarters: 'Gadwal', centerLat: 16.2334, centerLng: 77.8006, population: 609990 },
  { id: 'dist-kmr', name: 'Kamareddy', code: 'KMR', state: 'Telangana', headquarters: 'Kamareddy', centerLat: 18.3204, centerLng: 78.3422, population: 972625 },
  { id: 'dist-kba', name: 'Komaram Bheem Asifabad', code: 'KBA', state: 'Telangana', headquarters: 'Asifabad', centerLat: 19.3598, centerLng: 79.2869, population: 515812 },
  { id: 'dist-mhb', name: 'Mahabubabad', code: 'MHB', state: 'Telangana', headquarters: 'Mahabubabad', centerLat: 17.5973, centerLng: 80.0021, population: 774549 },
  { id: 'dist-mnc', name: 'Mancherial', code: 'MNC', state: 'Telangana', headquarters: 'Mancherial', centerLat: 18.8756, centerLng: 79.4591, population: 807037 },
  { id: 'dist-mdk', name: 'Medak', code: 'MDK', state: 'Telangana', headquarters: 'Medak', centerLat: 18.0488, centerLng: 78.2633, population: 767428 },
  { id: 'dist-mlg', name: 'Mulugu', code: 'MLG', state: 'Telangana', headquarters: 'Mulugu', centerLat: 18.1924, centerLng: 79.9445, population: 294671 },
  { id: 'dist-ngk', name: 'Nagarkurnool', code: 'NGK', state: 'Telangana', headquarters: 'Nagarkurnool', centerLat: 16.4822, centerLng: 78.3207, population: 861766 },
  { id: 'dist-nrp', name: 'Narayanpet', code: 'NRP', state: 'Telangana', headquarters: 'Narayanpet', centerLat: 16.7453, centerLng: 77.4963, population: 566874 },
  { id: 'dist-nrm', name: 'Nirmal', code: 'NRM', state: 'Telangana', headquarters: 'Nirmal', centerLat: 19.0964, centerLng: 78.3430, population: 709418 },
  { id: 'dist-pdp', name: 'Peddapalli', code: 'PDP', state: 'Telangana', headquarters: 'Peddapalli', centerLat: 18.6156, centerLng: 79.3736, population: 795332 },
  { id: 'dist-rsl', name: 'Rajanna Sircilla', code: 'RSL', state: 'Telangana', headquarters: 'Sircilla', centerLat: 18.3894, centerLng: 78.8076, population: 552037 },
  { id: 'dist-srp', name: 'Suryapet', code: 'SRP', state: 'Telangana', headquarters: 'Suryapet', centerLat: 17.1415, centerLng: 79.6236, population: 1099560 },
  { id: 'dist-vkb', name: 'Vikarabad', code: 'VKB', state: 'Telangana', headquarters: 'Vikarabad', centerLat: 17.3364, centerLng: 77.9048, population: 927140 },
  { id: 'dist-wnp', name: 'Wanaparthy', code: 'WNP', state: 'Telangana', headquarters: 'Wanaparthy', centerLat: 16.3623, centerLng: 78.0622, population: 577758 },
  { id: 'dist-ydb', name: 'Yadadri Bhuvanagiri', code: 'YDB', state: 'Telangana', headquarters: 'Bhuvanagiri', centerLat: 17.5112, centerLng: 78.8886, population: 739448 },
].map((d) => ({
  ...d,
  boundaryGeoJson: {
    type: 'Polygon',
    coordinates: [[
      [d.centerLng - 0.14, d.centerLat - 0.11],
      [d.centerLng + 0.14, d.centerLat - 0.11],
      [d.centerLng + 0.14, d.centerLat + 0.11],
      [d.centerLng - 0.14, d.centerLat + 0.11],
      [d.centerLng - 0.14, d.centerLat - 0.11],
    ]],
  },
}));

export const ALL_TELANGANA_DISTRICTS: DistrictRecord[] = [
  ...DISTRICTS,
  ...ADDITIONAL_TELANGANA_DISTRICTS,
];

const ADDITIONAL_CRIME_CATEGORIES: CrimeCategoryRecord[] = [
  { id: 'cat-murder', name: 'Murder', code: 'MURDER', description: 'Homicide and culpable homicide incidents', defaultSeverityWeight: 2.0, isSensitive: true, isActive: true },
  { id: 'cat-narcotics', name: 'Narcotics', code: 'NARCOTICS', description: 'NDPS Act drug trafficking, peddling, and substance seizures', defaultSeverityWeight: 1.6, isSensitive: false, isActive: true },
  { id: 'cat-kidnapping', name: 'Kidnapping', code: 'KIDNAPPING', description: 'Abduction, wrongful confinement, and ransom cases', defaultSeverityWeight: 1.8, isSensitive: true, isActive: true },
  { id: 'cat-corruption', name: 'Corruption', code: 'CORRUPTION', description: 'Bribery, ACB traps, and public-office misconduct', defaultSeverityWeight: 1.3, isSensitive: false, isActive: true },
  { id: 'cat-trafficking', name: 'Trafficking', code: 'TRAFFICKING', description: 'Human trafficking and exploitation networks', defaultSeverityWeight: 1.9, isSensitive: true, isActive: true },
  { id: 'cat-arms', name: 'Arms & Explosives', code: 'ARMS_EXPLOSIVES', description: 'Illegal firearms, weapons, and explosives possession', defaultSeverityWeight: 1.8, isSensitive: false, isActive: true },
  { id: 'cat-disorder', name: 'Public Disorder', code: 'PUBLIC_DISORDER', description: 'Rioting, unlawful assembly, and public unrest', defaultSeverityWeight: 1.4, isSensitive: false, isActive: true },
  { id: 'cat-suicide', name: 'Suicide & Abetment', code: 'SUICIDE_ABETMENT', description: 'Reported suicides and abetment investigations', defaultSeverityWeight: 1.4, isSensitive: true, isActive: true },
  { id: 'cat-environment', name: 'Environment & Wildlife', code: 'ENVIRONMENT_WILDLIFE', description: 'Poaching, illegal logging, and wildlife protection offences', defaultSeverityWeight: 1.1, isSensitive: false, isActive: true },
  { id: 'cat-scst', name: 'SC/ST Protection', code: 'SC_ST_PROTECTION', description: 'Offences registered under SC/ST Prevention of Atrocities Act', defaultSeverityWeight: 1.7, isSensitive: true, isActive: true },
  { id: 'cat-child', name: 'Child Protection', code: 'CHILD_PROTECTION', description: 'POCSO and child protection offences', defaultSeverityWeight: 1.9, isSensitive: true, isActive: true },
  { id: 'cat-sll', name: 'Special & Local Laws', code: 'SPECIAL_LOCAL_LAWS', description: 'Gambling, excise, and state special law enforcement', defaultSeverityWeight: 1.1, isSensitive: false, isActive: true },
];

export const ALL_CRIME_CATEGORIES: CrimeCategoryRecord[] = [
  ...CRIME_CATEGORIES,
  ...ADDITIONAL_CRIME_CATEGORIES,
];

function canonicalGeoKey(name: string): string {
  return name.normalize('NFKC').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Ensures all RBAC roles, 33 Telangana districts, geography hierarchy,
 * reference police stations/areas/mandals, crime categories, and default
 * intelligence settings exist in PostgreSQL without creating any demo incidents.
 */
export async function ensureReferenceData(prisma: PrismaClient): Promise<void> {
  const roles: RoleName[] = [
    'SUPER_ADMIN',
    'POLICE_ADMIN',
    'INTELLIGENCE_ANALYST',
    'VERIFICATION_OFFICER',
    'READ_ONLY_VIEWER',
    'CITIZEN',
  ];

  for (const r of roles) {
    await prisma.role.upsert({
      where: { name: r },
      update: { permissions: ROLE_PERMISSIONS[r] },
      create: {
        name: r,
        description: `${r} role for URBAN SENTINEL`,
        permissions: ROLE_PERMISSIONS[r],
      },
    });
  }

  const stateGeo = await prisma.telanganaGeography.upsert({
    where: { canonicalKey: 'telangana' },
    update: {},
    create: {
      name: 'Telangana',
      normalizedName: 'telangana',
      level: 'STATE',
      canonicalKey: 'telangana',
    },
  });

  for (const d of ALL_TELANGANA_DISTRICTS) {
    await prisma.district.upsert({
      where: { name: d.name },
      update: {
        centerLat: d.centerLat,
        centerLng: d.centerLng,
        population: d.population,
      },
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

    const geoKey = `telangana:${canonicalGeoKey(d.name)}`;
    await prisma.telanganaGeography.upsert({
      where: { canonicalKey: geoKey },
      update: { parentId: stateGeo.id },
      create: {
        name: d.name,
        normalizedName: d.name.toLowerCase(),
        level: 'DISTRICT',
        parentId: stateGeo.id,
        canonicalKey: geoKey,
      },
    });
  }

  // Ensure Hyderabad CITY geography node for NCRB metropolitan city figures
  await prisma.telanganaGeography.upsert({
    where: { canonicalKey: 'telangana:hyderabad-city' },
    update: { parentId: stateGeo.id },
    create: {
      name: 'Hyderabad',
      normalizedName: 'hyderabad',
      level: 'CITY',
      parentId: stateGeo.id,
      canonicalKey: 'telangana:hyderabad-city',
    },
  });

  for (const m of MANDALS) {
    await prisma.mandal.upsert({
      where: { id: m.id },
      update: {},
      create: { id: m.id, name: m.name, districtId: m.districtId, centerLat: m.centerLat, centerLng: m.centerLng },
    });
  }

  for (const ps of POLICE_STATIONS) {
    await prisma.policeStation.upsert({
      where: { code: ps.code },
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

  for (const a of AREAS) {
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

  for (const c of ALL_CRIME_CATEGORIES) {
    await prisma.crimeCategory.upsert({
      where: { code: c.code },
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

  const defaultSettings = [
    { key: 'hotspot_radius_meters', value: 1800, description: 'Radius in meters for spatial hotspot clustering' },
    { key: 'hotspot_min_incidents', value: 4, description: 'Minimum incidents required to form a hotspot cluster' },
    { key: 'alert_surge_threshold_pct', value: 45, description: 'Percentage surge above 90-day weekly baseline to trigger an early warning' },
    { key: 'default_jurisdiction', value: 'ALL', description: 'Default Telangana jurisdiction filter' },
  ];

  for (const s of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: {},
      create: {
        key: s.key,
        value: s.value,
        description: s.description,
      },
    });
  }
}
