import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, X } from 'lucide-react';
import { api } from '../lib/api';
import { GeoIncidentFeature, MediaDistrictFeature, TelanganaMap } from '../components/TelanganaMap';
import { formatISTDateTime, severityBadgeClass, statusBadgeClass } from '../lib/formatters';

interface DistrictOption {
  id: string;
  name: string;
  centerLat: number;
  centerLng: number;
}

export function CitizenCrimeMap() {
  const [district, setDistrict] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showMediaDistricts, setShowMediaDistricts] = useState(true);
  const [activeIncident, setActiveIncident] = useState<(GeoIncidentFeature['properties'] & { lat: number; lng: number }) | null>(null);
  const [activeMediaDistrict, setActiveMediaDistrict] = useState<MediaDistrictFeature['properties'] | null>(null);

  const { data: options } = useQuery({
    queryKey: ['public-options'],
    queryFn: async () => (await api.get('/public/options')).data.data as {
      districts: DistrictOption[];
      categories: Array<{ id: string; name: string }>;
    },
  });

  const { data: mapData, isLoading, isError } = useQuery({
    queryKey: ['public-map', district, category, fromDate, toDate],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (district !== 'ALL') params.set('district', district);
      if (category !== 'ALL') params.set('category', category);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      return (await api.get(`/public/map?${params.toString()}`)).data.data as {
        verifiedIncidents: { features: GeoIncidentFeature[] };
        districtMediaActivity: { features: MediaDistrictFeature[] };
        privacyNotice: string;
      };
    },
  });

  const selectedDistObj = (options?.districts ?? []).find((d) => d.name === district || d.id === district);
  const center: [number, number] = selectedDistObj
    ? [selectedDistObj.centerLat, selectedDistObj.centerLng]
    : [17.75, 79.0];
  const zoom = selectedDistObj ? (selectedDistObj.name === 'Hyderabad' ? 12 : 10) : 7;

  const verifiedFeatures = mapData?.verifiedIncidents?.features ?? [];
  const mediaDistrictFeatures = mapData?.districtMediaActivity?.features ?? [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg">Public Crime &amp; Safety Map</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Interactive Telangana &amp; Hyderabad map displaying verified public incidents (privacy-generalized) and district-level media coverage.
          </p>
        </div>
        <div className="px-3 py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-mono text-mono-sm">
          {isLoading
            ? 'Loading map...'
            : `${verifiedFeatures.length} verified incidents · ${mediaDistrictFeatures.length} district media centroids`}
        </div>
      </div>

      {/* Privacy & Source Attribution Notice */}
      <div className="rounded bg-light-primary/10 border border-light-primary/25 px-4 py-2.5 flex items-start gap-2.5 text-body-sm">
        <ShieldAlert className="w-4 h-4 text-light-primary shrink-0 mt-0.5" />
        <span>
          {mapData?.privacyNotice || 'Coordinates for verified public incidents are generalized (~500m) for privacy protection. Blue circles show unverified media report counts by resolved Telangana district centroid.'}
        </span>
      </div>

      {/* Filters */}
      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-4 flex flex-wrap items-center gap-3">
        <select
          aria-label="District Filter"
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          className="h-9 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Telangana Districts</option>
          {(options?.districts ?? []).map((d) => (
            <option key={d.id} value={d.name}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Category Filter"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 px-3 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-label-md"
        >
          <option value="ALL">All Categories</option>
          {(options?.categories ?? []).map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>

        <input
          type="date"
          aria-label="From Date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="h-9 px-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-sm"
        />
        <input
          type="date"
          aria-label="To Date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="h-9 px-2.5 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border text-body-sm"
        />

        <label className="inline-flex items-center gap-2 ml-auto font-label text-label-md cursor-pointer">
          <input
            type="checkbox"
            checked={showMediaDistricts}
            onChange={(e) => setShowMediaDistricts(e.target.checked)}
          />
          <span>Show District Media Activity (Unverified)</span>
        </label>
      </div>

      {isError && (
        <div role="alert" className="p-3 rounded bg-critical/10 border border-critical/30 text-critical-text">
          Unable to load public map data. Please retry.
        </div>
      )}

      {/* Map Legend */}
      <div className="flex flex-wrap items-center gap-4 text-body-sm font-mono text-mono-sm text-light-muted dark:text-dark-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-verified inline-block" />
          Verified Incident (Generalized ~500m)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full bg-secondary-accent/40 border border-dashed border-sky-600 inline-block" />
          Unverified Media District Centroid (Approximate HQ only)
        </span>
      </div>

      {/* Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className={`${activeIncident || activeMediaDistrict ? 'lg:col-span-8' : 'lg:col-span-12'} rounded overflow-hidden border border-light-border dark:border-dark-border`}>
          <TelanganaMap
            features={verifiedFeatures}
            mediaDistrictFeatures={mediaDistrictFeatures}
            showMediaDistricts={showMediaDistricts}
            center={center}
            zoom={zoom}
            heightClass="h-[540px]"
            onSelectIncident={(p) => {
              setActiveMediaDistrict(null);
              setActiveIncident(p);
            }}
            onSelectMediaDistrict={(m) => {
              setActiveIncident(null);
              setActiveMediaDistrict(m);
            }}
          />
        </div>

        {activeIncident && (
          <aside className="lg:col-span-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-5 flex flex-col gap-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-mono-sm text-light-primary">{activeIncident.incidentCode}</div>
                <h2 className="font-headline text-headline-md mt-0.5">{activeIncident.title}</h2>
              </div>
              <button type="button" onClick={() => setActiveIncident(null)} aria-label="Close detail">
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
            <p className="font-body text-body-md">{activeIncident.description}</p>
            <div className="border-t border-light-border dark:border-dark-border pt-3 font-mono text-mono-sm text-light-muted dark:text-dark-muted space-y-1">
              <div>District: {activeIncident.districtName}</div>
              <div>Locality: {activeIncident.locality}</div>
              <div>Incident Time: {formatISTDateTime(activeIncident.incidentAt)}</div>
              <div>Privacy: Coordinates generalized (~500m)</div>
            </div>
          </aside>
        )}

        {activeMediaDistrict && (
          <aside className="lg:col-span-4 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border p-5 flex flex-col gap-3">
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2 py-0.5 rounded-sm bg-moderate/15 text-moderate font-mono text-mono-sm">
                  UNVERIFIED MEDIA AGGREGATE
                </span>
                <h2 className="font-headline text-headline-md mt-1">{activeMediaDistrict.districtName} District</h2>
              </div>
              <button type="button" onClick={() => setActiveMediaDistrict(null)} aria-label="Close media district detail">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="font-data text-data-xl tabular-nums text-light-primary dark:text-info-text">
              {activeMediaDistrict.articleCount} media reports
            </div>
            <p className="font-body text-body-sm text-light-muted dark:text-dark-muted">
              Plotted at the {activeMediaDistrict.districtName} district headquarters centroid. This marker shows aggregate news article volume only and does NOT represent exact street-level incident coordinates or police-verified incidents.
            </p>
            {activeMediaDistrict.topCategories && (
              <div className="border-t border-light-border dark:border-dark-border pt-3 font-mono text-mono-sm">
                Top reported categories: {activeMediaDistrict.topCategories}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
