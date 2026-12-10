import { defaults, type ModelType } from '../../engine.js';

export interface ParamDefinition {
  key: string;
  label: string;
  unit?: string;
  min?: number;
  max?: number;
  type: 'range' | 'boolean' | 'select';
  options?: string[];
  help?: string;
}

export interface PresetDefinition {
  name: string;
  params: Record<string, number | boolean | string>;
}

export interface ModelDefinition {
  id: ModelType;
  code: string;
  title: string;
  subtitle: string;
  disclaimer: string;
  coordinatesLabel: string;
  params: ParamDefinition[];
  presets: PresetDefinition[];
  lowerIsBetter: Set<string>;
}

export const MODELS: Record<ModelType, ModelDefinition> = {
  traffic: {
    id: 'traffic',
    code: '01',
    title: 'Urban Intersection Twin',
    subtitle: 'Four-approach multi-lane arterial demand & adaptive signal phasing',
    disclaimer: 'Deterministic discrete-flow intersection model · Synthetic calibration units',
    coordinatesLabel: '13.0827° N, 80.2707° E · Arterial Node',
    params: [
      { key: 'density', label: 'Arrival Demand', unit: '%', min: 5, max: 100, type: 'range' },
      { key: 'speed', label: 'Target Speed', unit: 'km/h', min: 15, max: 100, type: 'range' },
      { key: 'lanes', label: 'Lanes / Approach', unit: '', min: 1, max: 4, type: 'range' },
      { key: 'signal', label: 'Signal Cycle', unit: 'ticks', min: 5, max: 60, type: 'range' },
      {
        key: 'optimized',
        label: 'Adaptive AI Signal Control',
        type: 'boolean',
        help: 'Dynamically allocates green phase to the higher-demand axis each cycle.',
      },
    ],
    presets: [
      { name: 'Baseline Mix', params: { ...defaults.traffic } },
      { name: 'Peak Congestion', params: { density: 92, speed: 44, lanes: 2, signal: 28, optimized: false } },
      { name: 'Adaptive 3-Lane', params: { density: 86, speed: 64, lanes: 3, signal: 18, optimized: true } },
      { name: 'Single-Lane Choke', params: { density: 76, speed: 38, lanes: 1, signal: 30, optimized: false } },
    ],
    lowerIsBetter: new Set(['Mean wait (ticks)', 'Congestion (%)']),
  },
  fire: {
    id: 'fire',
    code: '02',
    title: 'Wildfire Terrain Twin',
    subtitle: 'Seeded stochastic cellular spread over elevation & fuel moisture fields',
    disclaimer: 'EDUCATIONAL MODEL ONLY — Never use for operational wildfire or emergency decisions',
    coordinatesLabel: '13.0827° N, 80.2707° E · Study Basin (30×20)',
    params: [
      { key: 'wind', label: 'Wind Velocity', unit: 'km/h', min: 0, max: 60, type: 'range' },
      { key: 'direction', label: 'Wind Azimuth', unit: '°', min: 0, max: 360, type: 'range' },
      { key: 'temp', label: 'Ambient Temp', unit: '°C', min: 5, max: 50, type: 'range' },
      { key: 'humidity', label: 'Relative Humidity', unit: '%', min: 0, max: 100, type: 'range' },
      { key: 'vegetation', label: 'Fuel Density', unit: '%', min: 0, max: 100, type: 'range' },
    ],
    presets: [
      { name: 'Nominal Breeze', params: { ...defaults.fire } },
      { name: 'Extreme Gale', params: { wind: 54, direction: 68, temp: 44, humidity: 12, vegetation: 90 } },
      { name: 'Humid Suppression', params: { wind: 10, direction: 135, temp: 22, humidity: 78, vegetation: 55 } },
      { name: 'West Crosswind', params: { wind: 38, direction: 270, temp: 36, humidity: 24, vegetation: 82 } },
    ],
    lowerIsBetter: new Set(['Burned area (cells)', 'Active fire (cells)', 'Affected (%)']),
  },
  water: {
    id: 'water',
    code: '03',
    title: 'Agro-Hydrology Twin',
    subtitle: 'Root-zone moisture balance, evapotranspiration demand & delivery efficiency',
    disclaimer: 'Synthetic soil moisture & water-unit balance · Not an agronomic forecast',
    coordinatesLabel: '13.0827° N, 80.2707° E · Irrigated Parcel (30×20)',
    params: [
      { key: 'rain', label: 'Precipitation', unit: 'mm', min: 0, max: 20, type: 'range' },
      { key: 'temp', label: 'Air Temperature', unit: '°C', min: 5, max: 50, type: 'range' },
      {
        key: 'irrigation',
        label: 'Delivery Infrastructure',
        type: 'select',
        options: ['drip', 'sprinkler', 'flood'],
      },
      {
        key: 'crop',
        label: 'Cultivar / Crop',
        type: 'select',
        options: ['maize', 'rice', 'wheat'],
      },
    ],
    presets: [
      { name: 'Precision Drip', params: { ...defaults.water } },
      { name: 'Paddy Flood', params: { rain: 2, temp: 34, irrigation: 'flood', crop: 'rice' } },
      { name: 'Drought Deficit', params: { rain: 0, temp: 43, irrigation: 'drip', crop: 'maize' } },
      { name: 'Monsoon Wheat', params: { rain: 14, temp: 25, irrigation: 'sprinkler', crop: 'wheat' } },
    ],
    lowerIsBetter: new Set(['Water used (units)']),
  },
};
