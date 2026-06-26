"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useRef, useState } from "react";
import type { GeoPoint } from "@/lib/api";

/**
 * Geographic distribution of transactions utilizing open-source Leaflet maps.
 * Renders interactive heat overlays and transaction nodes with detail popups.
 * Fully valid, requires no API keys, and has no billing requirements.
 */
export function GeoMap({ points }: { points: GeoPoint[] }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => {
    if (!points.length) return;

    const initMap = () => {
      if (!mapRef.current) return;
      setMapLoaded(true);

      const L = (window as any).L;
      if (!L) return;

      // Calculate center coordinates
      const lats = points.map((p) => p.latitude);
      const lngs = points.map((p) => p.longitude);
      const centerLat = lats.length ? (Math.min(...lats) + Math.max(...lats)) / 2 : -1.9441;
      const centerLng = lngs.length ? (Math.min(...lngs) + Math.max(...lngs)) / 2 : 30.0619;

      // Clean up previous map instance if it exists
      if ((mapRef.current as any)._leaflet_id) {
        return;
      }

      // Initialize map
      const map = L.map(mapRef.current, {
        zoomControl: true,
        attributionControl: true
      }).setView([centerLat, centerLng], points.length ? 9 : 8);

      // Use a premium Dark Matter tileset (free, no API key required)
      L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: "abcd",
        maxZoom: 20
      }).addTo(map);

      // Render Heatmap overlay if leaflet-heat plugin is loaded
      if (L.heatLayer) {
        const heatPoints = points.map((p) => [p.latitude, p.longitude, p.count]);
        L.heatLayer(heatPoints, {
          radius: 30,
          blur: 18,
          maxZoom: 10,
          gradient: { 0.4: "#06B6D4", 0.65: "#F59E0B", 1: "#EF4444" }
        }).addTo(map);
      }

      // Render interactive circular overlay nodes representing low/medium/high risk areas
      points.forEach((p) => {
        const ratio = p.count ? p.fraud_count / p.count : 0;
        const color = ratio >= 0.5 ? "#EF4444" : ratio > 0 ? "#F59E0B" : "#06B6D4";
        const radius = 6 + Math.sqrt(p.count) * 8; // scale node size dynamically

        const circle = L.circleMarker([p.latitude, p.longitude], {
          color: color,
          fillColor: color,
          fillOpacity: 0.35,
          weight: 1.5,
          radius: radius
        }).addTo(map);

        circle.bindPopup(`
          <div style="color: #0F172A; font-family: system-ui, -apple-system, sans-serif; padding: 4px; font-size: 12px; line-height: 1.4; min-width: 155px;">
            <div style="font-weight: 700; font-size: 13px; margin-bottom: 6px; border-bottom: 1px solid #E2E8F0; padding-bottom: 4px;">
              📍 Transaction Node
            </div>
            <div style="margin-bottom: 2px;">Transactions: <b style="float: right; margin-left: 8px;">${p.count}</b></div>
            <div style="margin-bottom: 2px;">Fraud Flags: <b style="float: right; margin-left: 8px; color: ${ratio >= 0.5 ? '#EF4444' : ratio > 0 ? '#D97706' : '#0891B2'}">${p.fraud_count}</b></div>
            <div style="margin-bottom: 4px;">Volume: <b style="float: right; margin-left: 8px;">RWF ${Math.round(p.total_amount).toLocaleString()}</b></div>
            <div style="color: #64748B; font-size: 9px; margin-top: 6px; text-align: center; border-top: 1px dashed #E2E8F0; padding-top: 4px;">${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}</div>
          </div>
        `);
      });

      // Recalculate maps container scale bounds to prevent grey areas
      setTimeout(() => {
        map.invalidateSize();
      }, 200);
    };

    const loadLeaflet = () => {
      const L = (window as any).L;
      if (L && L.heatLayer) {
        initMap();
        return;
      }

      // Load Leaflet stylesheet
      if (!document.getElementById("leaflet-css")) {
        const link = document.createElement("link");
        link.id = "leaflet-css";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(link);
      }

      // Load Leaflet script
      const existingScript = document.getElementById("leaflet-js");
      if (existingScript) {
        if ((window as any).L) {
          loadHeatPlugin();
        } else {
          existingScript.addEventListener("load", loadHeatPlugin);
        }
        return;
      }

      const script = document.createElement("script");
      script.id = "leaflet-js";
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.async = true;
      script.onload = loadHeatPlugin;
      document.head.appendChild(script);
    };

    const loadHeatPlugin = () => {
      if (document.getElementById("leaflet-heat-js")) {
        initMap();
        return;
      }

      const script = document.createElement("script");
      script.id = "leaflet-heat-js";
      script.src = "https://unpkg.com/leaflet.heat@0.2.0/dist/leaflet-heat.js";
      script.async = true;
      script.onload = initMap;
      document.head.appendChild(script);
    };

    loadLeaflet();

    return () => {
      const script = document.getElementById("leaflet-js");
      if (script) {
        script.removeEventListener("load", loadHeatPlugin);
      }
    };
  }, [points]);

  if (!points.length) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-text-muted">
        No located transactions yet — they appear here once payments carry location.
      </div>
    );
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-lg border border-border bg-[#0B1220]">
        <div ref={mapRef} className="h-96 w-full z-0" />
        {!mapLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0B1220]/80">
            <span className="text-sm font-medium text-text-muted animate-pulse">Loading Map Layer…</span>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-text-muted">
        <Legend color="#06B6D4" label="Clean Area" />
        <Legend color="#F59E0B" label="Some Flagged" />
        <Legend color="#EF4444" label="High Fraud" />
        <span className="ml-auto font-medium">Bubble size = transaction volume</span>
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 font-medium">
      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}
