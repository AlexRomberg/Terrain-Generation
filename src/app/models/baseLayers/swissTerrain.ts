import { BaseLayer, ProgressReporter, scaleReport } from '../layer';
import { layerImage } from '../layerImage';
import { numberParam, textParam } from '../parameterSpec';
import {
  CELL_METERS,
  coordinateError,
  EASTING,
  NORTHING,
  parseCoordinate,
  sectionWindow,
  validateEasting,
  validateNorthing,
} from '../swissTerrain/lv95';
import { assembleSection, fillGaps, findTiles } from '../swissTerrain/swissAlti3d';
import { ELEVATION_TO_MAP_HEIGHT, SIZE } from '../terrain';

const LOOKUP_PROGRESS_SHARE = 0.05;
const DOWNLOAD_PROGRESS_SHARE = 0.95;

const parameters = {
  easting: textParam('Easting (LV95)', '2662300', validateEasting),
  northing: textParam('Northing (LV95)', '1203500', validateNorthing),
  scale: numberParam('Scale', 1, 1, 4, 1),
};

export class SwissTerrain extends BaseLayer<typeof parameters> {
  static readonly type = 'swiss-terrain';
  static readonly label = 'swissALTI3D (©swisstopo)';
  static readonly parameters = parameters;

  async render(report: ProgressReporter) {
    const easting = parseCoordinate(this.params.easting, EASTING);
    const northing = parseCoordinate(this.params.northing, NORTHING);
    if (easting === undefined) {
      throw new Error(coordinateError(EASTING));
    }
    if (northing === undefined) {
      throw new Error(coordinateError(NORTHING));
    }

    const window = sectionWindow(easting, northing, this.stride);
    const tiles = await findTiles(window);
    if (!tiles.length) {
      throw noDataError(easting, northing);
    }
    report(LOOKUP_PROGRESS_SHARE);
    const heights = await assembleSection(
      window,
      tiles,
      scaleReport(report, LOOKUP_PROGRESS_SHARE, DOWNLOAD_PROGRESS_SHARE),
    );
    if (!fillGaps(heights)) {
      throw noDataError(easting, northing);
    }

    return layerImage(SwissTerrain.label, SIZE, this.toElevation(heights));
  }

  private get stride() {
    return Math.round(this.params.scale);
  }

  private toElevation(meters: Float32Array) {
    const domainMeters = (SIZE - 1) * CELL_METERS * this.stride;
    const scale = 1 / domainMeters / ELEVATION_TO_MAP_HEIGHT;
    return meters.map((value) => value * scale);
  }
}

function noDataError(easting: number, northing: number) {
  return new Error(
    `No swissALTI3D data around ${easting} / ${northing}. ` +
      'The point must lie in Switzerland or Liechtenstein.',
  );
}
