import { BaseLayer } from '../layer';
import { layerImage } from '../layerImage';
import { SIZE } from '../terrain';

export class Plane extends BaseLayer {
  static readonly type = 'plane';
  static readonly label = 'Plane';
  static readonly parameters = {};

  render() {
    return layerImage(Plane.label, SIZE, new Float32Array(SIZE * SIZE));
  }
}
