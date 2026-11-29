import Srand from 'seeded-rand';
import { MathUtils } from 'three';
import { RGB } from '../drawing';
import { FilterLayer, ProgressReporter } from '../layer';
import { layerImage, valueRange } from '../layerImage';
import { numberParam } from '../parameterSpec';

const DEEP_WATER: RGB = [13, 31, 102];
const SHALLOW_WATER: RGB = [51, 102, 179];
const GRASS: RGB = [51, 77, 0];
const FOREST: RGB = [26, 77, 26];
const ROCK: RGB = [153, 128, 128];
const SNOW: RGB = [255, 255, 255];
const CANOPY_PROGRESS_SHARE = 0.8;

//Width (in relative elevation) over which the canopy fades in/out at the forest borders.
const FOREST_FADE = 0.03;
// Crown radius relative to the tree grid cell size. (max 1)
const CROWN_RADIUS = 0.5;
// Minimum random height factor of a single tree (max 1).
const MIN_TREE_HEIGHT = 0.7;
// How much darker the gaps between crowns are compared to the crown tops.
const CANOPY_SHADE = 0.4;

const parameters = {
  water: numberParam('Water Threshold', 0.2, 0, 1, 0.01),
  grass: numberParam('Grass Threshold', 0.25, 0, 1, 0.01),
  forest: numberParam('Forest Threshold', 0.55, 0, 1, 0.01),
  rock: numberParam('Rock Threshold', 0.75, 0, 1, 0.01),
  treeSize: numberParam('Tree Size', 6, 2, 20, 1),
  treeHeight: numberParam('Tree Height', 0.01, 0, 0.05, 0.001),
};

export class ColorFilter extends FilterLayer<typeof parameters> {
  static readonly type = 'linear-color';
  static readonly label = 'Linear Color Filter';
  static readonly parameters = parameters;

  render(report: ProgressReporter) {
    return this.colorize(this.generateCanopy(report));
  }

  override renderLayers(report: ProgressReporter) {
    const canopy = this.generateCanopy(report);
    return [layerImage('Forest Canopy', this.source.size, canopy), this.colorize(canopy)];
  }

  private generateCanopy(report: ProgressReporter) {
    const canopy = generateCanopy(this.source.size, this.params.treeSize, this.seed);
    report(CANOPY_PROGRESS_SHARE);
    return canopy;
  }

  private colorize(canopy: Float32Array) {
    const { size, elevation: sourceElevation } = this.source;
    const { min, max } = valueRange(sourceElevation);
    const range = max - min || 1;
    const { water, grass, forest } = this.params;
    const waterLevel = min + water * range;
    const treeHeight = this.params.treeHeight * range;

    const elevation = new Float32Array(sourceElevation);
    const color = new Uint8ClampedArray(sourceElevation.length * 3);

    for (let i = 0; i < sourceElevation.length; i++) {
      const relative = (sourceElevation[i] - min) / range;
      const target = i * 3;

      if (relative < water) {
        elevation[i] = waterLevel;
        writeLerp(color, target, SHALLOW_WATER, DEEP_WATER, 1 - relative / water);
        continue;
      }

      this.writeLandColor(color, target, relative);

      const forestMask =
        MathUtils.smoothstep(relative, grass, grass + FOREST_FADE) *
        (1 - MathUtils.smoothstep(relative, forest - FOREST_FADE, forest));
      if (forestMask > 0) {
        const crown = canopy[i];
        elevation[i] += forestMask * crown * treeHeight;
        const shade = 1 - forestMask * CANOPY_SHADE * (1 - crown);
        color[target] *= shade;
        color[target + 1] *= shade;
        color[target + 2] *= shade;
      }
    }

    return layerImage('Color Filter Result', size, elevation, color);
  }

  private writeLandColor(color: Uint8ClampedArray, target: number, relative: number) {
    const { grass, forest, rock } = this.params;
    if (relative < grass) {
      color.set(GRASS, target);
    } else if (relative < forest) {
      writeLerp(color, target, GRASS, FOREST, MathUtils.inverseLerp(grass, forest, relative));
    } else if (relative < rock) {
      writeLerp(color, target, FOREST, ROCK, MathUtils.inverseLerp(forest, rock, relative));
    } else {
      writeLerp(color, target, ROCK, SNOW, MathUtils.inverseLerp(rock, 1, relative));
    }
  }
}

function generateCanopy(size: number, treeSize: number, seed: number) {
  const cells = Math.ceil(size / treeSize);
  const random = new Srand(seed);
  const trees = new Float32Array(cells * cells * 3);
  for (let cell = 0; cell < cells * cells; cell++) {
    const cellX = cell % cells;
    const cellY = Math.floor(cell / cells);
    trees[cell * 3] = (cellX + random.random()) * treeSize;
    trees[cell * 3 + 1] = (cellY + random.random()) * treeSize;
    trees[cell * 3 + 2] = MIN_TREE_HEIGHT + random.random() * (1 - MIN_TREE_HEIGHT);
  }

  const radiusSquared = (CROWN_RADIUS * treeSize) ** 2;
  const canopy = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const cellY = Math.floor(y / treeSize);
    for (let x = 0; x < size; x++) {
      const cellX = Math.floor(x / treeSize);
      let crown = 0;
      for (let ny = Math.max(0, cellY - 1); ny <= Math.min(cells - 1, cellY + 1); ny++) {
        for (let nx = Math.max(0, cellX - 1); nx <= Math.min(cells - 1, cellX + 1); nx++) {
          const tree = (ny * cells + nx) * 3;
          const dx = x - trees[tree];
          const dy = y - trees[tree + 1];
          const dome = 1 - (dx * dx + dy * dy) / radiusSquared;
          if (dome > 0) {
            crown = Math.max(crown, dome * trees[tree + 2]);
          }
        }
      }
      canopy[y * size + x] = crown;
    }
  }
  return canopy;
}

function writeLerp(target: Uint8ClampedArray, offset: number, from: RGB, to: RGB, t: number) {
  target[offset] = from[0] + (to[0] - from[0]) * t;
  target[offset + 1] = from[1] + (to[1] - from[1]) * t;
  target[offset + 2] = from[2] + (to[2] - from[2]) * t;
}
