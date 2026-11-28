import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';
import { logger } from '../config/logger';
import {
  computeRiskZones,
  detectPatternsAndWarnings,
  IntelligenceConfig,
} from '../intelligence/engine';
import {
  AreaRecord,
  AuditLogRecord,
  CrimeCategoryRecord,
  DistrictRecord,
  EarlyWarningRecord,
  IncidentRecord,
  IncidentVerificationRecord,
  MandalRecord,
  NewsArticleRecord,
  NotificationRecord,
  OfficialStatisticRecord,
  PoliceStationRecord,
  RiskZoneRecord,
  SavedFilterRecord,
  SystemSettingRecord,
  UserRecord,
} from '../types';
import { generateTelanganaDemoDataset } from './demoDataset';

export interface DataStoreState {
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
  savedFilters: SavedFilterRecord[];
  settings: SystemSettingRecord[];
}

class UrbanSentinelDataStore {
  public prisma: PrismaClient | null = null;
  private state: DataStoreState;

  constructor() {
    if (!env.isLocalStore && env.DATABASE_URL) {
      try {
        this.prisma = new PrismaClient();
        logger.info('PrismaClient initialized for PostgreSQL/PostGIS');
      } catch (err) {
        logger.warn('PrismaClient init failed, falling back to local store', {
          error: (err as Error).message,
        });
      }
    }
    this.state = this.createInitialState();
  }

  private createInitialState(): DataStoreState {
    const bundle = generateTelanganaDemoDataset();
    const config: IntelligenceConfig = {
      hotspotRadiusMeters: 1800,
      hotspotMinIncidents: 4,
      alertSurgeThresholdPct: 45,
    };
    const riskZones = computeRiskZones(
      bundle.incidents,
      bundle.areas,
      bundle.districts,
      bundle.categories
    );
    const { warnings } = detectPatternsAndWarnings(
      bundle.incidents,
      bundle.areas,
      bundle.districts,
      bundle.categories,
      config
    );

    return {
      ...bundle,
      riskZones,
      earlyWarnings: warnings,
      savedFilters: [],
    };
  }

  public resetDemoData() {
    this.state = this.createInitialState();
  }

  public getState(): DataStoreState {
    return this.state;
  }

  public getIntelligenceConfig(): IntelligenceConfig {
    const getVal = (key: string, fallback: number) => {
      const s = this.state.settings.find((item) => item.key === key);
      return typeof s?.value === 'number' ? s.value : fallback;
    };
    return {
      hotspotRadiusMeters: getVal('hotspot_radius_meters', 1800),
      hotspotMinIncidents: getVal('hotspot_min_incidents', 4),
      alertSurgeThresholdPct: getVal('alert_surge_threshold_pct', 45),
    };
  }

  public recomputeIntelligence(): { riskZones: RiskZoneRecord[]; earlyWarnings: EarlyWarningRecord[] } {
    const cfg = this.getIntelligenceConfig();
    this.state.riskZones = computeRiskZones(
      this.state.incidents,
      this.state.areas,
      this.state.districts,
      this.state.categories
    );
    const { warnings } = detectPatternsAndWarnings(
      this.state.incidents,
      this.state.areas,
      this.state.districts,
      this.state.categories,
      cfg
    );

    // Preserve status (ACKNOWLEDGED/RESOLVED) for existing alert IDs
    const existingStatusMap = new Map(this.state.earlyWarnings.map((w) => [w.id, w.status]));
    this.state.earlyWarnings = warnings.map((w) => ({
      ...w,
      status: existingStatusMap.get(w.id) ?? w.status,
    }));

    return {
      riskZones: this.state.riskZones,
      earlyWarnings: this.state.earlyWarnings,
    };
  }

  public addAuditLog(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): AuditLogRecord {
    const record: AuditLogRecord = {
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      ...entry,
      createdAt: new Date().toISOString(),
    };
    this.state.auditLogs.unshift(record);
    return record;
  }

  public addNotification(entry: Omit<NotificationRecord, 'id' | 'createdAt' | 'isRead'>): NotificationRecord {
    const record: NotificationRecord = {
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      ...entry,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    this.state.notifications.unshift(record);
    return record;
  }

  /**
   * PostGIS Spatial Query Helper (used when connected to Supabase PostgreSQL + PostGIS).
   */
  public async queryIncidentsWithinRadiusPostGIS(lat: number, lng: number, radiusMeters: number) {
    if (!this.prisma) return null;
    return this.prisma.$queryRaw<Array<{ id: string; incident_code: string; distance_meters: number }>>`
      SELECT id, incident_code,
        ST_Distance(
          geom::geography,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        ) AS distance_meters
      FROM incidents
      WHERE ST_DWithin(
        geom::geography,
        ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
        ${radiusMeters}
      )
      ORDER BY distance_meters ASC
      LIMIT 200;
    `;
  }
}

export const dataStore = new UrbanSentinelDataStore();
