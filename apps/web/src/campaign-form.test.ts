import { createCampaignInputSchema, updateCampaignInputSchema } from '@epiquest/shared';
import { describe, expect, it } from 'vitest';
import { campaignFieldErrors } from './campaign-form.ts';

function errorsFor(input: unknown) {
  const result = createCampaignInputSchema.safeParse(input);
  return result.success ? {} : campaignFieldErrors(result.error.issues);
}

describe('campaignFieldErrors', () => {
  it('demande un nom', () => {
    expect(errorsFor({ name: '   ' })).toEqual({
      name: { key: 'campaigns.validation.nameRequired', params: {} },
    });
  });

  it('signale un nom et une description trop longs avec leur limite', () => {
    expect(errorsFor({ name: 'x'.repeat(101), description: 'x'.repeat(2001) })).toEqual({
      name: { key: 'campaigns.validation.nameTooLong', params: { max: 100 } },
      description: { key: 'campaigns.validation.descriptionTooLong', params: { max: 2000 } },
    });
  });

  it('accepte une campagne valide', () => {
    expect(errorsFor({ name: 'The Lost Mine', description: '' })).toEqual({});
    expect(updateCampaignInputSchema.safeParse({ name: 'Renamed' }).success).toBe(true);
  });
});
