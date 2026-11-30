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
  trialsPerSession: 20,
  repeats: 2,
  presets: [
    {
      id: 'real-chaiserstock',
      label: 'Real/Chaiserstock',
      url: '?seed=541326&base=swiss-terrain&base.easting=2689600&base.northing=1216300&base.scale=1&filter.0=vegetation-zones&filter.0.water=0.01&filter.0.lakeAltitude=400&filter.0.peakAltitude=3200&filter.0.treeLineLow=1800&filter.0.treeLineHigh=2400&filter.0.screeLine=2700&filter.0.snowLine=2800&filter.0.rockSlope=40&filter.0.forestCover=0.55&filter.0.gullies=0.003&filter.0.rivers=0.3&filter.0.lakeDepth=15&filter.0.lakeArea=0.05&filter.0.lakeMaxArea=2&filter.0.variation=0.6&filter.0.treeSize=6&filter.0.treeHeight=30',
    },
    {
      id: 'real-siglistorf',
      label: 'Real/Siglistorf',
      url: '?seed=954530&base=swiss-terrain&base.easting=2672430&base.northing=1265400&base.scale=1&filter.0=vegetation-zones&filter.0.water=0.06&filter.0.lakeAltitude=400&filter.0.peakAltitude=900&filter.0.treeLineLow=1800&filter.0.treeLineHigh=2400&filter.0.screeLine=2700&filter.0.snowLine=2800&filter.0.rockSlope=40&filter.0.forestCover=0.55&filter.0.gullies=0.096&filter.0.rivers=0.3&filter.0.lakeDepth=15&filter.0.lakeArea=0.05&filter.0.lakeMaxArea=2&filter.0.variation=0.6&filter.0.treeSize=6&filter.0.treeHeight=30',
    },
    {
      id: 'fractal-noise-stateless-erosion',
      label: 'FractalNoise + Stateless Erosion',
      url: '?seed=272540&base=fractal-noise&base.frequency=3&base.amplitude=0.185&base.octaves=3&base.lacunarity=2&base.gain=0.1&filter.0=stateless-erosion&filter.0.scale=0.15&filter.0.strength=0.22&filter.0.gullyWeight=0.5&filter.0.detail=1.5&filter.0.ridgeRounding=0.1&filter.0.creaseRounding=0&filter.0.inputRounding=0.1&filter.0.octaveRounding=2&filter.0.inputOnset=1.25&filter.0.octaveOnset=1.25&filter.0.ridgeMapInputOnset=2.8&filter.0.ridgeMapOctaveOnset=1.5&filter.0.assumedSlope=0.7&filter.0.assumedSlopeAmount=1&filter.0.cellScale=0.7&filter.0.normalization=0.5&filter.0.octaves=5&filter.0.lacunarity=2&filter.0.gain=0.5&filter.0.heightOffset=-0.65&filter.0.heightOffsetFade=0&filter.0.fadeTargetRange=0.0375&filter.1=vegetation-zones&filter.1.water=0.2&filter.1.lakeAltitude=400&filter.1.peakAltitude=3200&filter.1.treeLineLow=1800&filter.1.treeLineHigh=2400&filter.1.screeLine=2700&filter.1.rockSlope=40&filter.1.forestCover=0.55&filter.1.rivers=0.3&filter.1.variation=0.6&filter.1.treeSize=6&filter.1.treeHeight=30',
    },
    {
      id: 'plane-function-stateless-erosion-hydraulic-erosion',
      label: 'Plane + Function + Stateless Erosion + Hydraulic Erosion',
      url: '?seed=244372&base=plane&filter.0=function&filter.0.expression=%281+-+x%29+*+2+%2B+sin%28y+*+4%29+%2B+cos%2810+*+x%29%2F10&filter.0.mode=average&filter.1=stateless-erosion&filter.1.scale=0.15&filter.1.strength=0.22&filter.1.gullyWeight=0.5&filter.1.detail=1.5&filter.1.ridgeRounding=0.1&filter.1.creaseRounding=0&filter.1.inputRounding=0.1&filter.1.octaveRounding=2&filter.1.inputOnset=1.25&filter.1.octaveOnset=1.25&filter.1.ridgeMapInputOnset=2.8&filter.1.ridgeMapOctaveOnset=1.5&filter.1.assumedSlope=0.7&filter.1.assumedSlopeAmount=1&filter.1.cellScale=0.7&filter.1.normalization=0.5&filter.1.octaves=5&filter.1.lacunarity=2&filter.1.gain=0.5&filter.1.heightOffset=-0.65&filter.1.heightOffsetFade=0&filter.1.fadeTargetRange=0.0375&filter.2=hydraulic-erosion&filter.2.resolution=513&filter.2.steps=500&filter.2.capacity=2&filter.2.deposition=0.07&filter.2.softness=0.3&filter.2.rainAmount=0.001&filter.2.rainInterval=65&filter.2.rainMode=altitude&filter.2.evaporation=0&filter.2.edges=drain&filter.2.talusAngle=44&filter.2.thermalRate=0.05&filter.3=vegetation-zones&filter.3.water=0.2&filter.3.lakeAltitude=400&filter.3.peakAltitude=3450&filter.3.treeLineLow=1950&filter.3.treeLineHigh=3000&filter.3.screeLine=2700&filter.3.snowLine=3100&filter.3.rockSlope=40&filter.3.forestCover=0.73&filter.3.gullies=0.02&filter.3.rivers=1.93&filter.3.lakeDepth=15&filter.3.lakeArea=0.05&filter.3.lakeMaxArea=2&filter.3.variation=0.95&filter.3.treeSize=5&filter.3.treeHeight=22',
    },
    {
      id: 'perlin-noise',
      label: 'Perlin Noise',
      url: '?seed=489000&base=perlin-noise&base.frequency=3&base.amplitude=1.5&base.lacunarity=2&base.persistence=0.5&base.octaves=8&filter.0=vegetation-zones&filter.0.water=0.2&filter.0.lakeAltitude=400&filter.0.peakAltitude=2700&filter.0.treeLineLow=1800&filter.0.treeLineHigh=2400&filter.0.screeLine=2700&filter.0.snowLine=2800&filter.0.rockSlope=40&filter.0.forestCover=0.55&filter.0.gullies=0.003&filter.0.rivers=0.3&filter.0.lakeDepth=15&filter.0.lakeArea=0.12&filter.0.lakeMaxArea=0.3&filter.0.variation=0.6&filter.0.treeSize=11&filter.0.treeHeight=100',
    },
    {
      id: 'diamond-square-stateless-erosion',
      label: 'Diamond-Square + Stateless Erosion',
      url: '?seed=432045&base=diamond-square&base.cornerTL=1&base.cornerTR=-1&base.cornerBL=0&base.cornerBR=1&base.scale=3&base.smoothness=1.4&filter.0=function&filter.0.expression=0&filter.0.mode=average&filter.0.enabled=false&filter.1=stateless-erosion&filter.1.scale=0.23&filter.1.strength=0.52&filter.1.gullyWeight=0.75&filter.1.detail=0.1&filter.1.ridgeRounding=1&filter.1.creaseRounding=1&filter.1.inputRounding=0.85&filter.1.octaveRounding=2&filter.1.inputOnset=0.35&filter.1.octaveOnset=0.55&filter.1.ridgeMapInputOnset=2.8&filter.1.ridgeMapOctaveOnset=1.5&filter.1.assumedSlope=0.7&filter.1.assumedSlopeAmount=1&filter.1.cellScale=1.15&filter.1.normalization=0.3&filter.1.octaves=1&filter.1.lacunarity=2&filter.1.gain=0.5&filter.1.heightOffset=-0.65&filter.1.heightOffsetFade=0&filter.1.fadeTargetRange=0.0375&filter.2=vegetation-zones&filter.2.water=0.2&filter.2.lakeAltitude=400&filter.2.peakAltitude=3200&filter.2.treeLineLow=1800&filter.2.treeLineHigh=2400&filter.2.screeLine=2700&filter.2.snowLine=2800&filter.2.rockSlope=40&filter.2.forestCover=0.55&filter.2.gullies=0.003&filter.2.rivers=0.3&filter.2.lakeDepth=15&filter.2.lakeArea=0.05&filter.2.lakeMaxArea=2&filter.2.variation=0.6&filter.2.treeSize=6&filter.2.treeHeight=30'
    },
    {
      id: 'diamond-square',
      label: 'Diamond-Square',
      url: '?seed=373066&base=diamond-square&base.cornerTL=-1&base.cornerTR=-1&base.cornerBL=0&base.cornerBR=1&base.scale=4&base.smoothness=1.2&filter.0=vegetation-zones&filter.0.water=0.17&filter.0.lakeAltitude=400&filter.0.peakAltitude=3200&filter.0.treeLineLow=1800&filter.0.treeLineHigh=2400&filter.0.screeLine=2700&filter.0.snowLine=2800&filter.0.rockSlope=40&filter.0.forestCover=0.55&filter.0.gullies=0.021&filter.0.rivers=0.3&filter.0.lakeDepth=15&filter.0.lakeArea=0.05&filter.0.lakeMaxArea=2&filter.0.variation=0.6&filter.0.treeSize=6&filter.0.treeHeight=30'
    },
    {
      id: 'river-erosion-erosion-lake',
      label: 'River Networks + Stateless Erosion + Hydraulic Erosion (Lake)',
      url: '?seed=373066&base=river-network&base.domainKm=10&base.mouths=4&base.maxPriority=5&base.edgeLength=2&base.zeta=20&base.pContinue=0.2&base.pSymmetric=0.1&base.pAsymmetric=0.7&base.riverSlope=0.02&base.terrainSlope=0.15&base.primitivesPerCell=50&base.meander=0.5&base.roughness=0&base.smoothing=4&base.carveStrength=0&base.verticalExaggeration=8&filter.0=stateless-erosion&filter.0.scale=0.08&filter.0.strength=0.22&filter.0.gullyWeight=0.5&filter.0.detail=1.5&filter.0.ridgeRounding=0.1&filter.0.creaseRounding=0&filter.0.inputRounding=0.1&filter.0.octaveRounding=2&filter.0.inputOnset=1.25&filter.0.octaveOnset=1.25&filter.0.ridgeMapInputOnset=2.8&filter.0.ridgeMapOctaveOnset=1.5&filter.0.assumedSlope=0.7&filter.0.assumedSlopeAmount=1&filter.0.cellScale=0.7&filter.0.normalization=0.5&filter.0.octaves=5&filter.0.lacunarity=2&filter.0.gain=0.5&filter.0.heightOffset=-0.65&filter.0.heightOffsetFade=0&filter.0.fadeTargetRange=0.0375&filter.1=hydraulic-erosion&filter.1.resolution=2049&filter.1.steps=500&filter.1.capacity=2&filter.1.deposition=0.1&filter.1.softness=0.3&filter.1.rainAmount=0.001&filter.1.rainInterval=65&filter.1.rainMode=altitude&filter.1.evaporation=0&filter.1.edges=drain&filter.1.talusAngle=50&filter.1.thermalRate=0.05&filter.2=vegetation-zones&filter.2.water=0.2&filter.2.lakeAltitude=400&filter.2.peakAltitude=3200&filter.2.treeLineLow=1800&filter.2.treeLineHigh=2400&filter.2.screeLine=2700&filter.2.snowLine=2800&filter.2.rockSlope=40&filter.2.forestCover=0.55&filter.2.gullies=0.003&filter.2.rivers=0.3&filter.2.lakeDepth=15&filter.2.lakeArea=0.05&filter.2.lakeMaxArea=2&filter.2.variation=0.6&filter.2.treeSize=6&filter.2.treeHeight=30'
    },
    {
      id: 'river-function-erosion',
      label: 'River Networks + Function + Stateless Erosion',
      url: '?seed=927437&base=river-network&base.domainKm=30&base.mouths=4&base.maxPriority=5&base.edgeLength=2&base.zeta=20&base.pContinue=0.2&base.pSymmetric=0.1&base.pAsymmetric=0.7&base.riverSlope=0.02&base.terrainSlope=0.15&base.primitivesPerCell=50&base.meander=0.5&base.roughness=0&base.smoothing=3&base.carveStrength=0&base.verticalExaggeration=8&filter.0=function&filter.0.expression=0&filter.0.mode=average&filter.1=stateless-erosion&filter.1.scale=0.05&filter.1.strength=0.22&filter.1.gullyWeight=0.5&filter.1.detail=1.5&filter.1.ridgeRounding=0.1&filter.1.creaseRounding=0&filter.1.inputRounding=0.1&filter.1.octaveRounding=2&filter.1.inputOnset=1.25&filter.1.octaveOnset=1.25&filter.1.ridgeMapInputOnset=2.8&filter.1.ridgeMapOctaveOnset=1.5&filter.1.assumedSlope=0.7&filter.1.assumedSlopeAmount=1&filter.1.cellScale=0.7&filter.1.normalization=0.5&filter.1.octaves=5&filter.1.lacunarity=2&filter.1.gain=0.5&filter.1.heightOffset=-0.65&filter.1.heightOffsetFade=0&filter.1.fadeTargetRange=0.0375&filter.2=vegetation-zones&filter.2.water=0.2&filter.2.lakeAltitude=400&filter.2.peakAltitude=3200&filter.2.treeLineLow=1800&filter.2.treeLineHigh=2400&filter.2.screeLine=2700&filter.2.snowLine=2800&filter.2.rockSlope=40&filter.2.forestCover=0.55&filter.2.gullies=0.003&filter.2.rivers=0.3&filter.2.lakeDepth=251&filter.2.lakeArea=0.05&filter.2.lakeMaxArea=2&filter.2.variation=0.6&filter.2.treeSize=2&filter.2.treeHeight=30'
    },
    {
      id: 'perlin-hydraulic',
      label: 'Perlin Noise + Hydraulic Erosion',
      url: '?seed=927437&base=perlin-noise&base.frequency=3&base.amplitude=1.5&base.lacunarity=2&base.persistence=0.5&base.octaves=5&filter.0=hydraulic-erosion&filter.0.resolution=2049&filter.0.steps=500&filter.0.capacity=2&filter.0.deposition=0.1&filter.0.softness=0.48&filter.0.rainAmount=0.002&filter.0.rainInterval=65&filter.0.rainMode=altitude&filter.0.evaporation=0&filter.0.edges=drain&filter.0.talusAngle=58&filter.0.thermalRate=0.05&filter.1=vegetation-zones&filter.1.water=0.2&filter.1.lakeAltitude=400&filter.1.peakAltitude=2550&filter.1.treeLineLow=1800&filter.1.treeLineHigh=2400&filter.1.screeLine=2700&filter.1.snowLine=2800&filter.1.rockSlope=40&filter.1.forestCover=0.55&filter.1.gullies=0.003&filter.1.rivers=0.3&filter.1.lakeDepth=63&filter.1.lakeArea=0.05&filter.1.lakeMaxArea=1&filter.1.variation=0.6&filter.1.treeSize=4&filter.1.treeHeight=30'
    },
    {
      id: 'river-erosion-erosion-mountain',
      label: 'River Networks + Stateless Erosion + Hydraulic Erosion (Mountain)',
      url: '?seed=716204&base=river-network&base.domainKm=20&base.mouths=8&base.maxPriority=5&base.edgeLength=2&base.zeta=20&base.pContinue=0.2&base.pSymmetric=0.1&base.pAsymmetric=0.7&base.riverSlope=0.02&base.terrainSlope=0.15&base.primitivesPerCell=70&base.meander=0.5&base.roughness=0&base.smoothing=3&base.carveStrength=0&base.verticalExaggeration=8&filter.0=stateless-erosion&filter.0.scale=0.07&filter.0.strength=0.22&filter.0.gullyWeight=0.5&filter.0.detail=1.5&filter.0.ridgeRounding=0.1&filter.0.creaseRounding=0&filter.0.inputRounding=0.1&filter.0.octaveRounding=2&filter.0.inputOnset=1.25&filter.0.octaveOnset=1.25&filter.0.ridgeMapInputOnset=2.8&filter.0.ridgeMapOctaveOnset=1.5&filter.0.assumedSlope=0.7&filter.0.assumedSlopeAmount=1&filter.0.cellScale=0.7&filter.0.normalization=0.5&filter.0.octaves=5&filter.0.lacunarity=2&filter.0.gain=0.5&filter.0.heightOffset=-0.65&filter.0.heightOffsetFade=0&filter.0.fadeTargetRange=0.0375&filter.1=hydraulic-erosion&filter.1.resolution=1025&filter.1.steps=1000&filter.1.capacity=2&filter.1.deposition=0.1&filter.1.softness=0.3&filter.1.rainAmount=0.001&filter.1.rainInterval=65&filter.1.rainMode=altitude&filter.1.evaporation=0&filter.1.edges=drain&filter.1.talusAngle=60&filter.1.thermalRate=0.05&filter.2=vegetation-zones&filter.2.water=0.04&filter.2.lakeAltitude=0&filter.2.peakAltitude=4500&filter.2.treeLineLow=1800&filter.2.treeLineHigh=2800&filter.2.screeLine=2700&filter.2.snowLine=2800&filter.2.rockSlope=40&filter.2.forestCover=0.55&filter.2.gullies=0.003&filter.2.rivers=0.3&filter.2.lakeDepth=15&filter.2.lakeArea=0.05&filter.2.lakeMaxArea=2&filter.2.variation=0.6&filter.2.treeSize=2&filter.2.treeHeight=30'
    },
  ],
};
