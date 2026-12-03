/**
 * @module features/health/foodLookup
 * Web-backed food nutrition lookup with automatic routing between server-side
 * Gemini web search proxy (`/api/food-lookup`) and Open Food Facts public web API.
 */

import { inferFoodGroup, logEvent, type AIMode, type FoodLibraryGroup } from '../../core';

export interface WebFoodResult {
  name: string;
  servingSize: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  category: 'desi' | 'international';
  foodGroup: FoodLibraryGroup;
  notes?: string;
  sourceLabel: string;
  sourceUrl?: string;
}

export interface WebFoodLookupResponse {
  items: WebFoodResult[];
  sources: { title: string; url: string }[];
  provider: 'gemini-web' | 'openfoodfacts';
}

/**
 * Resolves a custom or relative AI proxy URL into the companion `/food-lookup` endpoint.
 */
export function resolveFoodLookupEndpoint(rawProxyUrl?: string): {
  endpoint: string;
  isCustom: boolean;
} {
  const trimmed = (rawProxyUrl ?? '').trim();
  if (!trimmed || trimmed === '/api/summary') {
    return { endpoint: '/api/food-lookup', isCustom: false };
  }
  if (trimmed.startsWith('/')) {
    const mapped = trimmed.endsWith('/summary')
      ? trimmed.replace(/\/summary$/, '/food-lookup')
      : trimmed;
    return { endpoint: mapped, isCustom: mapped !== '/api/food-lookup' };
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))
    ) {
      if (parsed.pathname.endsWith('/summary')) {
        parsed.pathname = parsed.pathname.replace(/\/summary$/, '/food-lookup');
      } else if (parsed.pathname === '/' || parsed.pathname === '') {
        parsed.pathname = '/api/food-lookup';
      }
      return { endpoint: parsed.toString(), isCustom: true };
    }
  } catch {
    // Fall back to relative server endpoint when URL parsing fails
  }
  return { endpoint: '/api/food-lookup', isCustom: false };
}

interface SearchAliciousHit {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  brands?: string[];
  serving_size?: string;
}

interface OpenFoodFactsProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_size?: string;
  url?: string;
  nutriments?: Record<string, number | string | undefined>;
}

function mapProductToWebFood(
  code: string,
  p: OpenFoodFactsProduct
): WebFoodResult | null {
  const rawName = (p.product_name || '').trim();
  if (!rawName) return null;
  const nutr = p.nutriments || {};

  const hasServingKcal =
    nutr['energy-kcal_serving'] !== undefined &&
    Number(nutr['energy-kcal_serving']) > 0 &&
    Boolean(p.serving_size);

  const kcalRaw = hasServingKcal
    ? nutr['energy-kcal_serving']
    : nutr['energy-kcal_100g'] ?? nutr['energy-kcal'];

  const calories = Math.round(Number(kcalRaw) || 0);
  const protein = Number(
    (
      Number(
        hasServingKcal
          ? nutr.proteins_serving
          : nutr.proteins_100g ?? nutr.proteins
      ) || 0
    ).toFixed(1)
  );
  const carbs = Number(
    (
      Number(
        hasServingKcal
          ? nutr.carbohydrates_serving
          : nutr.carbohydrates_100g ?? nutr.carbohydrates
      ) || 0
    ).toFixed(1)
  );
  const fat = Number(
    (
      Number(
        hasServingKcal ? nutr.fat_serving : nutr.fat_100g ?? nutr.fat
      ) || 0
    ).toFixed(1)
  );

  if (calories <= 0 && protein <= 0 && carbs <= 0 && fat <= 0) return null;

  const brandClean = p.brands
    ? p.brands.split(',')[0].replace(/^xx:/i, '').trim()
    : '';
  const brandPrefix = brandClean ? `${brandClean} · ` : '';
  const displayName = `${brandPrefix}${rawName}`.slice(0, 72);
  const servingSize = hasServingKcal
    ? String(p.serving_size).slice(0, 42)
    : '100g (Open Food Facts)';
  const sourceUrl =
    p.url || (code ? `https://world.openfoodfacts.org/product/${code}` : undefined);

  return {
    name: displayName,
    servingSize,
    calories,
    protein,
    carbs,
    fat,
    category: /haldiram|mtr|amul|parle|britannia|patanjali|biryani|paneer|dal|roti|naan/i.test(
      displayName
    )
      ? 'desi'
      : 'international',
    foodGroup: inferFoodGroup({
      name: displayName,
      calories,
      protein,
      carbs,
      fat,
    }),
    notes: hasServingKcal ? 'Per listed serving' : 'Per 100g nutrition label',
    sourceLabel: 'Open Food Facts Web',
    sourceUrl,
  };
}

/**
 * Queries Open Food Facts live search and hydrates up to 4 detailed product nutrition records.
 */
export async function searchOpenFoodFactsWeb(
  query: string
): Promise<WebFoodLookupResponse> {
  const clean = query.trim();
  if (!clean) {
    throw new Error('Enter a food name to search the web.');
  }

  const searchUrl = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(
    clean
  )}&page_size=6`;

  const searchRes = await fetch(searchUrl);
  if (!searchRes.ok) {
    throw new Error(`Open Food Facts search returned HTTP ${searchRes.status}`);
  }
  const contentType = searchRes.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Web food database is temporarily busy. Try again shortly.');
  }

  const data = (await searchRes.json()) as { hits?: SearchAliciousHit[] };
  const hits = (Array.isArray(data.hits) ? data.hits : [])
    .filter((h) => h.code)
    .slice(0, 5);

  if (hits.length === 0) {
    throw new Error(`No nutrition matches found on the web for "${clean}".`);
  }

  const productResults = await Promise.all(
    hits.map(async (hit) => {
      const code = String(hit.code);
      try {
        const prodRes = await fetch(
          `https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(
            code
          )}.json?fields=product_name,brands,serving_size,nutriments,url`
        );
        if (!prodRes.ok) return null;
        const prodCt = prodRes.headers.get('content-type') || '';
        if (!prodCt.includes('application/json')) return null;
        const prodJson = (await prodRes.json()) as {
          product?: OpenFoodFactsProduct;
        };
        if (!prodJson.product) return null;
        return mapProductToWebFood(code, {
          ...prodJson.product,
          product_name:
            prodJson.product.product_name ||
            hit.product_name_en ||
            hit.product_name,
          serving_size: prodJson.product.serving_size || hit.serving_size,
        });
      } catch {
        return null;
      }
    })
  );

  const items = productResults
    .filter((item): item is WebFoodResult => item !== null)
    .slice(0, 4);

  if (items.length === 0) {
    throw new Error(`No detailed nutrition facts found for "${clean}".`);
  }

  return {
    items,
    sources: [
      {
        title: `Open Food Facts: ${clean}`,
        url: `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
          clean
        )}`,
      },
    ],
    provider: 'openfoodfacts',
  };
}

/**
 * Fetches food macro breakdowns from Gemini web search proxy (if available/configured)
 * with graceful fallback to Open Food Facts public web search.
 */
export async function fetchFoodDetailsFromWeb(
  query: string,
  options?: {
    aiMode?: AIMode;
    proxyUrl?: string;
    sourcePref?: 'auto' | 'ai' | 'openfoodfacts';
  }
): Promise<WebFoodLookupResponse> {
  const clean = query.trim();
  if (!clean) {
    throw new Error('Enter a food name or meal description to search the web.');
  }

  const sourcePref = options?.sourcePref ?? 'auto';
  if (sourcePref === 'openfoodfacts') {
    return searchOpenFoodFactsWeb(clean);
  }

  const resolved = resolveFoodLookupEndpoint(options?.proxyUrl);
  const isStaticPagesHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('.github.io') ||
      import.meta.env.VITE_STATIC_HOST === 'true');

  const canTryServerAI =
    options?.aiMode !== 'on-device' &&
    (!isStaticPagesHost || resolved.isCustom || sourcePref === 'ai');

  if (canTryServerAI) {
    try {
      const res = await fetch(resolved.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: clean }),
      });

      if (res.ok) {
        const json = (await res.json()) as {
          items?: WebFoodResult[];
          sources?: { title: string; url: string }[];
        };
        if (Array.isArray(json.items) && json.items.length > 0) {
          return {
            items: json.items,
            sources: Array.isArray(json.sources) ? json.sources : [],
            provider: 'gemini-web',
          };
        }
      }

      if (sourcePref === 'ai') {
        let errMsg = `HTTP ${res.status}`;
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson?.error) errMsg = errJson.error;
        } catch {
          // Ignore malformed error body
        }
        throw new Error(errMsg);
      }
    } catch (err) {
      logEvent(
        'warn',
        'health.foodLookup',
        err instanceof Error ? err.message : 'Server AI lookup failed; falling back to Open Food Facts'
      );
      if (sourcePref === 'ai') {
        throw err;
      }
    }
  }

  // Fallback to live Open Food Facts Web Database if server AI isn't available
  return searchOpenFoodFactsWeb(clean);
}
