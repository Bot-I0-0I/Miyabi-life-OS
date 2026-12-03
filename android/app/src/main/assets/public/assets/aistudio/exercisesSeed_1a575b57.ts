import { db, type Exercise } from './db';

const JSON_URL =
  'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json';

const MEDIA_BASE =
  'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/';

export async function seedExercises() {
  const count = await db.exercises.count();
  if (count > 0) return;

  try {
    const res = await fetch(JSON_URL);
    if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
    const raw = (await res.json()) as any[];

    const exercises: Exercise[] = raw.map((e) => ({
      id: e.id,
      name: e.name,
      category: e.category,
      body_part: e.body_part,
      equipment: e.equipment,
      target: e.target,
      muscle_group: e.muscle_group,
      secondary_muscles: e.secondary_muscles ?? [],
      instructions: e.instructions ?? {},
      instruction_steps: e.instruction_steps ?? {},
      image: e.image ? MEDIA_BASE + e.image : '',
      gif_url: e.gif_url ? MEDIA_BASE + e.gif_url : '',
      media_id: e.media_id ?? '',
      attribution: e.attribution ?? '',
    }));

    await db.exercises.bulkPut(exercises);
  } catch (err) {
    console.warn('Exercise seed failed (offline?)', err);
  }
}