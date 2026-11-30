import { LayerImage } from './layerImage';
import { ParameterSpecs, ParameterValueMap, ParameterValues } from './parameterSpec';

export type ProgressReporter = (fraction: number) => void;

export type Awaitable<T> = T | Promise<T>;

export function scaleReport(report: ProgressReporter, from: number, to: number): ProgressReporter {
  return (fraction) => report(from + (to - from) * fraction);
}

export abstract class Layer<P extends ParameterSpecs = ParameterSpecs> {
  protected readonly params: ParameterValues<P>;

  constructor(
    params: ParameterValueMap,
    protected readonly seed: number,
  ) {
    this.params = params as ParameterValues<P>;
  }

  abstract render(report: ProgressReporter): Awaitable<LayerImage>;

  renderLayers(report: ProgressReporter): Awaitable<LayerImage[]> {
    return Promise.resolve(this.render(report)).then((image) => [image]);
  }
}

export abstract class BaseLayer<P extends ParameterSpecs = ParameterSpecs> extends Layer<P> {}

export abstract class FilterLayer<P extends ParameterSpecs = ParameterSpecs> extends Layer<P> {
  constructor(
    params: ParameterValueMap,
    seed: number,
    protected readonly source: LayerImage,
  ) {
    super(params, seed);
  }
}

export interface LayerType {
  readonly type: string;
  readonly label: string;
  readonly parameters: ParameterSpecs;
}

export interface BaseLayerType extends LayerType {
  new (params: ParameterValueMap, seed: number): BaseLayer;
}

export interface FilterLayerType extends LayerType {
  new (params: ParameterValueMap, seed: number, source: LayerImage): FilterLayer;
}
