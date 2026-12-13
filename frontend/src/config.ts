import { reactive } from 'vue';

export interface AppConfig {
  API_BASE_URL: string;
  APP_TITLE: string;
}

export const appConfig = reactive<AppConfig>({
  API_BASE_URL: import.meta.env.VITE_API_BASE_URL || '',
  APP_TITLE: 'DriveZ AI Management',
});

export async function loadConfig(): Promise<void> {
  try {
    const response = await fetch('/config.json', { cache: 'no-store' });
    if (response.ok) {
      const json = (await response.json()) as Partial<AppConfig>;
      Object.assign(appConfig, json);
    }
  } catch {
    /* use defaults */
  }
  document.title = appConfig.APP_TITLE;
}

export function apiUrl(path: string): string {
  const base = String(appConfig.API_BASE_URL || '').replace(/\/+$/, '');
  const suffix = String(path || '').replace(/^\/+/, '');
  return base ? `${base}/${suffix}` : `/${suffix}`;
}

export function wsUrl(path: string): string {
  const base = String(appConfig.API_BASE_URL || '').replace(/\/+$/, '');
  const suffix = String(path || '').replace(/^\/+/, '');
  if (base) {
    return `${base.replace(/^http/i, 'ws')}/${suffix}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/${suffix}`;
}
