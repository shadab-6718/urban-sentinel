-- CreateEnum
CREATE TYPE "CitizenReportStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'RESOLVED');

-- AlterEnum
ALTER TYPE "RoleName" ADD VALUE 'CITIZEN';

-- AlterEnum
ALTER TYPE "TelanganaGeographyLevel" ADD VALUE 'CITY';

-- AlterTable
ALTER TABLE "news_articles" ADD COLUMN     "geo_scope" TEXT;

-- AlterTable
ALTER TABLE "official_statistics" ADD COLUMN     "chargesheeting_rate" DOUBLE PRECISION,
ADD COLUMN     "crime_rate_per_lakh" DOUBLE PRECISION,
ADD COLUMN     "original_dataset" TEXT,
ADD COLUMN     "population_lakhs" DOUBLE PRECISION,
ADD COLUMN     "state_code" TEXT;

-- CreateTable
CREATE TABLE "citizen_reports" (
    "id" TEXT NOT NULL,
    "report_code" TEXT NOT NULL,
    "reporter_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "incident_at" TIMESTAMP(3) NOT NULL,
    "district_id" TEXT,
    "locality" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "contact_phone" TEXT,
    "contact_email" TEXT,
    "evidence_files" JSONB,
    "status" "CitizenReportStatus" NOT NULL DEFAULT 'SUBMITTED',
    "admin_notes" TEXT,
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "duplicate_of_id" TEXT,
    "promoted_incident_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "citizen_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "citizen_report_reviews" (
    "id" TEXT NOT NULL,
    "report_id" TEXT NOT NULL,
    "reviewer_id" TEXT NOT NULL,
    "previous_status" "CitizenReportStatus" NOT NULL,
    "new_status" "CitizenReportStatus" NOT NULL,
    "notes" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "citizen_report_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "citizen_reports_report_code_key" ON "citizen_reports"("report_code");

-- CreateIndex
CREATE UNIQUE INDEX "citizen_reports_promoted_incident_id_key" ON "citizen_reports"("promoted_incident_id");

-- CreateIndex
CREATE INDEX "citizen_reports_reporter_id_created_at_idx" ON "citizen_reports"("reporter_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "citizen_reports_status_created_at_idx" ON "citizen_reports"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "citizen_reports_district_id_category_id_idx" ON "citizen_reports"("district_id", "category_id");

-- CreateIndex
CREATE INDEX "citizen_report_reviews_report_id_created_at_idx" ON "citizen_report_reviews"("report_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "citizen_reports" ADD CONSTRAINT "citizen_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_reports" ADD CONSTRAINT "citizen_reports_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "crime_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_reports" ADD CONSTRAINT "citizen_reports_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_reports" ADD CONSTRAINT "citizen_reports_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_reports" ADD CONSTRAINT "citizen_reports_duplicate_of_id_fkey" FOREIGN KEY ("duplicate_of_id") REFERENCES "citizen_reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_reports" ADD CONSTRAINT "citizen_reports_promoted_incident_id_fkey" FOREIGN KEY ("promoted_incident_id") REFERENCES "incidents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_report_reviews" ADD CONSTRAINT "citizen_report_reviews_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "citizen_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_report_reviews" ADD CONSTRAINT "citizen_report_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
