import { createMapInputSchema } from '@epiquest/shared';
import { describe, expect, it } from 'vitest';
import { mapFieldErrors } from './map-form.ts';

function errorsFor(input: unknown) {
  const result = createMapInputSchema.safeParse(input);
  return result.success ? {} : mapFieldErrors(result.error.issues);
}

const valid = {
  name: 'Goblin cave',
  gridType: 'square',
  widthCells: 20,
  heightCells: 15,
  cellPx: 100,
};

describe('mapFieldErrors', () => {
  it('accepte une carte valide', () => {
    expect(errorsFor(valid)).toEqual({});
  });

  it('demande un nom', () => {
    expect(errorsFor({ ...valid, name: ' ' })).toEqual({
      name: { key: 'maps.validation.nameRequired', params: {} },
    });
  });

  it('donne les bornes des dimensions hors limites ou décimales', () => {
    expect(errorsFor({ ...valid, widthCells: 0, heightCells: 2.5, cellPx: 1000 })).toEqual({
      widthCells: { key: 'maps.validation.wholeNumber', params: { min: 1, max: 200 } },
      heightCells: { key: 'maps.validation.wholeNumber', params: { min: 1, max: 200 } },
      cellPx: { key: 'maps.validation.wholeNumber', params: { min: 20, max: 512 } },
    });
  });
});
