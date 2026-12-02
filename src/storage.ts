export function storageKey(key: string): string {
  return import.meta.env.VITE_PREVIEW === 'true' ? `${import.meta.env.BASE_URL}:${key}` : key;
}
