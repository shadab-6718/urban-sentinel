# 🛡️ URBAN SENTINEL
### Telangana-Focused Urban Crime Intelligence & Early-Warning Platform

**Urban Sentinel** is a Telangana-focused urban crime intelligence platform designed to organize incident information, analyze geographic crime patterns, and support data-driven public safety monitoring.

The platform brings together official aggregate crime statistics, news-derived reports, event clusters, verified incident records, and clearly labelled synthetic demonstration data through a provenance-aware architecture.

By keeping different categories of information separate, Urban Sentinel aims to provide a more structured view of urban safety while ensuring that unverified media reports are never misrepresented as police-verified incidents.

---

## 📌 Project Overview

Urban Sentinel is designed to help authorized administrators and analysts:

- Monitor incident information across Telangana districts.
- Review and manage reported incidents through role-based access.
- Explore geographic crime patterns using interactive maps.
- Analyze incident trends through dashboards and visual analytics.
- Identify potential patterns and early-warning signals from available data.
- Distinguish official statistics, media reports, event clusters, verified incidents, and synthetic demo records.
- Maintain data provenance and traceability throughout the ingestion process.

**Core principle:** Data transparency, source attribution, and responsible interpretation are fundamental to Urban Sentinel.

---

## ✨ Key Features

### 1. Incident Management
- Telangana-focused incident management.
- District-level incident organization.
- Role-based access and review workflows.
- Incident status management and administrative oversight.
- Structured incident records for analysis.

### 2. Geographic Intelligence
- Interactive geographic visualization using Leaflet.
- District-level incident exploration.
- Location-based incident analysis.
- Geographic insights to help identify spatial patterns.

### 3. Analytics & Early Warning
- Interactive dashboards and analytical views.
- Crime trend visualization.
- District-wise data exploration.
- Pattern monitoring using available incident information.
- Early-warning views to support proactive analysis.

### 4. Multi-Source Data Intelligence
Urban Sentinel maintains separate representations for different categories of information:

| Data Category | Description |
|---|---|
| Official Statistics | Published aggregate crime statistics from official sources |
| News Reports | Media-derived reports that have not been independently police-verified |
| News Event Clusters | Related news-derived records grouped into distinct events |
| Verified Incidents | Incident records that have undergone the application's verification workflow |
| Demo Records | Synthetic records used exclusively for development and demonstrations |

**Important:** A news report or an automatically generated event cluster is not equivalent to a verified criminal incident. These categories remain distinct throughout the application.

### 5. Data Provenance & Import Safety
- Source-aware data ingestion.
- Preservation of original source records.
- Provenance metadata for imported records.
- Separate handling of official statistics, news reports, and event clusters.
- Non-destructive cleaned-data processing.
- Preview-before-import workflow.
- Idempotent importing for an identical four-file dataset bundle.

### 6. Demonstration Mode
- Local in-memory demonstration mode.
- Clearly labelled synthetic records.
- Demo accounts for application walkthroughs.
- Database-independent frontend and API demonstration.

Synthetic records are not presented as real-world crime statistics or verified incidents.

---

## 🏗️ System Architecture

Urban Sentinel follows a modular full-stack architecture.

```text
                    URBAN SENTINEL
                           |
             +-------------+-------------+
             |                           |
         FRONTEND                      BACKEND
             |                           |
      React + TypeScript          Node.js + Express
             |                           |
       TanStack Query                  REST API
             |                           |
          Axios                    JWT Authentication
             |                           |
      Leaflet + Charts             Socket.IO + Zod
                                         |
                                  Prisma ORM
                                         |
                               PostgreSQL + PostGIS
                                         |
                              Data Ingestion Pipeline
                                         |
                         +---------------+---------------+
                         |               |               |
                    Official Stats   News Reports    Event Clusters
                         |               |               |
                         +---------------+---------------+
                                         |
                                  Data Provenance
```

### Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| Data Fetching | TanStack Query, Axios |
| Geographic Visualization | Leaflet |
| Charts & Analytics | Chart.js |
| Backend | Node.js, TypeScript, Express |
| Validation | Zod |
| Authentication | JWT |
| Real-Time Communication | Socket.IO |
| ORM | Prisma |
| Database | PostgreSQL 14 |
| Spatial Database | PostGIS |
| Testing | Automated server and client test suites |
| Deployment | Vercel configuration |

---

## 📂 Project Structure

```text
urban-sentinel/
│
├── api/
│   └── index.ts                  # Vercel serverless API entry point
│
├── client/
│   ├── public/                   # Static assets
│   ├── src/
│   │   ├── components/           # Reusable UI components
│   │   ├── context/              # Application contexts
│   │   ├── lib/                  # API clients and utilities
│   │   ├── pages/                # Application pages
│   │   └── ...                   # Frontend application
│   ├── tests/                    # Frontend tests
│   └── vite.config.ts
│
├── scripts/
│   └── setup-postgres.ps1        # Guarded PostgreSQL setup
│
├── server/
│   ├── prisma/
│   │   ├── migrations/           # Database migrations
│   │   └── schema.prisma         # Database schema
│   ├── src/
│   │   ├── repositories/         # Data access layer
│   │   ├── importer/              # Dataset ingestion
│   │   ├── middleware/            # Authentication and middleware
│   │   ├── jobs/                  # Background jobs
│   │   └── ...                   # API and application logic
│   └── tests/                    # Backend tests
│
├── urban_sentinel_cleaned_data/
│   └── ...                       # Cleaned CSV dataset bundle
│
├── README.md
├── package.json
├── vercel.json
├── API_DOCUMENTATION.md
├── DEPLOYMENT_GUIDE.md
└── SECURITY_NOTES.md
```

---

## 🚀 Getting Started

### Prerequisites

Install the following before running Urban Sentinel:

- Node.js and npm.
- Git.
- PostgreSQL 14 (for persistent database development).
- PostGIS compatible with the installed PostgreSQL version (for persistent database development).

The application can also run without PostgreSQL using its explicitly selected in-memory demonstration mode.

### 1. Clone the Repository

```bash
git clone https://github.com/shadab-6718/urban-sentinel.git

cd urban-sentinel
```

### 2. Install Dependencies

```powershell
npm --prefix server install

npm --prefix client install
```

---

## 💻 Running Locally — Demo Mode

Demo mode allows developers to explore the application without configuring PostgreSQL.

Open two separate PowerShell terminals from the repository root.

**Terminal 1 — Backend**

```powershell
$env:USE_LOCAL_STORE = 'true'

npm run dev:server
```

**Terminal 2 — Frontend**

```powershell
npm run dev:client
```

Open the application:

http://localhost:5173

### Demo Login

The development login provides demonstration accounts.

| Field | Value |
|---|---|
| Password | `Sentinel@2026` |
| Data Source | Synthetic in-memory records |
| Database | Not required |

Select one of the available demo accounts from the development login screen.

**Security note:** Demo credentials are intended exclusively for isolated local demonstrations. Never use them in production.

---

## 🗄️ PostgreSQL & PostGIS Configuration

Persistent development requires PostgreSQL 14 and a compatible PostGIS installation.

### Step 1: Install PostGIS

If PostgreSQL 14 is already installed:

1. Open Windows Stack Builder.
2. Select the existing PostgreSQL 14 installation.
3. Navigate to Spatial Extensions.
4. Select the matching PostGIS package.
5. Complete the installation.

Verify that `postgis.control` exists in the PostgreSQL installation's `share/extension` directory.

Do not install another PostgreSQL cluster just to resolve a missing PostGIS extension.

### Step 2: Run the Guarded Setup Script

From the repository root:

```powershell
.\scripts\setup-postgres.ps1 -ProjectRoot (Get-Location).Path
```

The setup script is intentionally restrictive.

It refuses to modify:

- An existing `urban_sentinel_dev` database.
- Existing conflicting role names.
- An existing `server/.env` file.

If setup fails after creating resources, inspect its final resource report before attempting another run.

### Step 3: Configure Persistent Mode

Configure `server/.env` with valid database credentials.

Required configuration:

```env
USE_LOCAL_STORE=false
DATABASE_URL="your-valid-database-connection-string"
JWT_SECRET="your-unique-secret-of-at-least-32-characters"
```

Use actual local credentials rather than the placeholders above.

Never commit `.env` files or expose secrets in frontend environment variables.

### Step 4: Enable PostGIS

For an existing development database, have its administrator inspect the database and confirm the target before enabling the extension.

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
```

The initial Prisma migration declares a PostGIS geometry column. PostGIS must be available before migrations that create or use that column.

**Migration safety:**
- Inspect existing migration history before migrating.
- Back up the database.
- Check for schema drift.
- Use the dedicated migration-role connection.
- Do not reset an existing database to work around migration failures.
- Never mark a migration as applied without verifying its SQL.

The legacy `server/prisma/migrations/0001_postgis_spatial.sql` is not a timestamped Prisma migration and is not automatically executed by `prisma migrate deploy`. Do not apply it blindly.

---

## 📊 Dataset Ingestion

Urban Sentinel uses a cleaned dataset bundle containing four source files.

The importer is designed to preserve source information and maintain distinctions between different data categories.

### Dataset Processing Workflow

```text
             Original Source Files
                      |
                      v
               Data Inspection
                      |
                      v
               Data Cleaning
                      |
                      v
             Provenance Validation
                      |
                      v
              Dataset Preview
                      |
                      v
             Database Verification
                      |
                      v
              Controlled Import
                      |
                      v
             Urban Sentinel Database
```

### Preview Before Import

Run the following command from the repository root:

```powershell
npm --prefix server run datasets:preview
```

The preview operation performs no database writes.

Review the output before proceeding.

### Import Cleaned Data

Only after confirming database connectivity, migration status, backup availability, and PostGIS configuration:

```powershell
npm --prefix server run datasets:import
```

### Import Safety Guarantees

- The commit importer is restricted to the loopback `urban_sentinel_dev` database.
- Raw source rows and provenance are preserved.
- The importer is idempotent for an identical four-file dataset bundle.
- Original source files are not modified by the importer.
- Dataset ingestion is separate from synthetic demo seeding.

**Important:** `npm run seed` does not import the cleaned datasets. It adds synthetic demonstration records and should only be used with isolated development or demo databases.

---

## 👤 First Persistent-Mode Administrator

The first administrator must be provisioned through the guarded one-time bootstrap process.

Do not use the demo seed command to provision the imported development database.

The bootstrap command requires:

- `NODE_ENV=development`
- `USE_LOCAL_STORE=false`
- A loopback `DATABASE_URL` targeting `urban_sentinel_dev`.
- No existing user records in the database.
- Explicit administrator account details.

From the repository root, run:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = Read-Host 'Administrator email'
$env:BOOTSTRAP_ADMIN_NAME = Read-Host 'Administrator full name'

$securePassword = Read-Host 'Administrator password (12+ characters)' -AsSecureString

$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)

try {
    $env:BOOTSTRAP_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)

    npm --prefix server run admin:bootstrap
}
finally {
    Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL, Env:BOOTSTRAP_ADMIN_NAME, Env:BOOTSTRAP_ADMIN_PASSWORD -ErrorAction SilentlyContinue

    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)

    $securePassword.Dispose()
}
```

The bootstrap process:

- Creates the first administrator account.
- Hashes the password using bcrypt.
- Does not print the plaintext password.
- Refuses to continue if an existing user is detected.

After successful provisioning, sign in through:

```text
/api/v1/auth/login
```

Subsequent accounts should be managed through the authenticated user-management API.

---

## 🧪 Validation & Testing

Urban Sentinel includes separate validation and testing workflows for the backend and frontend.

Run the following commands from the repository root.

### Backend Validation

```powershell
npm --prefix server run prisma:validate

npm --prefix server run prisma:generate

npm --prefix server run typecheck
```

### Backend Tests

```powershell
$env:USE_LOCAL_STORE = 'true'

npm --prefix server test

Remove-Item Env:\USE_LOCAL_STORE
```

### Frontend Validation

```powershell
npm --prefix client run typecheck

npm --prefix client test
```

### Production Build

```powershell
npm run build
```

### Git Whitespace Validation

```powershell
git diff --check
```

### Database Verification

Database-backed migration and dataset-import verification require an authenticated PostgreSQL/PostGIS connection.

A successful Prisma schema validation, TypeScript check, dataset preview, or local build does not independently establish that:

- The database connection works.
- All migrations have been applied.
- The database schema matches the Prisma schema.
- The cleaned dataset has been imported successfully.
- Production deployment is operational.

These checks must be verified separately.

---

## 🔐 Security & Responsible Data Handling

Urban Sentinel follows a security-conscious development approach.

Key considerations include:

- JWT-based authentication.
- Role-based access and review workflows.
- Zod-based request validation.
- Environment-based secret management.
- Bcrypt password hashing.
- Restricted database setup and import operations.
- Separation of demonstration data from persistent application data.
- Explicit identification of unverified news-derived information.
- Provenance-aware data ingestion.

### Data Integrity

Urban Sentinel does not automatically treat every media report as a confirmed incident.

Official aggregate statistics, news-derived information, event clusters, verified incident records, and synthetic demo records remain distinguishable.

This distinction is essential for responsible crime intelligence and accurate interpretation of analytical results.

---

## ☁️ Production Deployment

Urban Sentinel includes a Vercel deployment configuration.

The `vercel.json` configuration builds the frontend and API and routes API requests through:

```text
/api/*
```

The serverless Express entry point is:

```text
api/index.ts
```

### Required Deployment Configuration

Configure the following environment variables in the deployment platform:

```env
DATABASE_URL=your-production-database-url

USE_LOCAL_STORE=false

JWT_SECRET=your-unique-production-secret
```

### Before Deployment

1. Provision PostgreSQL with compatible PostGIS support.
2. Configure secure database credentials.
3. Configure a unique JWT secret of at least 32 characters.
4. Review and apply database migrations.
5. Verify database schema compatibility.
6. Configure environment variables securely.
7. Build and test the application.
8. Deploy and verify the API and frontend.

**Production warning:** A successful local build does not establish that the application has been deployed. Actual deployment verification requires Vercel credentials and a successful deployment result.

Never seed synthetic demonstration records into a production database.

---

## 📚 Additional Documentation

For more detailed technical information, refer to:

- [API Documentation](./API_DOCUMENTATION.md)
- [Deployment Guide](./DEPLOYMENT_GUIDE.md)
- [Security Notes](./SECURITY_NOTES.md)

---

## 🎯 Project Vision

Urban Sentinel aims to make urban crime intelligence more structured, geographically accessible, and data-driven.

By combining multi-source information, spatial intelligence, analytics, and responsible data handling, the platform provides a foundation for exploring urban safety patterns and supporting informed decision-making.

The long-term vision is to develop a reliable intelligence platform that helps authorized stakeholders understand emerging patterns, examine geographic trends, and make better-informed public safety decisions.

---

## ⚠️ Disclaimer

Urban Sentinel is an analytical and demonstration platform.

- News-derived reports are not automatically police-verified.
- Event clusters represent grouped information, not necessarily confirmed individual incidents.
- Official aggregate statistics should not be interpreted as individual incident records.
- Synthetic demonstration data must not be treated as real-world evidence.
- Early-warning outputs are analytical indicators, not proof of criminal activity or predictions of individual behavior.

The platform is intended to support responsible analysis, not replace official investigations, law-enforcement verification, or professional judgment.

---

**Built with a focus on Urban Safety, Data Intelligence, and Responsible Technology.**

🛡️ **URBAN SENTINEL — Turning Data into Urban Safety Intelligence.**
