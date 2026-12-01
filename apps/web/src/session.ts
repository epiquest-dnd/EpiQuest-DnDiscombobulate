import { readonly, ref } from 'vue';
import { userSchema, type LoginInput, type RegisterInput, type UserDto } from '@epiquest/shared';
import { ApiError, apiRequest } from './api/client.ts';

const user = ref<UserDto | null>(null);
let loading: Promise<UserDto | null> | null = null;

export const currentUser = readonly(user);

function setUser(value: UserDto | null) {
  user.value = value;
  loading = Promise.resolve(value);
  return value;
}

async function fetchCurrentUser(): Promise<UserDto | null> {
  try {
    return setUser(userSchema.parse(await apiRequest('/users/me')));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return setUser(null);
    }
    loading = null;
    return null;
  }
}

export function ensureSession(): Promise<UserDto | null> {
  loading ??= fetchCurrentUser();
  return loading;
}

export async function login(input: LoginInput): Promise<UserDto> {
  const result = userSchema.parse(await apiRequest('/auth/login', { method: 'POST', body: input }));
  setUser(result);
  return result;
}

export async function register(input: RegisterInput): Promise<UserDto> {
  const result = userSchema.parse(
    await apiRequest('/auth/register', { method: 'POST', body: input }),
  );
  setUser(result);
  return result;
}

export async function logout(): Promise<void> {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) {
      throw error;
    }
  }
  setUser(null);
}
