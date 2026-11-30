import Srand from 'seeded-rand';
import { MathUtils, Vector2 } from 'three';
import { BaseLayer, ProgressReporter } from '../layer';
import { LayerImage, layerImage } from '../layerImage';
import { numberParam } from '../parameterSpec';
import { SIZE, UNIT_TO_ELEVATION } from '../terrain';

const parameters = {
  frequency: numberParam('Frequency', 6, 1, 100, 1),
  amplitude: numberParam('Amplitude', 1.5, 0, 10, 0.1),
  lacunarity: numberParam('Lacunarity', 2, 0, 5, 1),
  persistence: numberParam('Persistence', 0.5, 0, 1, 0.01),
  octaves: numberParam('Octaves', 8, 1, 8, 1),
};

export class PerlinNoise extends BaseLayer<typeof parameters> {
  static readonly type = 'perlin-noise';
  static readonly label = 'Layered Perlin Noise';
  static readonly parameters = parameters;

  render(report: ProgressReporter) {
    const layers = this.renderLayers(report);
    const elevation = new Float32Array(SIZE * SIZE);

    for (let i = 0; i < SIZE * SIZE; i++) {
      let sum = 0;
      for (const layer of layers) {
        sum += layer.elevation[i];
      }
      elevation[i] = sum;
    }

    return layerImage('Layered Perlin', SIZE, elevation);
  }

  override renderLayers(report: ProgressReporter) {
    const { octaves, lacunarity, persistence } = this.params;
    let { frequency, amplitude } = this.params;
    const layers: LayerImage[] = [];

    for (let octave = 0; octave < octaves; octave++) {
      const reportOctave = (fraction: number) => report((octave + fraction) / octaves);
      layers.push(this.generatePerlinLayer(frequency, amplitude, octave, reportOctave));
      frequency *= lacunarity;
      amplitude *= persistence;
    }

    return layers;
  }

  private generatePerlinLayer(
    frequency: number,
    amplitude: number,
    octave: number,
    report: ProgressReporter,
  ): LayerImage {
    const elevation = new Float32Array(SIZE * SIZE);
    const vectors = this.generateVectors(frequency);

    for (let y = 0; y < SIZE; y++) {
      report(y / SIZE);
      for (let x = 0; x < SIZE; x++) {
        elevation[y * SIZE + x] =
          this.perlin(x, y, vectors, frequency, amplitude) * UNIT_TO_ELEVATION;
      }
    }

    return layerImage(`Octave ${octave + 1}`, SIZE, elevation);
  }

  private perlin(
    x: number,
    y: number,
    vectors: Vector2[],
    frequency: number,
    amplitude: number,
  ): number {
    const cellSize = SIZE / frequency;

    const cx = Math.floor(x / cellSize);
    const cy = Math.floor(y / cellSize);

    const x0 = cx * cellSize;
    const y0 = cy * cellSize;
    const x1 = (cx + 1) * cellSize;
    const y1 = (cy + 1) * cellSize;

    //Relative positions of the points coordinates
    const xf = (x - x0) / (x1 - x0);
    const yf = (y - y0) / (y1 - y0);

    //Vectors from corner of square to point
    const right = xf - 1;
    const below = yf - 1;

    //Random vectors at corners of square
    const ul = vectors[(frequency + 1) * cy + cx];
    const ur = vectors[(frequency + 1) * cy + cx + 1];
    const ll = vectors[(frequency + 1) * (cy + 1) + cx];
    const lr = vectors[(frequency + 1) * (cy + 1) + cx + 1];

    //Dot products
    const tlul = xf * ul.x + yf * ul.y;
    const trur = right * ur.x + yf * ur.y;
    const blll = xf * ll.x + below * ll.y;
    const brlr = right * lr.x + below * lr.y;

    const u = MathUtils.smootherstep(xf, 0, 1);
    const v = MathUtils.smootherstep(yf, 0, 1);

    const top = MathUtils.lerp(tlul, trur, u);
    const bottom = MathUtils.lerp(blll, brlr, u);
    return (MathUtils.lerp(top, bottom, v) + 1) * amplitude;
  }

  private generateVectors(frequency: number): Vector2[] {
    const gridSize = (frequency + 1) ** 2;
    const vectors: Vector2[] = [];
    const random = new Srand(this.seed);

    for (let i = 0; i < gridSize; i++) {
      const angle = random.random() * Math.PI * 2;
      vectors[i] = new Vector2(Math.cos(angle), Math.sin(angle));
    }

    return vectors;
  }
}
