import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Layers, X } from 'lucide-react';
import { api } from '../lib/api';
import { GeoIncidentFeature, MediaDistrictFeature, RiskZoneOverlay, TelanganaMap } from '../components/TelanganaMap';
import { formatISTDateTime, severityBadgeClass, statusBadgeClass } from '../lib/formatters';

interface DistrictOption {
  id: string;
  name: string;
  centerLat: number;
  centerLng: number;
}

export function LiveCrimeMap({ selectedDistrict }: { selectedDistrict: string }) {
  const [district, setDistrict] = useState(selectedDistrict || 'ALL');
  const [severity, setSeverity] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [showRiskZones, setShowRiskZones] = useState(true);
  const [showHeatCircles, setShowHeatCircles] = useState(false);
  const [showMediaDistricts, setShowMediaDistricts] = useState(true);
  const [activeIncident, setActiveIncident] = useState<(GeoIncidentFeature['properties'] & { lat: number; lng: number }) | null>(null);

  useEffect(() => {
    if (selectedDistrict) setDistrict(selectedDistrict);
  }, [selectedDistrict]);

  const { data: metaOptions } = useQuery({
    queryKey: ['incident-options'],
    queryFn: async () => (await api.get('/incidents/meta/options')).data.data as { districts: DistrictOption[] },
  });

  const { data: geoData, isLoading, isError } = useQuery({
    queryKey: ['geo-incidents', 'live', district, severity, status],
    queryFn: async () =>
      (await api.get(`/geo/incidents?district=${encodeURIComponent(district)}&severity=${severity}&status=${status}`)).data.data,
  });

  const { data: mediaDistricts } = useQuery({
    queryKey: ['geo-media-districts', district],
    queryFn: async () =>
      (await api.get(`/geo/media-districts?district=${encodeURIComponent(district)}`)).data.data as {
        features: MediaDistrictFeature[];
      },
  });

  const { data: riskZones, isError: riskZonesError } = useQuery({
    queryKey: ['geo-risk-zones', district],
    queryFn: async () => (await api.get(`/geo/risk-zones?district=${encodeURIComponent(district)}`)).data.data as RiskZoneOverlay[],
  });

  const features: GeoIncidentFeature[] = geoData?.features ?? [];
  const mediaDistrictFeatures = mediaDistricts?.features ?? [];
  const districts = metaOptions?.districts ?? [];
  const matchedDistrict = districts.find((d) => d.name === district || d.id === district);
  const mapCenter: [number, number] = matchedDistrict
    ? [matchedDistrict.centerLat, matchedDistrict.centerLng]
    : [17.85, 79.05];
  const mapZoom = matchedDistrict ? (matchedDistrict.name === 'Hyderabad' ? 12 : 10) : 7;

  return (
    <div className="flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg">Live Crime Map · Telangana GIS</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Spatial incident telemetry, risk-zone overlays, and generalized privacy protection for sensitive categories.
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-mono-sm px-3 py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <span>{isLoading ? 'Loading...' : isError ? 'Map data unavailable' : `${features.length} incidents visible`}</span>
        </div>
      </div>

      {isError && (
        <p role="alert" className="text-critical-text">
          Incident map data could not be loaded. Check the API connection and retry.
        </p>
      )}
      {riskZonesError && (
        <p role="alert" className="text-critical-text">
          Risk-zone overlays could not be loaded.
        </p>
      )}
      {!isLoading && !isError && features.length === 0 && (
        <p role="status" className="text-light-muted dark:text-dark-muted">
          No incidents match the selected map filters.
        </p>
      )}

      {/* Filter & Layer Bar */}
      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="h-8 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-label text-label-md"
          >
            <option value="ALL">All Telangana</option>
            {districts.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="h-8 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-label text-label-md"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-8 px-2 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-label text-label-md"
          >
            <option value="ALL">All Statuses</option>
            <option value="VERIFIED">Verified</option>
            <option value="PENDING">Pending</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="FLAGGED">Flagged</option>
          </select>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setShowRiskZones((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-mono-sm border ${
              showRiskZones
                ? 'bg-light-primary/15 dark:bg-dark-primary/20 border-light-primary dark:border-dark-primary text-light-primary dark:text-info-text'
                : 'bg-light-surface-secondary dark:bg-dark-surface-secondary border-light-border dark:border-dark-border'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Risk Zones</span>
          </button>
          <button
            type="button"
            onClick={() => setShowHeatCircles((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-mono-sm border ${
              showHeatCircles
                ? 'bg-high/15 border-high text-high-text'
                : 'bg-light-surface-secondary dark:bg-dark-surface-secondary border-light-border dark:border-dark-border'
            }`}
          >
            <span>Heatmap Density</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMediaDistricts((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-mono-sm border ${
              showMediaDistricts
                ? 'bg-secondary-accent/15 border-secondary-accent text-secondary-accent'
                : 'bg-light-surface-secondary dark:bg-dark-surface-secondary border-light-border dark:border-dark-border'
            }`}
          >
            <span>Media District Activity (Unverified)</span>
          </button>
        </div>
      </div>

      {/* Map + Detail Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className={`${activeIncident ? 'lg:col-span-8' : 'lg:col-span-12'} rounded overflow-hidden border border-light-border dark:border-dark-border`}>
          <TelanganaMap
            features={features}
            mediaDistrictFeatures={mediaDistrictFeatures}
            riskZones={riskZones ?? []}
            showRiskZones={showRiskZones}
            showHeatCircles={showHeatCircles}
            showMediaDistricts={showMediaDistricts}
            center={mapCenter}
            zoom={mapZoom}
            heightClass="h-[600px]"
            onSelectIncident={(p) => setActiveIncident(p)}
          />
        </div>

        {activeIncident && (
          <aside className="lg:col-span-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-gutter-lg flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-mono-sm text-secondary-accent">{activeIncident.incidentCode}</div>
                <h2 className="font-headline text-headline-md mt-0.5">{activeIncident.title}</h2>
              </div>
              <button type="button" onClick={() => setActiveIncident(null)} aria-label="Close panel">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-sm border font-mono text-mono-sm ${severityBadgeClass(activeIncident.severity)}`}>
                {activeIncident.severity}
              </span>
              <span className={`px-2 py-0.5 rounded-sm border font-mono text-mono-sm ${statusBadgeClass(activeIncident.verificationStatus)}`}>
                {activeIncident.verificationStatus}
              </span>
            </div>
            <div className="font-body text-body-md">{activeIncident.description}</div>
            <div className="border-t border-light-border dark:border-dark-border pt-3 flex flex-col gap-1.5 font-mono text-mono-sm text-light-muted dark:text-dark-muted">
              <div>District: {activeIncident.districtName}</div>
              <div>Locality: {activeIncident.locality}</div>
              <div>Time: {formatISTDateTime(activeIncident.incidentAt)}</div>
              <div>
                Coords: {activeIncident.lat}, {activeIncident.lng}
                {activeIncident.coordinatesGeneralized ? ' (Generalized ~500m)' : ''}
              </div>
              <div>Source: {activeIncident.sourceName}</div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
