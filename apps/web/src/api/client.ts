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
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  file?: Blob;
};

function requestInit(method: string, body: unknown, file: Blob | undefined): RequestInit {
  const init: RequestInit = { method, credentials: 'same-origin' };
  if (file) {
    return {
      ...init,
      headers: { Accept: 'application/json', 'Content-Type': file.type },
      body: file,
    };
  }
  if (body === undefined) {
    return { ...init, headers: { Accept: 'application/json' } };
  }
  return {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export async function apiRequest(
  path: string,
  { method = 'GET', body, file }: RequestOptions = {},
) {
  const response = await fetch(`/api${path}`, requestInit(method, body, file));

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
