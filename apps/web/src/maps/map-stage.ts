import type { MapObjectDto, PointDto } from '@epiquest/shared';
import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import {
  gridCells,
  hexCorners,
  lengthToPixel,
  mapPixelSize,
  squareGridLines,
  type Grid,
} from './grid.ts';
import { DEFAULT_STYLE, shapeOutline } from './shapes.ts';

export type StageScene = {
  grid: Grid;
  background: { texture: Texture; offset: PointDto } | null;
  objects: MapObjectDto[];
  textures: ReadonlyMap<string, Texture>;
};

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 8;
const GM_LAYER_ALPHA = 0.5;
const STAGE_COLOR = '#0c152a';
const MAP_COLOR = '#14213d';
const GRID_COLOR = '#f6efdf';

export async function loadTexture(url: string): Promise<Texture> {
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) {
    throw new Error(`Image ${url} answered ${response.status}`);
  }
  return Texture.from(await createImageBitmap(await response.blob()));
}

export class MapStage {
  private readonly app = new Application();
  private readonly world = new Container();
  private readonly mapArea = new Graphics();
  private readonly backgroundLayer = new Container();
  private readonly backgroundMask = new Graphics();
  private readonly gridLayer = new Graphics();
  private readonly objectsLayer = new Container();
  private grid: Grid | null = null;
  private dragFrom: PointDto | null = null;

  async mount(host: HTMLElement): Promise<void> {
    await this.app.init({ resizeTo: host, background: STAGE_COLOR, antialias: true });
    this.app.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.app.canvas);
    this.world.addChild(
      this.mapArea,
      this.backgroundMask,
      this.backgroundLayer,
      this.objectsLayer,
      this.gridLayer,
    );
    this.backgroundLayer.mask = this.backgroundMask;
    this.app.stage.addChild(this.world);
    this.listen();
  }

  render(scene: StageScene): void {
    const firstRender = this.grid === null;
    this.grid = scene.grid;
    const size = mapPixelSize(scene.grid);
    this.mapArea.clear().rect(0, 0, size.width, size.height).fill(MAP_COLOR);
    this.backgroundMask.clear().rect(0, 0, size.width, size.height).fill(0xffffff);
    this.renderBackground(scene);
    this.renderObjects(scene);
    this.renderGrid(scene.grid);
    if (firstRender) {
      this.fit();
    }
  }

  zoomBy(factor: number, around?: PointDto): void {
    const anchor = around ?? { x: this.app.screen.width / 2, y: this.app.screen.height / 2 };
    const scale = this.world.scale.x;
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale * factor));
    const worldX = (anchor.x - this.world.x) / scale;
    const worldY = (anchor.y - this.world.y) / scale;
    this.world.scale.set(next);
    this.world.position.set(anchor.x - worldX * next, anchor.y - worldY * next);
  }

  panBy(dx: number, dy: number): void {
    this.world.position.set(this.world.x + dx, this.world.y + dy);
  }

  fit(): void {
    if (!this.grid) return;
    const size = mapPixelSize(this.grid);
    const { width, height } = this.app.screen;
    const scale = Math.min(width / size.width, height / size.height) * 0.95;
    this.world.scale.set(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale)));
    this.world.position.set(
      (width - size.width * this.world.scale.x) / 2,
      (height - size.height * this.world.scale.y) / 2,
    );
  }

  destroy(): void {
    this.app.destroy(true, { children: true });
  }

  private renderBackground(scene: StageScene) {
    this.backgroundLayer.removeChildren().forEach((child) => child.destroy());
    if (!scene.background) return;
    const sprite = new Sprite(scene.background.texture);
    sprite.position.set(
      lengthToPixel(scene.grid, scene.background.offset.x),
      lengthToPixel(scene.grid, scene.background.offset.y),
    );
    this.backgroundLayer.addChild(sprite);
  }

  private renderObjects(scene: StageScene) {
    this.objectsLayer.removeChildren().forEach((child) => child.destroy());
    const ordered = [
      ...scene.objects.filter((object) => object.layer === 'background'),
      ...scene.objects.filter((object) => object.layer === 'decor'),
      ...scene.objects.filter((object) => object.layer === 'gm'),
    ];
    for (const object of ordered) {
      const view = this.objectView(scene, object);
      if (object.layer === 'gm') {
        view.alpha *= GM_LAYER_ALPHA;
      }
      this.objectsLayer.addChild(view);
    }
  }

  private objectView(scene: StageScene, object: MapObjectDto): Container {
    const texture = object.assetId ? scene.textures.get(object.assetId) : undefined;
    if (texture && object.shape.kind === 'rect') {
      const sprite = new Sprite(texture);
      const width = lengthToPixel(scene.grid, object.shape.width);
      const height = lengthToPixel(scene.grid, object.shape.height);
      const [origin] = shapeOutline(scene.grid, { ...object.shape, rotation: 0 });
      sprite.anchor.set(0.5);
      sprite.width = width;
      sprite.height = height;
      sprite.position.set(origin!.x + width / 2, origin!.y + height / 2);
      sprite.angle = object.shape.rotation;
      return sprite;
    }
    const style = object.style ?? DEFAULT_STYLE;
    const shape = new Graphics().poly(shapeOutline(scene.grid, object.shape), true);
    if (style.fill) {
      shape.fill(style.fill);
    }
    if (style.strokeWidth > 0) {
      shape.stroke({ width: style.strokeWidth, color: style.stroke, join: 'round' });
    }
    shape.alpha = style.opacity;
    return shape;
  }

  private renderGrid(grid: Grid) {
    this.gridLayer.clear();
    if (grid.type === 'square') {
      for (const [from, to] of squareGridLines(grid)) {
        this.gridLayer.moveTo(from.x, from.y).lineTo(to.x, to.y);
      }
    } else {
      for (const cell of gridCells(grid)) {
        this.gridLayer.poly(hexCorners(grid, cell), true);
      }
    }
    this.gridLayer.stroke({ width: 1, color: GRID_COLOR, alpha: 0.35, pixelLine: true });
  }

  private listen() {
    const canvas = this.app.canvas;
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1, { x: event.offsetX, y: event.offsetY });
      },
      { passive: false },
    );
    canvas.addEventListener('pointerdown', (event) => {
      this.dragFrom = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!this.dragFrom) return;
      this.panBy(event.clientX - this.dragFrom.x, event.clientY - this.dragFrom.y);
      this.dragFrom = { x: event.clientX, y: event.clientY };
    });
    const stopDrag = () => {
      this.dragFrom = null;
    };
    canvas.addEventListener('pointerup', stopDrag);
    canvas.addEventListener('pointercancel', stopDrag);
  }
}
