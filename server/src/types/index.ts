import { RoleName } from '../config/rbac';

export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type VerificationStatus = 'PENDING' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'FLAGGED';
export type DataSourceType = 'DEMO_DATA' | 'OFFICIAL_VERIFIED' | 'IMPORTED_VERIFIED' | 'UNVERIFIED_REPORT';
export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
export type AlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED' | 'DISMISSED';
export type NotificationPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  badgeNumber?: string | null;
  phone?: string | null;
  role: RoleName;
  assignedDistrictId?: string | null;
  isActive: boolean;
  themePreference: string;
}

export interface UserRecord extends AuthUser {
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface DistrictRecord {
  id: string;
  name: string;
  code: string;
  state: string;
  headquarters: string;
  centerLat: number;
  centerLng: number;
  population: number;
  boundaryGeoJson?: Record<string, unknown>;
}

export interface MandalRecord {
  id: string;
  name: string;
  districtId: string;
  centerLat: number;
  centerLng: number;
}

export interface PoliceStationRecord {
  id: string;
  name: string;
  code: string;
  districtId: string;
  mandalId?: string | null;
  phone?: string | null;
  latitude: number;
  longitude: number;
}

export interface AreaRecord {
  id: string;
  name: string;
  districtId: string;
  mandalId?: string | null;
  policeStationId?: string | null;
  latitude: number;
  longitude: number;
  zoneType: string;
}

export interface CrimeCategoryRecord {
  id: string;
  name: string;
  code: string;
  description: string;
  defaultSeverityWeight: number;
  isSensitive: boolean;
  isActive: boolean;
}

export interface IncidentEvidenceRecord {
  id: string;
  incidentId: string;
  fileName: string;
  fileType: string;
  storageUrl: string;
  uploadedById?: string | null;
  createdAt: string;
}

export interface IncidentVerificationRecord {
  id: string;
  incidentId: string;
  reviewerId: string;
  reviewerName?: string;
  previousStatus: VerificationStatus;
  newStatus: VerificationStatus;
  notes: string;
  evidenceChecked: boolean;
  sourceValidated: boolean;
  createdAt: string;
}

export interface IncidentRecord {
  id: string;
  incidentCode: string;
  firNumber?: string | null;
  categoryId: string;
  categoryName?: string;
  categoryIsSensitive?: boolean;
  title: string;
  description: string;
  incidentAt: string;
  reportedAt: string;
  districtId: string;
  districtName?: string;
  mandalId?: string | null;
  mandalName?: string | null;
  policeStationId?: string | null;
  policeStationName?: string | null;
  areaId?: string | null;
  locality: string;
  latitude: number;
  longitude: number;
  severity: IncidentSeverity;
  verificationStatus: VerificationStatus;
  dataSourceType: DataSourceType;
  isDemo: boolean;
  sourceName: string;
  assignedOfficerId?: string | null;
  createdById?: string | null;
  evidence?: IncidentEvidenceRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface NewsArticleRecord {
  id: string;
  externalId?: string | null;
  title: string;
  summary: string;
  url: string;
  sourceName: string;
  publishedAt: string;
  districtId?: string | null;
  districtName?: string | null;
  districtLabel?: string | null;
  stateCode?: string | null;
  stateBasis?: string | null;
  geoScope?: string | null;
  locality?: string | null;
  datePrecision?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  categoryLabel?: string | null;
  relevanceScore: number;
  trustLevel: string;
  isCorroborated: boolean;
  linkedIncidentId?: string | null;
  contentHash: string;
  isDemo: boolean;
  createdAt: string;
}

export interface RiskZoneRecord {
  id: string;
  name: string;
  districtId: string;
  districtName?: string;
  areaId?: string | null;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  riskScore: number;
  riskLevel: RiskLevel;
  contributingFactors: Array<{ factor: string; weight: number; detail: string }>;
  confidence: number;
  dataSource: string;
  calculatedAt: string;
}

export interface EarlyWarningRecord {
  id: string;
  alertCode: string;
  title: string;
  location: string;
  districtId: string;
  districtName?: string;
  categoryId?: string | null;
  categoryName?: string | null;
  riskScore: number;
  riskLevel: RiskLevel;
  status: AlertStatus;
  explanation: string;
  recommendedAction: string;
  supportingIncidentIds: string[];
  baselineCount: number;
  currentCount: number;
  percentageChange: number;
  confidence: number;
  isDemo: boolean;
  detectedAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  id: string;
  userId?: string | null;
  type: string;
  priority: NotificationPriority;
  title: string;
  message: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  userId?: string | null;
  userName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
}

export interface OfficialStatisticRecord {
  id: string;
  sourceName: string;
  originalAttribution?: string | null;
  sourceDate?: string | null;
  reportingPeriod?: string | null;
  dataClassification?: 'PUBLISHED_HISTORICAL_STATISTICS' | 'OFFICIAL_REFERENCE' | 'OFFICIAL_AGGREGATE';
  verificationState?: 'VERIFIED_OFFICIAL' | 'SUBJECT_TO_SOURCE_VERIFICATION';
  commissionerate?: string | null;
  percentageChange?: number | null;
  publicationYear: number;
  districtId?: string | null;
  geographyId?: string | null;
  jurisdictionLevel?: 'STATE' | 'DISTRICT' | 'CITY' | null;
  districtName?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  reportedCount: number;
  chargeSheetedCount?: number | null;
  convictionRate?: number | null;
  chargesheetingRate?: number | null;
  crimeRatePerLakh?: number | null;
  populationLakhs?: number | null;
  originalDataset?: string | null;
  stateCode?: string | null;
  sourceUrl?: string | null;
  importedAt: string;
  isOfficial: boolean;
  notes?: string | null;
}

export interface SavedFilterRecord {
  id: string;
  userId: string;
  name: string;
  module: string;
  filterConfig: Record<string, unknown>;
  createdAt: string;
}

export interface SystemSettingRecord {
  id: string;
  key: string;
  value: unknown;
  description?: string | null;
  updatedById?: string | null;
  updatedAt: string;
}
