import type { Campaign, CampaignChanges, CampaignMember, UserCampaign } from './campaigns.types.ts';

export interface CampaignRepository {
  insertWithGameMaster(campaign: Campaign, gameMasterId: string): Promise<void>;
  findById(id: string): Promise<Campaign | null>;
  findByInviteCodeHash(inviteCodeHash: string): Promise<Campaign | null>;
  listForUser(userId: string): Promise<UserCampaign[]>;
  findMember(campaignId: string, userId: string): Promise<CampaignMember | null>;
  listMembers(campaignId: string): Promise<CampaignMember[]>;
  addMember(member: CampaignMember): Promise<void>;
  setInvite(
    campaignId: string,
    inviteCodeHash: string | null,
    inviteExpiresAt: Date | null,
  ): Promise<void>;
  update(campaignId: string, changes: CampaignChanges): Promise<Campaign | null>;
}
