import Srand from 'seeded-rand';
import { BaseLayer, ProgressReporter } from '../layer';
import { layerImage } from '../layerImage';
import { fbm, Octaves } from '../noise';
import { numberParam } from '../parameterSpec';
import { ELEVATION_TO_MAP_HEIGHT, SIZE } from '../terrain';

const OFFSET_RANGE = 1000;

const parameters = {
  frequency: numberParam('Frequency', 3, 0.5, 20, 0.5),
  amplitude: numberParam('Amplitude', 0.125, 0, 1, 0.005),
  octaves: numberParam('Octaves', 3, 1, 8, 1),
  lacunarity: numberParam('Lacunarity', 2, 1, 4, 0.1),
  gain: numberParam('Gain', 0.1, 0, 1, 0.01),
};

export class FractalNoise extends BaseLayer<typeof parameters> {
  static readonly type = 'fractal-noise';
  static readonly label = 'Fractal Noise';
  static readonly parameters = parameters;

  render(report: ProgressReporter) {
    const { frequency, amplitude, octaves: count, lacunarity, gain } = this.params;
    const octaves: Octaves = { frequency, count, lacunarity, gain };
    const random = new Srand(this.seed);
    const offsetX = random.random() * OFFSET_RANGE;
    const offsetY = random.random() * OFFSET_RANGE;
    const elevation = new Float32Array(SIZE * SIZE);

    for (let row = 0; row < SIZE; row++) {
      report(row / SIZE);
      const y = row / (SIZE - 1) + offsetY;
      for (let col = 0; col < SIZE; col++) {
        const x = col / (SIZE - 1) + offsetX;
        const mapHeight = fbm(x, y, octaves) * amplitude * 0.5 + 0.5;
        elevation[col + row * SIZE] = mapHeight / ELEVATION_TO_MAP_HEIGHT;
      }
    }

    return layerImage(FractalNoise.label, SIZE, elevation);
  }
}
