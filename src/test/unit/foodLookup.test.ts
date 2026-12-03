/**
 * @module test/unit/foodLookup
 * Offline unit tests for web food endpoint resolution, Open Food Facts response mapping,
 * and automatic fallback when AI server lookup is unavailable.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  fetchFoodDetailsFromWeb,
  resolveFoodLookupEndpoint,
} from '../../features/health/foodLookup';

describe('features/health/foodLookup', () => {
  it('resolves custom proxy URLs safely and rejects unsafe schemes', () => {
    expect(resolveFoodLookupEndpoint('')).toEqual({
      endpoint: '/api/food-lookup',
      isCustom: false,
    });
    expect(resolveFoodLookupEndpoint('https://proxy.example.com/api/summary')).toEqual({
      endpoint: 'https://proxy.example.com/api/food-lookup',
      isCustom: true,
    });
    expect(resolveFoodLookupEndpoint('http://evil.example.com/api/summary')).toEqual({
      endpoint: '/api/food-lookup',
      isCustom: false,
    });
    expect(resolveFoodLookupEndpoint('http://localhost:3000/api/summary')).toEqual({
      endpoint: 'http://localhost:3000/api/food-lookup',
      isCustom: true,
    });
  });

  it('falls back cleanly to Open Food Facts when /api/food-lookup returns non-OK', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/food-lookup')) {
        return new Response(JSON.stringify({ error: 'No key' }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('search.openfoodfacts.org')) {
        return new Response(
          JSON.stringify({
            hits: [{ code: '12345', product_name_en: 'Protein Oats' }],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          product: {
            product_name: 'Protein Oats',
            brands: 'Amul',
            serving_size: '50g bowl',
            nutriments: {
              'energy-kcal_serving': 195,
              proteins_serving: 14,
              carbohydrates_serving: 26,
              fat_serving: 3.5,
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });

    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchFoodDetailsFromWeb('protein oats', { aiMode: 'auto' });
    expect(res.provider).toBe('openfoodfacts');
    expect(res.items).toHaveLength(1);
    expect(res.items[0].name).toBe('Amul · Protein Oats');
    expect(res.items[0].category).toBe('desi');
    expect(res.items[0].calories).toBe(195);
    expect(res.items[0].protein).toBe(14);
  });
});
