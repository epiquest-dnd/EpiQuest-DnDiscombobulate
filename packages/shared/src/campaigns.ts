import { z } from 'zod';

export const CAMPAIGN_NAME_MAX_LENGTH = 100;
export const CAMPAIGN_DESCRIPTION_MAX_LENGTH = 2000;
export const INVITE_CODE_MAX_LENGTH = 20;

export const campaignRoleSchema = z.enum(['gm', 'player']).meta({ id: 'CampaignRole' });

const nameSchema = z.string().trim().min(1).max(CAMPAIGN_NAME_MAX_LENGTH);
const descriptionSchema = z.string().trim().max(CAMPAIGN_DESCRIPTION_MAX_LENGTH).nullable();

export const createCampaignInputSchema = z
  .object({
    name: nameSchema,
    description: descriptionSchema.optional(),
  })
  .meta({ id: 'CreateCampaignInput' });

export const updateCampaignInputSchema = z
  .object({
    name: nameSchema.optional(),
    description: descriptionSchema.optional(),
  })
  .refine((input) => input.name !== undefined || input.description !== undefined, {
    message: 'At least one field is required',
  })
  .meta({ id: 'UpdateCampaignInput' });

export const joinCampaignInputSchema = z
  .object({
    code: z.string().trim().min(1).max(INVITE_CODE_MAX_LENGTH),
  })
  .meta({ id: 'JoinCampaignInput' });

export const campaignSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    description: z.string().nullable(),
    inviteExpiresAt: z.iso.datetime().nullable(),
    version: z.int(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'Campaign' });

export const userCampaignSchema = z
  .object({
    campaign: campaignSchema,
    role: campaignRoleSchema,
  })
  .meta({ id: 'UserCampaign' });

export const campaignMemberSchema = z
  .object({
    userId: z.uuid(),
    displayName: z.string(),
    role: campaignRoleSchema,
    joinedAt: z.iso.datetime(),
  })
  .meta({ id: 'CampaignMember' });

export const invitationSchema = z
  .object({
    code: z.string(),
    expiresAt: z.iso.datetime(),
  })
  .meta({ id: 'Invitation' });

export type CampaignRoleDto = z.infer<typeof campaignRoleSchema>;
export type CreateCampaignInput = z.infer<typeof createCampaignInputSchema>;
export type UpdateCampaignInput = z.infer<typeof updateCampaignInputSchema>;
export type JoinCampaignInput = z.infer<typeof joinCampaignInputSchema>;
export type CampaignDto = z.infer<typeof campaignSchema>;
export type UserCampaignDto = z.infer<typeof userCampaignSchema>;
export type CampaignMemberDto = z.infer<typeof campaignMemberSchema>;
export type InvitationDto = z.infer<typeof invitationSchema>;
