import { sql } from 'drizzle-orm';
import {
  bigint,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { game } from '../namespaces.ts';
import { app_user } from './users.ts';

export const campaignRoleEnum = game.enum('campaign_role', ['gm', 'player']);

export const campaign = game.table('campaign', {
  id: uuid().primaryKey(),
  name: text().notNull(),
  description: text(),
  inviteCodeHash: text().unique('campaign_invite_code_hash_unique'),
  inviteExpiresAt: timestamp({ withTimezone: true }),
  version: integer().notNull().default(0),
  nextLogSeq: bigint({ mode: 'number' }).notNull().default(0),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date(Date.now())),
});

export const campaign_member = game.table(
  'campaign_member',
  {
    campaignId: uuid()
      .references(() => campaign.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid()
      .references(() => app_user.id, { onDelete: 'cascade' })
      .notNull(),
    role: campaignRoleEnum().notNull(),
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.campaignId, table.userId] }),
    uniqueIndex('campaign_member_one_gm_idx')
      .on(table.campaignId)
      .where(sql`role = 'gm'`),
    index('campaign_member_user_id_idx').on(table.userId),
  ],
);
