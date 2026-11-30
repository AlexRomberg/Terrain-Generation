import { FilterLayer, ProgressReporter, scaleReport } from '../layer';
import { layerImage } from '../layerImage';
import { numberParam, selectParam } from '../parameterSpec';
import { downsample, upsampleBilinear } from '../hydraulicErosion/resample';
import {
  createState,
  EdgeMode,
  RainMode,
  runSimulation,
  settle,
} from '../hydraulicErosion/simulation';
import { ELEVATION_TO_MAP_HEIGHT } from '../terrain';

type Resolution = '257' | '513' | '1025' | '2049';

const SIMULATION_SHARE = 0.9;

const parameters = {
  resolution: selectParam<Resolution>('Simulation Resolution', '513', [
    { value: '257', label: '257' },
    { value: '513', label: '513' },
    { value: '1025', label: '1025' },
    { value: '2049', label: '2049' },
  ]),
  steps: numberParam('Time Steps', 2000, 100, 10000, 100),
  capacity: numberParam('Sediment Capacity (Kc)', 2, 0, 20, 0.1),
  deposition: numberParam('Deposition (Kd)', 0.1, 0, 1, 0.01),
  softness: numberParam('Soil Softness (Ks)', 0.3, 0, 1, 0.01),
  rainAmount: numberParam('Rain Amount (× altitude)', 0.001, 0, 0.01, 0.0005),
  rainInterval: numberParam('Rain Interval (steps)', 65, 1, 500, 1),
  rainMode: selectParam<RainMode>('Rain', 'altitude', [
    { value: 'altitude', label: 'Altitude' },
    { value: 'uniform', label: 'Uniform' },
  ]),
  evaporation: numberParam('Evaporation (per step)', 0, 0, 0.1, 0.001),
  edges: selectParam<EdgeMode>('Map Edges', 'drain', [
    { value: 'drain', label: 'Drain' },
    { value: 'closed', label: 'Closed' },
  ]),
  talusAngle: numberParam('Talus Angle (°)', 50, 0, 89, 1),
  thermalRate: numberParam('Thermal Rate (ct)', 0.05, 0, 0.5, 0.001),
};

export class HydraulicErosion extends FilterLayer<typeof parameters> {
  static readonly type = 'hydraulic-erosion';
  static readonly label = 'Hydraulic Erosion';
  static readonly parameters = parameters;

  render(report: ProgressReporter) {
    return this.erode(report).eroded;
  }

  override renderLayers(report: ProgressReporter) {
    const { size } = this.source;
    const { simulationSize, water, sediment, delta, eroded } = this.erode(report);
    const toElevation = (field: Float32Array) =>
      field.map((value) => value / ELEVATION_TO_MAP_HEIGHT);

    return [
      layerImage('Water', size, toElevation(upsampleBilinear(water, simulationSize, size))),
      layerImage('Sediment', size, toElevation(upsampleBilinear(sediment, simulationSize, size))),
      layerImage('Erosion Delta', size, toElevation(delta)),
      eroded,
    ];
  }

  private erode(report: ProgressReporter) {
    const { size, elevation, color } = this.source;
    const simulationSize = Math.min(Number(this.params.resolution), size);
    const altitude = downsample(elevation, size, simulationSize).map(
      (value) => value * ELEVATION_TO_MAP_HEIGHT,
    );
    const initialAltitude = altitude.slice();
    const state = createState(altitude, simulationSize);

    runSimulation(
      state,
      this.params,
      1 / (simulationSize - 1),
      scaleReport(report, 0, SIMULATION_SHARE),
    );
    const water = state.water.slice();
    const sediment = state.sediment.slice();
    settle(state);

    const delta = upsampleBilinear(
      state.altitude.map((value, i) => value - initialAltitude[i]),
      simulationSize,
      size,
    );
    const erodedElevation = elevation.map((value, i) => value + delta[i] / ELEVATION_TO_MAP_HEIGHT);
    report(1);

    return {
      simulationSize,
      water,
      sediment,
      delta,
      eroded: layerImage(HydraulicErosion.label, size, erodedElevation, color),
    };
  }
}
