export function formatDate(value?: string | number | Date | null): string {
  if (!value) return '_';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '_' : date.toLocaleString();
}

export function parseEventTime(value?: string | null): Date {
  if (!value) return new Date();
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

export function parseParams(params: unknown): Record<string, unknown> | null {
  if (!params) return null;
  if (typeof params === 'object') return params as Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(String(params));
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
