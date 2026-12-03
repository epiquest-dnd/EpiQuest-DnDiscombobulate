export type CampaignRole = 'gm' | 'player';

export type Campaign = {
  id: string;
  name: string;
  description: string | null;
  inviteExpiresAt: Date | null;
  version: number;
  nextLogSeq: number;
  createdAt: Date;
  updatedAt: Date;
};

export type CampaignMember = {
  campaignId: string;
  userId: string;
  role: CampaignRole;
  joinedAt: Date;
};

export type UserCampaign = {
  campaign: Campaign;
  role: CampaignRole;
};

export type CreateCampaignInput = {
  name: string;
  description?: string | null;
};

export type CampaignChanges = {
  name?: string;
  description?: string | null;
};

export type Invitation = {
  code: string;
  expiresAt: Date;
};
