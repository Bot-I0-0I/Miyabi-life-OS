export async function askAI(dataSummary: string): Promise<string> {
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
  return json.summary;
}

// Kept for compatibility — Gemini always works, no WebGPU needed.
export async function isWebGPUAvailable(): Promise<boolean> {
  return true;
}

export function getLoadedModelId(): string | null {
  return 'Gemini 2.5 Flash';
}