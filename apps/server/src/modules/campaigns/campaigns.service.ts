import type { UsersService } from '../users/users.service.ts';
import type { CampaignRepository } from './campaign.repository.ts';
import type {
  Campaign,
  CampaignChanges,
  CampaignMember,
  CreateCampaignInput,
  Invitation,
  UserCampaign,
} from './campaigns.types.ts';
import { v7 } from 'uuid';
import {
  AlreadyMemberError,
  CampaignNotFoundError,
  InvalidInviteCodeError,
  NotGameMasterError,
} from './campaigns.errors.ts';
import { hashSessionToken } from '../auth/auth.crypto.ts';
import { generateInviteCode, INVITE_TTL_MS, normalizeInviteCode } from './campaigns.invite.ts';

export class CampaignsService {
  private readonly campaignRepository: CampaignRepository;
  private readonly usersService: UsersService;
  private readonly now: () => Date;

  constructor(
    campaignRepository: CampaignRepository,
    usersService: UsersService,
    now: () => Date = () => new Date(),
  ) {
    this.campaignRepository = campaignRepository;
    this.usersService = usersService;
    this.now = now;
  }

  async create(userId: string, input: CreateCampaignInput): Promise<Campaign> {
    const now = this.now();
    const campaign: Campaign = {
      id: v7(),
      name: input.name,
      description: input.description ?? null,
      createdAt: now,
      updatedAt: now,
      nextLogSeq: 0,
      version: 0,
      inviteExpiresAt: null,
    };
    await this.campaignRepository.insertWithGameMaster(campaign, userId);
    return campaign;
  }

  async listForUser(userId: string): Promise<UserCampaign[]> {
    const campaigns = await this.campaignRepository.listForUser(userId);

    return campaigns;
  }

  async getForMember(
    campaignId: string,
    userId: string,
  ): Promise<{ campaign: Campaign; role: CampaignMember['role'] }> {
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

  async listMembers(
    campaignId: string,
    userId: string,
  ): Promise<(CampaignMember & { displayName: string })[]> {
    await this.getForMember(campaignId, userId);
    const members = await this.campaignRepository.listMembers(campaignId);

    return Promise.all(
      members.map(async (member) => {
        const user = await this.usersService.findById(member.userId);
        return { ...member, displayName: user?.displayName ?? '' };
      }),
    );
  }

  async update(campaignId: string, userId: string, changes: CampaignChanges): Promise<Campaign> {
    await this.requireGameMaster(campaignId, userId);
    const campaign = await this.campaignRepository.update(campaignId, changes);
    if (!campaign) {
      throw new CampaignNotFoundError();
    }
    return campaign;
  }

  async createInvitation(campaignId: string, userId: string): Promise<Invitation> {
    await this.requireGameMaster(campaignId, userId);
    const expiresAt = new Date(this.now().getTime() + INVITE_TTL_MS);
    const code = generateInviteCode();
    await this.campaignRepository.setInvite(
      campaignId,
      hashSessionToken(normalizeInviteCode(code)),
      expiresAt,
    );
    return { code, expiresAt };
  }

  async closeInvitations(campaignId: string, userId: string): Promise<void> {
    await this.requireGameMaster(campaignId, userId);
    await this.campaignRepository.setInvite(campaignId, null, null);
  }

  async join(code: string, userId: string): Promise<Campaign> {
    const now = this.now();
    const campaign = await this.campaignRepository.findByInviteCodeHash(
      hashSessionToken(normalizeInviteCode(code)),
    );

    if (!campaign || !campaign.inviteExpiresAt || campaign.inviteExpiresAt <= now) {
      throw new InvalidInviteCodeError();
    }
    try {
      await this.campaignRepository.addMember({
        campaignId: campaign.id,
        userId,
        role: 'player',
        joinedAt: now,
      });
    } catch (error) {
      if (!(error instanceof AlreadyMemberError)) throw error;
    }
    return campaign;
  }

  private async requireGameMaster(campaignId: string, userId: string): Promise<Campaign> {
    const { campaign, role } = await this.getForMember(campaignId, userId);
    if (role !== 'gm') {
      throw new NotGameMasterError();
    }
    return campaign;
  }
}
