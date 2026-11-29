import Srand from 'seeded-rand';
import { MathUtils } from 'three';

const HASH_X = 0.3183099;
const HASH_Y = 0.3678794;
const NOISE_OFFSET_RANGE = 1000;

export interface Octaves {
  frequency: number;
  count: number;
  lacunarity: number;
  gain: number;
}

export type NoiseField = (x: number, y: number) => number;

export function gradientNoise(x: number, y: number) {
  const cellX = Math.floor(x);
  const cellY = Math.floor(y);
  const fracX = x - cellX;
  const fracY = y - cellY;
  const blendX = MathUtils.smootherstep(fracX, 0, 1);
  const blendY = MathUtils.smootherstep(fracY, 0, 1);

  const a = cornerValue(cellX, cellY, fracX, fracY);
  const b = cornerValue(cellX + 1, cellY, fracX - 1, fracY);
  const c = cornerValue(cellX, cellY + 1, fracX, fracY - 1);
  const d = cornerValue(cellX + 1, cellY + 1, fracX - 1, fracY - 1);

  return a + blendX * (b - a) + blendY * (c - a) + blendX * blendY * (a - b - c + d);
}

export function fbm(x: number, y: number, octaves: Octaves, offsetX = 0, offsetY = 0) {
  let value = 0;
  let frequency = octaves.frequency;
  let amplitude = 1;
  for (let octave = 0; octave < octaves.count; octave++) {
    value += gradientNoise(offsetX + x * frequency, offsetY + y * frequency) * amplitude;
    frequency *= octaves.lacunarity;
    amplitude *= octaves.gain;
  }
  return value;
}

export function createNoiseField(seed: number, octaves: Octaves): NoiseField {
  const random = new Srand(seed);
  const offsetX = random.random() * NOISE_OFFSET_RANGE;
  const offsetY = random.random() * NOISE_OFFSET_RANGE;
  const amplitudeSum = totalAmplitude(octaves);
  return (x, y) => fbm(x, y, octaves, offsetX, offsetY) / amplitudeSum;
}

function totalAmplitude({ count, gain }: Octaves) {
  let sum = 0;
  for (let octave = 0, amplitude = 1; octave < count; octave++, amplitude *= gain) {
    sum += amplitude;
  }
  return sum;
}

function cornerValue(cellX: number, cellY: number, offsetX: number, offsetY: number) {
  const hashX = cellX * HASH_X + HASH_Y;
  const hashY = cellY * HASH_Y + HASH_X;
  const seed = fract(hashX * hashY * (hashX + hashY));
  const gradientX = -1 + 2 * fract(16 * HASH_X * seed);
  const gradientY = -1 + 2 * fract(16 * HASH_Y * seed);
  return gradientX * offsetX + gradientY * offsetY;
}

function fract(value: number) {
  return value - Math.floor(value);
}
