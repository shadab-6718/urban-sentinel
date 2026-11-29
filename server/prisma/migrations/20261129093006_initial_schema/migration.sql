-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RoleName" AS ENUM ('SUPER_ADMIN', 'POLICE_ADMIN', 'INTELLIGENCE_ANALYST', 'VERIFICATION_OFFICER', 'READ_ONLY_VIEWER');

-- CreateEnum
CREATE TYPE "IncidentSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'FLAGGED');

-- CreateEnum
CREATE TYPE "DataSourceType" AS ENUM ('DEMO_DATA', 'OFFICIAL_VERIFIED', 'IMPORTED_VERIFIED', 'UNVERIFIED_REPORT');

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('LOW', 'MODERATE', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "AlertStatus" AS ENUM ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "NotificationPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "TelanganaGeographyLevel" AS ENUM ('STATE', 'DISTRICT');

-- CreateEnum
CREATE TYPE "DataImportBatchStatus" AS ENUM ('RECEIVED', 'VALIDATING', 'READY', 'IMPORTING', 'COMPLETED', 'PARTIAL', 'FAILED', 'ROLLED_BACK');

-- CreateEnum
CREATE TYPE "DataImportDatasetKind" AS ENUM ('OFFICIAL_STATISTICS', 'NEWS_ARTICLES', 'NEWS_EVENT_CLUSTERS', 'MANIFEST');

-- CreateEnum
CREATE TYPE "DataImportRowStatus" AS ENUM ('STAGED', 'VALIDATED', 'IMPORTED', 'SKIPPED_DUPLICATE', 'OUT_OF_SCOPE', 'REJECTED', 'METADATA_ONLY');

-- CreateTable
CREATE TABLE "telangana_geographies" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    "level" "TelanganaGeographyLevel" NOT NULL,
    "parent_id" TEXT,
    "canonical_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telangana_geographies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "name" "RoleName" NOT NULL,
    "description" TEXT NOT NULL,
    "permissions" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "supabase_auth_id" TEXT,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "full_name" TEXT NOT NULL,
    "badge_number" TEXT,
    "phone" TEXT,
    "role_id" TEXT NOT NULL,
    "assigned_district_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "theme_preference" TEXT NOT NULL DEFAULT 'dark',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "districts" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'Telangana',
    "headquarters" TEXT NOT NULL,
    "center_lat" DOUBLE PRECISION NOT NULL,
    "center_lng" DOUBLE PRECISION NOT NULL,
    "boundary_geojson" JSONB,
    "population" INTEGER,

    CONSTRAINT "districts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mandals" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "district_id" TEXT NOT NULL,
    "center_lat" DOUBLE PRECISION,
    "center_lng" DOUBLE PRECISION,

    CONSTRAINT "mandals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "police_stations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "district_id" TEXT NOT NULL,
    "mandal_id" TEXT,
    "phone" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "police_stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "areas" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "district_id" TEXT NOT NULL,
    "mandal_id" TEXT,
    "police_station_id" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "zone_type" TEXT NOT NULL DEFAULT 'URBAN',

    CONSTRAINT "areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crime_categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "default_severity_weight" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "is_sensitive" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "crime_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incidents" (
    "id" TEXT NOT NULL,
    "incident_code" TEXT NOT NULL,
    "fir_number" TEXT,
    "category_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "incident_at" TIMESTAMP(3) NOT NULL,
    "reported_at" TIMESTAMP(3) NOT NULL,
    "district_id" TEXT NOT NULL,
    "mandal_id" TEXT,
    "police_station_id" TEXT,
    "area_id" TEXT,
    "locality" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "geom" geometry(Point, 4326),
    "severity" "IncidentSeverity" NOT NULL,
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "data_source_type" "DataSourceType" NOT NULL DEFAULT 'DEMO_DATA',
    "is_demo" BOOLEAN NOT NULL DEFAULT true,
    "source_name" TEXT NOT NULL,
    "assigned_officer_id" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incident_evidence" (
    "id" TEXT NOT NULL,
    "incident_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_type" TEXT NOT NULL,
    "storage_url" TEXT NOT NULL,
    "checksum" TEXT,
    "uploaded_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "incident_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incident_verifications" (
    "id" TEXT NOT NULL,
    "incident_id" TEXT NOT NULL,
    "reviewer_id" TEXT NOT NULL,
    "previous_status" "VerificationStatus" NOT NULL,
    "new_status" "VerificationStatus" NOT NULL,
    "notes" TEXT NOT NULL,
    "evidence_checked" BOOLEAN NOT NULL DEFAULT false,
    "source_validated" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "incident_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crime_reports" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "report_type" TEXT NOT NULL,
    "district_id" TEXT,
    "generated_by_id" TEXT NOT NULL,
    "parameters" JSONB NOT NULL,
    "summary" TEXT NOT NULL,
    "is_demo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crime_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "news_articles" (
    "id" TEXT NOT NULL,
    "external_id" TEXT,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "source_name" TEXT NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL,
    "district_id" TEXT,
    "geography_id" TEXT,
    "district_label" TEXT,
    "state_code" TEXT,
    "state_basis" TEXT,
    "locality" TEXT,
    "category_id" TEXT,
    "category_label" TEXT,
    "relevance_score" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "trust_level" TEXT NOT NULL DEFAULT 'REGIONAL_MEDIA',
    "is_corroborated" BOOLEAN NOT NULL DEFAULT false,
    "linked_incident_id" TEXT,
    "content_hash" TEXT NOT NULL,
    "is_demo" BOOLEAN NOT NULL DEFAULT true,
    "date_precision" TEXT,
    "source_metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "news_articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crime_event_clusters" (
    "id" TEXT NOT NULL,
    "source_namespace" TEXT NOT NULL DEFAULT 'cleaned_news',
    "source_cluster_id" TEXT NOT NULL,
    "first_published_at" TIMESTAMP(3) NOT NULL,
    "last_published_at" TIMESTAMP(3) NOT NULL,
    "date_precision" TEXT NOT NULL,
    "category_label" TEXT NOT NULL,
    "category_id" TEXT,
    "state_code" TEXT,
    "district_label" TEXT,
    "district_id" TEXT,
    "geography_id" TEXT,
    "locality" TEXT,
    "victim_group" TEXT,
    "source_article_count" INTEGER NOT NULL,
    "source_publisher_count" INTEGER NOT NULL,
    "publishers" JSONB NOT NULL,
    "example_url" TEXT NOT NULL,
    "source_metadata" JSONB,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "crime_event_clusters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crime_event_cluster_articles" (
    "cluster_id" TEXT NOT NULL,
    "news_article_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crime_event_cluster_articles_pkey" PRIMARY KEY ("cluster_id","news_article_id")
);

-- CreateTable
CREATE TABLE "crime_patterns" (
    "id" TEXT NOT NULL,
    "pattern_type" TEXT NOT NULL,
    "district_id" TEXT,
    "category_id" TEXT,
    "locality" TEXT,
    "time_window" TEXT NOT NULL,
    "incident_count" INTEGER NOT NULL,
    "baseline_count" DOUBLE PRECISION NOT NULL,
    "percentage_change" DOUBLE PRECISION NOT NULL,
    "description" TEXT NOT NULL,
    "is_demo" BOOLEAN NOT NULL DEFAULT true,
    "detected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crime_patterns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_zones" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "district_id" TEXT NOT NULL,
    "area_id" TEXT,
    "center_lat" DOUBLE PRECISION NOT NULL,
    "center_lng" DOUBLE PRECISION NOT NULL,
    "radius_meters" INTEGER NOT NULL DEFAULT 1500,
    "risk_score" DOUBLE PRECISION NOT NULL,
    "risk_level" "RiskLevel" NOT NULL,
    "contributing_factors" JSONB NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.8,
    "data_source" TEXT NOT NULL DEFAULT 'DEMO_DATA',
    "calculated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "risk_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "early_warnings" (
    "id" TEXT NOT NULL,
    "alert_code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "district_id" TEXT NOT NULL,
    "category_id" TEXT,
    "risk_score" DOUBLE PRECISION NOT NULL,
    "risk_level" "RiskLevel" NOT NULL,
    "status" "AlertStatus" NOT NULL DEFAULT 'ACTIVE',
    "explanation" TEXT NOT NULL,
    "recommended_action" TEXT NOT NULL,
    "supporting_incident_ids" JSONB NOT NULL,
    "baseline_count" DOUBLE PRECISION NOT NULL,
    "current_count" INTEGER NOT NULL,
    "percentage_change" DOUBLE PRECISION NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.82,
    "is_demo" BOOLEAN NOT NULL DEFAULT true,
    "detected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "early_warnings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "type" TEXT NOT NULL,
    "priority" "NotificationPriority" NOT NULL DEFAULT 'NORMAL',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "related_entity_type" TEXT,
    "related_entity_id" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "details" JSONB,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "official_statistics" (
    "id" TEXT NOT NULL,
    "source_name" TEXT NOT NULL,
    "publication_year" INTEGER NOT NULL,
    "district_id" TEXT,
    "geography_id" TEXT,
    "jurisdiction_label" TEXT,
    "geography_level" "TelanganaGeographyLevel",
    "category_id" TEXT,
    "category_label" TEXT,
    "reporting_year" INTEGER,
    "reported_count" INTEGER NOT NULL,
    "charge_sheeted_count" INTEGER,
    "conviction_rate" DOUBLE PRECISION,
    "source_url" TEXT,
    "imported_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_official" BOOLEAN NOT NULL DEFAULT false,
    "classification" TEXT NOT NULL DEFAULT 'LEGACY_UNCLASSIFIED',
    "natural_key" TEXT,
    "notes" TEXT,

    CONSTRAINT "official_statistics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_import_batches" (
    "id" TEXT NOT NULL,
    "status" "DataImportBatchStatus" NOT NULL DEFAULT 'RECEIVED',
    "requested_by_id" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "source_row_count" INTEGER NOT NULL DEFAULT 0,
    "inserted_count" INTEGER NOT NULL DEFAULT 0,
    "skipped_count" INTEGER NOT NULL DEFAULT 0,
    "rejected_count" INTEGER NOT NULL DEFAULT 0,
    "out_of_scope_count" INTEGER NOT NULL DEFAULT 0,
    "source_bundle_sha256" TEXT,
    "error_summary" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_import_files" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "dataset_kind" "DataImportDatasetKind" NOT NULL,
    "file_sha256" TEXT NOT NULL,
    "publisher" TEXT,
    "source_url" TEXT,
    "geographical_coverage" TEXT,
    "year_date_coverage" TEXT,
    "transformations" TEXT,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_import_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_import_rows" (
    "id" TEXT NOT NULL,
    "source_file_id" TEXT NOT NULL,
    "source_row_number" INTEGER NOT NULL,
    "source_record_key" TEXT,
    "raw_row" JSONB NOT NULL,
    "normalized_row" JSONB,
    "status" "DataImportRowStatus" NOT NULL DEFAULT 'STAGED',
    "outcome_reason" TEXT,
    "official_statistic_id" TEXT,
    "news_article_id" TEXT,
    "event_cluster_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_import_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_filters" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "filter_config" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_filters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "telangana_geographies_canonical_key_key" ON "telangana_geographies"("canonical_key");

-- CreateIndex
CREATE INDEX "telangana_geographies_parent_id_level_idx" ON "telangana_geographies"("parent_id", "level");

-- CreateIndex
CREATE INDEX "telangana_geographies_level_normalized_name_idx" ON "telangana_geographies"("level", "normalized_name");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "users_supabase_auth_id_key" ON "users"("supabase_auth_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_id_idx" ON "users"("role_id");

-- CreateIndex
CREATE INDEX "users_assigned_district_id_idx" ON "users"("assigned_district_id");

-- CreateIndex
CREATE UNIQUE INDEX "districts_name_key" ON "districts"("name");

-- CreateIndex
CREATE UNIQUE INDEX "districts_code_key" ON "districts"("code");

-- CreateIndex
CREATE UNIQUE INDEX "mandals_name_district_id_key" ON "mandals"("name", "district_id");

-- CreateIndex
CREATE UNIQUE INDEX "police_stations_code_key" ON "police_stations"("code");

-- CreateIndex
CREATE INDEX "police_stations_district_id_idx" ON "police_stations"("district_id");

-- CreateIndex
CREATE UNIQUE INDEX "areas_name_district_id_key" ON "areas"("name", "district_id");

-- CreateIndex
CREATE UNIQUE INDEX "crime_categories_name_key" ON "crime_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "crime_categories_code_key" ON "crime_categories"("code");

-- CreateIndex
CREATE UNIQUE INDEX "incidents_incident_code_key" ON "incidents"("incident_code");

-- CreateIndex
CREATE INDEX "incidents_incident_at_idx" ON "incidents"("incident_at" DESC);

-- CreateIndex
CREATE INDEX "incidents_district_id_category_id_severity_verification_sta_idx" ON "incidents"("district_id", "category_id", "severity", "verification_status");

-- CreateIndex
CREATE INDEX "incidents_latitude_longitude_idx" ON "incidents"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "incidents_geom_idx" ON "incidents" USING GIST ("geom");

-- CreateIndex
CREATE INDEX "incident_evidence_incident_id_idx" ON "incident_evidence"("incident_id");

-- CreateIndex
CREATE INDEX "incident_verifications_incident_id_created_at_idx" ON "incident_verifications"("incident_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "news_articles_external_id_key" ON "news_articles"("external_id");

-- CreateIndex
CREATE UNIQUE INDEX "news_articles_content_hash_key" ON "news_articles"("content_hash");

-- CreateIndex
CREATE INDEX "news_articles_published_at_idx" ON "news_articles"("published_at" DESC);

-- CreateIndex
CREATE INDEX "news_articles_district_id_category_id_idx" ON "news_articles"("district_id", "category_id");

-- CreateIndex
CREATE INDEX "crime_event_clusters_geography_id_first_published_at_idx" ON "crime_event_clusters"("geography_id", "first_published_at");

-- CreateIndex
CREATE INDEX "crime_event_clusters_category_id_first_published_at_idx" ON "crime_event_clusters"("category_id", "first_published_at");

-- CreateIndex
CREATE UNIQUE INDEX "crime_event_clusters_source_namespace_source_cluster_id_key" ON "crime_event_clusters"("source_namespace", "source_cluster_id");

-- CreateIndex
CREATE INDEX "crime_event_cluster_articles_news_article_id_idx" ON "crime_event_cluster_articles"("news_article_id");

-- CreateIndex
CREATE INDEX "risk_zones_district_id_risk_level_idx" ON "risk_zones"("district_id", "risk_level");

-- CreateIndex
CREATE UNIQUE INDEX "early_warnings_alert_code_key" ON "early_warnings"("alert_code");

-- CreateIndex
CREATE INDEX "early_warnings_status_risk_level_idx" ON "early_warnings"("status", "risk_level");

-- CreateIndex
CREATE INDEX "early_warnings_detected_at_idx" ON "early_warnings"("detected_at" DESC);

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_created_at_idx" ON "audit_logs"("entity_type", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "official_statistics_natural_key_key" ON "official_statistics"("natural_key");

-- CreateIndex
CREATE INDEX "official_statistics_publication_year_district_id_idx" ON "official_statistics"("publication_year", "district_id");

-- CreateIndex
CREATE INDEX "official_statistics_reporting_year_geography_id_category_la_idx" ON "official_statistics"("reporting_year", "geography_id", "category_label");

-- CreateIndex
CREATE UNIQUE INDEX "data_import_batches_source_bundle_sha256_key" ON "data_import_batches"("source_bundle_sha256");

-- CreateIndex
CREATE INDEX "data_import_batches_status_started_at_idx" ON "data_import_batches"("status", "started_at");

-- CreateIndex
CREATE INDEX "data_import_files_dataset_kind_file_sha256_idx" ON "data_import_files"("dataset_kind", "file_sha256");

-- CreateIndex
CREATE UNIQUE INDEX "data_import_files_batch_id_file_name_key" ON "data_import_files"("batch_id", "file_name");

-- CreateIndex
CREATE INDEX "data_import_rows_status_source_file_id_idx" ON "data_import_rows"("status", "source_file_id");

-- CreateIndex
CREATE INDEX "data_import_rows_official_statistic_id_idx" ON "data_import_rows"("official_statistic_id");

-- CreateIndex
CREATE INDEX "data_import_rows_news_article_id_idx" ON "data_import_rows"("news_article_id");

-- CreateIndex
CREATE INDEX "data_import_rows_event_cluster_id_idx" ON "data_import_rows"("event_cluster_id");

-- CreateIndex
CREATE UNIQUE INDEX "data_import_rows_source_file_id_source_row_number_key" ON "data_import_rows"("source_file_id", "source_row_number");

-- CreateIndex
CREATE UNIQUE INDEX "system_settings_key_key" ON "system_settings"("key");

-- AddForeignKey
ALTER TABLE "telangana_geographies" ADD CONSTRAINT "telangana_geographies_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "telangana_geographies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_assigned_district_id_fkey" FOREIGN KEY ("assigned_district_id") REFERENCES "districts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mandals" ADD CONSTRAINT "mandals_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "police_stations" ADD CONSTRAINT "police_stations_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "police_stations" ADD CONSTRAINT "police_stations_mandal_id_fkey" FOREIGN KEY ("mandal_id") REFERENCES "mandals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "areas" ADD CONSTRAINT "areas_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "areas" ADD CONSTRAINT "areas_mandal_id_fkey" FOREIGN KEY ("mandal_id") REFERENCES "mandals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "areas" ADD CONSTRAINT "areas_police_station_id_fkey" FOREIGN KEY ("police_station_id") REFERENCES "police_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "crime_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_mandal_id_fkey" FOREIGN KEY ("mandal_id") REFERENCES "mandals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_police_station_id_fkey" FOREIGN KEY ("police_station_id") REFERENCES "police_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_assigned_officer_id_fkey" FOREIGN KEY ("assigned_officer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_evidence" ADD CONSTRAINT "incident_evidence_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_evidence" ADD CONSTRAINT "incident_evidence_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_verifications" ADD CONSTRAINT "incident_verifications_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_verifications" ADD CONSTRAINT "incident_verifications_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crime_reports" ADD CONSTRAINT "crime_reports_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crime_reports" ADD CONSTRAINT "crime_reports_generated_by_id_fkey" FOREIGN KEY ("generated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_articles" ADD CONSTRAINT "news_articles_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_articles" ADD CONSTRAINT "news_articles_geography_id_fkey" FOREIGN KEY ("geography_id") REFERENCES "telangana_geographies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_articles" ADD CONSTRAINT "news_articles_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "crime_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_articles" ADD CONSTRAINT "news_articles_linked_incident_id_fkey" FOREIGN KEY ("linked_incident_id") REFERENCES "incidents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crime_event_clusters" ADD CONSTRAINT "crime_event_clusters_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "crime_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crime_event_clusters" ADD CONSTRAINT "crime_event_clusters_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crime_event_clusters" ADD CONSTRAINT "crime_event_clusters_geography_id_fkey" FOREIGN KEY ("geography_id") REFERENCES "telangana_geographies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crime_event_cluster_articles" ADD CONSTRAINT "crime_event_cluster_articles_cluster_id_fkey" FOREIGN KEY ("cluster_id") REFERENCES "crime_event_clusters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crime_event_cluster_articles" ADD CONSTRAINT "crime_event_cluster_articles_news_article_id_fkey" FOREIGN KEY ("news_article_id") REFERENCES "news_articles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crime_patterns" ADD CONSTRAINT "crime_patterns_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crime_patterns" ADD CONSTRAINT "crime_patterns_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "crime_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_zones" ADD CONSTRAINT "risk_zones_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_zones" ADD CONSTRAINT "risk_zones_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "early_warnings" ADD CONSTRAINT "early_warnings_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "early_warnings" ADD CONSTRAINT "early_warnings_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "crime_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "official_statistics" ADD CONSTRAINT "official_statistics_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "official_statistics" ADD CONSTRAINT "official_statistics_geography_id_fkey" FOREIGN KEY ("geography_id") REFERENCES "telangana_geographies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "official_statistics" ADD CONSTRAINT "official_statistics_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "crime_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_import_batches" ADD CONSTRAINT "data_import_batches_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_import_files" ADD CONSTRAINT "data_import_files_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "data_import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_import_rows" ADD CONSTRAINT "data_import_rows_source_file_id_fkey" FOREIGN KEY ("source_file_id") REFERENCES "data_import_files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_import_rows" ADD CONSTRAINT "data_import_rows_official_statistic_id_fkey" FOREIGN KEY ("official_statistic_id") REFERENCES "official_statistics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_import_rows" ADD CONSTRAINT "data_import_rows_news_article_id_fkey" FOREIGN KEY ("news_article_id") REFERENCES "news_articles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_import_rows" ADD CONSTRAINT "data_import_rows_event_cluster_id_fkey" FOREIGN KEY ("event_cluster_id") REFERENCES "crime_event_clusters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_filters" ADD CONSTRAINT "saved_filters_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
