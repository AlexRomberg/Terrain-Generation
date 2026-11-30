import { DiamondSquare } from './baseLayers/diamondSquare';
import { FractalNoise } from './baseLayers/fractalNoise';
import { PerlinNoise } from './baseLayers/perlinNoise';
import { Plane } from './baseLayers/plane';
import { RiverNetwork } from './baseLayers/riverNetwork';
import { SwissTerrain } from './baseLayers/swissTerrain';
import { ColorFilter } from './filterLayers/colorFilter';
import { FunctionFilter } from './filterLayers/functionFilter';
import { HydraulicErosion } from './filterLayers/hydraulicErosion';
import { StatelessErosion } from './filterLayers/statelessErosion';
import { VegetationAwareColorFilter } from './filterLayers/vegetationAwareColorFilter';
import { BaseLayerType, FilterLayerType, Layer } from './layer';
import { LayerImage } from './layerImage';
import type { StepSpec } from './pipelineConfig';

export const BASE_LAYER_TYPES = [
  FractalNoise,
  Plane,
  PerlinNoise,
  DiamondSquare,
  RiverNetwork,
  SwissTerrain,
] satisfies readonly BaseLayerType[];

export const FILTER_LAYER_TYPES = [
  FunctionFilter,
  StatelessErosion,
  HydraulicErosion,
  ColorFilter,
  VegetationAwareColorFilter,
] satisfies readonly FilterLayerType[];

export function findBaseLayerType(type: string): BaseLayerType | undefined {
  return BASE_LAYER_TYPES.find((layerType) => layerType.type === type);
}

export function findFilterLayerType(type: string): FilterLayerType | undefined {
  return FILTER_LAYER_TYPES.find((layerType) => layerType.type === type);
}

export function createLayer({ type, params, seed }: StepSpec, source?: LayerImage): Layer {
  const BaseLayerClass = findBaseLayerType(type);
  if (BaseLayerClass) {
    return new BaseLayerClass(params, seed);
  }
  const FilterLayerClass = findFilterLayerType(type);
  if (!FilterLayerClass) {
    throw new Error(`Unknown layer type "${type}"`);
  }
  if (!source) {
    throw new Error(`${FilterLayerClass.label} needs an input layer`);
  }
  return new FilterLayerClass(params, seed, source);
}
