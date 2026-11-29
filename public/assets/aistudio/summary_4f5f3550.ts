const SYSTEM_PROMPT =
  'You are a warm, concise personal coach. Analyze 7 days of data and give 3 short observations and 1 actionable suggestion. Plain language, no fluff, under 120 words. Reference actual numbers from the data.';

interface ApiRequest {
  method?: string;
  body?: any;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (data: any) => void;
  end: (data?: string) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(500).json({
      error: 'GEMINI_API_KEY is not set. Add it to your .env file.',
    });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const data = body?.data;
    if (!data || typeof data !== 'string') {
      res.status(400).json({ error: 'Missing "data" field in request body.' });
      return;
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: `${SYSTEM_PROMPT}\n\n${data}` }],
            },
          ],
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: 500,
          },
        }),
      }
    );

    const json: any = await geminiRes.json();

    if (!geminiRes.ok) {
      res.status(geminiRes.status).json({
        error: json?.error?.message ?? `Gemini returned ${geminiRes.status}`,
      });
      return;
    }

    const summary =
      json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';

    if (!summary) {
      res.status(502).json({ error: 'Gemini returned an empty response.' });
      return;
    }

    res.status(200).json({ summary });
  } catch (err: any) {
    res.status(500).json({ error: err?.message ?? 'Unknown server error' });
  }
}