import type { Request } from 'express';
import { z } from 'zod';
import { HttpError } from '../../http/http-error.ts';
import {
  CampaignNotFoundError,
  InvalidInviteCodeError,
  NotGameMasterError,
} from './campaigns.errors.ts';

const campaignIdSchema = z.uuid();

export function campaignIdParam(req: Request): string {
  const campaignId = campaignIdSchema.safeParse(req.params.campaignId);
  if (!campaignId.success) {
    throw new CampaignNotFoundError();
  }
  return campaignId.data;
}

export function campaignHttpError(error: unknown): unknown {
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
