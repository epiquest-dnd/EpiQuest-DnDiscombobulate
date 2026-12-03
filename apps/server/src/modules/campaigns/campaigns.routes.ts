import {
  createCampaignInputSchema,
  joinCampaignInputSchema,
  updateCampaignInputSchema,
} from '@epiquest/shared';
import { Router, type ErrorRequestHandler } from 'express';
import { validationError } from '../../http/http-error.ts';
import { currentUserId } from '../auth/auth.middleware.ts';
import { campaignHttpError, campaignIdParam } from './campaigns.http.ts';
import type { CampaignsService } from './campaigns.service.ts';
import type { Campaign } from './campaigns.types.ts';

function toCampaignDto({ nextLogSeq: _nextLogSeq, ...campaign }: Campaign) {
  return campaign;
}

const translateErrors: ErrorRequestHandler = (error, _req, _res, next) => {
  next(campaignHttpError(error));
};

export function campaignsRoutes(campaignsService: CampaignsService) {
  const router = Router();

  router.post('/', async (req, res) => {
    const input = createCampaignInputSchema.safeParse(req.body);
    if (!input.success) {
      throw validationError(input.error, 'campaigns.invalidInput');
    }
    const campaign = await campaignsService.create(currentUserId(res), input.data);
    res.status(201).json(toCampaignDto(campaign));
  });

  router.get('/', async (_req, res) => {
    const campaigns = await campaignsService.listForUser(currentUserId(res));
    res.json(campaigns.map(({ campaign, role }) => ({ campaign: toCampaignDto(campaign), role })));
  });

  router.post('/join', async (req, res) => {
    const input = joinCampaignInputSchema.safeParse(req.body);
    if (!input.success) {
      throw validationError(input.error, 'campaigns.invalidInput');
    }
    const campaign = await campaignsService.join(input.data.code, currentUserId(res));
    res.json(toCampaignDto(campaign));
  });

  router.get('/:campaignId', async (req, res) => {
    const { campaign, role } = await campaignsService.getForMember(
      campaignIdParam(req),
      currentUserId(res),
    );
    res.json({ campaign: toCampaignDto(campaign), role });
  });

  router.patch('/:campaignId', async (req, res) => {
    const campaignId = campaignIdParam(req);
    const input = updateCampaignInputSchema.safeParse(req.body);
    if (!input.success) {
      throw validationError(input.error, 'campaigns.invalidInput');
    }
    const campaign = await campaignsService.update(campaignId, currentUserId(res), input.data);
    res.json(toCampaignDto(campaign));
  });

  router.get('/:campaignId/members', async (req, res) => {
    const members = await campaignsService.listMembers(campaignIdParam(req), currentUserId(res));
    res.json(
      members.map(({ userId, displayName, role, joinedAt }) => ({
        userId,
        displayName,
        role,
        joinedAt,
      })),
    );
  });

  router.post('/:campaignId/invitation', async (req, res) => {
    const invitation = await campaignsService.createInvitation(
      campaignIdParam(req),
      currentUserId(res),
    );
    res.status(201).json(invitation);
  });

  router.delete('/:campaignId/invitation', async (req, res) => {
    await campaignsService.closeInvitations(campaignIdParam(req), currentUserId(res));
    res.status(204).end();
  });

  router.use(translateErrors);

  return router;
}
