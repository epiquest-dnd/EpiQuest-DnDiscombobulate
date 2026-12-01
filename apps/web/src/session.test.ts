import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const user = {
  id: '0190c1b2-7a7e-7cc1-9a3b-2f4d5e6f7a8b',
  role: 'user',
  email: 'mira@example.com',
  displayName: 'Mira',
  locale: 'en',
  preferences: {},
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

function reply(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('session', () => {
  it("renvoie null sans session et n'appelle l'API qu'une fois", async () => {
    fetchMock.mockResolvedValue(reply(401, { code: 'auth.unauthenticated' }));
    const { ensureSession } = await import('./session.ts');

    expect(await ensureSession()).toBeNull();
    expect(await ensureSession()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/users/me', expect.anything());
  });

  it('réessaie au prochain appel si le serveur ne répond pas', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fetchMock.mockResolvedValueOnce(reply(200, user));
    const { ensureSession } = await import('./session.ts');

    expect(await ensureSession()).toBeNull();
    expect(await ensureSession()).toEqual(user);
  });

  it("garde l'utilisateur après la connexion et l'oublie après la déconnexion", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, user));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const { currentUser, ensureSession, login, logout } = await import('./session.ts');

    await login({ email: 'mira@example.com', password: 'dragonfire' });
    expect(currentUser.value?.displayName).toBe('Mira');
    expect(await ensureSession()).toEqual(user);

    await logout();
    expect(currentUser.value).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('lève une ApiError qui porte le code renvoyé par le serveur', async () => {
    fetchMock.mockResolvedValue(reply(401, { code: 'auth.invalidCredentials' }));
    const { login } = await import('./session.ts');
    const { ApiError } = await import('./api/client.ts');

    const error = await login({ email: 'mira@example.com', password: 'wrong' }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as InstanceType<typeof ApiError>).status).toBe(401);
    expect((error as InstanceType<typeof ApiError>).body).toEqual({
      code: 'auth.invalidCredentials',
    });
  });
});
