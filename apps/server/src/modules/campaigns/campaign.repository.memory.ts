import { AlreadyMemberError, GameMasterTakenError } from './campaigns.errors.ts';
import type { CampaignRepository } from './campaign.repository.ts';
import type { Campaign, CampaignChanges, CampaignMember } from './campaigns.types.ts';

type StoredCampaign = Campaign & { inviteCodeHash: string | null };

export class InMemoryCampaignRepository implements CampaignRepository {
  readonly campaigns = new Map<string, StoredCampaign>();
  readonly members: CampaignMember[] = [];

  private toCampaign({ inviteCodeHash: _inviteCodeHash, ...campaign }: StoredCampaign): Campaign {
    return { ...campaign };
  }

  async insertWithGameMaster(campaign: Campaign, gameMasterId: string) {
    this.campaigns.set(campaign.id, { ...campaign, inviteCodeHash: null });
    this.members.push({
      campaignId: campaign.id,
      userId: gameMasterId,
      role: 'gm',
      joinedAt: campaign.createdAt,
    });
  }

  async findById(id: string) {
    const stored = this.campaigns.get(id);
    return stored ? this.toCampaign(stored) : null;
  }

  async findByInviteCodeHash(inviteCodeHash: string) {
    const stored = [...this.campaigns.values()].find((c) => c.inviteCodeHash === inviteCodeHash);
    return stored ? this.toCampaign(stored) : null;
  }

  async listForUser(userId: string) {
    return this.members
      .filter((m) => m.userId === userId)
      .map((m) => ({ campaign: this.toCampaign(this.campaigns.get(m.campaignId)!), role: m.role }));
  }

  async findMember(campaignId: string, userId: string) {
    return this.members.find((m) => m.campaignId === campaignId && m.userId === userId) ?? null;
  }

  async listMembers(campaignId: string) {
    return this.members.filter((m) => m.campaignId === campaignId);
  }

  async addMember(member: CampaignMember) {
    if (await this.findMember(member.campaignId, member.userId)) {
      throw new AlreadyMemberError();
    }
    if (
      member.role === 'gm' &&
      this.members.some((m) => m.campaignId === member.campaignId && m.role === 'gm')
    ) {
      throw new GameMasterTakenError();
    }
    this.members.push(member);
  }

  async setInvite(campaignId: string, inviteCodeHash: string | null, inviteExpiresAt: Date | null) {
    const stored = this.campaigns.get(campaignId);
    if (stored) {
      stored.inviteCodeHash = inviteCodeHash;
      stored.inviteExpiresAt = inviteExpiresAt;
    }
  }

  async update(campaignId: string, changes: CampaignChanges) {
    const stored = this.campaigns.get(campaignId);
    if (!stored) return null;
    Object.assign(stored, changes);
    return this.toCampaign(stored);
  }
}
