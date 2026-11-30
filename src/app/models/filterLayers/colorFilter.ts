import { MathUtils } from 'three';
import { RGB, writeMixedColor } from '../drawing';
import { FilterLayer } from '../layer';
import { layerImage, valueRange } from '../layerImage';
import { numberParam } from '../parameterSpec';

const DEEP_WATER: RGB = [13, 31, 102];
const SHALLOW_WATER: RGB = [51, 102, 179];
const GRASS: RGB = [51, 77, 0];
const FOREST: RGB = [26, 77, 26];
const ROCK: RGB = [153, 128, 128];
const SNOW: RGB = [255, 255, 255];

const parameters = {
  water: numberParam('Water Threshold', 0.2, 0, 1, 0.01),
  grass: numberParam('Grass Threshold', 0.25, 0, 1, 0.01),
  forest: numberParam('Forest Threshold', 0.55, 0, 1, 0.01),
  rock: numberParam('Rock Threshold', 0.75, 0, 1, 0.01),
};

export class ColorFilter extends FilterLayer<typeof parameters> {
  static readonly type = 'linear-color';
  static readonly label = 'Linear Color Filter';
  static readonly parameters = parameters;

  render() {
    const { size, elevation: sourceElevation } = this.source;
    const { min, max } = valueRange(sourceElevation);
    const range = max - min || 1;
    const { water } = this.params;
    const waterLevel = min + water * range;

    const elevation = new Float32Array(sourceElevation);
    const color = new Uint8ClampedArray(sourceElevation.length * 3);

    for (let i = 0; i < sourceElevation.length; i++) {
      const relative = (sourceElevation[i] - min) / range;
      const target = i * 3;

      if (relative < water) {
        elevation[i] = waterLevel;
        writeMixedColor(color, target, SHALLOW_WATER, DEEP_WATER, 1 - relative / water);
      } else {
        this.writeLandColor(color, target, relative);
      }
    }

    return layerImage('Color Filter Result', size, elevation, color);
  }

  private writeLandColor(color: Uint8ClampedArray, target: number, relative: number) {
    const { grass, forest, rock } = this.params;
    if (relative < grass) {
      color.set(GRASS, target);
    } else if (relative < forest) {
      writeMixedColor(color, target, GRASS, FOREST, MathUtils.inverseLerp(grass, forest, relative));
    } else if (relative < rock) {
      writeMixedColor(color, target, FOREST, ROCK, MathUtils.inverseLerp(forest, rock, relative));
    } else {
      writeMixedColor(color, target, ROCK, SNOW, MathUtils.inverseLerp(rock, 1, relative));
    }
  }
}
