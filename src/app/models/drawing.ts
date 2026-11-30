import Srand from 'seeded-rand';
import { Vector2 } from 'three';
import { LayerImage } from './layerImage';
import { Point, Voronoi } from './voronoi';

export type RGB = readonly [number, number, number];
export type ColorImage = LayerImage & { color: Uint8ClampedArray };

const RED: RGB = [255, 0, 0];
const ARROW_HEAD_ANGLE = Math.PI / 6;
const ARROW_HEAD_LENGTH_PER_STROKE = 4;
const VORONOI_POINT_WIDTH = 10;

export interface DrawOptions {
  color?: RGB;
  strokeWidth?: number;
}

export function colorImage(
  label: string,
  size: number,
  elevation: Float32Array,
  background = 0,
): ColorImage {
  return { label, size, elevation, color: new Uint8ClampedArray(size * size * 3).fill(background) };
}

export function mixColors(from: RGB, to: RGB, t: number): RGB {
  return [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t,
  ];
}

export function writeMixedColor(
  target: Uint8ClampedArray,
  offset: number,
  from: RGB,
  to: RGB,
  t: number,
) {
  target[offset] = from[0] + (to[0] - from[0]) * t;
  target[offset + 1] = from[1] + (to[1] - from[1]) * t;
  target[offset + 2] = from[2] + (to[2] - from[2]) * t;
}

export function paintGray(image: ColorImage, pixel: number, gray: number) {
  image.color.fill(gray, pixel * 3, pixel * 3 + 3);
}

export function drawPixel(image: ColorImage, x: number, y: number, options: DrawOptions = {}) {
  const radius = Math.ceil((options.strokeWidth || 1) / 2);
  const radiusSquared = radius * radius;
  const roundedX = Math.round(x);
  const roundedY = Math.round(y);
  const color = options.color ?? RED;
  for (let i = -radius; i <= radius; i++) {
    for (let j = -radius; j <= radius; j++) {
      const pixelX = roundedX + i;
      const pixelY = roundedY + j;
      const isInside = pixelX >= 0 && pixelX < image.size && pixelY >= 0 && pixelY < image.size;
      if (isInside && i * i + j * j <= radiusSquared) {
        image.color.set(color, (pixelX + pixelY * image.size) * 3);
      }
    }
  }
}

export function drawLine(
  image: ColorImage,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  options: DrawOptions = {},
) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));

  for (let step = 0; step <= steps; step++) {
    const x = Math.round(fromX + (dx * step) / steps);
    const y = Math.round(fromY + (dy * step) / steps);
    drawPixel(image, x, y, options);
  }
}

export function drawPolyline(image: ColorImage, points: readonly Point[], options: DrawOptions) {
  for (let i = 1; i < points.length; i++) {
    drawLine(image, points[i - 1].x, points[i - 1].y, points[i].x, points[i].y, options);
  }
}

export function drawVector(
  image: ColorImage,
  vector: Vector2,
  x: number,
  y: number,
  options: DrawOptions = {},
) {
  const arrowHeadLength = ARROW_HEAD_LENGTH_PER_STROKE * (options.strokeWidth ?? 1);
  const angle = Math.atan2(vector.y, vector.x);
  const leftAngle = angle + Math.PI - ARROW_HEAD_ANGLE;
  const rightAngle = angle + Math.PI + ARROW_HEAD_ANGLE;
  const tipX = x + vector.x;
  const tipY = y + vector.y;

  drawLine(
    image,
    tipX,
    tipY,
    tipX + arrowHeadLength * Math.cos(leftAngle),
    tipY + arrowHeadLength * Math.sin(leftAngle),
    options,
  );
  drawLine(
    image,
    tipX,
    tipY,
    tipX + arrowHeadLength * Math.cos(rightAngle),
    tipY + arrowHeadLength * Math.sin(rightAngle),
    options,
  );
  drawLine(image, x, y, tipX, tipY, options);
}

export function drawRegions(
  image: ColorImage,
  lookup: ArrayLike<number>,
  regionCount: number,
  colorOf: (region: number) => RGB,
) {
  const colors = Array.from({ length: regionCount }, (_, region) => colorOf(region));
  for (let i = 0; i < lookup.length; i++) {
    image.color.set(colors[lookup[i]], i * 3);
  }
}

export function drawVoronoi(image: ColorImage, voronoi: Voronoi) {
  const random = new Srand(0);
  const randomChannel = () => random.intInRange(0, 255);
  drawRegions(image, voronoi.lookup, voronoi.points.length, () => [
    randomChannel(),
    randomChannel(),
    randomChannel(),
  ]);

  for (const point of voronoi.points) {
    drawPixel(image, point.x, point.y, { color: RED, strokeWidth: VORONOI_POINT_WIDTH });
  }
}
