import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Property } from '../shared/types';
import { formatUsd } from '../lib/i18n';
import { resolveAssetUrl } from '../lib/assets';

interface MapPoint {
  id: string;
  title: string;
  subtitle?: string;
  price?: number;
  purpose?: 'rent' | 'sale';
  lat: number;
  lng: number;
  imageUrl?: string;
}

interface SomaliaMapProps {
  points?: MapPoint[];
  properties?: Property[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  editable?: boolean;
  selectedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (lat: number, lng: number) => void;
  onSelectProperty?: (propertyId: string) => void;
  lang?: 'so' | 'en';
}

export const SomaliaMap: React.FC<SomaliaMapProps> = ({
  points,
  properties,
  center = [5.1521, 46.1996],
  zoom = 5,
  heightClass = 'h-[440px]',
  editable = false,
  selectedCoords,
  onPickCoords,
  onSelectProperty,
  lang = 'so',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      pickerMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView(center, zoom, { animate: true });
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (!editable || !onPickCoords) return;
      const lat = Number(e.latlng.lat.toFixed(5));
      const lng = Number(e.latlng.lng.toFixed(5));
      onPickCoords(lat, lng);
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [editable, onPickCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (pickerMarkerRef.current) {
      pickerMarkerRef.current.remove();
      pickerMarkerRef.current = null;
    }
    if (editable && selectedCoords) {
      pickerMarkerRef.current = L.circleMarker([selectedCoords.lat, selectedCoords.lng], {
        radius: 10,
        color: '#0B1D3A',
        weight: 3,
        fillColor: '#C9A227',
        fillOpacity: 1,
      })
        .bindTooltip(`${selectedCoords.lat.toFixed(4)}, ${selectedCoords.lng.toFixed(4)}`, { permanent: false })
        .addTo(map);
    }
  }, [editable, selectedCoords?.lat, selectedCoords?.lng]);

  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    const resolvedPoints: MapPoint[] =
      points ||
      (properties || []).map((p) => ({
        id: p.id,
        title: lang === 'so' ? p.titleSo : p.titleEn,
        subtitle: `${p.district}, ${p.cityName}`,
        price: p.price,
        purpose: p.purpose,
        lat: p.lat,
        lng: p.lng,
        imageUrl: p.images[0],
      }));

    resolvedPoints.forEach((pt) => {
      const isSale = pt.purpose === 'sale';
      const marker = L.circleMarker([pt.lat, pt.lng], {
        radius: 8,
        color: '#FFFFFF',
        weight: 2,
        fillColor: isSale ? '#C9A227' : '#0B1D3A',
        fillOpacity: 0.95,
      });

      const wrapper = document.createElement('div');
      wrapper.className = 'min-w-[200px] max-w-[240px] space-y-1.5';

      if (pt.imageUrl) {
        const img = document.createElement('img');
        img.src = resolveAssetUrl(pt.imageUrl);
        img.alt = pt.title;
        img.className = 'w-full h-24 object-cover rounded';
        wrapper.appendChild(img);
      }

      const titleEl = document.createElement('div');
      titleEl.className = 'text-xs font-semibold text-[#0B1D3A] leading-snug';
      titleEl.textContent = pt.title;
      wrapper.appendChild(titleEl);

      if (pt.subtitle) {
        const subEl = document.createElement('div');
        subEl.className = 'text-[11px] text-slate-500';
        subEl.textContent = pt.subtitle;
        wrapper.appendChild(subEl);
      }

      if (typeof pt.price === 'number') {
        const priceEl = document.createElement('div');
        priceEl.className = 'text-xs font-bold text-[#0B1D3A]';
        priceEl.textContent = `${formatUsd(pt.price)}${pt.purpose === 'rent' ? ' / mo' : ''}`;
        wrapper.appendChild(priceEl);
      }

      if (onSelectProperty) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'mt-1 w-full rounded bg-[#0B1D3A] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#132f5c] cursor-pointer';
        btn.textContent = lang === 'so' ? 'Eeg Faahfaahinta' : 'View Details';
        btn.onclick = () => onSelectProperty(pt.id);
        wrapper.appendChild(btn);
      }

      marker.bindPopup(wrapper);
      marker.addTo(group);
    });
  }, [points, properties, lang, onSelectProperty]);

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClass}`}>
      <div ref={containerRef} className="h-full w-full" />
      {editable && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-lg bg-[#0B1D3A]/90 px-3 py-1.5 text-xs font-medium text-white shadow">
          {lang === 'so'
            ? 'Riix khariidadda si aad u doorato isku-duwayaasha (Coordinates)'
            : 'Click anywhere on the map to set property coordinates'}
        </div>
      )}
    </div>
  );
};
