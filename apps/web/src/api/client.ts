import { messageSchema, type Message } from '@epiquest/shared';

export class ApiError extends Error {
  readonly status: number;
  readonly body: Message;

  constructor(status: number, body: Message) {
    super(body.code);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
};

export async function apiRequest(path: string, { method = 'GET', body }: RequestOptions = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers:
      body === undefined
        ? { Accept: 'application/json' }
        : { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 204) {
    return undefined;
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = messageSchema.safeParse(data);
    throw new ApiError(
      response.status,
      message.success ? message.data : { code: 'server.internalError' },
    );
  }
  return data;
}
