import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LayerImage } from '../../models/layerImage';
import { Stage } from '../canvas/scene/stage';
import { TerrainBlock } from '../canvas/scene/terrainBlock';
import {
  createCamera,
  createOrbitControls,
  createRenderer,
  FOG_FAR,
  FOG_NEAR,
} from '../canvas/scene/terrainView';
import { THEME, Theme } from '../canvas/scene/theme';

const TEST_THEME: Theme = THEME.light;

class ComparisonSide {
  readonly scene = new THREE.Scene();
  private readonly stage = new Stage();
  private readonly terrainBlock = new TerrainBlock();

  constructor(theme: Theme) {
    const background = new THREE.Color(theme.background);
    this.scene.background = background;
    this.scene.fog = new THREE.Fog(background, FOG_NEAR, FOG_FAR);
    this.scene.add(this.stage.object, this.terrainBlock.object);
    this.stage.applyTheme(theme);
    this.terrainBlock.applyTheme(theme);
  }

  show(image: LayerImage) {
    this.terrainBlock.setImage(image);
  }

  dispose() {
    this.terrainBlock.dispose();
    this.stage.dispose();
  }
}

export class ComparisonView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = createCamera();
  private readonly controls: OrbitControls;
  private readonly sides = [new ComparisonSide(TEST_THEME), new ComparisonSide(TEST_THEME)];
  private readonly resizeObserver = new ResizeObserver(() => this.resize());
  private needsRender = true;
  private interacted = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = createRenderer(canvas);
    this.controls = createOrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.addEventListener('start', () => {
      this.interacted = true;
    });
    this.controls.addEventListener('change', () => {
      this.needsRender = true;
    });
    this.resizeObserver.observe(canvas);
    this.renderer.setAnimationLoop(() => this.renderFrame());
  }

  get rotated() {
    return this.interacted;
  }

  show(left: LayerImage, right: LayerImage) {
    this.sides[0].show(left);
    this.sides[1].show(right);
    this.resetCamera();
    this.interacted = false;
    this.draw();
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.sides.forEach((side) => side.dispose());
    this.controls.dispose();
    this.renderer.dispose();
  }

  private resetCamera() {
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.reset();
    this.controls.enableDamping = true;
  }

  private renderFrame() {
    if (this.controls.update() || this.needsRender) {
      this.draw();
    }
  }

  private draw() {
    this.needsRender = false;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const half = width / 2;
    this.renderer.setScissorTest(true);
    this.sides.forEach((side, index) => {
      this.renderer.setViewport(index * half, 0, half, height);
      this.renderer.setScissor(index * half, 0, half, height);
      this.renderer.render(side.scene, this.camera);
    });
    this.renderer.setScissorTest(false);
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / 2 / height;
    this.camera.updateProjectionMatrix();
    this.needsRender = true;
  }
}
