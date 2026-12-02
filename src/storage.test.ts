import { afterEach, describe, expect, it, vi } from 'vitest';
import { storageKey } from './storage';

afterEach(() => vi.unstubAllEnvs());

describe('storage keys', () => {
  it('keeps production keys and isolates each preview', () => {
    vi.stubEnv('VITE_PREVIEW', '');
    expect(storageKey('primordial.water')).toBe('primordial.water');
    vi.stubEnv('VITE_PREVIEW', 'true');
    vi.stubEnv('BASE_URL', '/primordial/pr-preview/pr-6/');
    expect(storageKey('primordial.water')).toBe('/primordial/pr-preview/pr-6/:primordial.water');
    vi.stubEnv('BASE_URL', '/primordial/pr-preview/pr-7/');
    expect(storageKey('primordial.quality')).toBe('/primordial/pr-preview/pr-7/:primordial.quality');
  });
});
