import { FilterLayer, ProgressReporter } from '../layer';
import { layerImage } from '../layerImage';
import { selectParam, textParam } from '../parameterSpec';
import { SIZE, UNIT_TO_ELEVATION } from '../terrain';

type ElevationFunction = (x: number, y: number) => number;

const MATH_NAMES = Object.getOwnPropertyNames(Math).join(', ');

const COMBINE_MODES = {
  add: (elevation: number, value: number) => elevation + value,
  average: (elevation: number, value: number) => (elevation + value) / 2,
};

type CombineMode = keyof typeof COMBINE_MODES;

const parameters = {
  expression: textParam('f(x, y) =', '(1 - x) * 2', validateExpression),
  mode: selectParam<CombineMode>('Apply as', 'add', [
    { value: 'add', label: 'Add' },
    { value: 'average', label: 'Average' },
  ]),
};

export class FunctionFilter extends FilterLayer<typeof parameters> {
  static readonly type = 'function';
  static readonly label = 'Function';
  static readonly parameters = parameters;

  render(report: ProgressReporter) {
    const field = this.elevationField(report);
    if (!field) {
      return this.source;
    }

    const combine = COMBINE_MODES[this.params.mode];
    const elevation = this.source.elevation.map((value, index) =>
      combine(value, field.elevation[index]),
    );
    return layerImage('Function Result', this.source.size, elevation, this.source.color);
  }

  override renderLayers(report: ProgressReporter) {
    const field = this.elevationField(report);
    return field ? [field] : [];
  }

  private elevationField(report: ProgressReporter) {
    const { expression } = this.params;
    try {
      const elevation = sampleElevation(compileExpression(expression), report);
      return layerImage(`f(x, y) = ${expression}`, SIZE, elevation);
    } catch {
      return undefined;
    }
  }
}

function validateExpression(expression: string) {
  try {
    compileExpression(expression);
    return undefined;
  } catch (error) {
    return String(error);
  }
}

function compileExpression(expression: string) {
  const elevationAt = new Function(
    'x',
    'y',
    `const { ${MATH_NAMES} } = Math; return (${expression});`,
  ) as ElevationFunction;
  if (typeof elevationAt(0, 0) !== 'number') {
    throw new Error('The function has to return a number');
  }
  return elevationAt;
}

function sampleElevation(elevationAt: ElevationFunction, report: ProgressReporter) {
  const elevation = new Float32Array(SIZE * SIZE);
  for (let row = 0; row < SIZE; row++) {
    report(row / SIZE);
    const y = (row / (SIZE - 1)) * 2 - 1;
    for (let col = 0; col < SIZE; col++) {
      const x = (col / (SIZE - 1)) * 2 - 1;
      const value = elevationAt(x, y);
      elevation[row * SIZE + col] = Number.isFinite(value) ? value * UNIT_TO_ELEVATION : 0;
    }
  }
  return elevation;
}
