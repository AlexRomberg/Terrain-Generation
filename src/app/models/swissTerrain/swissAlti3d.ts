import { ProgressReporter } from '../layer';
import { SIZE } from '../terrain';
import { CELL_METERS, lv95ToWgs84, SectionWindow, TileRange, tileRange } from './lv95';

const ITEMS_URL =
  'https://data.geo.admin.ch/api/stac/v1/collections/ch.swisstopo.swissalti3d/items';
const PAGE_LIMIT = 100;
const BBOX_PADDING_DEGREES = 0.001;
const PARALLEL_DOWNLOADS = 6;
const ITEM_ID = /^swissalti3d_(\d{4})_(\d+)-(\d+)$/;

interface StacAsset {
  href: string;
  gsd?: number;
}

interface StacItem {
  id: string;
  assets: Record<string, StacAsset>;
}

interface StacPage {
  features: StacItem[];
  links?: { rel: string; href: string }[];
}

export interface Tile {
  kx: number;
  ky: number;
  year: number;
  href: string;
}

interface DecodedTile {
  originX: number;
  originY: number;
  width: number;
  height: number;
  values: ArrayLike<number>;
  noData: number | null;
}

export async function findTiles(window: SectionWindow): Promise<Tile[]> {
  const range = tileRange(window);
  const newest = new Map<string, Tile>();
  let url: string | undefined = `${ITEMS_URL}?bbox=${wgs84Bbox(window)}&limit=${PAGE_LIMIT}`;
  while (url) {
    const page: StacPage = await fetchJson(url);
    for (const item of page.features) {
      const tile = tileOf(item);
      if (tile && inRange(tile, range)) {
        const key = `${tile.kx}-${tile.ky}`;
        if ((newest.get(key)?.year ?? -Infinity) < tile.year) {
          newest.set(key, tile);
        }
      }
    }
    url = page.links?.find((link) => link.rel === 'next')?.href;
  }
  return [...newest.values()];
}

export async function assembleSection(
  window: SectionWindow,
  tiles: readonly Tile[],
  report: ProgressReporter,
): Promise<Float32Array> {
  const heights = new Float32Array(SIZE * SIZE).fill(NaN);
  let done = 0;
  await forEachConcurrent(tiles, PARALLEL_DOWNLOADS, async (tile) => {
    placeTile(heights, window, await loadTile(tile.href));
    report(++done / tiles.length);
  });
  return heights;
}

export function fillGaps(heights: Float32Array) {
  let lowest = Infinity;
  for (const height of heights) {
    if (height < lowest) {
      lowest = height;
    }
  }
  if (lowest === Infinity) {
    return false;
  }
  for (let i = 0; i < heights.length; i++) {
    if (Number.isNaN(heights[i])) {
      heights[i] = lowest;
    }
  }
  return true;
}

function wgs84Bbox({ west, north, east, south }: SectionWindow) {
  const corners = [
    lv95ToWgs84(west, south),
    lv95ToWgs84(west, north),
    lv95ToWgs84(east, south),
    lv95ToWgs84(east, north),
  ];
  const lons = corners.map(({ lon }) => lon);
  const lats = corners.map(({ lat }) => lat);
  return [
    Math.min(...lons) - BBOX_PADDING_DEGREES,
    Math.min(...lats) - BBOX_PADDING_DEGREES,
    Math.max(...lons) + BBOX_PADDING_DEGREES,
    Math.max(...lats) + BBOX_PADDING_DEGREES,
  ].join(',');
}

function tileOf(item: StacItem): Tile | undefined {
  const match = ITEM_ID.exec(item.id);
  const asset = Object.values(item.assets).find(
    (asset) => asset.gsd === CELL_METERS && asset.href.endsWith('.tif'),
  );
  if (!match || !asset) {
    return undefined;
  }
  return { year: Number(match[1]), kx: Number(match[2]), ky: Number(match[3]), href: asset.href };
}

function inRange({ kx, ky }: Tile, { minKx, maxKx, minKy, maxKy }: TileRange) {
  return kx >= minKx && kx <= maxKx && ky >= minKy && ky <= maxKy;
}

async function fetchJson<T>(url: string): Promise<T> {
  return (await fetchOk(url)).json();
}

async function fetchOk(url: string) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`swisstopo request failed (${response.status}): ${url}`);
  }
  return response;
}

async function loadTile(href: string): Promise<DecodedTile> {
  const { fromArrayBuffer } = await import('geotiff');
  const tiff = await fromArrayBuffer(await (await fetchOk(href)).arrayBuffer());
  const image = await tiff.getImage();
  const [resolutionX] = image.getResolution();
  if (resolutionX !== CELL_METERS) {
    throw new Error(`Unexpected swissALTI3D resolution ${resolutionX} m in ${href}`);
  }
  const [originX, originY] = image.getOrigin();
  return {
    originX,
    originY,
    width: image.getWidth(),
    height: image.getHeight(),
    values: await image.readRasters({ interleave: true }),
    noData: image.getGDALNoData(),
  };
}

function placeTile(heights: Float32Array, window: SectionWindow, tile: DecodedTile) {
  const { originX, originY, width, height, values, noData } = tile;
  const { stride } = window;
  const colStart = Math.round((window.west - originX) / CELL_METERS);
  const rowStart = Math.round((originY - window.north) / CELL_METERS);
  const cols = pickedRange(colStart, stride, width);
  const rows = pickedRange(rowStart, stride, height);
  for (let row = rows.first; row <= rows.last; row++) {
    const source = (rowStart + row * stride) * width + colStart;
    const target = row * SIZE;
    for (let col = cols.first; col <= cols.last; col++) {
      const value = values[source + col * stride];
      if (value !== noData) {
        heights[target + col] = value;
      }
    }
  }
}

function pickedRange(start: number, stride: number, length: number) {
  return {
    first: Math.max(0, Math.ceil(-start / stride)),
    last: Math.min(SIZE - 1, Math.floor((length - 1 - start) / stride)),
  };
}

async function forEachConcurrent<T>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<void>,
) {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      await task(items[next++]);
    }
  });
  await Promise.all(runners);
}
