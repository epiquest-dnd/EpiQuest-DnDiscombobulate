import {
  createCampaignInputSchema,
  joinCampaignInputSchema,
  updateCampaignInputSchema,
} from '@epiquest/shared';
import { Router, type ErrorRequestHandler, type Request, type Response } from 'express';
import { z } from 'zod';
import { HttpError, validationError } from '../../http/http-error.ts';
import {
  CampaignNotFoundError,
  InvalidInviteCodeError,
  NotGameMasterError,
} from './campaigns.errors.ts';
import type { CampaignsService } from './campaigns.service.ts';
import type { Campaign } from './campaigns.types.ts';

const campaignIdSchema = z.uuid();

function currentUserId(res: Response): string {
  const userId: unknown = res.locals.userId;
  if (typeof userId !== 'string') {
    throw new HttpError(401, 'auth.unauthenticated', 'Missing, invalid or expired session');
  }
  return userId;
}

function campaignIdParam(req: Request): string {
  const campaignId = campaignIdSchema.safeParse(req.params.campaignId);
  if (!campaignId.success) {
    throw new CampaignNotFoundError();
  }
  return campaignId.data;
}

function toCampaignDto({ nextLogSeq: _nextLogSeq, ...campaign }: Campaign) {
  return campaign;
}

function toHttpError(error: unknown): unknown {
  if (error instanceof CampaignNotFoundError) {
    return new HttpError(404, 'campaigns.notFound', 'Campaign not found', { cause: error });
  }
  if (error instanceof NotGameMasterError) {
    return new HttpError(403, 'campaigns.gameMasterOnly', 'Only the game master can do this', {
      cause: error,
    });
  }
  if (error instanceof InvalidInviteCodeError) {
    return new HttpError(404, 'campaigns.invalidInviteCode', 'Invite code unknown or expired', {
      cause: error,
    });
  }
  return error;
}

const translateErrors: ErrorRequestHandler = (error, _req, _res, next) => {
  next(toHttpError(error));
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
