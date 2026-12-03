/**
 * @module core/ai
 * AI coaching gateway supporting on-device heuristic summaries, local IndexedDB
 * SHA-256 response caching, and optional custom HTTPS / `/api/summary` proxies.
 */

import { db, getLocalDateStr, type AIMode, type AITone } from './db';
import { logEvent } from './errorLogger';

const USAGE_KEY = 'lifeos_ai_daily_usage_v1';

export interface DailyAIUsage {
  date: string;
  apiCalls: number;
  cacheHits: number;
}

export function getTodayAIUsage(): DailyAIUsage {
  const today = getLocalDateStr();
  try {
    const raw = localStorage.getItem(USAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyAIUsage;
      if (parsed.date === today) {
        return {
          date: today,
          apiCalls: Number(parsed.apiCalls) || 0,
          cacheHits: Number(parsed.cacheHits) || 0,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { date: today, apiCalls: 0, cacheHits: 0 };
}

function recordUsage(kind: 'api' | 'cache') {
  const current = getTodayAIUsage();
  const next: DailyAIUsage = {
    date: current.date,
    apiCalls: current.apiCalls + (kind === 'api' ? 1 : 0),
    cacheHits: current.cacheHits + (kind === 'cache' ? 1 : 0),
  };
  try {
    localStorage.setItem(USAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export async function hashSummaryPayload(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 24);
  }
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  }
  return String(h);
}

export async function getCachedSummary(cacheKey: string) {
  return db.aiCache.where('cacheKey').equals(cacheKey).first();
}

export function resolveAIProxyEndpoint(rawProxyUrl?: string): {
  endpoint: string;
  isCustom: boolean;
  error?: string;
} {
  const trimmed = (rawProxyUrl ?? '').trim();
  if (!trimmed) {
    return { endpoint: '/api/summary', isCustom: false };
  }
  if (trimmed.startsWith('/')) {
    return { endpoint: trimmed, isCustom: trimmed !== '/api/summary' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return { endpoint: parsed.toString(), isCustom: true };
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return { endpoint: parsed.toString(), isCustom: true };
    }
    return {
      endpoint: '/api/summary',
      isCustom: false,
      error: 'Custom AI Proxy URL must start with https:// or /api/.',
    };
  } catch {
    return {
      endpoint: '/api/summary',
      isCustom: false,
      error: 'Custom AI Proxy URL is not a valid URL.',
    };
  }
}

export async function askAI(
  dataSummary: string,
  options?: {
    forceRefresh?: boolean;
    localFallback?: string;
    mode?: AIMode;
    tone?: AITone;
    proxyUrl?: string;
  }
): Promise<{ summary: string; model: string; cached: boolean }> {
  const mode: AIMode = options?.mode ?? 'auto';
  const tone: AITone = options?.tone ?? 'balanced';
  const resolved = resolveAIProxyEndpoint(options?.proxyUrl);
  if (resolved.error && mode === 'server') {
    throw new Error(resolved.error);
  }

  const payloadWithTone = `${dataSummary}\nCoaching Tone: ${tone}`;
  const cacheKey = await hashSummaryPayload(
    `${mode}:${resolved.endpoint}:${payloadWithTone}`
  );

  if (mode === 'on-device' && options?.localFallback) {
    return {
      summary: options.localFallback,
      model: 'On-Device Smart Coach',
      cached: false,
    };
  }

  if (!options?.forceRefresh) {
    const existing = await getCachedSummary(cacheKey);
    if (existing) {
      recordUsage('cache');
      return {
        summary: existing.summary,
        model: existing.model,
        cached: true,
      };
    }
  }

  const isStaticPagesHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('.github.io') ||
      import.meta.env.VITE_STATIC_HOST === 'true');

  if (mode === 'auto' && isStaticPagesHost && !resolved.isCustom && options?.localFallback) {
    return {
      summary: options.localFallback,
      model: 'On-Device Smart Coach',
      cached: false,
    };
  }

  try {
    const res = await fetch(resolved.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: payloadWithTone }),
    });

    if (!res.ok) {
      if (mode !== 'server' && options?.localFallback) {
        return {
          summary: options.localFallback,
          model: 'On-Device Smart Coach',
          cached: false,
        };
      }
      let errMsg = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        errMsg = err?.error ?? errMsg;
      } catch {
        // fall through
      }
      throw new Error(errMsg);
    }

    const json = await res.json();
    if (!json.summary) throw new Error('Empty summary returned.');

    const model = json.model ?? 'gemini-3.1-flash-lite';
    const existing = await getCachedSummary(cacheKey);
    if (existing?.id) {
      await db.aiCache.update(existing.id, {
        summary: json.summary,
        model,
        createdAt: Date.now(),
      });
    } else {
      await db.aiCache.add({
        cacheKey,
        summary: json.summary,
        model,
        createdAt: Date.now(),
      });
    }

    recordUsage('api');
    return { summary: json.summary, model, cached: false };
  } catch (err) {
    if (mode !== 'server' && options?.localFallback) {
      logEvent('info', 'core/ai', 'Using on-device coach fallback');
      return {
        summary: options.localFallback,
        model: 'On-Device Smart Coach',
        cached: false,
      };
    }
    throw err;
  }
}
