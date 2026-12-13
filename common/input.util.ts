/** Small helpers for tolerant request-body parsing. */

export function field<T = any>(body: any, ...names: string[]): T | undefined {
  if (!body || typeof body !== 'object') return undefined;
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(body, name)) return body[name];
  }
  const lower = new Map(
    Object.keys(body).map((key) => [key.toLowerCase(), body[key]]),
  );
  for (const name of names) {
    const value = lower.get(name.toLowerCase());
    if (value !== undefined) return value as T;
  }
  return undefined;
}

export function asBoolean(value: any): boolean | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const text = String(value).toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on', 'active'].includes(text)) return true;
  if (['0', 'false', 'no', 'n', 'off', 'inactive'].includes(text)) return false;
  return Boolean(value);
}

export function asNumber(value: any): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}
