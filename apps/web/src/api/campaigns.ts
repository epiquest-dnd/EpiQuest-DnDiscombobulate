import {
  campaignMemberSchema,
  campaignSchema,
  invitationSchema,
  userCampaignSchema,
  type CampaignDto,
  type CampaignMemberDto,
  type CreateCampaignInput,
  type InvitationDto,
  type UpdateCampaignInput,
  type UserCampaignDto,
} from '@epiquest/shared';
import { apiRequest } from './client.ts';

export async function listCampaigns(): Promise<UserCampaignDto[]> {
  return userCampaignSchema.array().parse(await apiRequest('/campaigns'));
}

export async function createCampaign(input: CreateCampaignInput): Promise<CampaignDto> {
  return campaignSchema.parse(await apiRequest('/campaigns', { method: 'POST', body: input }));
}

export async function getCampaign(campaignId: string): Promise<UserCampaignDto> {
  return userCampaignSchema.parse(await apiRequest(`/campaigns/${campaignId}`));
}

export async function updateCampaign(
  campaignId: string,
  input: UpdateCampaignInput,
): Promise<CampaignDto> {
  return campaignSchema.parse(
    await apiRequest(`/campaigns/${campaignId}`, { method: 'PATCH', body: input }),
  );
}

export async function listMembers(campaignId: string): Promise<CampaignMemberDto[]> {
  return campaignMemberSchema.array().parse(await apiRequest(`/campaigns/${campaignId}/members`));
}

export async function createInvitation(campaignId: string): Promise<InvitationDto> {
  return invitationSchema.parse(
    await apiRequest(`/campaigns/${campaignId}/invitation`, { method: 'POST' }),
  );
}

export async function closeInvitations(campaignId: string): Promise<void> {
  await apiRequest(`/campaigns/${campaignId}/invitation`, { method: 'DELETE' });
}

export async function joinCampaign(code: string): Promise<CampaignDto> {
  return campaignSchema.parse(
    await apiRequest('/campaigns/join', { method: 'POST', body: { code } }),
  );
}

export function inviteLink(code: string): string {
  return new URL(`/join/${encodeURIComponent(code)}`, window.location.origin).toString();
}
