import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useTheme } from '../context/ThemeContext';

export interface GeoIncidentFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: {
    id: string;
    incidentCode: string;
    title: string;
    categoryName: string;
    districtName: string;
    locality: string;
    severity: string;
    verificationStatus: string;
    incidentAt: string;
    sourceName: string;
    isDemo: boolean;
    description: string;
    coordinatesGeneralized?: boolean;
  };
}

export interface RiskZoneOverlay {
  id: string;
  name: string;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  riskScore: number;
  riskLevel: string;
}

export interface MediaDistrictFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: {
    id: string;
    districtId: string;
    districtName: string;
    articleCount: number;
    topCategories: string;
    recordClass: string;
  };
}

interface TelanganaMapProps {
  features: GeoIncidentFeature[];
  mediaDistrictFeatures?: MediaDistrictFeature[];
  riskZones?: RiskZoneOverlay[];
  showRiskZones?: boolean;
  showHeatCircles?: boolean;
  showMediaDistricts?: boolean;
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  onSelectIncident?: (props: GeoIncidentFeature['properties'] & { lat: number; lng: number }) => void;
  onSelectMediaDistrict?: (props: MediaDistrictFeature['properties']) => void;
}

const SEV_COLORS: Record<string, string> = {
  CRITICAL: '#EF4444',
  HIGH: '#F97316',
  MEDIUM: '#EAB308',
  LOW: '#22C55E',
};

export function createSafeTooltip(lines: string[]): HTMLDivElement {
  const tooltip = document.createElement('div');
  lines.forEach((line, index) => {
    if (index > 0) tooltip.append(document.createElement('br'));
    tooltip.append(document.createTextNode(line));
  });
  return tooltip;
}

export function TelanganaMap({
  features,
  mediaDistrictFeatures = [],
  riskZones = [],
  showRiskZones = false,
  showHeatCircles = false,
  showMediaDistricts = false,
  center = [17.42, 78.44],
  zoom = 11,
  heightClass = 'h-[380px]',
  onSelectIncident,
  onSelectMediaDistrict,
}: TelanganaMapProps) {
  const { isDark } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: true }).setView(center, zoom);
    mapRef.current = map;
    overlayGroupRef.current = L.layerGroup().addTo(map);
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView(center, zoom);
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const mapTilerKey = import.meta.env.VITE_MAPTILER_API_KEY;
    const url = mapTilerKey
      ? isDark
        ? `https://api.maptiler.com/maps/dataviz-dark/256/{z}/{x}/{y}.png?key=${mapTilerKey}`
        : `https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=${mapTilerKey}`
      : isDark
      ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
      : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

    const attribution = mapTilerKey
      ? '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noreferrer">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
      : '&copy; OpenStreetMap contributors &copy; CARTO';

    tileLayerRef.current = L.tileLayer(url, {
      attribution,
      maxZoom: 19,
    }).addTo(map);
  }, [isDark]);

  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (showRiskZones) {
      riskZones.forEach((rz) => {
        const color =
          rz.riskLevel === 'CRITICAL'
            ? '#EF4444'
            : rz.riskLevel === 'HIGH'
            ? '#F97316'
            : rz.riskLevel === 'MODERATE'
            ? '#EAB308'
            : '#22C55E';
        L.circle([rz.centerLat, rz.centerLng], {
          radius: rz.radiusMeters,
          color,
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.14,
        })
          .bindTooltip(createSafeTooltip([`${rz.name} · Score ${rz.riskScore} (${rz.riskLevel})`]))
          .addTo(group);
      });
    }

    features.forEach((feat) => {
      const [lng, lat] = feat.geometry.coordinates;
      const color = SEV_COLORS[feat.properties.severity] ?? '#3B82F6';

      if (showHeatCircles) {
        L.circleMarker([lat, lng], {
          radius: feat.properties.severity === 'CRITICAL' ? 18 : 13,
          stroke: false,
          fillColor: color,
          fillOpacity: 0.22,
        }).addTo(group);
      }

      const marker = L.circleMarker([lat, lng], {
        radius: feat.properties.severity === 'CRITICAL' ? 7 : 5.5,
        color: '#0D1117',
        weight: 1,
        fillColor: color,
        fillOpacity: 0.9,
      });

      marker.bindTooltip(createSafeTooltip([
        feat.properties.incidentCode,
        feat.properties.title,
        `${feat.properties.locality} (${feat.properties.severity})`,
      ]));

      if (onSelectIncident) {
        marker.on('click', () => onSelectIncident({ ...feat.properties, lat, lng }));
      }
      marker.addTo(group);
    });

    if (showMediaDistricts) {
      mediaDistrictFeatures.forEach((feat) => {
        const [lng, lat] = feat.geometry.coordinates;
        const count = feat.properties.articleCount;
        const radius = Math.min(26, Math.max(8, Math.sqrt(count) * 1.9));
        const circle = L.circleMarker([lat, lng], {
          radius,
          color: '#0284C7',
          weight: 1.5,
          dashArray: '3 3',
          fillColor: '#38BDF8',
          fillOpacity: 0.35,
        })
          .bindTooltip(
            createSafeTooltip([
              `${feat.properties.districtName} · ${count} Media Reports (Unverified)`,
              feat.properties.topCategories ? `Top: ${feat.properties.topCategories}` : 'District-level news aggregate',
              'Plotted at district HQ centroid — not exact incident coordinates',
            ])
          );
        if (onSelectMediaDistrict) {
          circle.on('click', () => onSelectMediaDistrict(feat.properties));
        }
        circle.addTo(group);
      });
    }
  }, [features, mediaDistrictFeatures, riskZones, showRiskZones, showHeatCircles, showMediaDistricts, onSelectIncident, onSelectMediaDistrict]);

  return <div ref={containerRef} className={`w-full ${heightClass} bg-light-surface-secondary dark:bg-dark-surface-secondary`} />;
}
