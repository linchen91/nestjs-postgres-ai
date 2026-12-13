import { reactive } from 'vue';

export interface AuthState {
  token: string;
  account: string;
}

export const auth = reactive<AuthState>({
  token: localStorage.getItem('token') || '',
  account: localStorage.getItem('account') || '',
});

export function setAuth(token?: string | null, account?: string | null): void {
  auth.token = token || '';
  auth.account = account || '';
  if (token) localStorage.setItem('token', token);
  else localStorage.removeItem('token');
  if (account) localStorage.setItem('account', account);
  else localStorage.removeItem('account');
}

export function clearAuth(): void {
  setAuth('', '');
}
