import { useEffect, useMemo, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import {
  affectedBoundaryCells,
  approachCongestion,
  type ModelType,
  type SimulationState,
} from '../../../engine.js';

interface GeoTwinMapProps {
  modelType: ModelType;
  simState: SimulationState;
  onPaintFireCell: (x: number, y: number, ignite: boolean) => void;
  fireTool: 'orbit' | 'break' | 'ignite';
}

// Study domain centered on Chennai (13.0827° N, 80.2707° E)
const CENTER: [number, number] = [80.2707, 13.0827];
const LON_SPAN = 0.015;
const LAT_SPAN = 0.01;

function gridToLngLat(gx: number, gy: number): [number, number] {
  const u = gx / 29 - 0.5;
  const v = 0.5 - gy / 19;
  return [CENTER[0] + u * LON_SPAN, CENTER[1] + v * LAT_SPAN];
}

function lngLatToGrid(lng: number, lat: number): { x: number; y: number } {
  const u = (lng - CENTER[0]) / LON_SPAN + 0.5;
  const v = 0.5 - (lat - CENTER[1]) / LAT_SPAN;
  return {
    x: Math.max(0, Math.min(29, Math.round(u * 29))),
    y: Math.max(0, Math.min(19, Math.round(v * 19))),
  };
}

export function GeoTwinMap({ modelType, simState, onPaintFireCell, fireTool }: GeoTwinMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const readyRef = useRef(false);
  const propsRef = useRef({ modelType, onPaintFireCell, fireTool });
  propsRef.current = { modelType, onPaintFireCell, fireTool };

  const geojsonData = useMemo(() => {
    const features: GeoJSON.Feature[] = [];

    if (modelType === 'traffic') {
      const cong = approachCongestion(simState);
      const corridors: Array<{ coords: [number, number][]; value: number; name: string }> = [
        { coords: [[CENTER[0] - 0.008, CENTER[1]], CENTER], value: cong[0], name: 'Westbound Approach' },
        { coords: [[CENTER[0], CENTER[1] + 0.006], CENTER], value: cong[1], name: 'North Approach' },
        { coords: [[CENTER[0] + 0.008, CENTER[1]], CENTER], value: cong[2], name: 'East Approach' },
        { coords: [[CENTER[0], CENTER[1] - 0.006], CENTER], value: cong[3], name: 'South Approach' },
      ];
      corridors.forEach((c) => {
        features.push({
          type: 'Feature',
          properties: { kind: 'corridor', value: c.value, name: c.name },
          geometry: { type: 'LineString', coordinates: c.coords },
        });
      });
      features.push({
        type: 'Feature',
        properties: { kind: 'node', value: simState.cars.length },
        geometry: { type: 'Point', coordinates: CENTER },
      });
    } else if (modelType === 'fire') {
      for (let i = 0; i < 600; i++) {
        const val = simState.grid[i];
        if (val === 1) continue;
        const gx = i % 30;
        const gy = Math.floor(i / 30);
        features.push({
          type: 'Feature',
          properties: {
            kind: val === 0 ? 'firebreak' : val === 2 ? 'active' : 'burned',
            state: val,
          },
          geometry: { type: 'Point', coordinates: gridToLngLat(gx, gy) },
        });
      }

      const boundary = affectedBoundaryCells(simState);
      if (boundary.length >= 3) {
        const cx = boundary.reduce((a, [x]) => a + x, 0) / boundary.length;
        const cy = boundary.reduce((a, [, y]) => a + y, 0) / boundary.length;
        const sorted = [...boundary].sort(
          (a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx)
        );
        const ring = sorted.map(([x, y]) => gridToLngLat(x, y));
        ring.push(ring[0]);
        features.push({
          type: 'Feature',
          properties: { kind: 'perimeter' },
          geometry: { type: 'Polygon', coordinates: [ring] },
        });
      }
    } else {
      // Aggregate into 10x10 macro-parcels for clean GIS parcel rendering
      const dx = LON_SPAN / 30;
      const dy = LAT_SPAN / 20;
      for (let i = 0; i < 600; i += 2) {
        const gx = i % 30;
        const gy = Math.floor(i / 30);
        const [lng, lat] = gridToLngLat(gx, gy);
        const m = simState.grid[i];
        features.push({
          type: 'Feature',
          properties: { kind: 'parcel', moisture: m },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [lng - dx * 0.48, lat - dy * 0.45],
                [lng + dx * 0.48, lat - dy * 0.45],
                [lng + dx * 0.48, lat + dy * 0.45],
                [lng - dx * 0.48, lat + dy * 0.45],
                [lng - dx * 0.48, lat - dy * 0.45],
              ],
            ],
          },
        });
      }
    }

    return { type: 'FeatureCollection', features } as GeoJSON.FeatureCollection;
  }, [modelType, simState.grid, simState.cars, simState.t]);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          osmDark: {
            type: 'raster',
            tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '© OpenStreetMap · CARTO',
          },
          twin: {
            type: 'geojson',
            data: geojsonData,
          },
        },
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: { 'background-color': '#050911' },
          },
          {
            id: 'osm-dark',
            type: 'raster',
            source: 'osmDark',
            paint: { 'raster-opacity': 0.82 },
          },
          {
            id: 'twin-perimeter',
            type: 'fill',
            source: 'twin',
            filter: ['==', ['get', 'kind'], 'perimeter'],
            paint: {
              'fill-color': '#fb7185',
              'fill-opacity': 0.16,
              'fill-outline-color': '#f43f5e',
            },
          },
          {
            id: 'twin-parcel',
            type: 'fill',
            source: 'twin',
            filter: ['==', ['get', 'kind'], 'parcel'],
            paint: {
              'fill-color': [
                'interpolate',
                ['linear'],
                ['get', 'moisture'],
                15,
                '#b45309',
                50,
                '#10b981',
                85,
                '#0284c7',
              ],
              'fill-opacity': 0.55,
            },
          },
          {
            id: 'twin-corridor',
            type: 'line',
            source: 'twin',
            filter: ['==', ['get', 'kind'], 'corridor'],
            paint: {
              'line-width': 7,
              'line-color': [
                'interpolate',
                ['linear'],
                ['get', 'value'],
                0,
                '#14b8a6',
                0.45,
                '#f59e0b',
                0.85,
                '#f43f5e',
              ],
              'line-opacity': 0.9,
            },
          },
          {
            id: 'twin-points',
            type: 'circle',
            source: 'twin',
            filter: ['in', ['get', 'kind'], ['literal', ['firebreak', 'active', 'burned', 'node']]],
            paint: {
              'circle-radius': ['match', ['get', 'kind'], 'node', 10, 'active', 7, 5],
              'circle-color': [
                'match',
                ['get', 'kind'],
                'firebreak',
                '#64748b',
                'active',
                '#ff6b2b',
                'burned',
                '#33292d',
                'node',
                '#22d3ee',
                '#22d3ee',
              ],
              'circle-stroke-width': 1,
              'circle-stroke-color': '#04070d',
            },
          },
        ],
      },
      center: CENTER,
      zoom: 14.2,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');

    map.on('load', () => {
      readyRef.current = true;
      const src = map.getSource('twin') as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(geojsonData);
    });

    map.on('click', (e) => {
      if (propsRef.current.modelType !== 'fire') return;
      const { x, y } = lngLatToGrid(e.lngLat.lng, e.lngLat.lat);
      const ignite = e.originalEvent.shiftKey || propsRef.current.fireTool === 'ignite';
      propsRef.current.onPaintFireCell(x, y, ignite);
    });

    mapRef.current = map;
    return () => {
      readyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const src = map.getSource('twin') as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(geojsonData);
  }, [geojsonData]);

  return (
    <div className="relative h-full w-full bg-[#050911]">
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-slate-700/60 bg-obsidian-900/90 px-3 py-2 font-mono text-[11px] text-slate-200 backdrop-blur-md">
        <div className="text-cyan-300">GIS STUDY PROJECTION · CHENNAI DOMAIN</div>
        <div className="mt-0.5 text-slate-400">
          {modelType === 'fire'
            ? 'Click map to place firebreak · Shift-click to ignite'
            : modelType === 'traffic'
              ? 'Corridor thermal lines reflect live queue congestion'
              : 'GeoJSON parcel polygons reflect real-time moisture %'}
        </div>
      </div>
    </div>
  );
}
