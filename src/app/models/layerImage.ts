export interface LayerImage {
  label: string;
  size: number;
  elevation: Float32Array;
  color?: Uint8ClampedArray;
}

export interface ValueRange {
  min: number;
  max: number;
}

export function layerImage(
  label: string,
  size: number,
  elevation: Float32Array,
  color?: Uint8ClampedArray,
): LayerImage {
  return color ? { label, size, elevation, color } : { label, size, elevation };
}

export function valueRange(values: Iterable<number>): ValueRange {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { min, max };
}

export function zeroElevation(image: LayerImage): LayerImage {
  const { min } = valueRange(image.elevation);
  return { ...image, elevation: image.elevation.map((value) => value - min) };
}

export function buffersOf(images: readonly LayerImage[]) {
  const buffers = new Set<ArrayBufferLike>();
  for (const { elevation, color } of images) {
    buffers.add(elevation.buffer);
    if (color) {
      buffers.add(color.buffer);
    }
  }
  return buffers;
}

export function byteSize(images: readonly LayerImage[]) {
  let bytes = 0;
  for (const buffer of buffersOf(images)) {
    bytes += buffer.byteLength;
  }
  return bytes;
}
