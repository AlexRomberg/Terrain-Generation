import { SIZE } from '../terrain';

export const CELL_METERS = 2;
export const TILE_METERS = 1000;

const HALF_CELLS = (SIZE - 1) / 2;

interface CoordinateRange {
  name: string;
  min: number;
  max: number;
}

export const EASTING: CoordinateRange = { name: 'Easting', min: 2_480_000, max: 2_840_000 };
export const NORTHING: CoordinateRange = { name: 'Northing', min: 1_070_000, max: 1_300_000 };

export interface LatLon {
  lat: number;
  lon: number;
}

export interface SectionWindow {
  west: number;
  north: number;
  east: number;
  south: number;
  stride: number;
}

export interface TileRange {
  minKx: number;
  maxKx: number;
  minKy: number;
  maxKy: number;
}

export function parseCoordinate(value: string, { min, max }: CoordinateRange) {
  const cleaned = value.replace(/[\s'’]/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return undefined;
  }
  const coordinate = Number(cleaned);
  return coordinate >= min && coordinate <= max ? coordinate : undefined;
}

export function coordinateError(range: CoordinateRange) {
  return `${range.name} must be an LV95 value between ${range.min} and ${range.max}`;
}

export const validateEasting = (value: string) => validate(value, EASTING);
export const validateNorthing = (value: string) => validate(value, NORTHING);

function validate(value: string, range: CoordinateRange) {
  return parseCoordinate(value, range) === undefined ? coordinateError(range) : undefined;
}

export function lv95ToWgs84(easting: number, northing: number): LatLon {
  const y = (easting - 2_600_000) / 1e6;
  const x = (northing - 1_200_000) / 1e6;
  const lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y;
  const lat =
    16.9023892 +
    3.238272 * x -
    0.270978 * y * y -
    0.002528 * x * x -
    0.0447 * y * y * x -
    0.014 * x * x * x;
  return { lat: (lat * 100) / 36, lon: (lon * 100) / 36 };
}

export function sectionWindow(easting: number, northing: number, stride: number): SectionWindow {
  const spacing = stride * CELL_METERS;
  const span = (SIZE - 1) * spacing + CELL_METERS;
  const centerWest = CELL_METERS * Math.floor(easting / CELL_METERS);
  const centerSouth = CELL_METERS * Math.floor(northing / CELL_METERS);
  const west = centerWest - HALF_CELLS * spacing;
  const north = centerSouth + CELL_METERS + HALF_CELLS * spacing;
  return { west, north, east: west + span, south: north - span, stride };
}

export function tileRange({ west, north, east, south }: SectionWindow): TileRange {
  return {
    minKx: Math.floor(west / TILE_METERS),
    maxKx: Math.floor((east - 1) / TILE_METERS),
    minKy: Math.floor(south / TILE_METERS),
    maxKy: Math.floor((north - 1) / TILE_METERS),
  };
}
