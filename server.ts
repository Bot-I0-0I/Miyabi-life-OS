import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const SYSTEM_PROMPT =
  'You are a warm, concise personal coach. Analyze 7 days of personal tracking data and give exactly 3 short observations and 1 actionable suggestion for next week. Plain language, no fluff, under 110 words. Reference actual numbers from the data.';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/summary', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured in Secrets.',
      });
      return;
    }

    const data = req.body?.data;
    if (!data || typeof data !== 'string' || data.trim().length === 0) {
      res.status(400).json({ error: 'Missing "data" summary payload.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `${SYSTEM_PROMPT}\n\n${data.slice(0, 4000)}`,
        config: {
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
        },
      });

      const summary = response.text?.trim() ?? '';
      if (!summary) {
        res.status(502).json({ error: 'Gemini returned an empty response.' });
        return;
      }

      res.status(200).json({ summary, model: 'gemini-3.1-flash-lite' });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate AI summary.';
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  app.post('/api/food-lookup', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured in Secrets.',
      });
      return;
    }

    const rawQuery = req.body?.query;
    if (!rawQuery || typeof rawQuery !== 'string' || rawQuery.trim().length === 0) {
      res.status(400).json({ error: 'Missing "query" food search string.' });
      return;
    }

    const query = rawQuery.trim().slice(0, 160);

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `Search the web for accurate nutrition facts for the food or meal: "${query}".
Return ONLY a JSON object (no markdown explanation) matching this exact structure with 1 to 3 matching items (most likely portion/dish first):
{
  "items": [
    {
      "name": "Clean food name",
      "servingSize": "Clear serving size with grams/ml if known, e.g. 1 bowl (300g)",
      "calories": 250,
      "protein": 15,
      "carbs": 28,
      "fat": 8,
      "category": "desi" or "international",
      "foodGroup": "protein" | "meal" | "breakfast" | "grain" | "fruit" | "snack" | "beverage",
      "notes": "Brief 1-line nutrition summary"
    }
  ]
}
Rules: Use realistic per-serving numbers (non-negative numbers). Use "desi" for South Asian / Pakistani / Indian dishes, otherwise "international".`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const rawText = response.text?.trim() ?? '';
      if (!rawText) {
        res.status(502).json({ error: 'Gemini web search returned an empty response.' });
        return;
      }

      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        res.status(502).json({ error: 'Could not parse structured food data from search.' });
        return;
      }

      const parsed = JSON.parse(jsonMatch[0]) as {
        items?: Array<Record<string, unknown>>;
      };
      const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

      const validGroups = new Set([
        'protein',
        'meal',
        'breakfast',
        'grain',
        'fruit',
        'snack',
        'beverage',
      ]);

      const chunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources = chunks
        .map((c) => {
          const web = (c as { web?: { uri?: string; title?: string } })?.web;
          if (!web?.uri) return null;
          return {
            title: (web.title || 'Web Nutrition Source').slice(0, 80),
            url: web.uri,
          };
        })
        .filter((s): s is { title: string; url: string } => s !== null)
        .slice(0, 4);

      const items = rawItems
        .slice(0, 3)
        .map((item) => {
          const name = String(item.name || query).trim().slice(0, 80);
          const servingSize = String(item.servingSize || '1 serving')
            .trim()
            .slice(0, 50);
          const calories = Math.max(0, Math.round(Number(item.calories) || 0));
          const protein = Math.max(
            0,
            Number((Number(item.protein) || 0).toFixed(1))
          );
          const carbs = Math.max(0, Number((Number(item.carbs) || 0).toFixed(1)));
          const fat = Math.max(0, Number((Number(item.fat) || 0).toFixed(1)));
          const category =
            item.category === 'desi' ? 'desi' : ('international' as const);
          const rawGroup = String(item.foodGroup || 'meal');
          const foodGroup = validGroups.has(rawGroup) ? rawGroup : 'meal';
          const notes = item.notes ? String(item.notes).trim().slice(0, 120) : '';
          return {
            name,
            servingSize,
            calories,
            protein,
            carbs,
            fat,
            category,
            foodGroup,
            notes,
            sourceLabel: 'Gemini Web Search',
            sourceUrl: sources[0]?.url,
          };
        })
        .filter((i) => i.name.length > 0 && (i.calories > 0 || i.protein > 0 || i.carbs > 0 || i.fat > 0));

      if (items.length === 0) {
        res.status(404).json({ error: `No nutrition details found for "${query}".` });
        return;
      }

      res.status(200).json({
        items,
        sources,
        model: 'gemini-4-hydrogen',
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to fetch food details from web.';
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Life OS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Life OS server:', err);
  process.exit(1);
});
