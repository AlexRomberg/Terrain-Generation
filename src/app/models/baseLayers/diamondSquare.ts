import Srand, { SrandInstance } from 'seeded-rand';
import { ColorImage, colorImage, drawLine, drawPixel, paintGray, RGB } from '../drawing';
import { BaseLayer, ProgressReporter, scaleReport } from '../layer';
import { layerImage, ValueRange, valueRange } from '../layerImage';
import { numberParam } from '../parameterSpec';
import { SIZE, UNIT_TO_ELEVATION } from '../terrain';

type Phase = 'Diamond' | 'Square';
type Points = Float64Array[];

interface PhaseRecord {
  phase: Phase;
  pass: number;
  step: number;
}

const VISUALIZED_PASSES = 4;
const NEW_POINT_COLOR: RGB = [255, 0, 0];
const EARLIER_POINT_COLOR: RGB = [0, 120, 255];
const LINE_WIDTH = 6;
const NEW_POINT_WIDTH = 32;
const EARLIER_POINT_WIDTH = 24;
const DIAMOND_NEIGHBOURS = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const SQUARE_NEIGHBOURS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];
const LAYER_PROGRESS_SHARE = 0.6;
const PROGRESS_POINT_INTERVAL = 0x10000;

const parameters = {
  cornerTL: numberParam('Top Left Corner', 1, -1, 1, 0.1),
  cornerTR: numberParam('Top Right Corner', -1, -1, 1, 0.1),
  cornerBL: numberParam('Bottom Left Corner', 0, -1, 1, 0.1),
  cornerBR: numberParam('Bottom Right Corner', 1, -1, 1, 0.1),
  scale: numberParam('Scale', 1, 0, 10, 0.1),
  smoothness: numberParam('Smoothness', 1, 0, 2, 0.1),
};

export class DiamondSquare extends BaseLayer<typeof parameters> {
  static readonly type = 'diamond-square';
  static readonly label = 'Diamond Square';
  static readonly parameters = parameters;

  render(report: ProgressReporter) {
    return this.toImage(this.heights(this.runDiamondSquare(report)));
  }

  override renderLayers(report: ProgressReporter) {
    const phases: PhaseRecord[] = [];
    const points = this.runDiamondSquare(
      scaleReport(report, 0, LAYER_PROGRESS_SHARE),
      (phase, pass, step) => {
        if (pass <= VISUALIZED_PASSES) {
          phases.push({ phase, pass, step });
        }
      },
    );
    const heights = this.heights(points);
    const heightRange = valueRange(heights);
    const terrain = this.toImage(heights);
    const reportPhase = scaleReport(report, LAYER_PROGRESS_SHARE, 1);

    const images = phases.map((record, index) => {
      reportPhase(index / phases.length);
      return this.renderPhase(points, record, terrain.elevation, heightRange);
    });

    return [...images, terrain];
  }

  private toImage(heights: Float32Array) {
    return layerImage(
      DiamondSquare.label,
      SIZE,
      heights.map((height) => height * UNIT_TO_ELEVATION),
    );
  }

  private heights(points: Points) {
    const heights = new Float32Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        heights[y * SIZE + x] = points[x][y];
      }
    }
    return heights;
  }

  private renderPhase(
    points: Points,
    { phase, pass, step }: PhaseRecord,
    elevation: Float32Array,
    heightRange: ValueRange,
  ) {
    const image = colorImage(`Pass ${pass}: ${phase}`, SIZE, elevation);
    const distance = Math.floor(step / 2);
    const neighbours = phase === 'Diamond' ? DIAMOND_NEIGHBOURS : SQUARE_NEIGHBOURS;
    const visitNewPoints = (visit: (x: number, y: number) => void) =>
      phase === 'Diamond'
        ? this.forEachDiamondPoint(step, visit)
        : this.forEachSquarePoint(step, visit);

    this.fillNearestHeights(points, image, phase, step, heightRange);

    visitNewPoints((x, y) => {
      for (const [dx, dy] of neighbours) {
        const neighbourX = x + dx * distance;
        const neighbourY = y + dy * distance;
        if (neighbourX < 0 || neighbourX >= SIZE || neighbourY < 0 || neighbourY >= SIZE) {
          continue;
        }
        drawLine(image, x, y, neighbourX, neighbourY, {
          color: NEW_POINT_COLOR,
          strokeWidth: LINE_WIDTH,
        });
        drawPixel(image, neighbourX, neighbourY, {
          color: EARLIER_POINT_COLOR,
          strokeWidth: EARLIER_POINT_WIDTH,
        });
      }
    });
    visitNewPoints((x, y) =>
      drawPixel(image, x, y, { color: NEW_POINT_COLOR, strokeWidth: NEW_POINT_WIDTH }),
    );

    return image;
  }

  private fillNearestHeights(
    points: Points,
    image: ColorImage,
    phase: Phase,
    step: number,
    { min, max }: ValueRange,
  ) {
    const halfStep = Math.floor(step / 2);
    const spacing = phase === 'Square' ? halfStep : step;
    const range = max - min || 1;

    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let nearestX = Math.round(x / spacing) * spacing;
        let nearestY = Math.round(y / spacing) * spacing;

        //After the diamond phase, the centers of the squares are computed as well
        if (phase === 'Diamond') {
          const centerX = Math.min(Math.floor(x / step) * step + halfStep, SIZE - 1 - halfStep);
          const centerY = Math.min(Math.floor(y / step) * step + halfStep, SIZE - 1 - halfStep);
          if ((x - centerX) ** 2 + (y - centerY) ** 2 < (x - nearestX) ** 2 + (y - nearestY) ** 2) {
            nearestX = centerX;
            nearestY = centerY;
          }
        }

        paintGray(image, y * SIZE + x, ((points[nearestX][nearestY] - min) / range) * 255);
      }
    }
  }

  private runDiamondSquare(
    report: ProgressReporter,
    onPhase?: (phase: Phase, pass: number, step: number) => void,
  ): Points {
    const random = new Srand(this.seed);
    const points: Points = Array.from({ length: SIZE }, () => new Float64Array(SIZE));
    const total = SIZE * SIZE;
    let visited = 0;
    const tick = () => {
      if (++visited % PROGRESS_POINT_INTERVAL === 0) {
        report(visited / total);
      }
    };

    points[0][0] = this.params.cornerTL;
    points[0][SIZE - 1] = this.params.cornerBL;
    points[SIZE - 1][0] = this.params.cornerTR;
    points[SIZE - 1][SIZE - 1] = this.params.cornerBR;

    let step = SIZE - 1;
    let scale = this.params.scale;
    let pass = 1;

    while (step > 1) {
      const currentStep = step;
      const currentScale = scale;

      //Diamond
      this.forEachDiamondPoint(currentStep, (x, y) => {
        this.diamondStep(points, currentStep, currentScale, x, y, random);
        tick();
      });
      onPhase?.('Diamond', pass, currentStep);

      //Square
      this.forEachSquarePoint(currentStep, (x, y) => {
        this.squareStep(points, currentStep, currentScale, x, y, random);
        tick();
      });
      onPhase?.('Square', pass, currentStep);

      //Update step & scale
      step = Math.floor(step / 2);
      scale *= Math.pow(2, -this.params.smoothness);
      pass++;
    }

    return points;
  }

  private forEachDiamondPoint(step: number, visit: (x: number, y: number) => void) {
    const halfStep = Math.floor(step / 2);
    for (let x = halfStep; x < SIZE; x += step) {
      for (let y = halfStep; y < SIZE; y += step) {
        visit(x, y);
      }
    }
  }

  private forEachSquarePoint(step: number, visit: (x: number, y: number) => void) {
    const halfStep = Math.floor(step / 2);
    for (let x = 0; x < SIZE; x += halfStep) {
      for (let y = (x + halfStep) % step; y < SIZE; y += step) {
        visit(x, y);
      }
    }
  }

  private diamondStep(
    points: Points,
    step: number,
    scale: number,
    x: number,
    y: number,
    random: SrandInstance,
  ) {
    const distance = Math.floor(step / 2);

    const corners = [
      points[x - distance]?.[y - distance],
      points[x - distance]?.[y + distance],
      points[x + distance]?.[y - distance],
      points[x + distance]?.[y + distance],
    ];

    points[x][y] = this.averageOf(corners) + (random.random() * 2 - 1) * scale;
  }

  private squareStep(
    points: Points,
    step: number,
    scale: number,
    x: number,
    y: number,
    random: SrandInstance,
  ) {
    const distance = Math.floor(step / 2);

    const corners = [
      points[x]?.[y - distance],
      points[x]?.[y + distance],
      points[x - distance]?.[y],
      points[x + distance]?.[y],
    ];

    points[x][y] = this.averageOf(corners) + (random.random() * 2 - 1) * scale;
  }

  private averageOf(values: (number | undefined)[]) {
    const valid = values.filter((value) => value !== undefined);
    return valid.reduce((sum, value) => sum + value, 0) / valid.length;
  }
}
