import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const STATUS_COLOR = {
  active: '#2D6A4F',
  under_review: '#D99326',
  suspended: '#B91C1C',
};

/**
 * Interactive Leaflet map of fictional Karnataka & Bengaluru retail outlets.
 */
export function KarnatakaMap({ shops = [], heightClass = 'h-[360px]' }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const map = L.map(containerRef.current, {
      center: [12.9716, 77.5946], // Bengaluru focus
      zoom: 11,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors · Fictional CiviTrack demo markers',
      maxZoom: 18,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    if (!shops.length) return;

    const bounds = [];
    shops.forEach((shop) => {
      if (typeof shop.latitude !== 'number' || typeof shop.longitude !== 'number') return;
      const color = STATUS_COLOR[shop.status] || '#2D6A4F';
      const marker = L.circleMarker([shop.latitude, shop.longitude], {
        radius: 9,
        fillColor: color,
        color: '#FBF8F1',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9,
      });

      marker.bindPopup(
        `<div style="font-family: Manrope, sans-serif; min-width: 180px;">
          <div style="font-weight: 800; color: #133429; margin-bottom: 2px;">${shop.name}</div>
          <div style="font-size: 12px; color: #3B4842;">${shop.zone}, ${shop.district}</div>
          <div style="font-size: 12px; margin-top: 6px;">
            Status: <strong>${String(shop.status || '').replace(/_/g, ' ')}</strong><br/>
            Compliance: <strong>${shop.compliance_score}%</strong><br/>
            <span style="color:#6B7280;font-size:11px;">Simulated demo outlet (${shop.shop_code})</span>
          </div>
        </div>`
      );
      marker.addTo(layer);
      bounds.push([shop.latitude, shop.longitude]);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
    }
  }, [shops]);

  return (
    <div className="overflow-hidden rounded-2xl border border-sage-200 dark:border-charcoal-700">
      <div ref={containerRef} className={`w-full ${heightClass} bg-sage-50 dark:bg-charcoal-900`} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sage-200/80 bg-cream-50 px-4 py-2 text-[11px] text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-forest-600" /> Active
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-marigold-500" /> Under Review
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-700" /> Suspended
          </span>
        </div>
        <span>Illustrative simulated shop locations (Karnataka &amp; Bengaluru)</span>
      </div>
    </div>
  );
}
