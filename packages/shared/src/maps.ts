import { z } from 'zod';

export const MAP_NAME_MAX_LENGTH = 100;
export const MAP_MIN_CELLS = 1;
export const MAP_MAX_CELLS = 200;
export const MAP_CELL_PX_MIN = 20;
export const MAP_CELL_PX_MAX = 512;
export const MAP_CELL_FT_MIN = 1;
export const MAP_CELL_FT_MAX = 100;
export const MAP_DEFAULT_CELL_FT = 5;
export const MAP_OBJECT_LABEL_MAX_LENGTH = 200;
export const POLYGON_MIN_POINTS = 3;
export const POLYGON_MAX_POINTS = 100;
export const STROKE_WIDTH_MAX = 20;

export const gridTypeSchema = z.enum(['square', 'hex']).meta({ id: 'GridType' });

export const layerKindSchema = z
  .enum(['background', 'decor', 'tokens', 'gm'])
  .meta({ id: 'LayerKind' });

export const objectLayerKindSchema = layerKindSchema
  .exclude(['tokens'])
  .meta({ id: 'ObjectLayerKind' });

export const pointSchema = z.object({ x: z.number(), y: z.number() }).meta({ id: 'Point' });

export const rectShapeSchema = z
  .object({
    kind: z.literal('rect'),
    x: z.number(),
    y: z.number(),
    width: z.number().positive(),
    height: z.number().positive(),
    rotation: z.number().min(0).lt(360).default(0),
  })
  .meta({ id: 'RectShape' });

export const polygonShapeSchema = z
  .object({
    kind: z.literal('polygon'),
    points: z.array(pointSchema).min(POLYGON_MIN_POINTS).max(POLYGON_MAX_POINTS),
  })
  .meta({ id: 'PolygonShape' });

export const shapeSchema = z
  .discriminatedUnion('kind', [rectShapeSchema, polygonShapeSchema])
  .meta({ id: 'Shape' });

const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);

export const styleSchema = z
  .object({
    stroke: colorSchema,
    fill: colorSchema.nullable(),
    strokeWidth: z.number().min(0).max(STROKE_WIDTH_MAX),
    opacity: z.number().min(0).max(1),
  })
  .meta({ id: 'MapObjectStyle' });

const nameSchema = z.string().trim().min(1).max(MAP_NAME_MAX_LENGTH);
const cellsSchema = z.int().min(MAP_MIN_CELLS).max(MAP_MAX_CELLS);
const cellPxSchema = z.int().min(MAP_CELL_PX_MIN).max(MAP_CELL_PX_MAX);
const cellFtSchema = z.int().min(MAP_CELL_FT_MIN).max(MAP_CELL_FT_MAX);
const zIndexSchema = z.int32();
const labelSchema = z.string().trim().max(MAP_OBJECT_LABEL_MAX_LENGTH).nullable();

function hasAnyField(input: Record<string, unknown>) {
  return Object.values(input).some((value) => value !== undefined);
}

export const createMapInputSchema = z
  .object({
    name: nameSchema,
    gridType: gridTypeSchema,
    widthCells: cellsSchema,
    heightCells: cellsSchema,
    cellPx: cellPxSchema,
    cellFt: cellFtSchema.default(MAP_DEFAULT_CELL_FT),
  })
  .meta({ id: 'CreateMapInput' });

export const updateMapInputSchema = z
  .object({
    name: nameSchema.optional(),
    widthCells: cellsSchema.optional(),
    heightCells: cellsSchema.optional(),
    cellPx: cellPxSchema.optional(),
    cellFt: cellFtSchema.optional(),
    backgroundAssetId: z.uuid().nullable().optional(),
    backgroundOffset: pointSchema.optional(),
  })
  .refine(hasAnyField, { message: 'At least one field is required' })
  .meta({ id: 'UpdateMapInput' });

export const createMapObjectInputSchema = z
  .object({
    layer: objectLayerKindSchema,
    assetId: z.uuid().nullable().optional(),
    shape: shapeSchema,
    style: styleSchema.nullable().optional(),
    zIndex: zIndexSchema.default(0),
    label: labelSchema.optional(),
  })
  .meta({ id: 'CreateMapObjectInput' });

export const updateMapObjectInputSchema = z
  .object({
    layer: objectLayerKindSchema.optional(),
    assetId: z.uuid().nullable().optional(),
    shape: shapeSchema.optional(),
    style: styleSchema.nullable().optional(),
    zIndex: zIndexSchema.optional(),
    label: labelSchema.optional(),
  })
  .refine(hasAnyField, { message: 'At least one field is required' })
  .meta({ id: 'UpdateMapObjectInput' });

export const mapSummarySchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    gridType: gridTypeSchema,
    widthCells: z.int(),
    heightCells: z.int(),
    active: z.boolean(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'MapSummary' });

export const mapSchema = z
  .object({
    id: z.uuid(),
    campaignId: z.uuid(),
    name: z.string(),
    gridType: gridTypeSchema,
    widthCells: z.int(),
    heightCells: z.int(),
    cellPx: z.int(),
    cellFt: z.int(),
    fogEnabled: z.boolean(),
    active: z.boolean(),
    backgroundAssetId: z.uuid().nullable(),
    backgroundOffset: pointSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'Map' });

export const mapLayerSchema = z
  .object({
    id: z.uuid(),
    kind: layerKindSchema,
    sortOrder: z.int(),
  })
  .meta({ id: 'MapLayer' });

export const mapObjectSchema = z
  .object({
    id: z.uuid(),
    layer: objectLayerKindSchema,
    assetId: z.uuid().nullable(),
    shape: shapeSchema,
    style: styleSchema.nullable(),
    zIndex: z.int(),
    label: z.string().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'MapObject' });

export const mapDetailSchema = z
  .object({
    map: mapSchema,
    layers: z.array(mapLayerSchema),
    objects: z.array(mapObjectSchema),
  })
  .meta({ id: 'MapDetail' });

export type GridTypeDto = z.infer<typeof gridTypeSchema>;
export type LayerKindDto = z.infer<typeof layerKindSchema>;
export type ObjectLayerKindDto = z.infer<typeof objectLayerKindSchema>;
export type PointDto = z.infer<typeof pointSchema>;
export type ShapeDto = z.infer<typeof shapeSchema>;
export type MapObjectStyleDto = z.infer<typeof styleSchema>;
export type CreateMapInput = z.infer<typeof createMapInputSchema>;
export type UpdateMapInput = z.infer<typeof updateMapInputSchema>;
export type CreateMapObjectInput = z.infer<typeof createMapObjectInputSchema>;
export type UpdateMapObjectInput = z.infer<typeof updateMapObjectInputSchema>;
export type MapSummaryDto = z.infer<typeof mapSummarySchema>;
export type MapDto = z.infer<typeof mapSchema>;
export type MapLayerDto = z.infer<typeof mapLayerSchema>;
export type MapObjectDto = z.infer<typeof mapObjectSchema>;
export type MapDetailDto = z.infer<typeof mapDetailSchema>;
