import { db, type Exercise } from './db';

const JSON_URL =
  'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json';

const MEDIA_BASE =
  'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/';

export async function seedExercises(): Promise<boolean> {
  const count = await db.exercises.count();
  if (count > 0) return true;

  try {
    const res = await fetch(JSON_URL);
    if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
    const raw = (await res.json()) as Array<Record<string, unknown>>;

    const exercises: Exercise[] = raw.map((e) => ({
      id: String(e.id ?? ''),
      name: String(e.name ?? ''),
      category: String(e.category ?? ''),
      body_part: String(e.body_part ?? ''),
      equipment: String(e.equipment ?? ''),
      target: String(e.target ?? ''),
      muscle_group: String(e.muscle_group ?? ''),
      secondary_muscles: Array.isArray(e.secondary_muscles)
        ? (e.secondary_muscles as string[])
        : [],
      instructions: (e.instructions as Record<string, string>) ?? {},
      instruction_steps:
        (e.instruction_steps as Record<string, string[]>) ?? {},
      image: e.image ? MEDIA_BASE + String(e.image) : '',
      gif_url: e.gif_url ? MEDIA_BASE + String(e.gif_url) : '',
      media_id: String(e.media_id ?? ''),
      attribution: String(e.attribution ?? ''),
    }));

    await db.exercises.bulkPut(exercises);
    return true;
  } catch (err) {
    console.warn('Exercise seed skipped or failed (offline?)', err);
    return false;
  }
}
