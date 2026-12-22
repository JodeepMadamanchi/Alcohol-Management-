import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  translateDistrict,
  translateShopName,
  translateStatus,
  translateZone,
  useLanguage,
} from '../../i18n';

function getMarkerColor(shop) {
  if (shop.status === 'suspended') return '#B91C1C';
  return Number(shop.compliance_score) >= 90 ? '#2D6A4F' : '#D99326';
}

/**
 * Interactive Leaflet map of fictional Karnataka & Bengaluru retail outlets.
 */
export function KarnatakaMap({ shops = [], heightClass = 'h-[360px]' }) {
  const { lang, tr } = useLanguage();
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

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        lang === 'kn'
          ? '&copy; OpenStreetMap ಕೊಡುಗೆದಾರರು · ಕಾಲ್ಪನಿಕ CiviTrack ಪ್ರದರ್ಶನ ಗುರುತುಗಳು'
          : '&copy; OpenStreetMap contributors · Fictional CiviTrack demo markers',
      maxZoom: 18,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      tileLayer.remove();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [lang]);

  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    if (!shops.length) return;

    const bounds = [];
    shops.forEach((shop) => {
      if (typeof shop.latitude !== 'number' || typeof shop.longitude !== 'number') return;
      const color = getMarkerColor(shop);
      const marker = L.circleMarker([shop.latitude, shop.longitude], {
        radius: 9,
        fillColor: color,
        color: '#FBF8F1',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9,
      });

      const statusLabel = translateStatus(shop.status, lang);
      const healthLabel =
        Number(shop.compliance_score) >= 90
          ? tr('Healthy', 'ಉತ್ತಮ')
          : tr('Watchlist', 'ಗಮನ ಪಟ್ಟಿ');

      marker.bindPopup(
        `<div style="font-family: Manrope, sans-serif; min-width: 190px;">
          <div style="font-weight: 800; color: #133429; margin-bottom: 2px;">${translateShopName(shop.name, lang)}</div>
          <div style="font-size: 12px; color: #3B4842;">${translateZone(shop.zone, lang)}, ${translateDistrict(shop.district, lang)}</div>
          <div style="font-size: 12px; margin-top: 6px;">
            ${tr('Status:', 'ಸ್ಥಿತಿ:')} <strong>${statusLabel}</strong><br/>
            ${tr('Compliance:', 'ಅನುಸರಣೆ:')} <strong>${shop.compliance_score}%</strong> (${healthLabel})<br/>
            <span style="color:#6B7280;font-size:11px;">${tr('Simulated demo outlet', 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೆಮೊ ಅಂಗಡಿ')} (${shop.shop_code})</span>
          </div>
        </div>`
      );
      marker.addTo(layer);
      bounds.push([shop.latitude, shop.longitude]);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36] });
    }
  }, [shops, lang, tr]);

  return (
    <div className="overflow-hidden rounded-2xl border border-sage-200 dark:border-charcoal-700">
      <div ref={containerRef} className={`w-full ${heightClass} bg-sage-50 dark:bg-charcoal-900`} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sage-200/80 bg-cream-50 px-4 py-2 text-[11px] text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#2D6A4F]" />
            {tr('Green: Compliance ≥ 90%', 'ಹಸಿರು: ಅನುಸರಣೆ ≥ 90%')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#D99326]" />
            {tr('Amber: Watchlist < 90%', 'ಹಳದಿ: ಗಮನ ಪಟ್ಟಿ < 90%')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#B91C1C]" />
            {tr('Suspended', 'ಅಮಾನತು')}
          </span>
        </div>
        <span>{tr('Illustrative simulated shop locations (Karnataka & Bengaluru)', 'ಮಾದರಿ ಸಿಮ್ಯುಲೇಟೆಡ್ ಅಂಗಡಿ ಸ್ಥಳಗಳು (ಕರ್ನಾಟಕ ಮತ್ತು ಬೆಂಗಳೂರು)')}</span>
      </div>
    </div>
  );
}
