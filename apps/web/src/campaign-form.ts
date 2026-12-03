import { CAMPAIGN_DESCRIPTION_MAX_LENGTH, CAMPAIGN_NAME_MAX_LENGTH } from '@epiquest/shared';
import type { Translatable } from './api/errors.ts';

export type CampaignField = 'name' | 'description';
export type CampaignFieldErrors = Partial<Record<CampaignField, Translatable>>;

type Issue = { path: PropertyKey[]; code: string };

export function campaignFieldErrors(issues: Issue[]): CampaignFieldErrors {
  const errors: CampaignFieldErrors = {};
  for (const issue of issues) {
    if (issue.path[0] === 'description') {
      errors.description ??= {
        key: 'campaigns.validation.descriptionTooLong',
        params: { max: CAMPAIGN_DESCRIPTION_MAX_LENGTH },
      };
    } else {
      errors.name ??=
        issue.code === 'too_big'
          ? { key: 'campaigns.validation.nameTooLong', params: { max: CAMPAIGN_NAME_MAX_LENGTH } }
          : { key: 'campaigns.validation.nameRequired', params: {} };
    }
  }
  return errors;
}
