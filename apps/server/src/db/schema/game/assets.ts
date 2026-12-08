import { integer, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { game } from '../namespaces.ts';
import { campaign } from './campaigns.ts';
import { app_user } from './users.ts';

export const asset = game.table(
  'asset',
  {
    id: uuid().primaryKey(),
    campaignId: uuid()
      .references(() => campaign.id, { onDelete: 'cascade' })
      .notNull(),
    uploadedBy: uuid().references(() => app_user.id, { onDelete: 'set null' }),
    mimeType: text().notNull(),
    sizeBytes: integer().notNull(),
    sha256: text().notNull(),
    credit: text().notNull(),
    widthPx: integer().notNull(),
    heightPx: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('asset_campaign_id_sha256_idx').on(table.campaignId, table.sha256)],
);
