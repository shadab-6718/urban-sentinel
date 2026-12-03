import { Prisma } from '@prisma/client';
import { IncidentRecord, NewsArticleRecord, OfficialStatisticRecord } from '../types';

export const incidentLabels = {
  category: { select: { name: true, isSensitive: true } },
  district: { select: { name: true } },
  mandal: { select: { name: true } },
  policeStation: { select: { name: true } },
  area: { select: { name: true } },
  evidence: true,
} satisfies Prisma.IncidentInclude;

export type DatabaseIncident = Prisma.IncidentGetPayload<{
  include: typeof incidentLabels;
}>;

export function toIncidentRecord(incident: DatabaseIncident): IncidentRecord {
  return {
    id: incident.id,
    incidentCode: incident.incidentCode,
    firNumber: incident.firNumber,
    categoryId: incident.categoryId,
    categoryName: incident.category.name,
    categoryIsSensitive: incident.category.isSensitive,
    title: incident.title,
    description: incident.description,
    incidentAt: incident.incidentAt.toISOString(),
    reportedAt: incident.reportedAt.toISOString(),
    districtId: incident.districtId,
    districtName: incident.district.name,
    mandalId: incident.mandalId,
    mandalName: incident.mandal?.name,
    policeStationId: incident.policeStationId,
    policeStationName: incident.policeStation?.name,
    areaId: incident.areaId,
    locality: incident.locality,
    latitude: incident.latitude,
    longitude: incident.longitude,
    severity: incident.severity,
    verificationStatus: incident.verificationStatus,
    dataSourceType: incident.dataSourceType,
    isDemo: incident.isDemo,
    sourceName: incident.sourceName,
    assignedOfficerId: incident.assignedOfficerId,
    createdById: incident.createdById,
    evidence: incident.evidence.map((evidence) => ({
      id: evidence.id,
      incidentId: evidence.incidentId,
      fileName: evidence.fileName,
      fileType: evidence.fileType,
      storageUrl: evidence.storageUrl,
      uploadedById: evidence.uploadedById,
      createdAt: evidence.createdAt.toISOString(),
    })),
    createdAt: incident.createdAt.toISOString(),
    updatedAt: incident.updatedAt.toISOString(),
  };
}

export const newsArticleLabels = {
  district: { select: { name: true } },
  category: { select: { name: true } },
} satisfies Prisma.NewsArticleInclude;

export type DatabaseNewsArticle = Prisma.NewsArticleGetPayload<{
  include: typeof newsArticleLabels;
}>;

export function toNewsArticleRecord(article: DatabaseNewsArticle): NewsArticleRecord {
  return {
    id: article.id,
    externalId: article.externalId,
    title: article.title,
    summary: article.summary,
    url: article.url,
    sourceName: article.sourceName,
    publishedAt: article.publishedAt.toISOString(),
    districtId: article.districtId,
    districtName: article.district?.name,
    districtLabel: article.districtLabel,
    stateCode: article.stateCode,
    stateBasis: article.stateBasis,
    geoScope: article.geoScope,
    locality: article.locality,
    datePrecision: article.datePrecision,
    categoryId: article.categoryId,
    categoryName: article.category?.name ?? article.categoryLabel,
    categoryLabel: article.categoryLabel,
    relevanceScore: article.relevanceScore,
    trustLevel: article.trustLevel,
    isCorroborated: article.isCorroborated,
    linkedIncidentId: article.linkedIncidentId,
    contentHash: article.contentHash,
    isDemo: article.isDemo,
    createdAt: article.createdAt.toISOString(),
  };
}

export const officialStatisticLabels = {
  district: { select: { name: true } },
  geography: { select: { name: true } },
  category: { select: { name: true } },
} satisfies Prisma.OfficialStatisticInclude;

export type DatabaseOfficialStatistic = Prisma.OfficialStatisticGetPayload<{
  include: typeof officialStatisticLabels;
}>;

export function toOfficialStatisticRecord(statistic: DatabaseOfficialStatistic): OfficialStatisticRecord {
  const dataClassification: OfficialStatisticRecord['dataClassification'] =
    statistic.classification === 'PUBLISHED_HISTORICAL_STATISTICS'
      ? 'PUBLISHED_HISTORICAL_STATISTICS'
      : statistic.classification === 'OFFICIAL_REFERENCE'
        ? 'OFFICIAL_REFERENCE'
        : statistic.classification === 'OFFICIAL_AGGREGATE'
          ? 'OFFICIAL_AGGREGATE'
          : undefined;

  return {
    id: statistic.id,
    sourceName: statistic.sourceName,
    reportingPeriod: statistic.reportingYear?.toString() ?? undefined,
    dataClassification,
    commissionerate: statistic.jurisdictionLabel ?? undefined,
    publicationYear: statistic.publicationYear,
    districtId: statistic.districtId,
    geographyId: statistic.geographyId,
    jurisdictionLevel: statistic.geographyLevel,
    districtName: statistic.district?.name ?? statistic.geography?.name ?? statistic.jurisdictionLabel,
    categoryId: statistic.categoryId,
    categoryName: statistic.category?.name ?? statistic.categoryLabel,
    reportedCount: statistic.reportedCount,
    chargeSheetedCount: statistic.chargeSheetedCount,
    convictionRate: statistic.convictionRate,
    chargesheetingRate: statistic.chargesheetingRate,
    crimeRatePerLakh: statistic.crimeRatePerLakh,
    populationLakhs: statistic.populationLakhs,
    originalDataset: statistic.originalDataset,
    stateCode: statistic.stateCode,
    sourceUrl: statistic.sourceUrl,
    importedAt: statistic.importedAt.toISOString(),
    isOfficial: statistic.isOfficial,
    notes: statistic.notes,
  };
}
