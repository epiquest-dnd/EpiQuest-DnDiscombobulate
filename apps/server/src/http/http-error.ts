import type { FieldError, Message } from '@epiquest/shared';
import type { ZodError } from 'zod';

// Erreur HTTP prévue : une route ou un middleware la lève, le gestionnaire d'erreurs
// (errors.ts) la transforme en réponse ApiError. Toute autre exception devient une 500.

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly params: Message['params'];
  readonly fields: FieldError[] | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    options: { params?: Message['params']; fields?: FieldError[]; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.params = options.params;
    this.fields = options.fields;
  }
}

/** Erreurs de validation zod → une erreur par champ, avec ses limites quand il y en a. */
export function fieldErrors(error: ZodError): FieldError[] {
  return error.issues.map((issue) => {
    const params: Record<string, string | number> = {};
    for (const key of ['minimum', 'maximum', 'format'] as const) {
      const value = (issue as unknown as Record<string, unknown>)[key];
      if (typeof value === 'number' || typeof value === 'string') {
        params[key] = value;
      }
    }
    return {
      path: issue.path.map(String).join('.'),
      code: issue.code,
      ...(Object.keys(params).length > 0 ? { params } : {}),
    };
  });
}

/** Requête invalide (400), avec le détail par champ. */
export function validationError(error: ZodError, code = 'request.invalidInput') {
  const fields = fieldErrors(error);
  const list = fields.map((f) => (f.path ? `${f.path} (${f.code})` : f.code)).join(', ');
  return new HttpError(400, code, `Invalid request: ${list}`, { fields });
}
