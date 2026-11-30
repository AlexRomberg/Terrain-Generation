import { computed, signal, WritableSignal } from '@angular/core';
import { LayerType } from '../models/layer';
import {
  normalizeParams,
  NumberSpec,
  ParameterSpec,
  ParameterValueMap,
  SelectSpec,
  TextSpec,
} from '../models/parameterSpec';

export class NumberParameter {
  readonly type = 'number';
  readonly value: WritableSignal<number>;

  constructor(readonly spec: NumberSpec) {
    this.value = signal(spec.initial);
  }
}

export class TextParameter {
  readonly type = 'text';
  readonly value: WritableSignal<string>;
  readonly error = computed(() => this.spec.validate?.(this.value()));

  constructor(readonly spec: TextSpec) {
    this.value = signal(spec.initial);
  }
}

export class SelectParameter {
  readonly type = 'select';
  readonly value: WritableSignal<string>;

  constructor(readonly spec: SelectSpec) {
    this.value = signal(spec.initial);
  }
}

export type LayerParameter = NumberParameter | TextParameter | SelectParameter;

function createParameter(spec: ParameterSpec): LayerParameter {
  switch (spec.kind) {
    case 'number':
      return new NumberParameter(spec);
    case 'text':
      return new TextParameter(spec);
    case 'select':
      return new SelectParameter(spec);
  }
}

export class EditableLayer<T extends LayerType = LayerType> {
  readonly parameters: Record<string, LayerParameter>;

  constructor(readonly layerType: T) {
    this.parameters = Object.fromEntries(
      Object.entries(layerType.parameters).map(([key, spec]) => [key, createParameter(spec)]),
    );
  }

  get label() {
    return this.layerType.label;
  }

  values(): ParameterValueMap {
    return Object.fromEntries(
      Object.entries(this.parameters).map(([key, parameter]) => [key, parameter.value()]),
    );
  }

  apply(params: ParameterValueMap) {
    const values = normalizeParams(this.layerType.parameters, params);
    for (const [key, parameter] of Object.entries(this.parameters)) {
      (parameter.value as WritableSignal<number | string>).set(values[key]);
    }
  }
}
