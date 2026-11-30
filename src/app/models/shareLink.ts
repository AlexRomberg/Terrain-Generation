import { MathUtils } from 'three';
import { LayerType } from './layer';
import { findBaseLayerType, findFilterLayerType } from './layerRegistry';
import { ParameterSpec, ParameterValue } from './parameterSpec';
import { FilterConfig, LayerConfig, PipelineConfig } from './pipelineConfig';

const SEED_KEY = 'seed';
const BASE_KEY = 'base';
const FILTER_KEY = 'filter';
const ENABLED_KEY = 'enabled';

export function toShareParams({ seed, base, filters }: PipelineConfig): URLSearchParams {
  const query = new URLSearchParams({ [SEED_KEY]: String(seed) });
  appendLayer(query, BASE_KEY, base);
  filters.forEach((filter, index) => {
    const prefix = filterPrefix(index);
    appendLayer(query, prefix, filter);
    if (!filter.enabled) {
      query.set(`${prefix}.${ENABLED_KEY}`, 'false');
    }
  });
  return query;
}

export function fromShareParams(query: URLSearchParams): PipelineConfig | undefined {
  const seed = parseNumber(query.get(SEED_KEY));
  const base = readLayer(query, BASE_KEY, findBaseLayerType);
  if (!base || !Number.isFinite(seed)) {
    return undefined;
  }
  return { seed, base, filters: readFilters(query) };
}

function appendLayer(query: URLSearchParams, prefix: string, { type, params }: LayerConfig) {
  query.set(prefix, type);
  for (const [key, value] of Object.entries(params)) {
    query.set(`${prefix}.${key}`, String(value));
  }
}

function readFilters(query: URLSearchParams): FilterConfig[] {
  const filters: FilterConfig[] = [];
  for (let index = 0; query.has(filterPrefix(index)); index++) {
    const prefix = filterPrefix(index);
    const filter = readLayer(query, prefix, findFilterLayerType);
    if (filter) {
      filters.push({ ...filter, enabled: query.get(`${prefix}.${ENABLED_KEY}`) !== 'false' });
    }
  }
  return filters;
}

function readLayer(
  query: URLSearchParams,
  prefix: string,
  findLayerType: (type: string) => LayerType | undefined,
): LayerConfig | undefined {
  const layerType = findLayerType(query.get(prefix) ?? '');
  if (!layerType) {
    return undefined;
  }
  const params = Object.entries(layerType.parameters).flatMap(([key, spec]) => {
    const raw = query.get(`${prefix}.${key}`);
    return raw === null ? [] : [[key, parseValue(spec, raw)]];
  });
  return { type: layerType.type, params: Object.fromEntries(params) };
}

function parseValue(spec: ParameterSpec, raw: string): ParameterValue {
  return spec.kind === 'number' ? MathUtils.clamp(parseNumber(raw), spec.min, spec.max) : raw;
}

function parseNumber(raw: string | null) {
  return raw?.trim() ? Number(raw) : NaN;
}

function filterPrefix(index: number) {
  return `${FILTER_KEY}.${index}`;
}
