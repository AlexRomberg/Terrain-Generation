import { MathUtils, Vector2 } from 'three';
import {
  ColorImage,
  colorImage,
  drawLine,
  drawPixel,
  drawPolyline,
  drawRegions,
  drawVector,
  mixColors,
  paintGray,
  RGB,
} from '../drawing';
import { BaseLayer, ProgressReporter, scaleReport } from '../layer';
import { layerImage, valueRange } from '../layerImage';
import { numberParam } from '../parameterSpec';
import { Classification, classifyRivers, RosgenType } from '../riverNetworks/classifications';
import { createDomain, Domain } from '../riverNetworks/domain';
import { growRiverNetwork, RiverNode } from '../riverNetworks/graph';
import { computeHydrology, CrestEdgeKind, Hydrology } from '../riverNetworks/hydrology';
import {
  createTerrainPrimitives,
  evaluateTerrain,
  TerrainPrimitive,
} from '../riverNetworks/primitives';
import { buildRiverPaths, RiverPath } from '../riverNetworks/riverPaths';
import {
  createRiverSlopeMap,
  createTerrainSlopeMap,
  RIVER_SLOPE_MAX,
  RIVER_SLOPE_MIN,
  SlopeMap,
} from '../riverNetworks/slopeMaps';
import { ELEVATION_TO_MAP_HEIGHT, SIZE } from '../terrain';

const RESULT_LABEL = 'River Network Result';
const WHITE: RGB = [255, 255, 255];
const BORDER_GRAY = 110;
const INLAND_GRAY = 225;
const MOUTH_COLOR: RGB = [220, 40, 40];
const MOUTH_BASE_WIDTH = 10;
const MOUTH_WIDTH_PER_PRIORITY = 6;
const INWARD_ARROW_WIDTH = 4;
const MOUTH_SPACING_EDGES = 2;
const CORNER_MARGIN_EDGES = 0.75;
const CLEARANCE_EDGES = 0.75;
const RIVER_SLOPE_SEED_OFFSET = 101;
const GROWTH_SEED_OFFSET = 202;
const TERRAIN_SLOPE_SEED_OFFSET = 303;
const MEANDER_SEED_OFFSET = 404;
const PRIMITIVE_SEED_OFFSET = 505;
const ROUGHNESS_SEED_OFFSET = 606;
const GROWTH_PROGRESS_SHARE = 0.2;
const HYDROLOGY_PROGRESS_SHARE = 0.3;
const CLASSIFICATION_PROGRESS_SHARE = 0.31;
const PATHS_PROGRESS_SHARE = 0.33;
const PRIMITIVES_PROGRESS_SHARE = 0.4;
const EVALUATION_PROGRESS_SHARE = 0.95;
const CARVE_BACKGROUND = 245;
const CARVE_COLOR: RGB = [30, 80, 200];
const PRIMITIVE_DOT_WIDTH = 6;
const PRIMITIVE_RIVER_COLOR: RGB = [70, 120, 210];
const PATH_RIDGE_COLOR: RGB = [215, 215, 215];
const FLAT_GRAY = 250;
const STEEP_GRAY = 180;
const EDGE_BASE_WIDTH = 2;
const EDGE_WIDTH_PER_ORDER = 2;
const TREE_SATURATION = 0.65;
const TREE_LIGHTNESS = 0.45;
const GOLDEN_RATIO = 0.618033988749895;
const WATERSHED_TINT = 0.6;
const CELL_SHADE_VARIATION = 0.08;
const CELL_SHADE_STEPS = 5;
const RIDGE_COLOR: RGB = [60, 60, 60];
const RIDGE_WIDTH = 2;
const CREST_BACKGROUND = 245;
const CREST_EDGE_WIDTH = 6;
const CREST_VERTEX_WIDTH = 12;
const CREST_RIVER_COLOR: RGB = [70, 120, 210];
const CREST_RIVER_WIDTH = 2;
const BORDER_EDGE_COLOR: RGB = [160, 160, 160];
const TYPE_BACKGROUND = 250;
const TYPE_MIN_WIDTH = 2;
const TYPE_WIDTH_RANGE = 14;
const ROSGEN_COLORS: Record<RosgenType, RGB> = {
  A: [200, 40, 40],
  B: [235, 140, 30],
  C: [60, 150, 60],
  E: [20, 160, 170],
  D: [140, 70, 190],
  delta: [30, 50, 140],
};
const ELEVATION_RAMP: readonly (readonly [number, RGB])[] = [
  [0, [40, 90, 160]],
  [0.33, [90, 160, 90]],
  [0.66, [170, 125, 75]],
  [1, [250, 250, 250]],
];

interface RiverStyle {
  colorOf: (node: RiverNode) => RGB;
  widthOf: (node: RiverNode) => number;
  mouthWidthOf?: (mouth: RiverNode) => number;
}

const STRAHLER_STYLE: RiverStyle = {
  colorOf: (node) => treeColor(node.tree),
  widthOf: (node) => EDGE_BASE_WIDTH + EDGE_WIDTH_PER_ORDER * node.strahler,
};

const parameters = {
  domainKm: numberParam('Domain Width (km)', 15, 5, 200, 5),
  mouths: numberParam('River Mouths', 4, 1, 30, 1),
  maxPriority: numberParam('Max Priority', 5, 1, 8, 1),
  edgeLength: numberParam('Edge Length (km)', 2, 0.5, 5, 0.1),
  zeta: numberParam('Elevation Window ζ (m)', 20, 0, 200, 1),
  pContinue: numberParam('P Continue', 0.2, 0, 1, 0.05),
  pSymmetric: numberParam('P Symmetric', 0.1, 0, 1, 0.05),
  pAsymmetric: numberParam('P Asymmetric', 0.7, 0, 1, 0.05),
  riverSlope: numberParam('River Slope', 0.02, 0.001, 0.1, 0.001),
  terrainSlope: numberParam('Terrain Slope λ', 0.15, 0, 0.25, 0.01),
  primitivesPerCell: numberParam('Primitives per Cell', 50, 5, 100, 5),
  meander: numberParam('Meander Strength', 0.5, 0, 1, 0.05),
  roughness: numberParam('Roughness', 0.1, 0, 0.5, 0.01),
  smoothing: numberParam('Bump Smoothing', 1, 1, 4, 0.1),
  carveStrength: numberParam('River Carve Strength', 0, 0, 1, 0.05),
  verticalExaggeration: numberParam('Vertical Exaggeration', 8, 1, 20, 0.5),
};

export class RiverNetwork extends BaseLayer<typeof parameters> {
  static readonly type = 'river-network';
  static readonly label = 'River Network';
  static readonly parameters = parameters;

  render(report: ProgressReporter) {
    const { paths, primitives } = this.build(report);
    const { height } = this.evaluate(paths, primitives, false, report);
    return layerImage(RESULT_LABEL, SIZE, this.toElevation(height));
  }

  override renderLayers(report: ProgressReporter) {
    const { domain, nodes, riverSlope, hydrology, classification, paths, primitives } =
      this.build(report);
    const { height, terrain, riverWeight } = this.evaluate(paths, primitives, true, report);
    const result = layerImage(RESULT_LABEL, SIZE, this.toElevation(height));
    const terrainOnly = layerImage('Terrain Primitives Only', SIZE, this.toElevation(terrain!));
    return [
      this.drawDomain(domain, result.elevation),
      this.drawGraph(domain, nodes, riverSlope, result.elevation),
      drawWatersheds(domain, nodes, hydrology, result.elevation),
      drawCrests(domain, nodes, hydrology, result.elevation),
      drawRosgenTypes(domain, nodes, classification, result.elevation),
      drawPaths(domain, hydrology, paths, result.elevation),
      drawPrimitives(domain, hydrology, paths, primitives, result.elevation),
      terrainOnly,
      drawCarveWeight(riverWeight!, result.elevation),
      result,
    ];
  }

  private get metersPerPixel() {
    return (this.params.domainKm * 1000) / (SIZE - 1);
  }

  private get edgeLengthPixels() {
    return (this.params.edgeLength * 1000) / this.metersPerPixel;
  }

  private build(report: ProgressReporter) {
    const { params, seed, edgeLengthPixels: edgeLength, metersPerPixel } = this;
    const domain = createDomain(
      SIZE,
      {
        mouthCount: params.mouths,
        maxPriority: params.maxPriority,
        mouthSpacing: MOUTH_SPACING_EDGES * edgeLength,
        cornerMargin: CORNER_MARGIN_EDGES * edgeLength,
      },
      seed,
    );
    const riverSlope = createRiverSlopeMap(SIZE, params.riverSlope, seed + RIVER_SLOPE_SEED_OFFSET);
    const nodes = growRiverNetwork(
      domain,
      {
        edgeLength,
        metersPerPixel,
        zeta: params.zeta,
        pContinue: params.pContinue,
        pSymmetric: params.pSymmetric,
        pAsymmetric: params.pAsymmetric,
        borderMargin: CORNER_MARGIN_EDGES * edgeLength,
        clearance: CLEARANCE_EDGES * edgeLength,
        kappa: Math.max(params.terrainSlope, RIVER_SLOPE_MAX * params.riverSlope),
        maxPriority: params.maxPriority,
        riverSlope,
      },
      seed + GROWTH_SEED_OFFSET,
      scaleReport(report, 0, GROWTH_PROGRESS_SHARE),
    );
    report(GROWTH_PROGRESS_SHARE);
    const hydrology = computeHydrology(domain, nodes, {
      metersPerPixel,
      terrainSlope: createTerrainSlopeMap(
        SIZE,
        params.terrainSlope,
        seed + TERRAIN_SLOPE_SEED_OFFSET,
      ),
    });
    report(HYDROLOGY_PROGRESS_SHARE);
    const classification = classifyRivers(nodes, hydrology, {
      edgeLengthMeters: params.edgeLength * 1000,
    });
    report(CLASSIFICATION_PROGRESS_SHARE);
    const paths = buildRiverPaths(
      nodes,
      hydrology,
      classification,
      { edgeLength, meander: params.meander },
      seed + MEANDER_SEED_OFFSET,
    );
    report(PATHS_PROGRESS_SHARE);
    const primitives = createTerrainPrimitives(
      nodes,
      hydrology,
      paths,
      {
        size: SIZE,
        metersPerPixel,
        primitivesPerCell: params.primitivesPerCell,
        roughness: params.roughness,
        smoothing: params.smoothing,
      },
      seed + PRIMITIVE_SEED_OFFSET,
    );
    report(PRIMITIVES_PROGRESS_SHARE);
    return { domain, nodes, riverSlope, hydrology, classification, paths, primitives };
  }

  private evaluate(
    paths: RiverPath[],
    primitives: TerrainPrimitive[],
    keepLayers: boolean,
    report: ProgressReporter,
  ) {
    const evaluation = evaluateTerrain(
      primitives,
      paths,
      {
        size: SIZE,
        metersPerPixel: this.metersPerPixel,
        edgeLength: this.edgeLengthPixels,
        carveStrength: this.params.carveStrength,
        keepLayers,
      },
      this.seed + ROUGHNESS_SEED_OFFSET,
      scaleReport(report, PRIMITIVES_PROGRESS_SHARE, EVALUATION_PROGRESS_SHARE),
    );
    report(EVALUATION_PROGRESS_SHARE);
    return evaluation;
  }

  private toElevation(meters: Float32Array) {
    const { verticalExaggeration, domainKm } = this.params;
    const scale = verticalExaggeration / (domainKm * 1000) / ELEVATION_TO_MAP_HEIGHT;
    return meters.map((value) => value * scale);
  }

  private drawDomain(domain: Domain, elevation: Float32Array) {
    const { size, coastDistance, mouths } = domain;
    const image = colorImage('Domain and Mouths', size, elevation);
    const maxDistance = Math.max(1, valueRange(coastDistance).max);

    for (let i = 0; i < coastDistance.length; i++) {
      paintGray(
        image,
        i,
        BORDER_GRAY + (INLAND_GRAY - BORDER_GRAY) * (coastDistance[i] / maxDistance),
      );
    }

    const arrowLength = this.edgeLengthPixels;
    for (const mouth of mouths) {
      const arrow = new Vector2(mouth.inward.x * arrowLength, mouth.inward.y * arrowLength);
      drawVector(image, arrow, mouth.x, mouth.y, {
        color: MOUTH_COLOR,
        strokeWidth: INWARD_ARROW_WIDTH,
      });
      drawPixel(image, mouth.x, mouth.y, {
        color: MOUTH_COLOR,
        strokeWidth: priorityMouthWidth(mouth),
      });
    }

    return image;
  }

  private drawGraph(
    domain: Domain,
    nodes: RiverNode[],
    riverSlope: SlopeMap,
    elevation: Float32Array,
  ) {
    const { size } = domain;
    const image = colorImage('River Graph (Strahler)', size, elevation);
    const lowest = RIVER_SLOPE_MIN * this.params.riverSlope;
    const range = (RIVER_SLOPE_MAX - RIVER_SLOPE_MIN) * this.params.riverSlope;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const steepness = (riverSlope(x, y) - lowest) / range;
        paintGray(image, x + y * size, FLAT_GRAY - (FLAT_GRAY - STEEP_GRAY) * steepness);
      }
    }

    drawRivers(image, nodes, STRAHLER_STYLE);
    return image;
  }
}

function drawCarveWeight(riverWeight: Float32Array, elevation: Float32Array) {
  const image = colorImage('River Carve Weight', SIZE, elevation);
  for (let i = 0; i < riverWeight.length; i++) {
    const weight = riverWeight[i];
    for (let channel = 0; channel < 3; channel++) {
      image.color[i * 3 + channel] =
        CARVE_BACKGROUND + (CARVE_COLOR[channel] - CARVE_BACKGROUND) * weight;
    }
  }
  return image;
}

function drawWatersheds(
  domain: Domain,
  nodes: RiverNode[],
  hydrology: Hydrology,
  elevation: Float32Array,
) {
  const image = colorImage('Watersheds', domain.size, elevation);

  drawRegions(image, hydrology.voronoi.lookup, nodes.length, (cell) => {
    const shade =
      1 + CELL_SHADE_VARIATION * ((cell % CELL_SHADE_STEPS) / (CELL_SHADE_STEPS - 1) - 0.5);
    const [red, green, blue] = mixColors(treeColor(nodes[cell].tree), WHITE, WATERSHED_TINT);
    return [red * shade, green * shade, blue * shade];
  });
  drawCrestEdges(image, hydrology, ['ridge'], () => RIDGE_COLOR, RIDGE_WIDTH);
  drawRivers(image, nodes, STRAHLER_STYLE);
  return image;
}

function drawCrests(
  domain: Domain,
  nodes: RiverNode[],
  hydrology: Hydrology,
  elevation: Float32Array,
) {
  const image = colorImage('Crest Elevation', domain.size, elevation, CREST_BACKGROUND);
  const { vertices } = hydrology;
  const highest = highestCrest(hydrology);

  drawCrestEdges(image, hydrology, ['border'], () => BORDER_EDGE_COLOR, RIDGE_WIDTH);
  drawRivers(image, nodes, {
    colorOf: () => CREST_RIVER_COLOR,
    widthOf: () => CREST_RIVER_WIDTH,
  });
  drawCrestEdges(
    image,
    hydrology,
    ['ridge'],
    (from, to) => elevationColor((vertices[from].z + vertices[to].z) / 2 / highest),
    CREST_EDGE_WIDTH,
  );
  for (const vertex of vertices) {
    drawPixel(image, vertex.x, vertex.y, {
      color: elevationColor(vertex.z / highest),
      strokeWidth: CREST_VERTEX_WIDTH,
    });
  }
  return image;
}

function drawRosgenTypes(
  domain: Domain,
  nodes: RiverNode[],
  classification: Classification,
  elevation: Float32Array,
) {
  const image = colorImage('Rosgen Types and Flow', domain.size, elevation, TYPE_BACKGROUND);
  const widest = Math.max(0, valueRange(classification.width).max);
  const strokeOf = (node: RiverNode) =>
    TYPE_MIN_WIDTH + (TYPE_WIDTH_RANGE * classification.width[node.id]) / widest;

  drawRivers(image, nodes, {
    colorOf: (node) => ROSGEN_COLORS[classification.type[node.id]],
    widthOf: strokeOf,
    mouthWidthOf: (mouth) => MOUTH_BASE_WIDTH + 2 * strokeOf(mouth),
  });
  return image;
}

function drawPaths(
  domain: Domain,
  hydrology: Hydrology,
  paths: RiverPath[],
  elevation: Float32Array,
) {
  const image = colorImage('River Paths', domain.size, elevation, TYPE_BACKGROUND);
  const widest = Math.max(0, valueRange(paths.map((path) => path.width)).max);

  drawCrestEdges(image, hydrology, ['ridge'], () => PATH_RIDGE_COLOR, RIDGE_WIDTH);
  for (const path of [...paths].sort((a, b) => a.width - b.width)) {
    drawPolyline(image, path.points, {
      color: ROSGEN_COLORS[path.type],
      strokeWidth: TYPE_MIN_WIDTH + (TYPE_WIDTH_RANGE * path.width) / widest,
    });
  }
  return image;
}

function drawPrimitives(
  domain: Domain,
  hydrology: Hydrology,
  paths: RiverPath[],
  primitives: TerrainPrimitive[],
  elevation: Float32Array,
) {
  const image = colorImage('Terrain Primitives', domain.size, elevation, TYPE_BACKGROUND);
  const highest = highestCrest(hydrology);

  drawCrestEdges(image, hydrology, ['ridge'], () => PATH_RIDGE_COLOR, RIDGE_WIDTH);
  for (const path of paths) {
    drawPolyline(image, path.points, {
      color: PRIMITIVE_RIVER_COLOR,
      strokeWidth: CREST_RIVER_WIDTH,
    });
  }
  for (const primitive of primitives) {
    drawPixel(image, primitive.x, primitive.y, {
      color: elevationColor(primitive.z / highest),
      strokeWidth: PRIMITIVE_DOT_WIDTH,
    });
  }
  return image;
}

function drawCrestEdges(
  image: ColorImage,
  hydrology: Hydrology,
  kinds: CrestEdgeKind[],
  colorOf: (from: number, to: number) => RGB,
  strokeWidth: number,
) {
  for (const cell of hydrology.cells) {
    for (const edge of cell.edges) {
      if (!kinds.includes(edge.kind) || (edge.neighbour >= 0 && edge.neighbour < cell.node)) {
        continue;
      }
      const from = hydrology.vertices[edge.from];
      const to = hydrology.vertices[edge.to];
      drawLine(image, from.x, from.y, to.x, to.y, {
        color: colorOf(edge.from, edge.to),
        strokeWidth,
      });
    }
  }
}

function drawRivers(
  image: ColorImage,
  nodes: RiverNode[],
  { colorOf, widthOf, mouthWidthOf = priorityMouthWidth }: RiverStyle,
) {
  const upstreamNodes = nodes
    .filter((node) => node.parent >= 0)
    .sort((a, b) => widthOf(a) - widthOf(b));
  for (const node of upstreamNodes) {
    const parent = nodes[node.parent];
    drawLine(image, parent.x, parent.y, node.x, node.y, {
      color: colorOf(node),
      strokeWidth: widthOf(node),
    });
  }
  for (const mouth of nodes.filter((node) => node.parent < 0)) {
    drawPixel(image, mouth.x, mouth.y, {
      color: colorOf(mouth),
      strokeWidth: mouthWidthOf(mouth),
    });
  }
}

function priorityMouthWidth(mouth: { priority: number }) {
  return MOUTH_BASE_WIDTH + MOUTH_WIDTH_PER_PRIORITY * mouth.priority;
}

function highestCrest(hydrology: Hydrology) {
  return Math.max(1, valueRange(hydrology.vertices.map((vertex) => vertex.z)).max);
}

function elevationColor(fraction: number): RGB {
  const t = MathUtils.clamp(fraction, 0, 1);
  const upper = ELEVATION_RAMP.findIndex(([stop]) => stop >= t);
  if (upper <= 0) {
    return ELEVATION_RAMP[0][1];
  }
  const [fromStop, fromColor] = ELEVATION_RAMP[upper - 1];
  const [toStop, toColor] = ELEVATION_RAMP[upper];
  return mixColors(fromColor, toColor, (t - fromStop) / (toStop - fromStop));
}

function treeColor(tree: number): RGB {
  const hue = (tree * GOLDEN_RATIO) % 1;
  const chroma = (1 - Math.abs(2 * TREE_LIGHTNESS - 1)) * TREE_SATURATION;
  const sector = hue * 6;
  const second = chroma * (1 - Math.abs((sector % 2) - 1));
  const offset = TREE_LIGHTNESS - chroma / 2;
  const [r, g, b] = [
    [chroma, second, 0],
    [second, chroma, 0],
    [0, chroma, second],
    [0, second, chroma],
    [second, 0, chroma],
    [chroma, 0, second],
  ][Math.floor(sector) % 6];
  return [(r + offset) * 255, (g + offset) * 255, (b + offset) * 255];
}
