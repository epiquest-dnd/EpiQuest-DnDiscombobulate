import type {
  MapObjectDto,
  MapObjectStyleDto,
  ObjectLayerKindDto,
  PointDto,
  ShapeDto,
  UpdateMapInput,
} from '@epiquest/shared';
import { computed, ref, shallowRef, watch, type ComputedRef } from 'vue';
import { apiErrorMessage, type Translatable } from '../api/errors.ts';
import {
  addPoint,
  canClose,
  closePolygon,
  moveShape,
  rectFromDrag,
  removeLastPoint,
  type PolygonDraft,
} from './drawing.ts';
import {
  createObjectCommand,
  deleteObjectCommand,
  updateMapCommand,
  updateObjectCommand,
  type EditorContext,
} from './editor-commands.ts';
import { EditorHistory, type EditorCommand } from './editor-history.ts';
import { EDITOR_TOOLS, type EditorTool } from './editor-tools.ts';
import { fromPixel, mapPixelSize, snap, toPixel, type Grid } from './grid.ts';
import { objectAt } from './hit-test.ts';
import type { StagePointerEvent } from './map-stage.ts';
import { DEFAULT_STYLE } from './shapes.ts';
import { bringForward, sendBackward } from './stacking.ts';

const PRIMARY_BUTTON = 0;
const SECONDARY_BUTTON = 2;
const CLOSE_DISTANCE_CELLS = 1 / 3;
const FINE_STEP_CELLS = 0.1;

const ARROWS: Record<string, PointDto> = {
  arrowleft: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 },
  arrowup: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 },
};

const TOOL_SHORTCUTS: Record<string, EditorTool> = {
  v: 'select',
  r: 'rect',
  p: 'polygon',
  h: 'pan',
};

type Drag =
  | { kind: 'rect'; from: PointDto }
  | { kind: 'move'; from: PointDto; object: MapObjectDto; delta: PointDto };

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))
  );
}

export function useMapEditor(context: EditorContext, grid: ComputedRef<Grid>) {
  const history = new EditorHistory();
  const historyVersion = ref(0);
  const tool = ref<EditorTool>('select');
  const layer = ref<ObjectLayerKindDto>('decor');
  const selectedId = ref<string | null>(null);
  const preview = shallowRef<ShapeDto | null>(null);
  const drawingStyle = ref<MapObjectStyleDto>({ ...DEFAULT_STYLE });
  const busy = ref(false);
  const error = ref<Translatable | null>(null);
  let draft: PolygonDraft = { points: [] };
  let drag: Drag | null = null;

  const canUndo = computed(() => historyVersion.value >= 0 && history.canUndo);
  const canRedo = computed(() => historyVersion.value >= 0 && history.canRedo);
  const selectedObject = computed(
    () => context.objects.value.find((object) => object.id === selectedId.value) ?? null,
  );
  const panOnDrag = computed(() => tool.value === 'pan');
  const currentStyle = computed(() => selectedObject.value?.style ?? drawingStyle.value);

  async function perform(action: () => Promise<unknown>) {
    if (busy.value) return;
    busy.value = true;
    error.value = null;
    try {
      await action();
    } catch (failure) {
      error.value = apiErrorMessage(failure);
    } finally {
      busy.value = false;
      historyVersion.value++;
    }
  }

  const run = (command: EditorCommand) => perform(() => history.run(command));
  const undo = () => perform(() => history.undo());
  const redo = () => perform(() => history.redo());

  function resetDrawing() {
    draft = { points: [] };
    drag = null;
    preview.value = null;
  }

  function toGrid(world: PointDto, free: boolean) {
    const point = fromPixel(grid.value, world);
    return free ? point : snap(grid.value, point);
  }

  function topZIndex() {
    const zIndexes = context.objects.value
      .filter((object) => object.layer === layer.value)
      .map((object) => object.zIndex);
    return zIndexes.length > 0 ? Math.max(...zIndexes) + 1 : 0;
  }

  function createShape(shape: ShapeDto) {
    return run(
      createObjectCommand(context, {
        layer: layer.value,
        shape,
        style: { ...drawingStyle.value },
        zIndex: topZIndex(),
      }),
    );
  }

  function finishPolygon() {
    if (!canClose(draft)) return;
    const shape = closePolygon(draft);
    resetDrawing();
    void createShape(shape);
  }

  function previewPolygon(hover: PointDto | null) {
    const points = hover ? [...draft.points, hover] : draft.points;
    preview.value = points.length > 0 ? { kind: 'polygon', points } : null;
  }

  function closesPolygon(world: PointDto) {
    const first = draft.points[0];
    if (!first || !canClose(draft)) return false;
    const start = toPixel(grid.value, first);
    const distance = Math.hypot(world.x - start.x, world.y - start.y);
    return distance <= grid.value.cellPx * CLOSE_DISTANCE_CELLS;
  }

  function onPolygonPointer(event: StagePointerEvent) {
    if (event.kind === 'move') {
      if (draft.points.length > 0) {
        previewPolygon(toGrid(event.world, event.shiftKey));
      }
      return;
    }
    if (event.kind !== 'down') return;
    if (event.button === SECONDARY_BUTTON) {
      draft = removeLastPoint(draft);
      previewPolygon(null);
    } else if (event.button === PRIMARY_BUTTON) {
      if (closesPolygon(event.world)) {
        finishPolygon();
        return;
      }
      draft = addPoint(draft, toGrid(event.world, event.shiftKey));
      previewPolygon(null);
    }
  }

  function onRectPointer(event: StagePointerEvent) {
    if (event.kind === 'down' && event.button === PRIMARY_BUTTON) {
      drag = { kind: 'rect', from: event.world };
      return;
    }
    if (drag?.kind !== 'rect') return;
    const shape = rectFromDrag(grid.value, drag.from, event.world, !event.shiftKey);
    if (event.kind === 'move') {
      preview.value = shape;
      return;
    }
    resetDrawing();
    if (shape) {
      void createShape(shape);
    }
  }

  function onSelectPointer(event: StagePointerEvent) {
    if (event.kind === 'down' && event.button === PRIMARY_BUTTON) {
      const hit = objectAt(grid.value, context.objects.value, layer.value, event.world);
      selectedId.value = hit?.id ?? null;
      drag = hit ? { kind: 'move', from: event.world, object: hit, delta: { x: 0, y: 0 } } : null;
      return;
    }
    if (drag?.kind !== 'move') return;
    const from = fromPixel(grid.value, drag.from);
    const to = fromPixel(grid.value, event.world);
    const raw = { x: to.x - from.x, y: to.y - from.y };
    drag.delta = event.shiftKey ? raw : snap(grid.value, raw);
    if (event.kind === 'move') {
      preview.value = moveShape(drag.object.shape, drag.delta);
      return;
    }
    const { object, delta } = drag;
    resetDrawing();
    if (delta.x !== 0 || delta.y !== 0) {
      void run(updateObjectCommand(context, object, { shape: moveShape(object.shape, delta) }));
    }
  }

  function insideMap(event: StagePointerEvent): StagePointerEvent {
    const size = mapPixelSize(grid.value);
    const world = {
      x: Math.min(size.width, Math.max(0, event.world.x)),
      y: Math.min(size.height, Math.max(0, event.world.y)),
    };
    return { ...event, world };
  }

  function onPointer(event: StagePointerEvent) {
    if (busy.value) return;
    if (tool.value === 'rect') onRectPointer(insideMap(event));
    else if (tool.value === 'polygon') onPolygonPointer(insideMap(event));
    else if (tool.value === 'select') onSelectPointer(event);
  }

  function deleteSelection() {
    const object = selectedObject.value;
    if (!object) return;
    selectedId.value = null;
    void run(deleteObjectCommand(context, object));
  }

  function restack(compute: typeof bringForward) {
    const object = selectedObject.value;
    if (!object) return;
    const zIndex = compute(context.objects.value, object.id);
    if (zIndex !== null) {
      void run(updateObjectCommand(context, object, { zIndex }));
    }
  }

  function nudgeSelection(direction: PointDto, fine: boolean) {
    const object = selectedObject.value;
    if (!object) return;
    const step = fine ? FINE_STEP_CELLS : 1;
    const delta = { x: direction.x * step, y: direction.y * step };
    void run(updateObjectCommand(context, object, { shape: moveShape(object.shape, delta) }));
  }

  function changeStyle(style: MapObjectStyleDto) {
    const object = selectedObject.value;
    if (object) {
      void run(updateObjectCommand(context, object, { style }));
    } else {
      drawingStyle.value = style;
    }
  }

  function changeMap(changes: UpdateMapInput) {
    void run(updateMapCommand(context, changes));
  }

  function onKeydown(event: KeyboardEvent) {
    if (isTyping(event.target)) return;
    const key = event.key.toLowerCase();
    const command = event.ctrlKey || event.metaKey;
    const actions: Array<[boolean, () => void]> = [
      [command && key === 'z' && !event.shiftKey, () => void undo()],
      [command && (key === 'y' || (key === 'z' && event.shiftKey)), () => void redo()],
      [
        key === 'escape',
        () => (draft.points.length > 0 ? resetDrawing() : (selectedId.value = null)),
      ],
      [key === 'enter' && tool.value === 'polygon', finishPolygon],
      [
        key === 'backspace' && tool.value === 'polygon' && draft.points.length > 0,
        () => {
          draft = removeLastPoint(draft);
          previewPolygon(null);
        },
      ],
      [key === 'delete' || (key === 'backspace' && tool.value === 'select'), deleteSelection],
      [
        !command && key in ARROWS && selectedObject.value !== null,
        () => nudgeSelection(ARROWS[key]!, event.shiftKey),
      ],
      [!command && key === ']', () => restack(bringForward)],
      [!command && key === '[', () => restack(sendBackward)],
      [
        !command && !event.altKey && key in TOOL_SHORTCUTS,
        () => (tool.value = TOOL_SHORTCUTS[key]!),
      ],
    ];
    const match = actions.find(([applies]) => applies);
    if (match) {
      event.preventDefault();
      match[1]();
    }
  }

  watch(tool, resetDrawing);
  watch(layer, () => {
    selectedId.value = null;
    resetDrawing();
  });

  return {
    tools: EDITOR_TOOLS,
    tool,
    layer,
    selectedId,
    selectedObject,
    preview,
    panOnDrag,
    currentStyle,
    busy,
    error,
    canUndo,
    canRedo,
    onPointer,
    onKeydown,
    undo,
    redo,
    deleteSelection,
    bringForward: () => restack(bringForward),
    sendBackward: () => restack(sendBackward),
    changeStyle,
    changeMap,
  };
}
