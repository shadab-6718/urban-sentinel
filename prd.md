# URBAN SENTINEL

## Product Requirements Document (PRD)

**Product Name:** URBAN SENTINEL  
**Product Category:** Urban Crime Intelligence & Early Warning Platform  
**Geographical Focus:** Telangana, India  
**Version:** 1.0  
**Document Status:** Development Specification  
**Frontend:** React, TypeScript, Tailwind CSS  
**Backend:** Node.js, Express.js, TypeScript  
**Database:** Supabase PostgreSQL + PostGIS  
**Authentication:** Supabase Auth

---

# 1. PRODUCT OVERVIEW

## 1.1 Introduction

URBAN SENTINEL is a centralized urban crime intelligence and early-warning platform designed to improve the understanding, monitoring, visualization, and analysis of crime-related incidents across Telangana.

The platform consolidates incident information, geographical intelligence, temporal patterns, public safety news, verification workflows, and risk assessments into a unified operational interface.

It aims to help authorized users identify crime patterns, understand geographical concentrations, monitor emerging situations, and make informed decisions using structured data.

URBAN SENTINEL is designed as an intelligence-support platform, not as a replacement for police emergency response systems or official law-enforcement databases.

## 1.2 Problem Statement

Urban crime-related information is often distributed across multiple sources and formats.

This creates several challenges:

- Difficulty understanding geographical crime concentrations.
- Limited visibility into recurring incident patterns.
- Challenges comparing crime activity across districts.
- Delays in identifying unusual increases in reported incidents.
- Fragmented information from news and public sources.
- Difficulty distinguishing verified reports from unverified information.
- Lack of a unified analytical interface.

URBAN SENTINEL addresses these challenges through centralized data management, GIS visualization, temporal analysis, incident verification, and explainable early-warning mechanisms.

## 1.3 Product Vision

To establish a reliable, data-driven urban intelligence platform that transforms geographically and temporally distributed crime information into actionable public-safety insights.

---

# 2. PRODUCT OBJECTIVES

Primary objectives:

1. Centralize crime-related information.
2. Visualize incidents geographically across Telangana.
3. Identify emerging crime hotspots.
4. Analyze historical and current crime patterns.
5. Provide explainable risk assessments.
6. Generate configurable early-warning alerts.
7. Support incident verification and source tracking.
8. Integrate publicly accessible information sources.
9. Provide district-level analytical comparisons.
10. Maintain reliable, secure, and auditable data workflows.

## 2.1 Success Criteria

The product should demonstrate:

- Successful incident ingestion and storage.
- Accurate geographical incident visualization.
- Functional date and category filters.
- Correct dashboard aggregations.
- Working incident verification workflows.
- Explainable risk calculations.
- Functional alert generation.
- Persistent notifications.
- Role-based access control.
- Successful frontend/backend integration.

---

# 3. TARGET USERS

## 3.1 Super Administrator

Responsibilities:

- Manage users and permissions.
- Configure system settings.
- Monitor application activity.
- Manage data sources.
- Review audit logs.

## 3.2 Police Administrator

Responsibilities:

- Monitor incidents.
- Review geographical patterns.
- Access authorized analytical reports.
- Monitor alerts.
- Manage assigned operational workflows.

## 3.3 Intelligence Analyst

Responsibilities:

- Analyze crime trends.
- Identify hotspots.
- Compare districts.
- Investigate recurring patterns.
- Generate intelligence reports.

## 3.4 Verification Officer

Responsibilities:

- Review submitted incidents.
- Examine available evidence.
- Validate information sources.
- Approve, reject, or flag reports.
- Maintain verification history.

## 3.5 Read-only Viewer

Responsibilities:

- View permitted dashboards.
- Explore geographical visualizations.
- Access authorized reports.
- Monitor public-safety information.

All roles must have server-enforced permissions.

---

# 4. PRODUCT MODULES

The application consists of the following modules.

## 4.1 Overview Dashboard

Purpose:
Provide a centralized summary of crime intelligence across Telangana.

Required components:

- Total reported incidents.
- Verified incidents.
- Pending verification.
- High-severity incidents.
- Active early warnings.
- District-level crime distribution.
- Recent incidents.
- Crime trend charts.
- Category distribution.
- Geographic hotspot summary.

Interactions:

- Select date ranges.
- Filter by district.
- Filter by crime category.
- Open incident details.
- Navigate to relevant modules.
- Refresh data.

All statistics must be generated from backend data.

## 4.2 Live Crime Map

Purpose:
Provide geographical visualization of reported incidents.

Required features:

- Interactive Telangana map.
- Incident markers.
- Marker clustering.
- Crime heatmap.
- District-level filtering.
- Category filtering.
- Severity filtering.
- Date filtering.
- Risk-zone overlays.
- Incident detail panels.
- Geographic search.

Map technology:
MapLibre GL JS or an existing compatible GIS library.

Geographical data must use valid coordinates.

Sensitive incident locations must be protected through appropriate access controls and location generalization where necessary.

## 4.3 Incident Management

Purpose:
Provide centralized incident record management.

Features:

- Create incidents.
- View incident details.
- Edit permitted records.
- Search incidents.
- Filter incidents.
- Assign categories.
- Set severity.
- Update verification status.
- View incident history.
- Export authorized records.

Incident fields:

- Incident ID.
- Reference number.
- Category.
- Description.
- Incident timestamp.
- Reported timestamp.
- District.
- Mandal.
- Locality.
- Police station.
- Latitude.
- Longitude.
- Severity.
- Verification status.
- Source.
- Evidence references.

## 4.4 News Intelligence

Purpose:
Collect and categorize publicly accessible crime-related news.

Features:

- News feed.
- Keyword-based filtering.
- Location-based classification.
- Crime category classification.
- Source attribution.
- Publication date.
- Relevance score.
- Article details.
- Duplicate detection.
- Manual verification workflow.

News articles must never automatically become verified police incidents.

## 4.5 Crime Analytics

Purpose:
Provide analytical insights into crime activity.

Features:

- Daily crime trends.
- Weekly crime trends.
- Monthly crime trends.
- District comparison.
- Crime category distribution.
- Severity distribution.
- Time-of-day analysis.
- Day-of-week analysis.
- Seasonal patterns.
- Historical comparisons.
- Hotspot analysis.

Charts must use backend-calculated data.

## 4.6 Early Warning Center

Purpose:
Identify unusual changes in reported crime activity.

Features:

- Active alerts.
- Risk-level classification.
- Geographical risk assessment.
- Category-based warnings.
- Historical comparisons.
- Alert explanations.
- Supporting incident references.
- Alert acknowledgement.
- Alert resolution.
- Alert history.

Risk classifications:

| Score  | Level    |
| ------ | -------- |
| 0–24   | Low      |
| 25–49  | Moderate |
| 50–74  | High     |
| 75–100 | Critical |

Risk scores must be explainable and must not be represented as validated probabilities of future crime.

## 4.7 Verification Center

Purpose:
Maintain the reliability and traceability of incident information.

Features:

- Pending verification queue.
- Incident evidence review.
- Source inspection.
- Approve incident.
- Reject incident.
- Request additional information.
- Verification history.
- Reviewer identification.
- Verification timestamps.

Verification statuses:

- Pending
- Under Review
- Verified
- Rejected
- Flagged

## 4.8 Official Statistics

Purpose:
Provide access to source-attributed statistical information.

Features:

- District statistics.
- Category statistics.
- Historical datasets.
- Source information.
- Import timestamps.
- Data comparison.
- Dataset export.

Only genuinely official publications may be labelled official statistics.

Demonstration data must be clearly distinguished.

## 4.9 Notification Center

Purpose:
Centralize system notifications.

Notification types:

- New incident.
- High-severity incident.
- New early warning.
- Verification request.
- Verification completion.
- System update.

Features:

- Read/unread status.
- Notification history.
- Timestamp.
- Priority.
- Related incident or alert.
- Notification preferences.

## 4.10 User Management

Purpose:
Manage platform access.

Features:

- User creation.
- Role assignment.
- User activation/deactivation.
- Permission management.
- Account information.
- Audit history.

## 4.11 Settings and Personalization

Features:

- Dark mode.
- Light mode.
- Persistent theme preference.
- Profile settings.
- Notification preferences.
- Regional date/time formatting.
- System preferences.

Default timezone: Asia/Kolkata.

---

# 5. GEOGRAPHICAL SCOPE

The initial deployment and demonstration focus on Telangana.

Important locations include:

Hyderabad:

- Gachibowli
- Madhapur
- HITEC City
- Kukatpally
- Miyapur
- Banjara Hills
- Jubilee Hills
- Charminar
- Secunderabad
- Uppal
- LB Nagar
- Mehdipatnam

Other locations:

- Warangal
- Hanamkonda
- Karimnagar
- Nizamabad
- Khammam
- Nalgonda
- Siddipet
- Mahabubnagar
- Adilabad
- Sangareddy
- Medchal-Malkajgiri
- Rangareddy

Geographical information should support district, mandal, locality, and police-station-level filtering where reliable boundary data is available.

---

# 6. CRIME CLASSIFICATION

The platform should support:

1. Theft
2. Chain Snatching
3. Vehicle Theft
4. Cybercrime
5. Online Fraud
6. Robbery
7. Assault
8. Burglary
9. Missing Persons
10. Traffic-related Incidents
11. Women Safety
12. Property Crimes

Categories must be configurable.

Each incident must have a severity classification:

- Low
- Medium
- High
- Critical

Classification must not automatically imply legal guilt or establish that an allegation is proven.

---

# 7. FUNCTIONAL REQUIREMENTS

| ID    | Requirement                      | Priority |
| ----- | -------------------------------- | -------- |
| FR-01 | User authentication              | Critical |
| FR-02 | Role-based access                | Critical |
| FR-03 | Incident management              | Critical |
| FR-04 | Geographical crime visualization | Critical |
| FR-05 | Search and filtering             | Critical |
| FR-06 | Crime analytics                  | High     |
| FR-07 | Risk assessment                  | High     |
| FR-08 | Early-warning generation         | High     |
| FR-09 | Incident verification            | Critical |
| FR-10 | News integration                 | High     |
| FR-11 | Notification management          | High     |
| FR-12 | Official data imports            | High     |
| FR-13 | Data exports                     | Medium   |
| FR-14 | Audit logging                    | High     |
| FR-15 | Theme persistence                | Medium   |
| FR-16 | Real-time updates                | Medium   |

---

# 8. NON-FUNCTIONAL REQUIREMENTS

## 8.1 Performance

- Optimize API response times.
- Use database indexing.
- Implement pagination.
- Avoid unnecessary frontend requests.
- Cache frequently requested aggregations.
- Optimize geographical queries.
- Support asynchronous background processing.

Initial performance targets under normal demo load:

- Standard API requests: target under 500 ms.
- Dashboard aggregations: target under 1.5 seconds.
- Initial map data loading: target under 2 seconds.

These are engineering targets, not guaranteed service-level commitments.

## 8.2 Security

- Secure authentication.
- Server-side authorization.
- JWT validation.
- Input validation.
- Rate limiting.
- Secure environment variables.
- Audit logging.
- Database access policies.
- Secure evidence handling.

## 8.3 Reliability

- Proper error handling.
- Database transaction management.
- API health checks.
- Logging.
- Data backup strategy.
- Graceful external API failure handling.

## 8.4 Scalability

The architecture should support:

- Additional districts.
- More incident records.
- Additional data sources.
- Additional user roles.
- More analytical modules.
- Future integration with authorized government systems.

## 8.5 Usability

- Consistent interface.
- Professional GIS-inspired design.
- Clear information hierarchy.
- Responsive layouts.
- Accessible controls.
- Functional navigation.
- No unnecessary animations.
- No excessive empty space.

---

# 9. TECHNICAL ARCHITECTURE

Frontend:

- React
- TypeScript
- Tailwind CSS
- React Router
- Existing component library

Backend:

- Node.js
- Express.js
- TypeScript
- REST APIs
- Zod

Database:

- Supabase PostgreSQL
- PostGIS
- Prisma ORM

Authentication:

- Supabase Auth

Real-time:

- Socket.IO or Supabase Realtime where appropriate.

GIS:

- MapLibre GL JS
- OpenStreetMap-compatible data providers
- GeoJSON
- PostGIS

External integrations:

- News APIs.
- Open-Meteo.
- Public datasets.
- Authorized CSV/JSON imports.

Development tools:

- Google Antigravity.
- Google Stitch MCP.
- Git and GitHub.

---

# 10. DATA MANAGEMENT AND INTEGRITY

The system must distinguish:

1. Demonstration data.
2. User-submitted reports.
3. Imported public information.
4. Verified information.
5. Official published statistics.

Every imported record must maintain source attribution.

Every demonstration record must contain an explicit DEMO designation.

The system must never combine fictional demonstration statistics with official statistics without clear labelling.

Implement duplicate detection and data validation.

Maintain timestamps in UTC internally where appropriate and display them in Asia/Kolkata.

---

# 11. API REQUIREMENTS

All backend endpoints must use:

/api/v1

Major API groups:

- /auth
- /dashboard
- /incidents
- /geo
- /analytics
- /news
- /alerts
- /verification
- /statistics
- /notifications
- /users
- /settings

API requirements:

- Consistent response format.
- Proper HTTP status codes.
- Input validation.
- Authentication.
- Authorization.
- Pagination.
- Error handling.
- API documentation.

---

# 12. INTELLIGENCE AND ANALYTICS REQUIREMENTS

The intelligence engine should implement deterministic analytical methods.

Required capabilities:

- Temporal trend analysis.
- Spatial clustering.
- Hotspot detection.
- Incident frequency analysis.
- Category-specific comparisons.
- District comparisons.
- Risk scoring.
- Threshold-based early warnings.

Every analytical output must provide sufficient context to explain its result.

The system must communicate data limitations and avoid overstating predictive capabilities.

---

# 13. EXTERNAL INTEGRATIONS

## Mapping

Use a suitable mapping provider with appropriate attribution and usage permissions.

## News

Use configured news APIs or legally accessible feeds.

## Weather

Use Open-Meteo where relevant.

## Government Data

Use publicly accessible official publications and authorized data imports.

## MCP

Use Stitch MCP during development to inspect and maintain design consistency.

MCP is a development integration, not a required production dependency.

---

# 14. USER WORKFLOWS

## Workflow A: Incident Creation

1. Authorized user logs in.
2. Opens Incident Management.
3. Selects Create Incident.
4. Enters incident information.
5. Selects geographical location.
6. Submits the record.
7. Backend validates the information.
8. Database stores the incident.
9. Incident appears in the management list.
10. Map and relevant analytical views update.

## Workflow B: Incident Verification

1. Verification Officer opens the verification queue.
2. Selects a pending report.
3. Reviews available information.
4. Checks the source and evidence.
5. Approves, rejects, or flags the report.
6. Backend updates the verification status.
7. Audit log records the action.
8. Relevant notifications are generated.

## Workflow C: Early Warning

1. Intelligence engine processes available incident records.
2. Evaluates temporal and geographical patterns.
3. Calculates a risk score.
4. Checks configured thresholds.
5. Generates an alert if criteria are satisfied.
6. Stores the alert.
7. Notifies authorized users.
8. Displays the explanation and supporting incidents.

## Workflow D: Geographical Analysis

1. Analyst opens Live Crime Map.
2. Selects district or locality.
3. Applies category and date filters.
4. Backend retrieves matching geographical records.
5. Map renders markers and clusters.
6. Analyst selects an incident.
7. Incident details appear.

---

# 15. DEMONSTRATION REQUIREMENTS

The initial demonstration must work without requiring unavailable government credentials.

Provide a seeded Telangana demonstration dataset.

The demo should include:

- Multiple districts.
- Multiple crime categories.
- Different severity levels.
- Verified and unverified records.
- Historical records.
- Geographical coordinates.
- Demonstration news articles.
- Generated risk zones.
- Example early warnings.
- Multiple user roles.

All fictional information must be clearly marked as demonstration data.

Provide a repeatable database seeding command.

---

# 16. TESTING REQUIREMENTS

Test:

- Authentication.
- Role permissions.
- Incident CRUD.
- Search.
- Filters.
- Pagination.
- Geographical queries.
- Analytics.
- Risk calculations.
- Alert generation.
- Verification workflows.
- Notifications.
- External API failures.
- Database persistence.
- Frontend/backend integration.

No major feature should be considered complete without successful testing.

---

# 17. OUT OF SCOPE

The initial version does not include:

- Autonomous policing decisions.
- Facial recognition.
- Individual criminal profiling.
- Automated accusations.
- Predictive identification of individuals.
- Unverified police database scraping.
- Unauthorized access to government systems.
- Automated emergency dispatch.

URBAN SENTINEL is an intelligence-support and analytical platform.

All high-impact operational decisions must remain under authorized human review.

---

# 18. FUTURE ENHANCEMENTS

Potential future capabilities:

- Advanced geospatial analytics.
- More government data integrations.
- Advanced anomaly detection.
- Multilingual interface.
- Mobile application.
- Advanced reporting.
- Additional GIS layers.
- Secure interdepartmental collaboration.
- Explainable machine-learning-assisted analysis.

These enhancements should not delay the delivery of the initial functional product.

---

# 19. FINAL ACCEPTANCE CRITERIA

URBAN SENTINEL v1.0 will be accepted when:

1. The frontend and backend are fully integrated.
2. Authentication works.
3. Role-based permissions work.
4. Database persistence works.
5. Telangana demonstration data is available.
6. Incident management works.
7. GIS visualization works.
8. Search and filters work.
9. Analytics use backend data.
10. Early warnings are generated using explainable rules.
11. Verification workflows work.
12. Notifications persist.
13. External integrations handle unavailable credentials gracefully.
14. Dark and light themes work.
15. API documentation is available.
16. Automated tests are executed.
17. The application builds and runs successfully.
18. Demonstration data is never misrepresented as official information.

---

# 20. PRODUCT SUCCESS DEFINITION

URBAN SENTINEL should function as a unified urban crime intelligence environment.

A user should be able to:

- Understand crime activity across Telangana.
- Identify geographical concentrations.
- Analyze historical patterns.
- Investigate reported incidents.
- Verify information.
- Understand changing risk levels.
- Receive explainable early warnings.
- Access source-attributed statistics.

The final product must demonstrate technical reliability, geographical accuracy, data integrity, operational usability, and professional design.

**URBAN SENTINEL — Turning Urban Crime Data into Actionable Intelligence.**
