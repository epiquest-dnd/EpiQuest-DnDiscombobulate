import { and, asc, desc, eq } from 'drizzle-orm';
import pg from 'pg';
import type { Db } from '../../db/client.ts';
import { campaign, campaign_member } from '../../db/schema/index.ts';
import type { CampaignRepository } from './campaign.repository.ts';
import { AlreadyMemberError, GameMasterTakenError } from './campaigns.errors.ts';
import type { Campaign, CampaignChanges, CampaignMember, UserCampaign } from './campaigns.types.ts';

type CampaignRow = typeof campaign.$inferSelect;

function toCampaign({ inviteCodeHash: _inviteCodeHash, ...rest }: CampaignRow): Campaign {
  return rest;
}

function uniqueViolation(error: unknown): string | null {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof pg.DatabaseError && cause.code === '23505'
    ? (cause.constraint ?? null)
    : null;
}

function translateMemberError(error: unknown): never {
  const constraint = uniqueViolation(error);
  if (constraint === 'campaign_member_campaign_id_user_id_pk') {
    throw new AlreadyMemberError();
  }
  if (constraint === 'campaign_member_one_gm_idx') {
    throw new GameMasterTakenError();
  }
  throw error;
}

export class DrizzleCampaignRepository implements CampaignRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async insertWithGameMaster(newCampaign: Campaign, gameMasterId: string): Promise<void> {
    try {
      await this.db.transaction(async (tx) => {
        await tx.insert(campaign).values(newCampaign);
        await tx.insert(campaign_member).values({
          campaignId: newCampaign.id,
          userId: gameMasterId,
          role: 'gm',
          joinedAt: newCampaign.createdAt,
        });
      });
    } catch (error) {
      translateMemberError(error);
    }
  }

  async findById(id: string): Promise<Campaign | null> {
    const [row] = await this.db.select().from(campaign).where(eq(campaign.id, id)).limit(1);
    return row ? toCampaign(row) : null;
  }

  async findByInviteCodeHash(inviteCodeHash: string): Promise<Campaign | null> {
    const [row] = await this.db
      .select()
      .from(campaign)
      .where(eq(campaign.inviteCodeHash, inviteCodeHash))
      .limit(1);
    return row ? toCampaign(row) : null;
  }

  async listForUser(userId: string): Promise<UserCampaign[]> {
    const rows = await this.db
      .select({ campaign, role: campaign_member.role })
      .from(campaign_member)
      .innerJoin(campaign, eq(campaign.id, campaign_member.campaignId))
      .where(eq(campaign_member.userId, userId))
      .orderBy(desc(campaign_member.joinedAt));
    return rows.map((row) => ({ campaign: toCampaign(row.campaign), role: row.role }));
  }

  async findMember(campaignId: string, userId: string): Promise<CampaignMember | null> {
    const [member] = await this.db
      .select()
      .from(campaign_member)
      .where(and(eq(campaign_member.campaignId, campaignId), eq(campaign_member.userId, userId)))
      .limit(1);
    return member ?? null;
  }

  async listMembers(campaignId: string): Promise<CampaignMember[]> {
    return this.db
      .select()
      .from(campaign_member)
      .where(eq(campaign_member.campaignId, campaignId))
      .orderBy(asc(campaign_member.joinedAt));
  }

  async addMember(member: CampaignMember): Promise<void> {
    try {
      await this.db.insert(campaign_member).values(member);
    } catch (error) {
      translateMemberError(error);
    }
  }

  async setInvite(
    campaignId: string,
    inviteCodeHash: string | null,
    inviteExpiresAt: Date | null,
  ): Promise<void> {
    await this.db
      .update(campaign)
      .set({ inviteCodeHash, inviteExpiresAt })
      .where(eq(campaign.id, campaignId));
  }

  async update(campaignId: string, changes: CampaignChanges): Promise<Campaign | null> {
    const [row] = await this.db
      .update(campaign)
      .set(changes)
      .where(eq(campaign.id, campaignId))
      .returning();
    return row ? toCampaign(row) : null;
  }
}
