import * as THREE from 'three';
import { COLOR, Theme } from './theme';

const PEDESTAL_HEIGHT = 0.2;
const PEDESTAL_SIZE = 2.2;
const SHADOW_MAP_SIZE = 2048;
const SHADOW_RADIUS = 5;

export const SUN_POSITION = new THREE.Vector3(4, 7, -4);

export class Stage {
  readonly object = new THREE.Group();
  private readonly grid = createGrid();
  private readonly floor = createFloor();
  private readonly ground = new THREE.Group().add(this.grid, this.floor);
  private readonly pedestal = createPedestalCube();
  private readonly light = createLight();

  constructor() {
    this.object.add(this.ground, this.pedestal, this.light, new THREE.AmbientLight(0xffffff, 0.1));
  }

  applyTheme(theme: Theme) {
    this.grid.material.color.set(theme.grid);
    this.floor.material.color.set(theme.shadow);
    this.floor.material.opacity = theme.shadowOpacity;
  }

  pedestalCorners() {
    const half = PEDESTAL_SIZE / 2;
    return [-half, half].flatMap((x) =>
      [-PEDESTAL_HEIGHT, 0].flatMap((y) => [-half, half].map((z) => new THREE.Vector3(x, y, z))),
    );
  }

  setGroundVisible(visible: boolean) {
    const wasVisible = this.ground.visible;
    this.ground.visible = visible;
    return () => {
      this.ground.visible = wasVisible;
    };
  }

  sharpenShadows(factor: number) {
    const { shadow } = this.light;
    shadow.mapSize.setScalar(SHADOW_MAP_SIZE * factor);
    shadow.radius = SHADOW_RADIUS * factor;
    return () => {
      shadow.mapSize.setScalar(SHADOW_MAP_SIZE);
      shadow.radius = SHADOW_RADIUS;
    };
  }

  dispose() {
    this.grid.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.pedestal.geometry.dispose();
    this.pedestal.material.dispose();
    this.light.dispose();
  }
}

function createGrid() {
  const grid = new THREE.GridHelper(50, 100, 0xffffff, 0xffffff);
  grid.position.y = -PEDESTAL_HEIGHT - 0.001;
  return grid;
}

function createFloor() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial());
  floor.position.y = -PEDESTAL_HEIGHT + 0.01;
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  return floor;
}

function createPedestalCube() {
  const pedestal = new THREE.Mesh(
    new THREE.BoxGeometry(PEDESTAL_SIZE, PEDESTAL_HEIGHT, PEDESTAL_SIZE),
    new THREE.MeshStandardMaterial({ color: COLOR.STONE[950] }),
  );
  pedestal.position.y = -PEDESTAL_HEIGHT / 2;
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  return pedestal;
}

function createLight() {
  const light = new THREE.DirectionalLight(0xffffff, 3);
  light.position.copy(SUN_POSITION);
  light.castShadow = true;
  light.shadow.mapSize.setScalar(SHADOW_MAP_SIZE);
  light.shadow.radius = SHADOW_RADIUS;
  light.shadow.normalBias = 0.02;
  light.shadow.camera.left = -3;
  light.shadow.camera.bottom = -3;
  light.shadow.camera.right = 3;
  light.shadow.camera.top = 3;
  light.shadow.camera.near = 1;
  light.shadow.camera.far = 20;
  return light;
}
