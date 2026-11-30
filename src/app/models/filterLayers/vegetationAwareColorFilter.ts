import Srand from 'seeded-rand';
import { MathUtils } from 'three';
import { RGB } from '../drawing';
import { accumulateFlow, findLakes, NO_LAKE, routeDrainage } from '../drainage';
import { downsample, upsampleBilinear } from '../hydraulicErosion/resample';
import { FilterLayer, ProgressReporter } from '../layer';
import { LayerImage, layerImage, valueRange } from '../layerImage';
import { createNoiseField } from '../noise';
import { numberParam } from '../parameterSpec';
import { ELEVATION_TO_MAP_HEIGHT } from '../terrain';

interface Swatch {
  base: RGB;
  spot: RGB;
}

type Pixel = [number, number, number];

const DEEP_WATER: RGB = [8, 22, 56];
const SHALLOW_WATER: RGB = [26, 62, 104];
const SHALLOW_TARN: RGB = [28, 78, 98];
const RIVER: RGB = [44, 104, 120];
const GULLY: RGB = [176, 174, 168];
const VALLEY_MEADOW: Swatch = { base: [62, 84, 30], spot: [44, 64, 24] };
const ALPINE_MEADOW: Swatch = { base: [84, 90, 50], spot: [64, 70, 42] };
const FOREST_FLOOR: Swatch = { base: [30, 44, 14], spot: [44, 46, 22] };
const ROCK: Swatch = { base: [96, 92, 86], spot: [58, 55, 52] };
const SNOW: Swatch = { base: [205, 210, 220], spot: [170, 178, 194] };
const DECIDUOUS: Swatch = { base: [36, 78, 18], spot: [58, 92, 22] };
const CONIFER: Swatch = { base: [14, 46, 22], spot: [24, 60, 28] };

const HYDROLOGY_PROGRESS = 0.2;
const LAND_COVER_PROGRESS = 0.5;
const CANOPY_PROGRESS = 0.8;

const FLOW_RESOLUTION = 1025;
const FLOW_CONVERGENCE = 4;
const CHANNEL_WIDENING = 8;
const CHANNEL_EDGE_SOFTNESS = 0.5;
const GULLY_RADIUS = 0.75;
const RIVER_RADIUS = 0.6;
const RIVER_GROWTH = 0.35;
const MAX_CHANNEL_RADIUS = 2;
const GULLY_STRENGTH = 0.85;
const GULLY_ON_MEADOW = 0.4;
const DARK_TARN_DEPTH = 40;

const NOISE_CENTER = 0.5;
const NOISE_CONTRAST = 1.6;
const ZONE_SEED = 11;
const PATCH_SEED = 12;
const SPOT_SEED = 13;
const ZONE_FREQUENCY = 3;
const ZONE_OCTAVES = 2;
const PATCH_FREQUENCY = 6;
const PATCH_OCTAVES = 4;
const SPOT_FREQUENCY = 40;
const SPOT_OCTAVES = 5;
const SPOT_EDGE = 0.1;
const BRIGHTNESS_JITTER = 0.35;

const SCREE_JITTER = 250;
const ROCK_FADE = 150;
const ROCK_SLOPE_FADE = 5;
const ROCK_BREAKUP = 0.8;
const ROCK_PATCH_SOFTNESS = 0.1;
const SNOW_JITTER = 300;
const SNOW_FADE = 250;
const SNOW_SLIDE_SLOPE = 50;
const SNOW_SLIDE_FADE = 8;
const SNOW_BREAKUP = 0.8;
const SNOW_PATCH_SOFTNESS = 0.05;
const SNOW_IN_GULLIES = 0.6;
const ALPINE_FADE = 200;
const TREE_LINE_FADE = 150;
const FOREST_PATCH_EDGE = 0.05;
const SHRUB_DENSITY = 0.4;
const SHRUB_CLUSTER_FROM = 0.6;
const SHRUB_CLUSTER_TO = 0.75;
const CONIFER_START = 900;
const CONIFER_FULL = 1500;
const MAX_SLOPE_DEGREES = 89.9;
const MIN_LAND_SHARE = 1e-6;
const MIN_ALTITUDE_SPAN = 1;

const CROWN_RADIUS = 0.75;
const MIN_TREE_GROWTH = 0.6;
const TREE_LINE_STUNTING = 0.6;
const TREE_LINE_CROWN_SHRINK = 0.3;
const CROWN_EDGE_SHADE = 0.45;

const NO_TREE = -1;
const TREE_STRIDE = 6;
const TREE_X = 0;
const TREE_Y = 1;
const TREE_RADIUS_SQUARED = 2;
const TREE_HEIGHT = 3;
const TREE_TINT = 4;
const TREE_CONIFER = 5;

const parameters = {
  water: numberParam('Water Threshold', 0.2, 0, 1, 0.01),
  lakeAltitude: numberParam('Valley Lake Altitude (m)', 400, 0, 3000, 50),
  peakAltitude: numberParam('Peak Altitude (m)', 3200, 500, 5000, 50),
  treeLineLow: numberParam('Tree Line: Lowest (m)', 1800, 0, 4000, 50),
  treeLineHigh: numberParam('Tree Line: Highest (m)', 2400, 0, 4000, 50),
  screeLine: numberParam('Scree Line (m)', 2700, 0, 5000, 50),
  snowLine: numberParam('Snow Line (m)', 2800, 0, 5000, 50),
  rockSlope: numberParam('Rock Slope (°)', 40, 0, 90, 1),
  forestCover: numberParam('Forest Cover', 0.55, 0, 1, 0.01),
  gullies: numberParam('Gully Catchment (% of map)', 0.003, 0.001, 1, 0.001),
  rivers: numberParam('River Catchment (% of map)', 0.3, 0.01, 5, 0.01),
  lakeDepth: numberParam('Mountain Lake Min Depth (m)', 15, 0, 300, 1),
  lakeArea: numberParam('Mountain Lake Min Area (% of map)', 0.05, 0, 5, 0.01),
  lakeMaxArea: numberParam('Mountain Lake Max Area (% of map)', 2, 0, 100, 0.1),
  variation: numberParam('Color Variation', 0.6, 0, 1, 0.05),
  treeSize: numberParam('Tree Size', 6, 2, 20, 1),
  treeHeight: numberParam('Tree Height (m)', 30, 0, 100, 1),
};

interface AltitudeScale {
  min: number;
  range: number;
  waterThreshold: number;
  waterLevel: number;
  elevationPerMetre: number;
  altitudeOf: (relativeHeight: number) => number;
}

interface HydrologySettings {
  waterLevel: number;
  gullyCatchment: number;
  riverCatchment: number;
  lakeDepth: number;
  lakeArea: number;
  lakeMaxArea: number;
}

interface Hydrology {
  gullies: Float32Array;
  rivers: Float32Array;
  lakeLevels: Float32Array;
}

interface LandCover {
  forest: Float32Array;
  rock: Float32Array;
  snow: Float32Array;
  alpine: Float32Array;
  conifer: Float32Array;
}

interface Canopy {
  height: Float32Array;
  tree: Int32Array;
  trees: Float32Array;
}

interface Landscape {
  hydrology: Hydrology;
  landCover: LandCover;
  canopy: Canopy;
}

export class VegetationAwareColorFilter extends FilterLayer<typeof parameters> {
  static readonly type = 'vegetation-zones';
  static readonly label = 'Vegetation Aware Color Filter';
  static readonly parameters = parameters;

  render(report: ProgressReporter) {
    return this.paint(report).image;
  }

  override renderLayers(report: ProgressReporter) {
    const { size, elevation } = this.source;
    const { hydrology, landCover, canopy, image } = this.paint(report);
    const lakeDepth = hydrology.lakeLevels.map((level, i) =>
      level > elevation[i] ? level - elevation[i] : 0,
    );
    return [
      layerImage('Gullies', size, hydrology.gullies),
      layerImage('Rivers', size, hydrology.rivers),
      layerImage('Mountain Lakes', size, lakeDepth),
      layerImage('Rock', size, landCover.rock),
      layerImage('Snow', size, landCover.snow),
      layerImage('Forest Density', size, landCover.forest),
      layerImage('Forest Canopy', size, canopy.height),
      image,
    ];
  }

  private paint(report: ProgressReporter) {
    const { size, elevation } = this.source;
    const scale = this.createAltitudeScale();
    const hydrology = mapHydrology(elevation, size, {
      waterLevel: scale.waterLevel,
      gullyCatchment: this.params.gullies / 100,
      riverCatchment: this.params.rivers / 100,
      lakeDepth: this.params.lakeDepth * scale.elevationPerMetre,
      lakeArea: this.params.lakeArea / 100,
      lakeMaxArea: this.params.lakeMaxArea / 100,
    });
    report(HYDROLOGY_PROGRESS);
    const landCover = this.mapLandCover(scale, hydrology);
    report(LAND_COVER_PROGRESS);
    const canopy = plantTrees(size, this.params.treeSize, this.seed, landCover);
    report(CANOPY_PROGRESS);
    const landscape = { hydrology, landCover, canopy };
    return { ...landscape, image: this.colorize(scale, landscape) };
  }

  private createAltitudeScale(): AltitudeScale {
    const { min, max } = valueRange(this.source.elevation);
    const range = max - min || 1;
    const { water, lakeAltitude, peakAltitude } = this.params;
    const landShare = Math.max(1 - water, MIN_LAND_SHARE);
    const span = Math.max(peakAltitude - lakeAltitude, MIN_ALTITUDE_SPAN);
    return {
      min,
      range,
      waterThreshold: water,
      waterLevel: min + water * range,
      elevationPerMetre: (range * landShare) / span,
      altitudeOf: (relativeHeight) => lakeAltitude + ((relativeHeight - water) / landShare) * span,
    };
  }

  private mapLandCover(scale: AltitudeScale, hydrology: Hydrology): LandCover {
    const { size, elevation } = this.source;
    const { treeLineLow, treeLineHigh, screeLine, snowLine, rockSlope, forestCover } = this.params;
    const zoneNoise = createUnitNoise(this.seed + ZONE_SEED, size, ZONE_FREQUENCY, ZONE_OCTAVES);
    const patchNoise = createUnitNoise(
      this.seed + PATCH_SEED,
      size,
      PATCH_FREQUENCY,
      PATCH_OCTAVES,
    );
    const steepFrom = tanDegrees(rockSlope - ROCK_SLOPE_FADE);
    const steepTo = tanDegrees(rockSlope + ROCK_SLOPE_FADE);
    const snowSlideFrom = tanDegrees(SNOW_SLIDE_SLOPE - SNOW_SLIDE_FADE);
    const snowSlideTo = tanDegrees(SNOW_SLIDE_SLOPE + SNOW_SLIDE_FADE);
    const forestPatchFrom = 1 - forestCover - FOREST_PATCH_EDGE;
    const forestPatchTo = 1 - forestCover + FOREST_PATCH_EDGE;
    const landCover: LandCover = {
      forest: new Float32Array(size * size),
      rock: new Float32Array(size * size),
      snow: new Float32Array(size * size),
      alpine: new Float32Array(size * size),
      conifer: new Float32Array(size * size),
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = x + y * size;
        const relativeHeight = (elevation[i] - scale.min) / scale.range;
        if (relativeHeight < scale.waterThreshold || elevation[i] < hydrology.lakeLevels[i]) {
          continue;
        }
        const altitude = scale.altitudeOf(relativeHeight);
        const slope = slopeAt(elevation, size, x, y);
        const zone = zoneNoise(x, y);
        const treeLine = MathUtils.lerp(treeLineLow, treeLineHigh, zone);
        const scree = screeLine + (zone - NOISE_CENTER) * SCREE_JITTER;
        const snowStart = snowLine + (zone - NOISE_CENTER) * SNOW_JITTER;

        const steep = MathUtils.smoothstep(slope, steepFrom, steepTo);
        const aboveScree = MathUtils.smoothstep(altitude, scree - ROCK_FADE, scree + ROCK_FADE);
        const rock = Math.max(steep, aboveScree);
        const snow =
          MathUtils.smoothstep(altitude, snowStart - SNOW_FADE, snowStart + SNOW_FADE) *
          (1 - MathUtils.smoothstep(slope, snowSlideFrom, snowSlideTo));
        const alpine = MathUtils.smoothstep(
          altitude,
          treeLine - ALPINE_FADE,
          treeLine + ALPINE_FADE,
        );
        const belowTreeLine =
          1 - MathUtils.smoothstep(altitude, treeLine - TREE_LINE_FADE, treeLine);
        const patch = patchNoise(x, y);
        const forestPatch =
          belowTreeLine * MathUtils.smoothstep(patch, forestPatchFrom, forestPatchTo);
        const shrubs =
          SHRUB_DENSITY *
          alpine *
          (1 - aboveScree) *
          MathUtils.smoothstep(patch, SHRUB_CLUSTER_FROM, SHRUB_CLUSTER_TO);

        landCover.forest[i] =
          Math.max(forestPatch, shrubs) * (1 - rock) * (1 - snow) * (1 - hydrology.rivers[i]);
        landCover.rock[i] = rock;
        landCover.snow[i] = snow;
        landCover.alpine[i] = alpine;
        landCover.conifer[i] = MathUtils.smoothstep(altitude, CONIFER_START, CONIFER_FULL);
      }
    }

    return landCover;
  }

  private colorize(scale: AltitudeScale, landscape: Landscape): LayerImage {
    const { size, elevation: source } = this.source;
    const { variation } = this.params;
    const { lakeLevels } = landscape.hydrology;
    const spotNoise = createUnitNoise(this.seed + SPOT_SEED, size, SPOT_FREQUENCY, SPOT_OCTAVES);
    const treeElevation = this.params.treeHeight * scale.elevationPerMetre;
    const darkTarnDepth = DARK_TARN_DEPTH * scale.elevationPerMetre;
    const elevation = new Float32Array(source);
    const color = new Uint8ClampedArray(source.length * 3);
    const pixel: Pixel = [0, 0, 0];

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = x + y * size;
        const relativeHeight = (source[i] - scale.min) / scale.range;
        const spot = spotNoise(x, y);

        if (relativeHeight < scale.waterThreshold) {
          elevation[i] = scale.waterLevel;
          paintWater(pixel, SHALLOW_WATER, 1 - relativeHeight / scale.waterThreshold);
        } else if (source[i] < lakeLevels[i]) {
          elevation[i] = lakeLevels[i];
          paintWater(pixel, SHALLOW_TARN, Math.min((lakeLevels[i] - source[i]) / darkTarnDepth, 1));
        } else {
          paintLand(pixel, landscape, i, spot, variation);
          elevation[i] += landscape.canopy.height[i] * treeElevation;
        }

        writePixel(color, i, pixel, 1 + (spot - NOISE_CENTER) * variation * BRIGHTNESS_JITTER);
      }
    }

    return layerImage('Vegetation Color Result', size, elevation, color);
  }
}

function mapHydrology(elevation: Float32Array, size: number, settings: HydrologySettings) {
  const resolution = Math.min(FLOW_RESOLUTION, size);
  const cellCount = resolution * resolution;
  const heights = downsample(elevation, size, resolution);
  const routing = routeDrainage(heights, resolution, (cell) => heights[cell] < settings.waterLevel);
  const flow = accumulateFlow(
    routing,
    resolution,
    FLOW_CONVERGENCE,
    settings.gullyCatchment * cellCount,
  );
  const lakeLevels = findLakes(
    routing,
    resolution,
    settings.lakeDepth,
    settings.lakeArea * cellCount,
    settings.lakeMaxArea * cellCount,
  );
  const traceAtFullSize = (catchment: number, radius: number, growth: number) =>
    upsampleBilinear(
      traceChannels(flow, resolution, catchment * cellCount, radius, growth),
      resolution,
      size,
    );

  return {
    gullies: traceAtFullSize(settings.gullyCatchment, GULLY_RADIUS, 0),
    rivers: traceAtFullSize(settings.riverCatchment, RIVER_RADIUS, RIVER_GROWTH),
    lakeLevels: upsampleLakeLevels(lakeLevels, resolution, elevation, size),
  };
}

function traceChannels(
  flow: Float32Array,
  size: number,
  threshold: number,
  baseRadius: number,
  growth: number,
) {
  const channels = new Float32Array(size * size);
  const widening = Math.log(CHANNEL_WIDENING);

  for (let cell = 0; cell < flow.length; cell++) {
    if (flow[cell] < threshold) {
      continue;
    }
    const strength = Math.log(flow[cell] / threshold) / widening;
    const radius = Math.min(baseRadius + strength * growth, MAX_CHANNEL_RADIUS);
    stampDisc(channels, size, cell, radius, MathUtils.smoothstep(strength, 0, 1));
  }

  return channels;
}

function stampDisc(
  target: Float32Array,
  size: number,
  center: number,
  radius: number,
  intensity: number,
) {
  const x = center % size;
  const y = (center - x) / size;
  const extent = Math.ceil(radius + CHANNEL_EDGE_SOFTNESS);

  for (let ny = Math.max(0, y - extent); ny <= Math.min(size - 1, y + extent); ny++) {
    for (let nx = Math.max(0, x - extent); nx <= Math.min(size - 1, x + extent); nx++) {
      const distance = Math.sqrt((nx - x) ** 2 + (ny - y) ** 2);
      const edge =
        1 -
        MathUtils.smoothstep(
          distance,
          radius - CHANNEL_EDGE_SOFTNESS,
          radius + CHANNEL_EDGE_SOFTNESS,
        );
      const cell = nx + ny * size;
      target[cell] = Math.max(target[cell], intensity * edge);
    }
  }
}

function upsampleLakeLevels(
  levels: Float32Array,
  resolution: number,
  elevation: Float32Array,
  size: number,
) {
  const stride = (size - 1) / (resolution - 1);
  const lakeLevels = new Float32Array(size * size).fill(NO_LAKE);

  for (let y = 0; y < size; y++) {
    const top = Math.min(Math.floor(y / stride), resolution - 2);
    for (let x = 0; x < size; x++) {
      const left = Math.min(Math.floor(x / stride), resolution - 2);
      const level = highestLevelAround(levels, resolution, left, top);
      if (elevation[x + y * size] < level) {
        lakeLevels[x + y * size] = level;
      }
    }
  }

  return lakeLevels;
}

function highestLevelAround(levels: Float32Array, resolution: number, left: number, top: number) {
  return Math.max(
    levels[left + top * resolution],
    levels[left + 1 + top * resolution],
    levels[left + (top + 1) * resolution],
    levels[left + 1 + (top + 1) * resolution],
  );
}

function plantTrees(size: number, treeSize: number, seed: number, landCover: LandCover): Canopy {
  const cells = Math.ceil(size / treeSize);
  const trees = scatterTrees(size, treeSize, cells, seed, landCover);
  const height = new Float32Array(size * size);
  const tree = new Int32Array(size * size).fill(NO_TREE);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tallest = findTallestTree(trees, cells, treeSize, x, y);
      if (tallest !== NO_TREE) {
        tree[x + y * size] = tallest;
        height[x + y * size] = crownHeightAt(trees, tallest, x, y);
      }
    }
  }

  return { height, tree, trees };
}

function scatterTrees(
  size: number,
  treeSize: number,
  cells: number,
  seed: number,
  landCover: LandCover,
) {
  const random = new Srand(seed);
  const trees = new Float32Array(cells * cells * TREE_STRIDE);

  for (let cell = 0; cell < cells * cells; cell++) {
    const x = ((cell % cells) + random.random()) * treeSize;
    const y = (Math.floor(cell / cells) + random.random()) * treeSize;
    const growth = MIN_TREE_GROWTH + random.random() * (1 - MIN_TREE_GROWTH);
    const survival = random.random();
    const tint = random.random();
    const species = random.random();
    const pixel = Math.min(Math.round(x), size - 1) + Math.min(Math.round(y), size - 1) * size;
    const alpine = landCover.alpine[pixel];
    const tree = cell * TREE_STRIDE;

    trees[tree + TREE_X] = x;
    trees[tree + TREE_Y] = y;
    trees[tree + TREE_RADIUS_SQUARED] =
      (CROWN_RADIUS * treeSize * growth * (1 - TREE_LINE_CROWN_SHRINK * alpine)) ** 2;
    trees[tree + TREE_HEIGHT] =
      survival < landCover.forest[pixel] ? growth * (1 - TREE_LINE_STUNTING * alpine) : 0;
    trees[tree + TREE_TINT] = tint;
    trees[tree + TREE_CONIFER] = species < landCover.conifer[pixel] ? 1 : 0;
  }

  return trees;
}

function findTallestTree(
  trees: Float32Array,
  cells: number,
  treeSize: number,
  x: number,
  y: number,
) {
  const cellX = Math.floor(x / treeSize);
  const cellY = Math.floor(y / treeSize);
  let tallest = 0;
  let tallestTree = NO_TREE;

  for (let ny = Math.max(0, cellY - 1); ny <= Math.min(cells - 1, cellY + 1); ny++) {
    for (let nx = Math.max(0, cellX - 1); nx <= Math.min(cells - 1, cellX + 1); nx++) {
      const candidate = (ny * cells + nx) * TREE_STRIDE;
      const crown = crownHeightAt(trees, candidate, x, y);
      if (crown > tallest) {
        tallest = crown;
        tallestTree = candidate;
      }
    }
  }

  return tallestTree;
}

function crownHeightAt(trees: Float32Array, tree: number, x: number, y: number) {
  const treeHeight = trees[tree + TREE_HEIGHT];
  if (treeHeight === 0) {
    return 0;
  }
  const dx = x - trees[tree + TREE_X];
  const dy = y - trees[tree + TREE_Y];
  const relativeDistanceSquared = (dx * dx + dy * dy) / trees[tree + TREE_RADIUS_SQUARED];
  if (relativeDistanceSquared >= 1) {
    return 0;
  }
  const profile = trees[tree + TREE_CONIFER]
    ? 1 - Math.sqrt(relativeDistanceSquared)
    : Math.sqrt(1 - relativeDistanceSquared);
  return profile * treeHeight;
}

function paintLand(
  pixel: Pixel,
  { hydrology, landCover, canopy }: Landscape,
  i: number,
  spot: number,
  variation: number,
) {
  const gully = hydrology.gullies[i];
  const swatchMix =
    MathUtils.smoothstep(spot, NOISE_CENTER - SPOT_EDGE, NOISE_CENTER + SPOT_EDGE) * variation;
  const rock = breakIntoPatches(landCover.rock[i], spot, ROCK_BREAKUP, ROCK_PATCH_SOFTNESS);
  const snow = breakIntoPatches(
    landCover.snow[i] * (1 + gully * SNOW_IN_GULLIES),
    spot,
    SNOW_BREAKUP,
    SNOW_PATCH_SOFTNESS,
  );

  paintSwatch(pixel, VALLEY_MEADOW, swatchMix, 1);
  paintSwatch(pixel, ALPINE_MEADOW, swatchMix, landCover.alpine[i]);
  paintSwatch(pixel, FOREST_FLOOR, swatchMix, landCover.forest[i]);
  paintSwatch(pixel, ROCK, swatchMix, rock);
  paintColor(pixel, GULLY, gully * GULLY_STRENGTH * MathUtils.lerp(GULLY_ON_MEADOW, 1, rock));
  paintSwatch(pixel, SNOW, swatchMix, snow);
  paintColor(pixel, RIVER, hydrology.rivers[i]);
  paintCrown(pixel, canopy, i, variation);
}

function breakIntoPatches(cover: number, spot: number, breakup: number, softness: number) {
  return MathUtils.smoothstep(
    cover + (spot - NOISE_CENTER) * breakup,
    NOISE_CENTER - softness,
    NOISE_CENTER + softness,
  );
}

function paintCrown(pixel: Pixel, { height, tree, trees }: Canopy, i: number, variation: number) {
  const crown = tree[i];
  if (crown === NO_TREE) {
    return;
  }
  const swatch = trees[crown + TREE_CONIFER] ? CONIFER : DECIDUOUS;
  const top = height[i] / trees[crown + TREE_HEIGHT];
  paintSwatch(pixel, swatch, trees[crown + TREE_TINT] * variation, 1);
  const shade = 1 - CROWN_EDGE_SHADE * (1 - top);
  pixel[0] *= shade;
  pixel[1] *= shade;
  pixel[2] *= shade;
}

function paintWater(pixel: Pixel, shallow: RGB, darkness: number) {
  paintColor(pixel, shallow, 1);
  paintColor(pixel, DEEP_WATER, darkness);
}

function paintSwatch(pixel: Pixel, { base, spot }: Swatch, spotMix: number, amount: number) {
  for (let c = 0; c < 3; c++) {
    const value = base[c] + (spot[c] - base[c]) * spotMix;
    pixel[c] += (value - pixel[c]) * amount;
  }
}

function paintColor(pixel: Pixel, color: RGB, amount: number) {
  for (let c = 0; c < 3; c++) {
    pixel[c] += (color[c] - pixel[c]) * amount;
  }
}

function writePixel(color: Uint8ClampedArray, i: number, pixel: Pixel, brightness: number) {
  color[i * 3] = pixel[0] * brightness;
  color[i * 3 + 1] = pixel[1] * brightness;
  color[i * 3 + 2] = pixel[2] * brightness;
}

function slopeAt(elevation: Float32Array, size: number, x: number, y: number) {
  const left = x > 0 ? x - 1 : x;
  const right = x < size - 1 ? x + 1 : x;
  const up = y > 0 ? y - 1 : y;
  const down = y < size - 1 ? y + 1 : y;
  const dx = (elevation[right + y * size] - elevation[left + y * size]) / (right - left);
  const dy = (elevation[x + down * size] - elevation[x + up * size]) / (down - up);
  return Math.sqrt(dx * dx + dy * dy) * ELEVATION_TO_MAP_HEIGHT * (size - 1);
}

function tanDegrees(degrees: number) {
  return Math.tan(MathUtils.degToRad(MathUtils.clamp(degrees, 0, MAX_SLOPE_DEGREES)));
}

function createUnitNoise(seed: number, size: number, frequency: number, octaves: number) {
  const noise = createNoiseField(seed, {
    frequency: frequency / (size - 1),
    count: octaves,
    lacunarity: 2,
    gain: 0.5,
  });
  return (x: number, y: number) =>
    MathUtils.clamp(NOISE_CENTER + noise(x, y) * NOISE_CONTRAST, 0, 1);
}
