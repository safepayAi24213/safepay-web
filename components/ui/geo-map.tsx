"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useMemo, useRef, useState } from "react";
import type { GeoPoint } from "@/lib/api";

/**
 * Geographic distribution of transactions on an interactive Leaflet map
 * (CARTO dark tiles + heat overlay + risk-coloured nodes). No API key needed.
 *
 * The base map always renders (centred on Rwanda) even with zero located
 * transactions, and live-updates its markers whenever `points` changes.
 *
 * Framing rule: the view is fitted to points inside the service area only.
 * Out-of-area coordinates (e.g. an emulator reporting Apple HQ, or genuinely
 * foreign activity) are still drawn — a foreign location is a real fraud
 * signal — but they are not allowed to stretch the bounding box to world
 * scale, which would otherwise drag the default view off Rwanda entirely.
 */

// Kigali, Rwanda — sensible default centre before any data lands.
const RWANDA_CENTER: [number, number] = [-1.9441, 30.0619];

// Rwanda + a small margin. Used purely for framing/labelling, never to drop data.
const SERVICE_AREA = { minLat: -3.1, maxLat: -0.9, minLng: 28.7, maxLng: 31.1 };

function inServiceArea(p: GeoPoint): boolean {
  return (
    p.latitude >= SERVICE_AREA.minLat &&
    p.latitude <= SERVICE_AREA.maxLat &&
    p.longitude >= SERVICE_AREA.minLng &&
    p.longitude <= SERVICE_AREA.maxLng
  );
}

export function GeoMap({ points }: { points: GeoPoint[] }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const overlayLayer = useRef<any>(null);
  const [mapLoaded, setMapLoaded] = useState(false);

  const outliers = useMemo(() => points.filter((p) => !inServiceArea(p)), [points]);

  // Pan/zoom out to include every node, including the out-of-area ones.
  const showAll = () => {
    const L = (window as any).L;
    const map = mapInstance.current;
    if (!L || !map || !points.length) return;
    const bounds = L.latLngBounds(points.map((p) => [p.latitude, p.longitude]));
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.2));
  };

  // Snap the view back to the Rwanda service area.
  const focusRwanda = () => {
    const L = (window as any).L;
    const map = mapInstance.current;
    if (!L || !map) return;
    const local = points.filter(inServiceArea);
    if (local.length) {
      const bounds = L.latLngBounds(local.map((p) => [p.latitude, p.longitude]));
      if (bounds.isValid()) {
        map.fitBounds(bounds.pad(0.3), { maxZoom: 11 });
        return;
      }
    }
    map.setView(RWANDA_CENTER, 8);
  };

  // Tear the map down on unmount so re-mounts don't hit "already initialised".
  useEffect(() => {
    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const renderLayers = (L: any, map: any) => {
      // Clear the previous data layer so updates don't stack.
      if (overlayLayer.current) {
        map.removeLayer(overlayLayer.current);
        overlayLayer.current = null;
      }
      const group = L.layerGroup().addTo(map);
      overlayLayer.current = group;

      if (!points.length) return;

      // Heat overlay (plugin loaded separately).
      if (L.heatLayer) {
        const heatPoints = points.map((p) => [p.latitude, p.longitude, p.count]);
        group.addLayer(
          L.heatLayer(heatPoints, {
            radius: 30,
            blur: 18,
            maxZoom: 10,
            gradient: { 0.4: "#06B6D4", 0.65: "#F59E0B", 1: "#EF4444" },
          }),
        );
      }

      // Risk-coloured nodes, sized by transaction volume.
      points.forEach((p) => {
        const ratio = p.count ? p.fraud_count / p.count : 0;
        const color = ratio >= 0.5 ? "#EF4444" : ratio > 0 ? "#F59E0B" : "#06B6D4";
        const radius = 6 + Math.sqrt(p.count) * 8;
        const foreign = !inServiceArea(p);

        const circle = L.circleMarker([p.latitude, p.longitude], {
          color: foreign ? "#A855F7" : color,
          fillColor: foreign ? "#A855F7" : color,
          fillOpacity: foreign ? 0.2 : 0.35,
          weight: foreign ? 2 : 1.5,
          dashArray: foreign ? "4 3" : undefined,
          radius,
        });
        circle.bindPopup(`
          <div style="color:#0F172A;font-family:system-ui,-apple-system,sans-serif;padding:4px;font-size:12px;line-height:1.4;min-width:155px;">
            <div style="font-weight:700;font-size:13px;margin-bottom:2px;border-bottom:1px solid #E2E8F0;padding-bottom:4px;">${foreign ? "🌍 Sending location (out of area)" : "📍 Sending location"}</div>
            <div style="color:#94A3B8;font-size:9px;margin-bottom:6px;">Where senders started these payments</div>
            <div style="margin-bottom:2px;">Transactions: <b style="float:right;margin-left:8px;">${p.count}</b></div>
            <div style="margin-bottom:2px;">Fraud Flags: <b style="float:right;margin-left:8px;color:${ratio >= 0.5 ? "#EF4444" : ratio > 0 ? "#D97706" : "#0891B2"}">${p.fraud_count}</b></div>
            <div style="margin-bottom:4px;">Volume: <b style="float:right;margin-left:8px;">RWF ${Math.round(p.total_amount).toLocaleString()}</b></div>
            ${foreign ? `<div style="margin-top:5px;padding:4px 6px;border-radius:4px;background:#F3E8FF;color:#7E22CE;font-size:10px;font-weight:600;">⚠ Outside the Rwanda service area</div>` : ""}
            <div style="color:#64748B;font-size:9px;margin-top:6px;text-align:center;border-top:1px dashed #E2E8F0;padding-top:4px;">${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}</div>
          </div>
        `);
        group.addLayer(circle);
      });

      // Frame the data — service-area points only, so a handful of foreign
      // coordinates can't stretch the view to world scale. If *everything* is
      // out of area, fall back to framing all points rather than showing an
      // empty Rwanda.
      const local = points.filter(inServiceArea);
      const frameFrom = local.length ? local : points;
      const bounds = L.latLngBounds(frameFrom.map((p) => [p.latitude, p.longitude]));
      if (bounds.isValid()) map.fitBounds(bounds.pad(0.3), { maxZoom: 11 });
    };

    const initMap = () => {
      if (!mapRef.current) return;
      const L = (window as any).L;
      if (!L) return;

      if (!mapInstance.current) {
        const map = L.map(mapRef.current, {
          zoomControl: true,
          attributionControl: true,
        }).setView(RWANDA_CENTER, 8);

        L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
          subdomains: "abcd",
          maxZoom: 20,
        }).addTo(map);

        mapInstance.current = map;
        setTimeout(() => map.invalidateSize(), 200);
      }

      setMapLoaded(true);
      renderLayers(L, mapInstance.current);
    };

    const loadHeatPlugin = () => {
      if ((window as any).L?.heatLayer || document.getElementById("leaflet-heat-js")) {
        if ((window as any).L?.heatLayer) {
          initMap();
          return;
        }
        document.getElementById("leaflet-heat-js")?.addEventListener("load", initMap);
        return;
      }
      const script = document.createElement("script");
      script.id = "leaflet-heat-js";
      script.src = "https://unpkg.com/leaflet.heat@0.2.0/dist/leaflet-heat.js";
      script.async = true;
      script.onload = initMap;
      document.head.appendChild(script);
    };

    const loadLeaflet = () => {
      if ((window as any).L) {
        loadHeatPlugin();
        return;
      }
      if (!document.getElementById("leaflet-css")) {
        const link = document.createElement("link");
        link.id = "leaflet-css";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(link);
      }
      const existing = document.getElementById("leaflet-js") as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener("load", loadHeatPlugin);
        if ((window as any).L) loadHeatPlugin();
        return;
      }
      const script = document.createElement("script");
      script.id = "leaflet-js";
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.async = true;
      script.onload = loadHeatPlugin;
      document.head.appendChild(script);
    };

    loadLeaflet();
  }, [points]);

  return (
    <div>
      <div className="relative overflow-hidden rounded-lg border border-border bg-[#0B1220]">
        <div ref={mapRef} className="h-96 w-full z-0" />
        {!mapLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0B1220]/80">
            <span className="text-sm font-medium text-text-muted animate-pulse">Loading map…</span>
          </div>
        )}
        {mapLoaded && points.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[400] bg-[#0B1220]/85 px-4 py-2 text-center text-xs text-text-muted">
            No located transactions yet — nodes appear here as payments carry location.
          </div>
        )}

        {mapLoaded && outliers.length > 0 && (
          <div className="absolute right-3 top-3 z-[400] flex items-center gap-2 rounded-lg border border-[#A855F7]/40 bg-[#0B1220]/90 px-2.5 py-1.5 text-xs backdrop-blur">
            <span className="font-semibold text-[#C084FC]">
              ⚠ {outliers.length} outside Rwanda
            </span>
            <button
              onClick={showAll}
              className="rounded-md border border-border px-2 py-0.5 font-semibold text-text-secondary transition hover:text-text"
            >
              Show
            </button>
            <button
              onClick={focusRwanda}
              className="rounded-md border border-border px-2 py-0.5 font-semibold text-text-secondary transition hover:text-text"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-text-muted">
        <Legend color="#06B6D4" label="Clean Area" />
        <Legend color="#F59E0B" label="Some Flagged" />
        <Legend color="#EF4444" label="High Fraud" />
        {outliers.length > 0 && <Legend color="#A855F7" label="Outside service area" />}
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
