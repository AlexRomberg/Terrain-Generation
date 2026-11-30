export interface AbTestPreset {
  id: string;
  label: string;
  url: string;
}

export interface AbTestConfig {
  question: string;
  trialsPerSession: number;
  repeats: number;
  presets: readonly AbTestPreset[];
}

export const AB_TEST: AbTestConfig = {
  question: 'Which terrain looks more like a real landscape?',
  trialsPerSession: 24,
  repeats: 2,
  presets: [
    {
      id: 'fractal-vegetation',
      label: 'Fractal Noise + Vegetation',
      url: '?seed=1&base=fractal-noise&filter.0=vegetation-zones',
    },
    {
      id: 'river-vegetation',
      label: 'River Network + Vegetation',
      url: '?seed=1&base=river-network&filter.0=vegetation-zones',
    },
    {
      id: 'real-pilatus',
      label: 'Real: swissALTI3D 2662300 / 1203500',
      url: '?seed=1&base=swiss-terrain&base.easting=2662300&base.northing=1203500&filter.0=vegetation-zones',
    },
  ],
};
