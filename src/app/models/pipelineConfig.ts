import { LayerType } from './layer';
import { BASE_LAYER_TYPES, findBaseLayerType, findFilterLayerType } from './layerRegistry';
import { normalizeParams, ParameterValueMap } from './parameterSpec';

export interface LayerConfig {
  type: string;
  params: ParameterValueMap;
}

export interface FilterConfig extends LayerConfig {
  id?: number;
  enabled: boolean;
}

export interface PipelineConfig {
  seed: number;
  base: LayerConfig;
  filters: FilterConfig[];
}

export interface StepSpec {
  id: string;
  key: string;
  label: string;
  type: string;
  params: ParameterValueMap;
  seed: number;
}

export function pipelineSteps(config: PipelineConfig): StepSpec[] {
  const base = findBaseLayerType(config.base.type) ?? BASE_LAYER_TYPES[0];
  const lineage: unknown[] = [];
  const steps = [createStep(`base:${base.type}`, base, config.base.params, config.seed, lineage)];

  config.filters.forEach((filter, index) => {
    const layerType = findFilterLayerType(filter.type);
    if (layerType && filter.enabled) {
      steps.push(
        createStep(`filter:${filter.id ?? index}`, layerType, filter.params, config.seed, lineage),
      );
    }
  });

  return steps;
}

export function finalKey(steps: readonly StepSpec[]) {
  return steps.at(-1)?.key;
}

function createStep(
  id: string,
  layerType: LayerType,
  rawParams: ParameterValueMap,
  seed: number,
  lineage: unknown[],
): StepSpec {
  const params = normalizeParams(layerType.parameters, rawParams);
  const sortedParams = Object.keys(params)
    .sort()
    .map((key) => [key, params[key]]);
  lineage.push([layerType.type, seed, sortedParams]);
  return {
    id,
    key: JSON.stringify(lineage),
    label: layerType.label,
    type: layerType.type,
    params,
    seed,
  };
}
