import {
  boolean,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { ShapeDto } from '@epiquest/shared';
import { type MapObjectStyleDto } from '@epiquest/shared';
import { game } from '../namespaces.ts';
import { asset } from './assets.ts';
import { campaign } from './campaigns.ts';

export const gridTypeEnum = game.enum('grid_type', ['square', 'hex']);
export const layerKindEnum = game.enum('layer_kind', ['background', 'decor', 'tokens', 'gm']);

export const map = game.table(
  'map',
  {
    id: uuid().primaryKey(),
    campaignId: uuid()
      .references(() => campaign.id, { onDelete: 'cascade' })
      .notNull(),
    name: text().notNull(),
    gridType: gridTypeEnum().notNull(),
    widthCells: integer().notNull(),
    heightCells: integer().notNull(),
    cellPx: integer().notNull(),
    cellFt: integer().notNull().default(5),
    fogEnabled: boolean().notNull().default(false),
    active: boolean().notNull().default(false),
    backgroundAssetId: uuid().references(() => asset.id, { onDelete: 'set null' }),
    backgroundOffset: jsonb().$type<{ x: number; y: number }>().notNull().default({ x: 0, y: 0 }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date(Date.now())),
  },
  (table) => [index('map_campaign_id_idx').on(table.campaignId)],
);

export const map_layer = game.table(
  'map_layer',
  {
    id: uuid().primaryKey(),
    mapId: uuid()
      .references(() => map.id, { onDelete: 'cascade' })
      .notNull(),
    kind: layerKindEnum().notNull(),
    sortOrder: integer().notNull(),
  },
  (table) => [uniqueIndex('map_layer_map_id_kind_idx').on(table.mapId, table.kind)],
);

export const map_object = game.table(
  'map_object',
  {
    id: uuid().primaryKey(),
    layerId: uuid()
      .references(() => map_layer.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: uuid().references(() => asset.id, { onDelete: 'set null' }),
    shape: jsonb().$type<ShapeDto>().notNull(),
    style: jsonb().$type<MapObjectStyleDto>(),
    zIndex: integer().notNull().default(0),
    label: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date(Date.now())),
  },
  (table) => [index('map_object_layer_id_idx').on(table.layerId)],
);
