import { ApiError } from './client.ts';

export type Translatable = { key: string; params: Record<string, unknown> };

export function apiErrorMessage(error: unknown): Translatable {
  return error instanceof ApiError
    ? { key: error.body.code, params: error.body.params ?? {} }
    : { key: 'server.unreachable', params: {} };
}
