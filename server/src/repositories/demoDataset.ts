import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import {
  AreaRecord,
  AuditLogRecord,
  CrimeCategoryRecord,
  DistrictRecord,
  EarlyWarningRecord,
  IncidentRecord,
  IncidentSeverity,
  IncidentVerificationRecord,
  MandalRecord,
  NewsArticleRecord,
  NotificationRecord,
  OfficialStatisticRecord,
  PoliceStationRecord,
  RiskZoneRecord,
  SystemSettingRecord,
  UserRecord,
  VerificationStatus,
} from '../types';
import { RoleName } from '../config/rbac';

function createRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const DISTRICTS: DistrictRecord[] = [
  { id: 'dist-hyd', name: 'Hyderabad', code: 'HYD', state: 'Telangana', headquarters: 'Hyderabad', centerLat: 17.385, centerLng: 78.4867, population: 3943323 },
  { id: 'dist-rng', name: 'Rangareddy', code: 'RNG', state: 'Telangana', headquarters: 'Shamshabad', centerLat: 17.2403, centerLng: 78.4294, population: 2446265 },
  { id: 'dist-mdl', name: 'Medchal-Malkajgiri', code: 'MDL', state: 'Telangana', headquarters: 'Malkajgiri', centerLat: 17.4569, centerLng: 78.5269, population: 2440073 },
  { id: 'dist-wgl', name: 'Warangal', code: 'WGL', state: 'Telangana', headquarters: 'Warangal', centerLat: 17.9689, centerLng: 79.5941, population: 1080858 },
  { id: 'dist-hnk', name: 'Hanamkonda', code: 'HNK', state: 'Telangana', headquarters: 'Hanamkonda', centerLat: 18.0072, centerLng: 79.5584, population: 1135707 },
  { id: 'dist-krm', name: 'Karimnagar', code: 'KRM', state: 'Telangana', headquarters: 'Karimnagar', centerLat: 18.4386, centerLng: 79.1288, population: 1005711 },
  { id: 'dist-nzb', name: 'Nizamabad', code: 'NZB', state: 'Telangana', headquarters: 'Nizamabad', centerLat: 18.6725, centerLng: 78.0941, population: 1571022 },
  { id: 'dist-khm', name: 'Khammam', code: 'KHM', state: 'Telangana', headquarters: 'Khammam', centerLat: 17.2473, centerLng: 80.1514, population: 1401639 },
  { id: 'dist-nlg', name: 'Nalgonda', code: 'NLG', state: 'Telangana', headquarters: 'Nalgonda', centerLat: 17.0575, centerLng: 79.2684, population: 1618416 },
  { id: 'dist-sdp', name: 'Siddipet', code: 'SDP', state: 'Telangana', headquarters: 'Siddipet', centerLat: 18.1018, centerLng: 78.852, population: 1012065 },
  { id: 'dist-mbn', name: 'Mahabubnagar', code: 'MBN', state: 'Telangana', headquarters: 'Mahabubnagar', centerLat: 16.7488, centerLng: 78.0035, population: 919903 },
  { id: 'dist-adb', name: 'Adilabad', code: 'ADB', state: 'Telangana', headquarters: 'Adilabad', centerLat: 19.6641, centerLng: 78.532, population: 708972 },
  { id: 'dist-sgr', name: 'Sangareddy', code: 'SGR', state: 'Telangana', headquarters: 'Sangareddy', centerLat: 17.6194, centerLng: 78.0819, population: 1527628 },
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

export const MANDALS: MandalRecord[] = [
  { id: 'mnd-serilingampally', name: 'Serilingampally', districtId: 'dist-rng', centerLat: 17.484, centerLng: 78.316 },
  { id: 'mnd-shaikpet', name: 'Shaikpet', districtId: 'dist-hyd', centerLat: 17.4138, centerLng: 78.404 },
  { id: 'mnd-kukatpally', name: 'Kukatpally', districtId: 'dist-mdl', centerLat: 17.4948, centerLng: 78.3996 },
  { id: 'mnd-charminar', name: 'Charminar', districtId: 'dist-hyd', centerLat: 17.3616, centerLng: 78.4747 },
  { id: 'mnd-secunderabad', name: 'Secunderabad', districtId: 'dist-hyd', centerLat: 17.4399, centerLng: 78.4983 },
  { id: 'mnd-uppal', name: 'Uppal', districtId: 'dist-mdl', centerLat: 17.4018, centerLng: 78.5602 },
  { id: 'mnd-lbnagar', name: 'LB Nagar', districtId: 'dist-rng', centerLat: 17.3457, centerLng: 78.5522 },
  { id: 'mnd-hanamkonda', name: 'Hanamkonda', districtId: 'dist-hnk', centerLat: 18.0072, centerLng: 79.5584 },
  { id: 'mnd-warangal', name: 'Warangal Urban', districtId: 'dist-wgl', centerLat: 17.9689, centerLng: 79.5941 },
  { id: 'mnd-karimnagar', name: 'Karimnagar', districtId: 'dist-krm', centerLat: 18.4386, centerLng: 79.1288 },
  { id: 'mnd-nizamabad', name: 'Nizamabad North', districtId: 'dist-nzb', centerLat: 18.6725, centerLng: 78.0941 },
  { id: 'mnd-khammam', name: 'Khammam Urban', districtId: 'dist-khm', centerLat: 17.2473, centerLng: 80.1514 },
  { id: 'mnd-sangareddy', name: 'Sangareddy', districtId: 'dist-sgr', centerLat: 17.6194, centerLng: 78.0819 },
];

export const POLICE_STATIONS: PoliceStationRecord[] = [
  { id: 'ps-gachibowli', name: 'Gachibowli PS', code: 'TS-CYB-GCB', districtId: 'dist-rng', mandalId: 'mnd-serilingampally', phone: '+91-40-27852401', latitude: 17.4401, longitude: 78.3489 },
  { id: 'ps-madhapur', name: 'Madhapur PS', code: 'TS-CYB-MDP', districtId: 'dist-rng', mandalId: 'mnd-serilingampally', phone: '+91-40-27852402', latitude: 17.4483, longitude: 78.3915 },
  { id: 'ps-kukatpally', name: 'Kukatpally PS', code: 'TS-CYB-KKP', districtId: 'dist-mdl', mandalId: 'mnd-kukatpally', phone: '+91-40-27852403', latitude: 17.4948, longitude: 78.3996 },
  { id: 'ps-miyapur', name: 'Miyapur PS', code: 'TS-CYB-MYP', districtId: 'dist-mdl', mandalId: 'mnd-kukatpally', phone: '+91-40-27852404', latitude: 17.4969, longitude: 78.3548 },
  { id: 'ps-banjara', name: 'Banjara Hills PS', code: 'TS-HYD-BJH', districtId: 'dist-hyd', mandalId: 'mnd-shaikpet', phone: '+91-40-27852405', latitude: 17.4156, longitude: 78.4347 },
  { id: 'ps-jubilee', name: 'Jubilee Hills PS', code: 'TS-HYD-JBH', districtId: 'dist-hyd', mandalId: 'mnd-shaikpet', phone: '+91-40-27852406', latitude: 17.4326, longitude: 78.4071 },
  { id: 'ps-charminar', name: 'Charminar PS', code: 'TS-HYD-CHM', districtId: 'dist-hyd', mandalId: 'mnd-charminar', phone: '+91-40-27852407', latitude: 17.3616, longitude: 78.4747 },
  { id: 'ps-mehdipatnam', name: 'Humayun Nagar PS', code: 'TS-HYD-MDP', districtId: 'dist-hyd', mandalId: 'mnd-shaikpet', phone: '+91-40-27852408', latitude: 17.3958, longitude: 78.4312 },
  { id: 'ps-uppal', name: 'Uppal PS', code: 'TS-RAC-UPL', districtId: 'dist-mdl', mandalId: 'mnd-uppal', phone: '+91-40-27852409', latitude: 17.4018, longitude: 78.5602 },
  { id: 'ps-lbnagar', name: 'LB Nagar PS', code: 'TS-RAC-LBN', districtId: 'dist-rng', mandalId: 'mnd-lbnagar', phone: '+91-40-27852410', latitude: 17.3457, longitude: 78.5522 },
  { id: 'ps-secunderabad', name: 'Gopalapuram PS', code: 'TS-HYD-SEC', districtId: 'dist-hyd', mandalId: 'mnd-secunderabad', phone: '+91-40-27852411', latitude: 17.4399, longitude: 78.4983 },
  { id: 'ps-warangal', name: 'Inthezargunj PS', code: 'TS-WGL-INT', districtId: 'dist-wgl', mandalId: 'mnd-warangal', phone: '+91-870-2445100', latitude: 17.9689, longitude: 79.5941 },
  { id: 'ps-hanamkonda', name: 'Hanamkonda PS', code: 'TS-HNK-HNK', districtId: 'dist-hnk', mandalId: 'mnd-hanamkonda', phone: '+91-870-2445101', latitude: 18.0072, longitude: 79.5584 },
  { id: 'ps-karimnagar', name: 'Karimnagar I Town PS', code: 'TS-KRM-T1', districtId: 'dist-krm', mandalId: 'mnd-karimnagar', phone: '+91-878-2245100', latitude: 18.4386, longitude: 79.1288 },
  { id: 'ps-nizamabad', name: 'Nizamabad I Town PS', code: 'TS-NZB-T1', districtId: 'dist-nzb', mandalId: 'mnd-nizamabad', phone: '+91-8462-225100', latitude: 18.6725, longitude: 78.0941 },
  { id: 'ps-khammam', name: 'Khammam I Town PS', code: 'TS-KHM-T1', districtId: 'dist-khm', mandalId: 'mnd-khammam', phone: '+91-8742-225100', latitude: 17.2473, longitude: 80.1514 },
];

export const AREAS: AreaRecord[] = [
  { id: 'area-gachibowli', name: 'Gachibowli', districtId: 'dist-hyd', mandalId: 'mnd-serilingampally', policeStationId: 'ps-gachibowli', latitude: 17.4401, longitude: 78.3489, zoneType: 'IT_CORRIDOR' },
  { id: 'area-madhapur', name: 'Madhapur', districtId: 'dist-hyd', mandalId: 'mnd-serilingampally', policeStationId: 'ps-madhapur', latitude: 17.4483, longitude: 78.3915, zoneType: 'IT_CORRIDOR' },
  { id: 'area-hitec', name: 'HITEC City', districtId: 'dist-hyd', mandalId: 'mnd-serilingampally', policeStationId: 'ps-madhapur', latitude: 17.4435, longitude: 78.3772, zoneType: 'COMMERCIAL' },
  { id: 'area-kukatpally', name: 'Kukatpally', districtId: 'dist-mdl', mandalId: 'mnd-kukatpally', policeStationId: 'ps-kukatpally', latitude: 17.4948, longitude: 78.3996, zoneType: 'RESIDENTIAL_DENSE' },
  { id: 'area-miyapur', name: 'Miyapur', districtId: 'dist-mdl', mandalId: 'mnd-kukatpally', policeStationId: 'ps-miyapur', latitude: 17.4969, longitude: 78.3548, zoneType: 'TRANSIT_HUB' },
  { id: 'area-banjara', name: 'Banjara Hills', districtId: 'dist-hyd', mandalId: 'mnd-shaikpet', policeStationId: 'ps-banjara', latitude: 17.4156, longitude: 78.4347, zoneType: 'COMMERCIAL_RESIDENTIAL' },
  { id: 'area-jubilee', name: 'Jubilee Hills', districtId: 'dist-hyd', mandalId: 'mnd-shaikpet', policeStationId: 'ps-jubilee', latitude: 17.4326, longitude: 78.4071, zoneType: 'RESIDENTIAL' },
  { id: 'area-charminar', name: 'Charminar', districtId: 'dist-hyd', mandalId: 'mnd-charminar', policeStationId: 'ps-charminar', latitude: 17.3616, longitude: 78.4747, zoneType: 'HERITAGE_MARKET' },
  { id: 'area-mehdipatnam', name: 'Mehdipatnam', districtId: 'dist-hyd', mandalId: 'mnd-shaikpet', policeStationId: 'ps-mehdipatnam', latitude: 17.3958, longitude: 78.4312, zoneType: 'TRANSIT_HUB' },
  { id: 'area-uppal', name: 'Uppal', districtId: 'dist-mdl', mandalId: 'mnd-uppal', policeStationId: 'ps-uppal', latitude: 17.4018, longitude: 78.5602, zoneType: 'INDUSTRIAL_RESIDENTIAL' },
  { id: 'area-lbnagar', name: 'LB Nagar', districtId: 'dist-rng', mandalId: 'mnd-lbnagar', policeStationId: 'ps-lbnagar', latitude: 17.3457, longitude: 78.5522, zoneType: 'TRANSIT_HUB' },
  { id: 'area-secunderabad', name: 'Secunderabad', districtId: 'dist-hyd', mandalId: 'mnd-secunderabad', policeStationId: 'ps-secunderabad', latitude: 17.4399, longitude: 78.4983, zoneType: 'RAIL_COMMERCIAL' },
  { id: 'area-warangal', name: 'Warangal Chowrasta', districtId: 'dist-wgl', mandalId: 'mnd-warangal', policeStationId: 'ps-warangal', latitude: 17.9689, longitude: 79.5941, zoneType: 'URBAN' },
  { id: 'area-hanamkonda', name: 'Hanamkonda', districtId: 'dist-hnk', mandalId: 'mnd-hanamkonda', policeStationId: 'ps-hanamkonda', latitude: 18.0072, longitude: 79.5584, zoneType: 'URBAN' },
  { id: 'area-karimnagar', name: 'Karimnagar Tower Circle', districtId: 'dist-krm', mandalId: 'mnd-karimnagar', policeStationId: 'ps-karimnagar', latitude: 18.4386, longitude: 79.1288, zoneType: 'URBAN' },
  { id: 'area-nizamabad', name: 'Nizamabad Station Road', districtId: 'dist-nzb', mandalId: 'mnd-nizamabad', policeStationId: 'ps-nizamabad', latitude: 18.6725, longitude: 78.0941, zoneType: 'URBAN' },
  { id: 'area-khammam', name: 'Khammam Wyra Road', districtId: 'dist-khm', mandalId: 'mnd-khammam', policeStationId: 'ps-khammam', latitude: 17.2473, longitude: 80.1514, zoneType: 'URBAN' },
  { id: 'area-nalgonda', name: 'Nalgonda Clock Tower', districtId: 'dist-nlg', latitude: 17.0575, longitude: 79.2684, zoneType: 'URBAN' },
  { id: 'area-siddipet', name: 'Siddipet Bus Stand', districtId: 'dist-sdp', latitude: 18.1018, longitude: 78.852, zoneType: 'URBAN' },
  { id: 'area-mahabubnagar', name: 'Mahabubnagar Town', districtId: 'dist-mbn', latitude: 16.7488, longitude: 78.0035, zoneType: 'URBAN' },
  { id: 'area-adilabad', name: 'Adilabad Gandhi Chowk', districtId: 'dist-adb', latitude: 19.6641, longitude: 78.532, zoneType: 'URBAN' },
  { id: 'area-sangareddy', name: 'Sangareddy X Road', districtId: 'dist-sgr', mandalId: 'mnd-sangareddy', latitude: 17.6194, longitude: 78.0819, zoneType: 'INDUSTRIAL' },
];

export const CRIME_CATEGORIES: CrimeCategoryRecord[] = [
  { id: 'cat-theft', name: 'Theft', code: 'THEFT', description: 'Unlawful taking of personal or commercial property', defaultSeverityWeight: 1.0, isSensitive: false, isActive: true },
  { id: 'cat-snatching', name: 'Chain Snatching', code: 'SNATCHING', description: 'Forcible snatching of gold chains or bags in public spaces', defaultSeverityWeight: 1.4, isSensitive: false, isActive: true },
  { id: 'cat-vehicle', name: 'Vehicle Theft', code: 'VEHICLE_THEFT', description: 'Theft of two-wheelers, four-wheelers, or commercial vehicles', defaultSeverityWeight: 1.2, isSensitive: false, isActive: true },
  { id: 'cat-cyber', name: 'Cybercrime', code: 'CYBERCRIME', description: 'Phishing, UPI compromise, impersonation, and digital intrusion', defaultSeverityWeight: 1.5, isSensitive: false, isActive: true },
  { id: 'cat-fraud', name: 'Fraud', code: 'FRAUD', description: 'Financial deception, fake job/investment schemes, and forgery', defaultSeverityWeight: 1.3, isSensitive: false, isActive: true },
  { id: 'cat-robbery', name: 'Robbery', code: 'ROBBERY', description: 'Theft involving threat or use of force', defaultSeverityWeight: 1.8, isSensitive: false, isActive: true },
  { id: 'cat-assault', name: 'Assault', code: 'ASSAULT', description: 'Physical attack or grievous hurt reported', defaultSeverityWeight: 1.7, isSensitive: true, isActive: true },
  { id: 'cat-burglary', name: 'Burglary', code: 'BURGLARY', description: 'Unlawful entry into locked residential or commercial premises', defaultSeverityWeight: 1.4, isSensitive: false, isActive: true },
  { id: 'cat-missing', name: 'Missing Persons', code: 'MISSING_PERSONS', description: 'Reported missing individuals requiring tracing', defaultSeverityWeight: 1.6, isSensitive: true, isActive: true },
  { id: 'cat-traffic', name: 'Traffic-related Incidents', code: 'TRAFFIC', description: 'Hit-and-run, rash driving, or major corridor collisions', defaultSeverityWeight: 1.1, isSensitive: false, isActive: true },
  { id: 'cat-women', name: 'Women Safety', code: 'WOMEN_SAFETY', description: 'Harassment, stalking, or SHE Teams intervention reports', defaultSeverityWeight: 1.9, isSensitive: true, isActive: true },
  { id: 'cat-property', name: 'Property Crimes', code: 'PROPERTY', description: 'Vandalism, trespass, or commercial property damage', defaultSeverityWeight: 1.1, isSensitive: false, isActive: true },
];

export function buildDemoUsers(): UserRecord[] {
  const passwordHash = bcrypt.hashSync('Sentinel@2026', 8);
  const now = new Date().toISOString();
  const defs: Array<{ id: string; email: string; fullName: string; badgeNumber: string; phone: string; role: RoleName; assignedDistrictId?: string | null }> = [
    { id: 'usr-super', email: 'admin@urbansentinel.ts.demo', fullName: 'A. Venkatesh Rao', badgeNumber: 'TS-SUP-001', phone: '+91-9848011001', role: 'SUPER_ADMIN', assignedDistrictId: null },
    { id: 'usr-police', email: 'police@urbansentinel.ts.demo', fullName: 'DCP S. Madhavi IPS', badgeNumber: 'TS-IPS-104', phone: '+91-9848011002', role: 'POLICE_ADMIN', assignedDistrictId: 'dist-hyd' },
    { id: 'usr-analyst', email: 'analyst@urbansentinel.ts.demo', fullName: 'R. Kulkarni', badgeNumber: 'TS-INT-209', phone: '+91-9848011003', role: 'INTELLIGENCE_ANALYST', assignedDistrictId: 'dist-hyd' },
    { id: 'usr-verifier', email: 'verifier@urbansentinel.ts.demo', fullName: 'Insp. K. Narasimha', badgeNumber: 'TS-VER-315', phone: '+91-9848011004', role: 'VERIFICATION_OFFICER', assignedDistrictId: 'dist-rng' },
    { id: 'usr-viewer', email: 'viewer@urbansentinel.ts.demo', fullName: 'P. Ananya Reddy', badgeNumber: 'TS-OBS-402', phone: '+91-9848011005', role: 'READ_ONLY_VIEWER', assignedDistrictId: 'dist-hyd' },
  ];
  return defs.map((u) => ({
    ...u,
    isActive: true,
    themePreference: 'dark',
    passwordHash,
    createdAt: now,
    updatedAt: now,
  }));
}

const TEMPLATES: Record<string, string[]> = {
  'cat-theft': [
    'Two-wheeler helmet and laptop bag stolen from parked scooter near {locality} metro parking.',
    'Mobile phone pickpocketing reported at crowded bus stop in {locality}; CCTV footage requested.',
    'Construction copper wiring and tools reported missing from commercial site in {locality}.',
  ],
  'cat-snatching': [
    'Two unidentified persons on a black motorcycle snatched a 3-tola gold chain near {locality} main road.',
    'Morning walker targeted for gold mangalsutra near {locality} park; value estimated at ₹1,85,000.',
  ],
  'cat-vehicle': [
    'Royal Enfield Classic 350 parked outside IT complex in {locality} reported stolen overnight.',
    'White Maruti Swift Dzire missing from residential cellar parking in {locality}; ANPR camera check initiated.',
    'Honda Activa 6G stolen near {locality} commercial complex between 19:30 IST and 21:00 IST.',
  ],
  'cat-cyber': [
    'Software engineer in {locality} lost ₹2,40,000 in fake FedEx courier & digital arrest impersonation call.',
    'UPI QR code spoofing complaint filed by merchant in {locality} totalling ₹48,500.',
    'Telegram task-based investment scam reported by resident of {locality}; ₹1,65,000 transferred.',
  ],
  'cat-fraud': [
    'Fake overseas IT placement agency in {locality} duped four graduates of ₹3,20,000 total.',
    'Property lease deposit fraud reported in {locality} involving forged rental agreement.',
  ],
  'cat-robbery': [
    'Late-night cash collection agent intercepted near {locality} flyover; ₹95,000 bag snatched.',
    'Convenience store cashier threatened near {locality} outer ring road junction.',
  ],
  'cat-assault': [
    'Altercation over parking space escalated into physical assault near {locality} commercial lane.',
    'Night-shift delivery rider injured in group altercation near {locality} junction.',
  ],
  'cat-burglary': [
    'Locked apartment in {locality} broken into while family was out of station; ₹4,10,000 ornaments missing.',
    'Shutter lock broken at electronics shop in {locality} during early morning hours (02:30 IST).',
  ],
  'cat-missing': [
    '22-year-old student last seen boarding metro at {locality} station; family filed missing report.',
    'Elderly citizen reported missing from {locality} residential colony; CCTV tracing underway.',
  ],
  'cat-traffic': [
    'Hit-and-run involving speeding SUV near {locality} signal at 23:15 IST; two-wheeler rider hospitalized.',
    'Multi-vehicle pileup reported on {locality} arterial road during evening peak traffic.',
  ],
  'cat-women': [
    'SHE Teams patrol intervened following stalking complaint near {locality} women’s hostel.',
    'Evening commuter reported harassment near {locality} bus bay; suspect detained for counselling.',
  ],
  'cat-property': [
    'Boundary wall and municipal CCTV pole vandalized near {locality} junction.',
    'Unlawful trespass and lock tampering reported at closed warehouse in {locality}.',
  ],
};

export interface SeedBundle {
  users: UserRecord[];
  districts: DistrictRecord[];
  mandals: MandalRecord[];
  policeStations: PoliceStationRecord[];
  areas: AreaRecord[];
  categories: CrimeCategoryRecord[];
  incidents: IncidentRecord[];
  verifications: IncidentVerificationRecord[];
  newsArticles: NewsArticleRecord[];
  riskZones: RiskZoneRecord[];
  earlyWarnings: EarlyWarningRecord[];
  notifications: NotificationRecord[];
  auditLogs: AuditLogRecord[];
  officialStatistics: OfficialStatisticRecord[];
  settings: SystemSettingRecord[];
}

export function generateTelanganaDemoDataset(referenceNow = new Date()): SeedBundle {
  const rng = createRng(20261128);
  const users = buildDemoUsers();
  const incidents: IncidentRecord[] = [];
  const verifications: IncidentVerificationRecord[] = [];
  const statuses: VerificationStatus[] = ['VERIFIED', 'VERIFIED', 'PENDING', 'UNDER_REVIEW', 'FLAGGED', 'REJECTED'];

  // 1) Intentional recent clusters (last 7-14 days) so deterministic intelligence engine detects real hotspots & warnings
  const clusterSpecs = [
    { areaId: 'area-gachibowli', catId: 'cat-vehicle', count: 11, daysSpan: 6, sev: 'HIGH' as IncidentSeverity },
    { areaId: 'area-madhapur', catId: 'cat-theft', count: 10, daysSpan: 7, sev: 'HIGH' as IncidentSeverity },
    { areaId: 'area-hitec', catId: 'cat-cyber', count: 9, daysSpan: 7, sev: 'CRITICAL' as IncidentSeverity },
    { areaId: 'area-kukatpally', catId: 'cat-snatching', count: 7, daysSpan: 7, sev: 'HIGH' as IncidentSeverity },
    { areaId: 'area-uppal', catId: 'cat-burglary', count: 6, daysSpan: 10, sev: 'HIGH' as IncidentSeverity },
    { areaId: 'area-charminar', catId: 'cat-theft', count: 6, daysSpan: 10, sev: 'MEDIUM' as IncidentSeverity },
    { areaId: 'area-warangal', catId: 'cat-vehicle', count: 5, daysSpan: 10, sev: 'MEDIUM' as IncidentSeverity },
  ];

  let seq = 1;
  const pushIncident = (area: AreaRecord, cat: CrimeCategoryRecord, daysAgo: number, hourIST: number, severity: IncidentSeverity, status: VerificationStatus) => {
    const dist = DISTRICTS.find((d) => d.id === area.districtId)!;
    const ps = POLICE_STATIONS.find((p) => p.id === area.policeStationId) ?? POLICE_STATIONS.find((p) => p.districtId === area.districtId);
    const mandal = MANDALS.find((m) => m.id === area.mandalId);
    const incidentDate = new Date(referenceNow.getTime() - daysAgo * 86400000);
    incidentDate.setUTCHours(Math.max(0, hourIST - 5), Math.floor(rng() * 60), 0, 0);
    const reportedDate = new Date(incidentDate.getTime() + (20 + Math.floor(rng() * 180)) * 60000);

    const templates = TEMPLATES[cat.id] ?? ['Reported incident in {locality}.'];
    const desc = templates[Math.floor(rng() * templates.length)].replace('{locality}', area.name);
    const code = `TS-${dist.code}-2026-${String(seq).padStart(4, '0')}`;
    const lat = Number((area.latitude + (rng() - 0.5) * 0.018).toFixed(5));
    const lng = Number((area.longitude + (rng() - 0.5) * 0.018).toFixed(5));
    const id = `inc-${String(seq).padStart(4, '0')}`;
    seq += 1;

    const record: IncidentRecord = {
      id,
      incidentCode: code,
      firNumber: status === 'VERIFIED' ? `FIR/TS/${dist.code}/2026/${1000 + seq}` : null,
      categoryId: cat.id,
      categoryName: cat.name,
      title: `${cat.name} · ${area.name}`,
      description: `[DEMO DATA] ${desc}`,
      incidentAt: incidentDate.toISOString(),
      reportedAt: reportedDate.toISOString(),
      districtId: dist.id,
      districtName: dist.name,
      mandalId: mandal?.id ?? null,
      mandalName: mandal?.name ?? null,
      policeStationId: ps?.id ?? null,
      policeStationName: ps?.name ?? `${dist.name} Central PS`,
      areaId: area.id,
      locality: area.name,
      latitude: lat,
      longitude: lng,
      severity,
      verificationStatus: status,
      dataSourceType: 'DEMO_DATA',
      isDemo: true,
      sourceName: status === 'VERIFIED' ? 'DEMO DATA · Simulated Station Log' : 'DEMO DATA · Citizen/Field Report',
      assignedOfficerId: users[3].id,
      createdById: users[2].id,
      evidence: [
        {
          id: `ev-${id}`,
          incidentId: id,
          fileName: `${code.toLowerCase()}-map-snapshot.png`,
          fileType: 'image/png',
          storageUrl: `/demo-evidence/${code.toLowerCase()}.png`,
          uploadedById: users[2].id,
          createdAt: reportedDate.toISOString(),
        },
      ],
      createdAt: reportedDate.toISOString(),
      updatedAt: reportedDate.toISOString(),
    };
    incidents.push(record);

    if (status === 'VERIFIED' || status === 'REJECTED' || status === 'FLAGGED') {
      verifications.push({
        id: `ver-${id}`,
        incidentId: id,
        reviewerId: users[3].id,
        reviewerName: users[3].fullName,
        previousStatus: 'PENDING',
        newStatus: status,
        notes:
          status === 'VERIFIED'
            ? 'Cross-checked with station diary reference and locality coordinates (DEMO).'
            : status === 'FLAGGED'
            ? 'Flagged for secondary corroboration due to duplicate report proximity (DEMO).'
            : 'Insufficient corroborating details; marked rejected (DEMO).',
        evidenceChecked: true,
        sourceValidated: status === 'VERIFIED',
        createdAt: new Date(reportedDate.getTime() + 3600000).toISOString(),
      });
    }
  };

  for (const spec of clusterSpecs) {
    const area = AREAS.find((a) => a.id === spec.areaId)!;
    const cat = CRIME_CATEGORIES.find((c) => c.id === spec.catId)!;
    for (let i = 0; i < spec.count; i++) {
      const daysAgo = rng() * spec.daysSpan;
      const hour = cat.id === 'cat-burglary' ? 1 + Math.floor(rng() * 4) : 16 + Math.floor(rng() * 7);
      const status = i < 4 ? 'VERIFIED' : i % 2 === 0 ? 'PENDING' : 'UNDER_REVIEW';
      pushIncident(area, cat, daysAgo, hour, spec.sev, status);
    }
  }

  // 2) Background 12-month Telangana-wide incidents (total ~165)
  const severities: IncidentSeverity[] = ['LOW', 'MEDIUM', 'MEDIUM', 'HIGH', 'CRITICAL'];
  for (let i = 0; i < 112; i++) {
    const area = AREAS[Math.floor(rng() * AREAS.length)];
    const cat = CRIME_CATEGORIES[Math.floor(rng() * CRIME_CATEGORIES.length)];
    const daysAgo = 8 + rng() * 350;
    const hour = Math.floor(rng() * 24);
    const sev = severities[Math.floor(rng() * severities.length)];
    const status = statuses[Math.floor(rng() * statuses.length)];
    pushIncident(area, cat, daysAgo, hour, sev, status);
  }

  incidents.sort((a, b) => new Date(b.incidentAt).getTime() - new Date(a.incidentAt).getTime());

  // 3) 50 Demonstration News Articles
  const newsSources = ['Telangana Today (Demo Feed)', 'Deccan Chronicle (Demo Feed)', 'The Hindu Hyderabad (Demo Feed)', 'Cyberabad Public Bulletin (Demo)', 'Hans India Telangana (Demo)'];
  const newsArticles: NewsArticleRecord[] = Array.from({ length: 50 }).map((_, idx) => {
    const area = AREAS[idx % AREAS.length];
    const dist = DISTRICTS.find((d) => d.id === area.districtId)!;
    const cat = CRIME_CATEGORIES[idx % CRIME_CATEGORIES.length];
    const pubDate = new Date(referenceNow.getTime() - (idx * 14 + 2) * 3600000);
    const linked = incidents.find((inc) => inc.areaId === area.id && inc.categoryId === cat.id);
    const title = `[DEMO NEWS] ${cat.name} advisory issued after reports in ${area.name}, ${dist.name}`;
    const contentHash = crypto.createHash('sha256').update(`${title}-${idx}`).digest('hex').slice(0, 24);
    return {
      id: `news-${String(idx + 1).padStart(3, '0')}`,
      externalId: `demo-news-${idx + 1}`,
      title,
      summary: `Demonstration media report summarizing ${cat.name.toLowerCase()} vigilance and patrol updates around ${area.name} (${dist.name} district). Unverified until reviewed by an officer.`,
      url: `https://example.org/demo-news/telangana/${idx + 1}`,
      sourceName: newsSources[idx % newsSources.length],
      publishedAt: pubDate.toISOString(),
      districtId: dist.id,
      districtName: dist.name,
      locality: area.name,
      categoryId: cat.id,
      categoryName: cat.name,
      relevanceScore: Number((0.62 + (idx % 35) * 0.01).toFixed(2)),
      trustLevel: idx % 3 === 0 ? 'PUBLIC_BULLETIN' : 'REGIONAL_MEDIA',
      isCorroborated: Boolean(linked && idx % 2 === 0),
      linkedIncidentId: linked && idx % 2 === 0 ? linked.id : null,
      contentHash,
      isDemo: true,
      createdAt: pubDate.toISOString(),
    };
  });

  // 4) Source-attributed Official & Published Historical Statistics (strictly separated from DEMO_DATA incidents)
  const iansSourceUrl = 'https://www.newkerala.com/news/a/crime-rate-telangana-up-715-pc-narcotics-cases-886.htm';
  const officialStatistics: OfficialStatisticRecord[] = [
    {
      id: 'stat-hist-ts-all-2324',
      sourceName: 'NewKerala (IANS Report — Telangana Crime Review)',
      originalAttribution: 'IANS',
      sourceDate: '28-08-2026',
      reportingPeriod: '2023–24',
      dataClassification: 'PUBLISHED_HISTORICAL_STATISTICS',
      verificationState: 'SUBJECT_TO_SOURCE_VERIFICATION',
      commissionerate: 'Telangana State (All)',
      percentageChange: null,
      publicationYear: 2024,
      districtId: null,
      districtName: 'Telangana State',
      categoryId: null,
      categoryName: 'Overall Crime',
      reportedCount: 265377,
      chargeSheetedCount: null,
      convictionRate: null,
      sourceUrl: iansSourceUrl,
      importedAt: referenceNow.toISOString(),
      isOfficial: true,
      notes: 'Published historical aggregate (2023–24 baseline); subject to source verification. Not live incident data.',
    },
    {
      id: 'stat-hist-ts-all-2526',
      sourceName: 'NewKerala (IANS Report — Telangana Crime Review)',
      originalAttribution: 'IANS',
      sourceDate: '28-08-2026',
      reportingPeriod: '2025–26',
      dataClassification: 'PUBLISHED_HISTORICAL_STATISTICS',
      verificationState: 'SUBJECT_TO_SOURCE_VERIFICATION',
      commissionerate: 'Telangana State (All)',
      percentageChange: 7.15,
      publicationYear: 2026,
      districtId: null,
      districtName: 'Telangana State',
      categoryId: null,
      categoryName: 'Overall Crime',
      reportedCount: 284363,
      chargeSheetedCount: null,
      convictionRate: null,
      sourceUrl: iansSourceUrl,
      importedAt: referenceNow.toISOString(),
      isOfficial: true,
      notes: 'Published historical aggregate (2025–26, +7.15% vs 2023–24); subject to source verification. Not live incident data.',
    },
    {
      id: 'stat-hist-ts-narc-2324',
      sourceName: 'NewKerala (IANS Report — Telangana Crime Review)',
      originalAttribution: 'IANS',
      sourceDate: '28-08-2026',
      reportingPeriod: '2023–24',
      dataClassification: 'PUBLISHED_HISTORICAL_STATISTICS',
      verificationState: 'SUBJECT_TO_SOURCE_VERIFICATION',
      commissionerate: 'Telangana State (All)',
      percentageChange: null,
      publicationYear: 2024,
      districtId: null,
      districtName: 'Telangana State',
      categoryId: null,
      categoryName: 'Narcotics',
      reportedCount: 2026,
      chargeSheetedCount: null,
      convictionRate: null,
      sourceUrl: iansSourceUrl,
      importedAt: referenceNow.toISOString(),
      isOfficial: true,
      notes: 'Published historical aggregate narcotics cases (2023–24); subject to source verification.',
    },
    {
      id: 'stat-hist-ts-narc-2526',
      sourceName: 'NewKerala (IANS Report — Telangana Crime Review)',
      originalAttribution: 'IANS',
      sourceDate: '28-08-2026',
      reportingPeriod: '2025–26',
      dataClassification: 'PUBLISHED_HISTORICAL_STATISTICS',
      verificationState: 'SUBJECT_TO_SOURCE_VERIFICATION',
      commissionerate: 'Telangana State (All)',
      percentageChange: 46.1,
      publicationYear: 2026,
      districtId: null,
      districtName: 'Telangana State',
      categoryId: null,
      categoryName: 'Narcotics',
      reportedCount: 2960,
      chargeSheetedCount: null,
      convictionRate: null,
      sourceUrl: iansSourceUrl,
      importedAt: referenceNow.toISOString(),
      isOfficial: true,
      notes: 'Published historical aggregate narcotics cases (2025–26, +46.10% vs 2023–24); subject to source verification.',
    },
    {
      id: 'stat-hist-cyb-narc-2324',
      sourceName: 'NewKerala (IANS Report — Telangana Crime Review)',
      originalAttribution: 'IANS',
      sourceDate: '28-08-2026',
      reportingPeriod: '2023–24',
      dataClassification: 'PUBLISHED_HISTORICAL_STATISTICS',
      verificationState: 'SUBJECT_TO_SOURCE_VERIFICATION',
      commissionerate: 'Cyberabad Commissionerate',
      percentageChange: null,
      publicationYear: 2024,
      districtId: 'dist-rng',
      districtName: 'Cyberabad (Hyderabad/Rangareddy)',
      categoryId: null,
      categoryName: 'Narcotics',
      reportedCount: 266,
      chargeSheetedCount: null,
      convictionRate: null,
      sourceUrl: iansSourceUrl,
      importedAt: referenceNow.toISOString(),
      isOfficial: true,
      notes: 'Cyberabad narcotics cases (2023–24 baseline); subject to source verification.',
    },
    {
      id: 'stat-hist-cyb-narc-2526',
      sourceName: 'NewKerala (IANS Report — Telangana Crime Review)',
      originalAttribution: 'IANS',
      sourceDate: '28-08-2026',
      reportingPeriod: '2025–26',
      dataClassification: 'PUBLISHED_HISTORICAL_STATISTICS',
      verificationState: 'SUBJECT_TO_SOURCE_VERIFICATION',
      commissionerate: 'Cyberabad Commissionerate',
      percentageChange: 90.98,
      publicationYear: 2026,
      districtId: 'dist-rng',
      districtName: 'Cyberabad (Hyderabad/Rangareddy)',
      categoryId: null,
      categoryName: 'Narcotics',
      reportedCount: 508,
      chargeSheetedCount: null,
      convictionRate: null,
      sourceUrl: iansSourceUrl,
      importedAt: referenceNow.toISOString(),
      isOfficial: true,
      notes: 'Cyberabad narcotics cases (2025–26, +90.98% increase vs 2023–24); subject to source verification.',
    },
    {
      id: 'stat-hist-wgl-narc-2526',
      sourceName: 'NewKerala (IANS Report — Telangana Crime Review)',
      originalAttribution: 'IANS',
      sourceDate: '28-08-2026',
      reportingPeriod: '2023–24 to 2025–26',
      dataClassification: 'PUBLISHED_HISTORICAL_STATISTICS',
      verificationState: 'SUBJECT_TO_SOURCE_VERIFICATION',
      commissionerate: 'Warangal Commissionerate',
      percentageChange: 142.31,
      publicationYear: 2026,
      districtId: 'dist-wgl',
      districtName: 'Warangal',
      categoryId: null,
      categoryName: 'Narcotics',
      reportedCount: 0,
      chargeSheetedCount: null,
      convictionRate: null,
      sourceUrl: iansSourceUrl,
      importedAt: referenceNow.toISOString(),
      isOfficial: true,
      notes: 'Warangal narcotics cases recorded a +142.31% increase (2023–24 to 2025–26); raw count not itemized in summary, subject to source verification.',
    },
    { id: 'stat-1', sourceName: 'NCRB Crime in India (Reference Summary)', originalAttribution: 'NCRB', dataClassification: 'OFFICIAL_REFERENCE', verificationState: 'VERIFIED_OFFICIAL', reportingPeriod: '2023', publicationYear: 2023, districtId: 'dist-hyd', districtName: 'Hyderabad', categoryId: 'cat-theft', reportedCount: 4120, chargeSheetedCount: 2890, convictionRate: 41.2, sourceUrl: 'https://ncrb.gov.in', importedAt: referenceNow.toISOString(), isOfficial: true, notes: 'Publicly published reference figure; separate from synthetic demo incidents.' },
    { id: 'stat-2', sourceName: 'NCRB Crime in India (Reference Summary)', originalAttribution: 'NCRB', dataClassification: 'OFFICIAL_REFERENCE', verificationState: 'VERIFIED_OFFICIAL', reportingPeriod: '2023', publicationYear: 2023, districtId: 'dist-hyd', districtName: 'Hyderabad', categoryId: 'cat-cyber', reportedCount: 3680, chargeSheetedCount: 1420, convictionRate: 24.8, sourceUrl: 'https://ncrb.gov.in', importedAt: referenceNow.toISOString(), isOfficial: true, notes: 'Publicly published reference figure; separate from synthetic demo incidents.' },
  ];

  // 5) Initial Notifications & Audit Logs & Settings
  const notifications: NotificationRecord[] = [
    {
      id: 'notif-001',
      userId: null,
      type: 'EARLY_WARNING',
      priority: 'CRITICAL',
      title: 'Vehicle Theft Surge · Gachibowli (DEMO)',
      message: 'Multiple vehicle theft reports recorded in Gachibowli within the last 7 days.',
      relatedEntityType: 'EARLY_WARNING',
      relatedEntityId: 'warn-001',
      isRead: false,
      createdAt: referenceNow.toISOString(),
    },
    {
      id: 'notif-002',
      userId: null,
      type: 'VERIFICATION_REQUEST',
      priority: 'HIGH',
      title: 'Pending Verification Queue',
      message: `${incidents.filter((i) => i.verificationStatus === 'PENDING').length} demonstration incidents require analyst verification.`,
      relatedEntityType: 'VERIFICATION',
      relatedEntityId: null,
      isRead: false,
      createdAt: new Date(referenceNow.getTime() - 3600000).toISOString(),
    },
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: 'aud-001',
      userId: users[0].id,
      userName: users[0].fullName,
      action: 'SYSTEM_SEED',
      entityType: 'DATASET',
      entityId: 'TS-DEMO-2026.11',
      details: { incidentCount: incidents.length, newsCount: newsArticles.length, isDemo: true },
      ipAddress: '127.0.0.1',
      createdAt: referenceNow.toISOString(),
    },
  ];

  const settings: SystemSettingRecord[] = [
    { id: 'set-1', key: 'hotspot_radius_meters', value: 1800, description: 'Spatial clustering radius in meters for PostGIS/heuristic hotspot detection', updatedAt: referenceNow.toISOString() },
    { id: 'set-2', key: 'hotspot_min_incidents', value: 4, description: 'Minimum incidents within radius to qualify as a hotspot cluster', updatedAt: referenceNow.toISOString() },
    { id: 'set-3', key: 'alert_surge_threshold_pct', value: 45, description: 'Percentage surge over 90-day baseline required to trigger an early warning', updatedAt: referenceNow.toISOString() },
    { id: 'set-4', key: 'default_timezone', value: 'Asia/Kolkata', description: 'Display timezone for all timestamps (IST)', updatedAt: referenceNow.toISOString() },
    { id: 'set-5', key: 'default_jurisdiction', value: 'Hyderabad', description: 'Default Telangana jurisdiction on login', updatedAt: referenceNow.toISOString() },
  ];

  return {
    users,
    districts: DISTRICTS,
    mandals: MANDALS,
    policeStations: POLICE_STATIONS,
    areas: AREAS,
    categories: CRIME_CATEGORIES,
    incidents,
    verifications,
    newsArticles,
    riskZones: [],
    earlyWarnings: [],
    notifications,
    auditLogs,
    officialStatistics,
    settings,
  };
}
