import { ProgressReporter } from '../layer';
import { valueRange } from '../layerImage';

export type RainMode = 'altitude' | 'uniform';
export type EdgeMode = 'drain' | 'closed';

export interface SimulationSettings {
  steps: number;
  capacity: number;
  deposition: number;
  softness: number;
  rainAmount: number;
  rainInterval: number;
  rainMode: RainMode;
  evaporation: number;
  edges: EdgeMode;
  talusAngle: number;
  thermalRate: number;
}

export interface ErosionState {
  size: number;
  altitude: Float32Array;
  water: Float32Array;
  sediment: Float32Array;
  altitudeChange: Float32Array;
  waterChange: Float32Array;
  sedimentChange: Float32Array;
  lowestAltitude: number;
  meanAltitude: number;
}

const DX = [-1, 0, 1, -1, 1, -1, 0, 1];
const DY = [-1, -1, -1, 0, 0, 1, 1, 1];
const WEIGHT = DX.map((dx, k) => (dx !== 0 && DY[k] !== 0 ? Math.SQRT1_2 : 1));
const DISTANCE = WEIGHT.map((weight) => 1 / weight);
const PROGRESS_STEPS = 16;

export function createState(altitude: Float32Array, size: number): ErosionState {
  const lowestAltitude = valueRange(altitude).min;
  let total = 0;
  for (const value of altitude) {
    total += value - lowestAltitude;
  }
  const cells = size * size;
  return {
    size,
    altitude,
    water: new Float32Array(cells),
    sediment: new Float32Array(cells),
    altitudeChange: new Float32Array(cells),
    waterChange: new Float32Array(cells),
    sedimentChange: new Float32Array(cells),
    lowestAltitude,
    meanAltitude: total / cells,
  };
}

export function runSimulation(
  state: ErosionState,
  settings: SimulationSettings,
  cellSize: number,
  report: ProgressReporter,
) {
  const rainInterval = Math.max(1, Math.round(settings.rainInterval));
  for (let step = 0; step < settings.steps; step++) {
    if (step % rainInterval === 0) {
      rain(state, settings);
    }
    flowStep(state, settings);
    applyStep(state, settings);
    if (settings.thermalRate > 0) {
      thermalStep(state, settings, cellSize);
    }
    if (step % PROGRESS_STEPS === 0) {
      report(step / settings.steps);
    }
  }
  report(1);
}

export function rain(state: ErosionState, { rainAmount, rainMode }: SimulationSettings) {
  const { altitude, water, lowestAltitude, meanAltitude } = state;
  if (rainMode === 'uniform') {
    const amount = rainAmount * meanAltitude;
    for (let i = 0; i < water.length; i++) {
      water[i] += amount;
    }
    return;
  }
  for (let i = 0; i < water.length; i++) {
    water[i] += rainAmount * Math.max(0, altitude[i] - lowestAltitude);
  }
}

export function flowStep(
  state: ErosionState,
  { capacity, deposition, softness }: SimulationSettings,
) {
  const { size, altitude, water, sediment, altitudeChange, waterChange, sedimentChange } = state;
  const weightedDrop = new Float64Array(8);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = x + y * size;
      const surface = altitude[i] + water[i];
      let dropSum = 0;
      let maxDrop = 0;
      let lowestBed = altitude[i];
      for (let k = 0; k < 8; k++) {
        weightedDrop[k] = 0;
        const nx = x + DX[k];
        const ny = y + DY[k];
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
          continue;
        }
        const j = nx + ny * size;
        const drop = surface - (altitude[j] + water[j]);
        if (drop <= 0) {
          continue;
        }
        weightedDrop[k] = drop * WEIGHT[k];
        dropSum += weightedDrop[k];
        if (altitude[j] < lowestBed) {
          lowestBed = altitude[j];
        }
        if (drop > maxDrop) {
          maxDrop = drop;
        }
      }

      const outflow = Math.min(water[i], maxDrop / 2);
      if (outflow <= 0) {
        const settled = deposition * sediment[i];
        altitudeChange[i] += settled;
        sedimentChange[i] -= settled;
        continue;
      }

      const carryCapacity = capacity * outflow;
      let carried: number;
      if (sediment[i] >= carryCapacity) {
        const excess = sediment[i] - carryCapacity;
        altitudeChange[i] += deposition * excess;
        sedimentChange[i] -= carryCapacity + deposition * excess;
        carried = carryCapacity;
      } else {
        const eroded = Math.min(softness * (carryCapacity - sediment[i]), altitude[i] - lowestBed);
        altitudeChange[i] -= eroded;
        sedimentChange[i] -= sediment[i];
        carried = sediment[i] + eroded;
      }

      waterChange[i] -= outflow;
      for (let k = 0; k < 8; k++) {
        if (weightedDrop[k] === 0) {
          continue;
        }
        const j = x + DX[k] + (y + DY[k]) * size;
        const share = weightedDrop[k] / dropSum;
        waterChange[j] += outflow * share;
        sedimentChange[j] += carried * share;
      }
    }
  }
}

export function applyStep(
  state: ErosionState,
  { capacity, evaporation, edges }: SimulationSettings,
) {
  const { size, altitude, water, sediment, altitudeChange, waterChange, sedimentChange } = state;
  const keep = 1 - evaporation;
  for (let i = 0; i < altitude.length; i++) {
    altitude[i] += altitudeChange[i];
    water[i] = Math.max(0, water[i] + waterChange[i]) * keep;
    sediment[i] = Math.max(0, sediment[i] + sedimentChange[i]);

    const held = capacity * water[i];
    if (sediment[i] > held) {
      altitude[i] += sediment[i] - held;
      sediment[i] = held;
    }
  }
  altitudeChange.fill(0);
  waterChange.fill(0);
  sedimentChange.fill(0);

  if (edges === 'drain') {
    const last = size - 1;
    for (let t = 0; t < size; t++) {
      for (const i of [t, t + last * size, t * size, last + t * size]) {
        water[i] = 0;
        sediment[i] = 0;
      }
    }
  }
}

export function thermalStep(
  state: ErosionState,
  { talusAngle, thermalRate }: SimulationSettings,
  cellSize: number,
) {
  const { size, altitude, altitudeChange } = state;
  const talus = Math.tan((talusAngle * Math.PI) / 180) * cellSize;
  const excess = new Float64Array(8);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = x + y * size;
      let excessSum = 0;
      let maxExcess = 0;
      for (let k = 0; k < 8; k++) {
        excess[k] = 0;
        const nx = x + DX[k];
        const ny = y + DY[k];
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
          continue;
        }
        const slopeExcess = altitude[i] - altitude[nx + ny * size] - talus * DISTANCE[k];
        if (slopeExcess <= 0) {
          continue;
        }
        excess[k] = slopeExcess;
        excessSum += slopeExcess;
        if (slopeExcess > maxExcess) {
          maxExcess = slopeExcess;
        }
      }
      if (excessSum === 0) {
        continue;
      }

      const moved = thermalRate * maxExcess;
      altitudeChange[i] -= moved;
      for (let k = 0; k < 8; k++) {
        if (excess[k] > 0) {
          altitudeChange[x + DX[k] + (y + DY[k]) * size] += (moved * excess[k]) / excessSum;
        }
      }
    }
  }

  for (let i = 0; i < altitude.length; i++) {
    altitude[i] += altitudeChange[i];
  }
  altitudeChange.fill(0);
}

export function settle(state: ErosionState) {
  const { altitude, water, sediment } = state;
  for (let i = 0; i < altitude.length; i++) {
    altitude[i] += sediment[i];
  }
  sediment.fill(0);
  water.fill(0);
}
