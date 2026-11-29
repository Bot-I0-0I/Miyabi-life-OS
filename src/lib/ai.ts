import { db, getLocalDateStr } from './db';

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

export async function askAI(
  dataSummary: string,
  options?: { forceRefresh?: boolean }
): Promise<{ summary: string; model: string; cached: boolean }> {
  const cacheKey = await hashSummaryPayload(dataSummary);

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

  const res = await fetch('/api/summary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: dataSummary }),
  });

  if (!res.ok) {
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
}
