import * as THREE from 'three';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

export function fitCameraToPoints(
  camera: THREE.PerspectiveCamera,
  direction: THREE.Vector3,
  points: THREE.Vector3[],
  fill: number,
) {
  const forward = direction.clone().normalize();
  const right = forward.clone().cross(WORLD_UP).normalize();
  const up = right.clone().cross(forward);
  const verticalSlope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * fill;
  const vertical = fitAxis(points, up, forward, verticalSlope);
  const horizontal = fitAxis(points, right, forward, verticalSlope * camera.aspect);

  camera.position
    .copy(right)
    .multiplyScalar(horizontal.offset)
    .addScaledVector(up, vertical.offset)
    .addScaledVector(forward, Math.min(vertical.depth, horizontal.depth));
  camera.lookAt(camera.position.clone().add(forward));
}

function fitAxis(
  points: THREE.Vector3[],
  axis: THREE.Vector3,
  forward: THREE.Vector3,
  slope: number,
) {
  let positiveEdge = -Infinity;
  let negativeEdge = -Infinity;
  for (const point of points) {
    const offset = point.dot(axis);
    const reach = point.dot(forward) * slope;
    positiveEdge = Math.max(positiveEdge, offset - reach);
    negativeEdge = Math.max(negativeEdge, -offset - reach);
  }
  return {
    offset: (positiveEdge - negativeEdge) / 2,
    depth: -(positiveEdge + negativeEdge) / (2 * slope),
  };
}
