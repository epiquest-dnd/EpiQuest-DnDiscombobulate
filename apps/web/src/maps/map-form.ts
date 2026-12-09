import {
  MAP_CELL_PX_MAX,
  MAP_CELL_PX_MIN,
  MAP_MAX_CELLS,
  MAP_MIN_CELLS,
  MAP_NAME_MAX_LENGTH,
} from '@epiquest/shared';
import type { Translatable } from '../api/errors.ts';

export type MapField = 'name' | 'widthCells' | 'heightCells' | 'cellPx';
export type MapFieldErrors = Partial<Record<MapField, Translatable>>;

type Issue = { path: PropertyKey[]; code: string };

const RANGES: Record<Exclude<MapField, 'name'>, { min: number; max: number }> = {
  widthCells: { min: MAP_MIN_CELLS, max: MAP_MAX_CELLS },
  heightCells: { min: MAP_MIN_CELLS, max: MAP_MAX_CELLS },
  cellPx: { min: MAP_CELL_PX_MIN, max: MAP_CELL_PX_MAX },
};

function isRangeField(field: PropertyKey | undefined): field is keyof typeof RANGES {
  return typeof field === 'string' && field in RANGES;
}

export function mapFieldErrors(issues: Issue[]): MapFieldErrors {
  const errors: MapFieldErrors = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (isRangeField(field)) {
      errors[field] ??= { key: 'maps.validation.wholeNumber', params: RANGES[field] };
    } else if (field === 'name') {
      errors.name ??=
        issue.code === 'too_big'
          ? { key: 'maps.validation.nameTooLong', params: { max: MAP_NAME_MAX_LENGTH } }
          : { key: 'maps.validation.nameRequired', params: {} };
    }
  }
  return errors;
}
