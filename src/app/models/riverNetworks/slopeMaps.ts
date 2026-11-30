import { MathUtils } from 'three';
import { createNoiseField, NoiseField } from '../noise';

const SLOPE_FREQUENCY = 3;
const SLOPE_OCTAVES = 2;
const SLOPE_LACUNARITY = 2;
const SLOPE_GAIN = 0.5;
export const RIVER_SLOPE_MIN = 0.25;
export const RIVER_SLOPE_MAX = 1.75;

export type SlopeMap = (x: number, y: number) => number;

export function createRiverSlopeMap(size: number, mean: number, seed: number): SlopeMap {
  const noise = createUnitNoise(size, seed);
  return (x, y) => mean * (RIVER_SLOPE_MIN + (RIVER_SLOPE_MAX - RIVER_SLOPE_MIN) * noise(x, y));
}

export function createTerrainSlopeMap(size: number, max: number, seed: number): SlopeMap {
  const noise = createUnitNoise(size, seed);
  return (x, y) => max * noise(x, y);
}

function createUnitNoise(size: number, seed: number): NoiseField {
  const noise = createNoiseField(seed, {
    frequency: SLOPE_FREQUENCY / (size - 1),
    count: SLOPE_OCTAVES,
    lacunarity: SLOPE_LACUNARITY,
    gain: SLOPE_GAIN,
  });
  return (x, y) => MathUtils.clamp(0.5 + noise(x, y), 0, 1);
}
