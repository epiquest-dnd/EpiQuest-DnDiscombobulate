import type {
  CreateMapObjectInput,
  MapDto,
  MapObjectDto,
  UpdateMapInput,
  UpdateMapObjectInput,
} from '@epiquest/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import {
  createObjectCommand,
  deleteObjectCommand,
  updateMapCommand,
  updateObjectCommand,
  type EditorContext,
} from './editor-commands.ts';
import { EditorHistory } from './editor-history.ts';

const server = vi.hoisted(() => ({
  objects: new Map<string, MapObjectDto>(),
  map: null as MapDto | null,
  nextId: 1,
}));

vi.mock('../api/maps.ts', () => ({
  createMapObject: vi.fn(async (_c: string, _m: string, input: CreateMapObjectInput) => {
    const id = `object-${server.nextId++}`;
    const object: MapObjectDto = {
      id,
      layer: input.layer,
      assetId: input.assetId ?? null,
      shape: input.shape,
      style: input.style ?? null,
      zIndex: input.zIndex,
      label: input.label ?? null,
      createdAt: '2026-12-16T10:00:00.000Z',
      updatedAt: '2026-12-16T10:00:00.000Z',
    };
    server.objects.set(id, object);
    return object;
  }),
  updateMapObject: vi.fn(
    async (_c: string, _m: string, id: string, input: UpdateMapObjectInput) => {
      const existing = server.objects.get(id);
      if (!existing) {
        throw new Error(`unknown ${id}`);
      }
      const updated = { ...existing, ...input } as MapObjectDto;
      server.objects.set(id, updated);
      return updated;
    },
  ),
  deleteMapObject: vi.fn(async (_c: string, _m: string, id: string) => {
    if (!server.objects.delete(id)) {
      throw new Error(`unknown ${id}`);
    }
  }),
  updateMap: vi.fn(async (_c: string, _m: string, input: UpdateMapInput) => {
    server.map = { ...server.map!, ...input } as MapDto;
    return server.map;
  }),
}));

const map: MapDto = {
  id: 'map',
  campaignId: 'campaign',
  name: 'Crypt',
  gridType: 'square',
  widthCells: 10,
  heightCells: 10,
  cellPx: 70,
  cellFt: 5,
  fogEnabled: false,
  active: false,
  backgroundAssetId: null,
  backgroundOffset: { x: 0, y: 0 },
  createdAt: '2026-12-16T10:00:00.000Z',
  updatedAt: '2026-12-16T10:00:00.000Z',
};

const input: CreateMapObjectInput = {
  layer: 'decor',
  shape: { kind: 'rect', x: 0, y: 0, width: 1, height: 1, rotation: 0 },
  zIndex: 0,
};

let context: EditorContext;

beforeEach(() => {
  server.objects.clear();
  server.map = { ...map };
  server.nextId = 1;
  context = {
    campaignId: 'campaign',
    mapId: 'map',
    map: ref({ ...map }),
    objects: ref([]),
    aliases: new Map(),
  };
});

describe('commandes de l’éditeur', () => {
  it('crée un objet, l’annule puis le refait', async () => {
    const history = new EditorHistory();
    await history.run(createObjectCommand(context, input));
    expect(context.objects.value.map((object) => object.id)).toEqual(['object-1']);
    await history.undo();
    expect(context.objects.value).toEqual([]);
    expect(server.objects.size).toBe(0);
    await history.redo();
    expect(context.objects.value.map((object) => object.id)).toEqual(['object-2']);
  });

  it('modifie un objet et rétablit les anciennes valeurs', async () => {
    const history = new EditorHistory();
    await history.run(createObjectCommand(context, input));
    const created = context.objects.value[0]!;
    await history.run(updateObjectCommand(context, created, { zIndex: 5, label: 'Altar' }));
    expect(context.objects.value[0]).toMatchObject({ zIndex: 5, label: 'Altar' });
    await history.undo();
    expect(context.objects.value[0]).toMatchObject({ zIndex: 0, label: null });
  });

  it('supprime un objet et le recrée à l’identique en annulant', async () => {
    const history = new EditorHistory();
    await history.run(createObjectCommand(context, { ...input, label: 'Pillar', zIndex: 3 }));
    await history.run(deleteObjectCommand(context, context.objects.value[0]!));
    expect(context.objects.value).toEqual([]);
    await history.undo();
    expect(context.objects.value).toHaveLength(1);
    expect(context.objects.value[0]).toMatchObject({ label: 'Pillar', zIndex: 3 });
  });

  it('suit le nouvel id d’un objet recréé dans les commandes suivantes', async () => {
    const history = new EditorHistory();
    await history.run(createObjectCommand(context, input));
    await history.run(updateObjectCommand(context, context.objects.value[0]!, { zIndex: 2 }));
    await history.run(deleteObjectCommand(context, context.objects.value[0]!));
    await history.undo();
    await history.undo();
    await history.undo();
    expect(context.objects.value).toEqual([]);
    await history.redo();
    await history.redo();
    await history.redo();
    expect(context.objects.value).toEqual([]);
    await history.undo();
    expect(context.objects.value).toHaveLength(1);
    expect(context.objects.value[0]).toMatchObject({ zIndex: 2 });
    expect(server.objects.size).toBe(1);
  });

  it('garde les objets triés comme le serveur après un changement de zIndex', async () => {
    const history = new EditorHistory();
    await history.run(createObjectCommand(context, input));
    await history.run(createObjectCommand(context, { ...input, zIndex: 1 }));
    const first = context.objects.value[0]!;
    await history.run(updateObjectCommand(context, first, { zIndex: 2 }));
    expect(context.objects.value.map((object) => object.id)).toEqual(['object-2', 'object-1']);
  });

  it('modifie la carte et rétablit les anciennes valeurs', async () => {
    const history = new EditorHistory();
    await history.run(updateMapCommand(context, { cellPx: 100, backgroundOffset: { x: 1, y: 2 } }));
    expect(context.map.value).toMatchObject({ cellPx: 100, backgroundOffset: { x: 1, y: 2 } });
    await history.undo();
    expect(context.map.value).toMatchObject({ cellPx: 70, backgroundOffset: { x: 0, y: 0 } });
  });
});
