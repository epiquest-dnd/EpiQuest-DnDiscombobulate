import type { CampaignRepository } from './campaign.repository.ts';
import { CampaignNotFoundError, NotGameMasterError } from './campaigns.errors.ts';
import type { Campaign, UserCampaign } from './campaigns.types.ts';

export class CampaignAccess {
  private readonly campaignRepository: CampaignRepository;

  constructor(campaignRepository: CampaignRepository) {
    this.campaignRepository = campaignRepository;
  }

  async requireMember(campaignId: string, userId: string): Promise<UserCampaign> {
    const member = await this.campaignRepository.findMember(campaignId, userId);
    if (!member) {
      throw new CampaignNotFoundError();
    }
    const campaign = await this.campaignRepository.findById(campaignId);
    if (!campaign) {
      throw new CampaignNotFoundError();
    }
    return { campaign, role: member.role };
  }

  async requireGameMaster(campaignId: string, userId: string): Promise<Campaign> {
    const { campaign, role } = await this.requireMember(campaignId, userId);
    if (role !== 'gm') {
      throw new NotGameMasterError();
    }
    return campaign;
  }
}
