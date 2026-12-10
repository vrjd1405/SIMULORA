export type ModelType = 'traffic' | 'fire' | 'water';

export interface TrafficParams {
  density: number;
  speed: number;
  lanes: number;
  signal: number;
  optimized: boolean;
}

export interface FireParams {
  wind: number;
  direction: number;
  temp: number;
  humidity: number;
  vegetation: number;
}

export interface WaterParams {
  rain: number;
  temp: number;
  irrigation: 'drip' | 'sprinkler' | 'flood';
  crop: 'maize' | 'rice' | 'wheat';
}

export type AnyParams = TrafficParams | FireParams | WaterParams;

export interface CarEntity {
  id: number;
  d: number;
  x: number;
  l: number;
  w: number;
}

export interface HistoryPoint {
  tick: number;
  [metric: string]: number;
}

export interface SimulationState {
  type: ModelType;
  p: Record<string, number | boolean | string>;
  t: number;
  seed: number;
  nextCarId: number;
  cars: CarEntity[];
  passed: number;
  wait: number;
  arrived: number;
  phase: number;
  grid: number[];
  elevation: number[];
  used: number;
  irrigating: boolean;
  history: HistoryPoint[];
}

export const defaults: {
  traffic: TrafficParams;
  fire: FireParams;
  water: WaterParams;
} = {
  traffic: { density: 55, speed: 55, lanes: 2, signal: 25, optimized: false },
  fire: { wind: 20, direction: 90, temp: 32, humidity: 35, vegetation: 70 },
  water: { rain: 3, temp: 30, irrigation: 'drip', crop: 'maize' },
};

export function create(type: ModelType, p: AnyParams | Record<string, number | boolean | string>): SimulationState;
export function step(s: SimulationState): SimulationState;
export function metrics(s: SimulationState): Record<string, number>;
export function advice(s: SimulationState): string;
export function activeSignalPhase(s: SimulationState): number;
export function approachCongestion(s: SimulationState): [number, number, number, number];
export function affectedBoundaryCells(s: SimulationState): [number, number][];
