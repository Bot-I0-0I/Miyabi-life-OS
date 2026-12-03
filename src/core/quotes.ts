/**
 * @module core/quotes
 * Context-aware anime companion motivational quotes keyed to time of day,
 * active workspace tab, hydration progress, study goal progress, and streak.
 */

export type QuoteCategory =
  | 'start'
  | 'milestone'
  | 'cheer'
  | 'goalReached'
  | 'hydration'
  | 'morning'
  | 'evening'
  | 'consistency';

export interface AnimeQuote {
  text: string;
  speaker: string;
  category: QuoteCategory;
}

export interface ContextQuoteInput {
  activeTab?: string;
  studyPct?: number;
  waterPct?: number;
  streak?: number;
  hour?: number;
  companionName?: string;
}

const QUOTES: AnimeQuote[] = [
  {
    text: 'Do not wait for motivation to arrive—let the first five minutes ignite it.',
    speaker: 'Sora · Neon Desk',
    category: 'start',
  },
  {
    text: 'Every quiet page you master today becomes effortless strength tomorrow.',
    speaker: 'Hana · Cheer Partner',
    category: 'start',
  },
  {
    text: 'Sharp breath, steady posture, zero rush. Lock into this block.',
    speaker: 'Miyabi · Guardian',
    category: 'start',
  },
  {
    text: 'Quarter goal cleared! Your momentum bar is glowing—keep that rhythm.',
    speaker: 'Hana · Cheer Partner',
    category: 'milestone',
  },
  {
    text: 'Halfway to today’s target! Notice how calm deep concentration feels.',
    speaker: 'Sora · Neon Desk',
    category: 'milestone',
  },
  {
    text: '75% reached—the finish line is right in front of you now!',
    speaker: 'Miyabi · Guardian',
    category: 'milestone',
  },
  {
    text: 'Progress compounds invisibly at first, then suddenly everyone notices.',
    speaker: 'Kitsune Fox',
    category: 'cheer',
  },
  {
    text: 'Hard topics only feel heavy until you break them into ten-minute slices.',
    speaker: 'Sora · Neon Desk',
    category: 'cheer',
  },
  {
    text: 'You showed up again today. That consistency is your real superpower.',
    speaker: 'Hana · Cheer Partner',
    category: 'cheer',
  },
  {
    text: 'Discipline is choosing what you want most over what distracts you now.',
    speaker: 'Miyabi · Guardian',
    category: 'cheer',
  },
  {
    text: 'Hydration sharpens recall faster than any shortcut—take a clean sip now!',
    speaker: 'Miyabi · Guardian',
    category: 'hydration',
  },
  {
    text: 'Your brain runs on water! +250ml keeps focus crisp through the next block.',
    speaker: 'Mochi Neko',
    category: 'hydration',
  },
  {
    text: 'Fresh morning energy! Win the first hour and the whole day follows.',
    speaker: 'Miyabi · Guardian',
    category: 'morning',
  },
  {
    text: 'Rise cleanly—small morning habits build an unshakeable day.',
    speaker: 'Hana · Cheer Partner',
    category: 'morning',
  },
  {
    text: 'Wind down gently tonight: log your reflection and set tomorrow’s wake alarm.',
    speaker: 'Miyabi · Guardian',
    category: 'evening',
  },
  {
    text: 'A calm evening review protects tomorrow’s morning momentum.',
    speaker: 'Sora · Neon Desk',
    category: 'evening',
  },
  {
    text: 'Consistency beats intensity. Even 15 focused minutes keeps the chain alive!',
    speaker: 'Miyabi · Guardian',
    category: 'consistency',
  },
  {
    text: 'Protect your streak—one honest rep today keeps the Winter Arc unbroken.',
    speaker: 'Kitsune Fox',
    category: 'consistency',
  },
  {
    text: '100% Daily Study Goal Reached! Take pride in the work you put in today.',
    speaker: 'Sora & Hana',
    category: 'goalReached',
  },
  {
    text: 'Goal complete! Rest cleanly knowing today’s promise was kept.',
    speaker: 'Miyabi · Guardian',
    category: 'goalReached',
  },
];

export function getMotivationQuote(
  category: QuoteCategory,
  excludeText?: string
): AnimeQuote {
  const pool = QUOTES.filter(
    (q) => q.category === category && q.text !== excludeText
  );
  const fallback = QUOTES.filter((q) => q.category === category);
  const list = pool.length > 0 ? pool : fallback;
  return list[Math.floor(Math.random() * list.length)] ?? QUOTES[0];
}

export function getContextAwareQuote(
  ctx: ContextQuoteInput = {},
  excludeText?: string
): AnimeQuote {
  const hour = ctx.hour ?? new Date().getHours();
  const candidates: QuoteCategory[] = [];

  if ((ctx.studyPct ?? 0) >= 100) {
    candidates.push('goalReached');
  } else if ((ctx.studyPct ?? 0) >= 50) {
    candidates.push('milestone');
  }

  if ((ctx.waterPct ?? 100) < 40) {
    candidates.push('hydration');
  }

  if (ctx.activeTab === 'study' && (ctx.studyPct ?? 0) < 25) {
    candidates.push('start');
  }
  if (ctx.activeTab === 'progress' || (ctx.streak ?? 0) >= 2) {
    candidates.push('consistency');
  }

  if (hour >= 5 && hour < 11) {
    candidates.push('morning');
  } else if (hour >= 21 || hour < 5) {
    candidates.push('evening');
  }

  candidates.push('cheer');

  const chosenCat =
    candidates[Math.floor(Math.random() * Math.min(2, candidates.length))] ??
    'cheer';

  const picked = getMotivationQuote(chosenCat, excludeText);
  if (ctx.companionName) {
    return { ...picked, speaker: ctx.companionName };
  }
  return picked;
}

export function getAllQuotes(): AnimeQuote[] {
  return QUOTES;
}
