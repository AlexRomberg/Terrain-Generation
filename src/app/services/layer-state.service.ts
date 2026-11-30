import { Service, signal, WritableSignal } from '@angular/core';
import { StatelessErosion } from '../models/filterLayers/statelessErosion';
import { VegetationAwareColorFilter } from '../models/filterLayers/vegetationAwareColorFilter';
import { BaseLayerType, FilterLayerType } from '../models/layer';
import { BASE_LAYER_TYPES, FILTER_LAYER_TYPES, findFilterLayerType } from '../models/layerRegistry';
import { PipelineConfig } from '../models/pipelineConfig';
import { EditableLayer } from './editable-layer';

const MAX_SEED = 1000000;
const DEFAULT_FILTER_LAYERS: readonly FilterLayerType[] = [
  StatelessErosion,
  VegetationAwareColorFilter,
];

export interface FilterLayerState {
  id: number;
  layer: EditableLayer<FilterLayerType>;
  enabled: WritableSignal<boolean>;
  collapsed: WritableSignal<boolean>;
}

@Service()
export class LayerState {
  readonly availableBaseLayers: readonly EditableLayer<BaseLayerType>[] = BASE_LAYER_TYPES.map(
    (layerType) => new EditableLayer<BaseLayerType>(layerType),
  );
  readonly selectedBaseLayer = signal(this.availableBaseLayers[0]);

  readonly availableFilterLayers: readonly FilterLayerType[] = FILTER_LAYER_TYPES;

  private nextFilterId = 0;
  private readonly filterLayerList = signal<readonly FilterLayerState[]>(
    DEFAULT_FILTER_LAYERS.map((layerType) => this.createFilterLayer(layerType)),
  );
  readonly filterLayers = this.filterLayerList.asReadonly();

  readonly seed = signal(this.generateSeed());

  addFilterLayer(layerType: FilterLayerType) {
    this.filterLayerList.update((layers) => [...layers, this.createFilterLayer(layerType)]);
  }

  removeFilterLayer(id: number) {
    this.filterLayerList.update((layers) => layers.filter((layer) => layer.id !== id));
  }

  moveFilterLayer(id: number, offset: number) {
    this.filterLayerList.update((layers) => {
      const from = layers.findIndex((layer) => layer.id === id);
      const to = from + offset;
      if (from < 0 || to < 0 || to >= layers.length) {
        return layers;
      }
      const reordered = [...layers];
      reordered.splice(to, 0, ...reordered.splice(from, 1));
      return reordered;
    });
  }

  generateSeed() {
    return Math.round(Math.random() * MAX_SEED);
  }

  snapshot(): PipelineConfig {
    const base = this.selectedBaseLayer();
    return {
      seed: this.seed(),
      base: { type: base.layerType.type, params: base.values() },
      filters: this.filterLayers().map(({ id, layer, enabled }) => ({
        id,
        type: layer.layerType.type,
        params: layer.values(),
        enabled: enabled(),
      })),
    };
  }

  restore(config: PipelineConfig) {
    const base = this.availableBaseLayers.find(
      (layer) => layer.layerType.type === config.base.type,
    );
    if (base) {
      base.apply(config.base.params);
      this.selectedBaseLayer.set(base);
    }

    this.filterLayerList.set(
      config.filters.flatMap((filter) => {
        const layerType = findFilterLayerType(filter.type);
        if (!layerType) {
          return [];
        }
        const state = this.createFilterLayer(layerType);
        state.layer.apply(filter.params);
        state.enabled.set(filter.enabled);
        return [state];
      }),
    );

    this.seed.set(config.seed);
  }

  private createFilterLayer(layerType: FilterLayerType): FilterLayerState {
    return {
      id: this.nextFilterId++,
      layer: new EditableLayer(layerType),
      enabled: signal(true),
      collapsed: signal(false),
    };
  }
}
