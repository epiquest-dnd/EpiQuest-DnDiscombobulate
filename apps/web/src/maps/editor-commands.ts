import type {
  CreateMapObjectInput,
  MapDto,
  MapObjectDto,
  UpdateMapInput,
  UpdateMapObjectInput,
} from '@epiquest/shared';
import type { Ref } from 'vue';
import { createMapObject, deleteMapObject, updateMap, updateMapObject } from '../api/maps.ts';
import type { EditorCommand } from './editor-history.ts';
import { compareStacking } from './stacking.ts';

export type EditorContext = {
  campaignId: string;
  mapId: string;
  map: Ref<MapDto>;
  objects: Ref<MapObjectDto[]>;
  aliases: Map<string, string>;
};

export function currentObjectId(context: EditorContext, objectId: string): string {
  let id = objectId;
  for (let next = context.aliases.get(id); next !== undefined; next = context.aliases.get(id)) {
    id = next;
  }
  return id;
}

function putObject(context: EditorContext, object: MapObjectDto) {
  context.objects.value = [
    ...context.objects.value.filter((candidate) => candidate.id !== object.id),
    object,
  ].sort(compareStacking);
}

function removeObject(context: EditorContext, objectId: string) {
  context.objects.value = context.objects.value.filter((candidate) => candidate.id !== objectId);
}

function recreateInput(object: MapObjectDto): CreateMapObjectInput {
  return {
    layer: object.layer,
    assetId: object.assetId,
    shape: object.shape,
    style: object.style,
    zIndex: object.zIndex,
    label: object.label,
  };
}

function previousValues<T extends object>(source: T, changes: Partial<T>): Partial<T> {
  const before: Partial<T> = {};
  for (const key of Object.keys(changes) as (keyof T)[]) {
    if (changes[key] !== undefined) {
      before[key] = source[key];
    }
  }
  return before;
}

export function createObjectCommand(
  context: EditorContext,
  input: CreateMapObjectInput,
): EditorCommand {
  let createdId: string | null = null;
  return {
    label: { key: 'maps.history.create', params: {} },
    async apply() {
      const created = await createMapObject(context.campaignId, context.mapId, input);
      if (createdId !== null) {
        context.aliases.set(currentObjectId(context, createdId), created.id);
      } else {
        createdId = created.id;
      }
      putObject(context, created);
    },
    async revert() {
      if (createdId === null) {
        return;
      }
      const id = currentObjectId(context, createdId);
      await deleteMapObject(context.campaignId, context.mapId, id);
      removeObject(context, id);
    },
  };
}

export function updateObjectCommand(
  context: EditorContext,
  object: MapObjectDto,
  changes: UpdateMapObjectInput,
): EditorCommand {
  const before = previousValues<UpdateMapObjectInput>(object, changes);
  const send = async (values: UpdateMapObjectInput) => {
    const id = currentObjectId(context, object.id);
    putObject(context, await updateMapObject(context.campaignId, context.mapId, id, values));
  };
  return {
    label: { key: 'maps.history.update', params: {} },
    apply: () => send(changes),
    revert: () => send(before),
  };
}

export function deleteObjectCommand(context: EditorContext, object: MapObjectDto): EditorCommand {
  return {
    label: { key: 'maps.history.delete', params: {} },
    async apply() {
      const id = currentObjectId(context, object.id);
      await deleteMapObject(context.campaignId, context.mapId, id);
      removeObject(context, id);
    },
    async revert() {
      const previousId = currentObjectId(context, object.id);
      const recreated = await createMapObject(
        context.campaignId,
        context.mapId,
        recreateInput(object),
      );
      context.aliases.set(previousId, recreated.id);
      putObject(context, recreated);
    },
  };
}

export function updateMapCommand(context: EditorContext, changes: UpdateMapInput): EditorCommand {
  const before = previousValues<UpdateMapInput>(context.map.value, changes);
  const send = async (values: UpdateMapInput) => {
    context.map.value = await updateMap(context.campaignId, context.mapId, values);
  };
  return {
    label: { key: 'maps.history.updateMap', params: {} },
    apply: () => send(changes),
    revert: () => send(before),
  };
}
