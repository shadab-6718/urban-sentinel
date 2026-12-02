import crypto from 'crypto';
import { logger } from '../config/logger';
import { syncTelanganaCrimeNews } from '../integrations/externalServices';
import { dataStore } from '../repositories/dataStore';
import { emitRealtimeEvent } from '../sockets/socketServer';
import { IncidentRecord, IncidentSeverity, NewsArticleRecord } from '../types';

const THEFT_AND_CRIME_RULES: Array<{ keywords: string[]; categoryId: string; severity: IncidentSeverity }> = [
  { keywords: ['chain snatch', 'snatching', 'snatched'], categoryId: 'cat-snatching', severity: 'HIGH' },
  { keywords: ['vehicle theft', 'bike stolen', 'car stolen', 'two-wheeler', 'motorcycle stolen', 'auto stolen'], categoryId: 'cat-vehicle', severity: 'HIGH' },
  { keywords: ['burglary', 'house break', 'break-in', 'shutter'], categoryId: 'cat-burglary', severity: 'HIGH' },
  { keywords: ['robbery', 'robbed', 'looted', 'dacoity'], categoryId: 'cat-robbery', severity: 'CRITICAL' },
  { keywords: ['theft', 'steal', 'stole', 'stolen', 'pickpocket', 'thief', 'thieves'], categoryId: 'cat-theft', severity: 'MEDIUM' },
  { keywords: ['cyber', 'phishing', 'upi', 'online fraud', 'digital arrest'], categoryId: 'cat-cyber', severity: 'HIGH' },
  { keywords: ['fraud', 'scam', 'cheating', 'duped'], categoryId: 'cat-fraud', severity: 'MEDIUM' },
];

function matchCrimeRule(text: string) {
  const lower = text.toLowerCase();
  return THEFT_AND_CRIME_RULES.find((rule) => rule.keywords.some((kw) => lower.includes(kw))) ?? null;
}

export async function syncLiveNewsAndExtractThefts() {
  const state = dataStore.getState();
  const existingHashes = new Set(state.newsArticles.map((n) => n.contentHash));
  const { articles, result } = await syncTelanganaCrimeNews(existingHashes, state.districts, state.categories);

  const createdIncidents: IncidentRecord[] = [];
  const insertedArticles: NewsArticleRecord[] = [];

  for (const article of articles) {
    const text = `${article.title} ${article.summary}`;
    const rule = matchCrimeRule(text);

    // Match Telangana area or fallback to district center
    const matchedArea =
      state.areas.find((a) => text.toLowerCase().includes(a.name.toLowerCase())) ??
      state.areas.find((a) => a.districtId === article.districtId) ??
      state.areas[0];

    const matchedDistrict =
      state.districts.find((d) => d.id === (matchedArea?.districtId ?? article.districtId)) ??
      state.districts[0];

    if (matchedArea) {
      article.locality = matchedArea.name;
      article.districtId = matchedDistrict.id;
      article.districtName = matchedDistrict.name;
    }

    if (rule) {
      const cat = state.categories.find((c) => c.id === rule.categoryId) ?? state.categories[0];
      article.categoryId = cat.id;
      article.categoryName = cat.name;

      // Avoid creating duplicate incidents for the same news contentHash
      const duplicate = state.incidents.some((inc) => inc.sourceName.includes(article.contentHash));
      if (!duplicate) {
        const now = new Date().toISOString();
        const code = `TS-${matchedDistrict.code}-LIVE-${String(state.incidents.length + 1).padStart(4, '0')}`;
        const jitterLat = ((parseInt(article.contentHash.slice(0, 4), 16) % 100) - 50) * 0.00012;
        const jitterLng = ((parseInt(article.contentHash.slice(4, 8), 16) % 100) - 50) * 0.00012;

        const incident: IncidentRecord = {
          id: `inc-live-${crypto.randomUUID().slice(0, 8)}`,
          incidentCode: code,
          firNumber: null,
          categoryId: cat.id,
          categoryName: cat.name,
          title: `${cat.name} · ${matchedArea.name} (Live News)`,
          description: `[LIVE NEWS REPORT · ${article.sourceName}] ${article.title} — ${article.summary}`.slice(0, 1900),
          incidentAt: article.publishedAt || now,
          reportedAt: now,
          districtId: matchedDistrict.id,
          districtName: matchedDistrict.name,
          mandalId: matchedArea.mandalId ?? null,
          policeStationId: matchedArea.policeStationId ?? null,
          areaId: matchedArea.id,
          locality: matchedArea.name,
          latitude: Number((matchedArea.latitude + jitterLat).toFixed(5)),
          longitude: Number((matchedArea.longitude + jitterLng).toFixed(5)),
          severity: rule.severity,
          verificationStatus: 'PENDING',
          dataSourceType: 'UNVERIFIED_REPORT',
          isDemo: false,
          sourceName: `Live News (${article.sourceName}) [${article.contentHash}]`,
          createdById: null,
          evidence: [],
          createdAt: now,
          updatedAt: now,
        };

        state.incidents.unshift(incident);
        article.linkedIncidentId = incident.id;
        createdIncidents.push(incident);
        emitRealtimeEvent('incident:created', incident);

        const notif = dataStore.addNotification({
          userId: null,
          type: 'HIGH_SEVERITY_INCIDENT',
          priority: rule.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
          title: `Live ${cat.name} Report · ${matchedArea.name}`,
          message: `${article.title} (Source: ${article.sourceName})`,
          relatedEntityType: 'INCIDENT',
          relatedEntityId: incident.id,
        });
        emitRealtimeEvent('notification:created', notif);
      }
    }

    insertedArticles.push(article);
  }

  if (insertedArticles.length > 0) {
    state.newsArticles.unshift(...insertedArticles);
  }

  if (createdIncidents.length > 0) {
    const intel = dataStore.recomputeIntelligence();
    emitRealtimeEvent('risk:updated', { riskZones: intel.riskZones.slice(0, 5) });
    logger.info('Live news sync extracted theft/crime incidents', {
      articlesInserted: insertedArticles.length,
      incidentsCreated: createdIncidents.length,
    });
  }

  return {
    ...result,
    createdIncidentsCount: createdIncidents.length,
    createdIncidents: createdIncidents.map((i) => ({
      id: i.id,
      incidentCode: i.incidentCode,
      title: i.title,
      locality: i.locality,
      severity: i.severity,
    })),
  };
}
