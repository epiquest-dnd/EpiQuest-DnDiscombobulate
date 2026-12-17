import type { MapObjectDto } from '@epiquest/shared';

function compareText(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}

export function compareStacking(a: MapObjectDto, b: MapObjectDto): number {
  if (a.zIndex !== b.zIndex) {
    return a.zIndex - b.zIndex;
  }
  return compareText(a.createdAt, b.createdAt) || compareText(a.id, b.id);
}

function layerStack(objects: MapObjectDto[], objectId: string) {
  const object = objects.find((candidate) => candidate.id === objectId);
  if (!object) {
    return null;
  }
  const stack = objects
    .filter((candidate) => candidate.layer === object.layer)
    .sort(compareStacking);
  return { stack, index: stack.indexOf(object) };
}

export function bringForward(objects: MapObjectDto[], objectId: string): number | null {
  const found = layerStack(objects, objectId);
  const next = found?.stack[found.index + 1];
  return next ? next.zIndex + 1 : null;
}

export function sendBackward(objects: MapObjectDto[], objectId: string): number | null {
  const found = layerStack(objects, objectId);
  const previous = found?.stack[found.index - 1];
  return previous ? previous.zIndex - 1 : null;
}
