/**
 * @module features/health/exercisesSeed
 * Guarantees an offline built-in catalog of exercises is always seeded into Dexie
 * and optionally enriches it with remote GIF/image previews when online.
 */

import { db, logEvent, type Exercise } from '../../core';

const JSON_URL =
  'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json';

const MEDIA_BASE =
  'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/';

function makeBuiltinExercise(
  id: string,
  name: string,
  body_part: string,
  equipment: string,
  target: string,
  secondary_muscles: string[],
  steps: string[]
): Exercise {
  return {
    id,
    name,
    category: body_part === 'cardio' ? 'cardio' : 'strength',
    body_part,
    equipment,
    target,
    muscle_group: body_part,
    secondary_muscles,
    instructions: { en: steps.join(' ') },
    instruction_steps: { en: steps },
    image: '',
    gif_url: '',
    media_id: '',
    attribution: 'Life OS Built-In Catalog',
  };
}

export const BUILTIN_EXERCISES: Exercise[] = [
  // Chest
  makeBuiltinExercise(
    'builtin-push-up',
    'push-up',
    'chest',
    'body weight',
    'pectorals',
    ['triceps', 'anterior deltoids', 'core'],
    [
      'Set your hands slightly wider than shoulder-width in a crisp high plank.',
      'Lower your chest smoothly toward the floor with elbows tucked around 45 degrees.',
      'Press through your palms to full lockout while keeping your hips level.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-incline-push-up',
    'incline push-up',
    'chest',
    'body weight',
    'pectorals',
    ['triceps', 'shoulders'],
    [
      'Place hands firmly on an elevated bench or desk edge.',
      'Brace your core and lower your chest under control for 2 seconds.',
      'Drive back up smoothly without shrugging your shoulders.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-dumbbell-bench-press',
    'dumbbell bench press',
    'chest',
    'dumbbell',
    'pectorals',
    ['triceps', 'front delts'],
    [
      'Lie flat with feet planted and hold dumbbells at chest height.',
      'Press the weights up in a slight arc until arms are nearly extended.',
      'Lower slowly back to chest level feeling a deep stretch.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-dumbbell-fly',
    'dumbbell chest fly',
    'chest',
    'dumbbell',
    'pectorals',
    ['anterior deltoids'],
    [
      'Hold dumbbells above your chest with a soft bend in the elbows.',
      'Open arms wide in a controlled arc until elbows align with torso.',
      'Squeeze chest muscles to bring dumbbells back together.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-barbell-bench-press',
    'barbell bench press',
    'chest',
    'barbell',
    'pectorals',
    ['triceps', 'front delts'],
    [
      'Grip the bar slightly wider than shoulder-width and retract shoulder blades.',
      'Lower the bar with control to mid-chest.',
      'Press upward forcefully while keeping glutes and feet grounded.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-cable-crossover',
    'cable chest crossover',
    'chest',
    'cable',
    'pectorals',
    ['shoulders'],
    [
      'Step forward with a staggered stance holding both cable handles.',
      'Sweep handles together in front of your chest with slightly bent elbows.',
      'Return slowly under tension without letting shoulders roll forward.',
    ]
  ),

  // Back
  makeBuiltinExercise(
    'builtin-inverted-row',
    'bodyweight inverted row',
    'back',
    'body weight',
    'lats',
    ['rhomboids', 'biceps'],
    [
      'Grip a sturdy bar or table edge beneath you with body straight.',
      'Pull your chest toward the bar by squeezing shoulder blades together.',
      'Lower slowly to full arm extension.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-superman-hold',
    'superman back extension',
    'back',
    'body weight',
    'erector spinae',
    ['glutes', 'upper back'],
    [
      'Lie face down with arms extended overhead and legs straight.',
      'Lift chest, arms, and thighs gently off the floor for 2 seconds.',
      'Lower calmly with controlled breathing.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-dumbbell-row',
    'one-arm dumbbell row',
    'back',
    'dumbbell',
    'lats',
    ['rhomboids', 'biceps'],
    [
      'Brace one hand and knee on a bench with torso flat.',
      'Pull the dumbbell toward your hip, leading with your elbow.',
      'Lower smoothly for a full lat stretch.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-barbell-row',
    'bent-over barbell row',
    'back',
    'barbell',
    'lats',
    ['traps', 'biceps', 'lower back'],
    [
      'Hinge at the hips ~45 degrees with a neutral spine.',
      'Row the barbell toward your lower ribs and pause briefly.',
      'Lower under control without jerking your torso.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-lat-pulldown',
    'cable lat pulldown',
    'back',
    'cable',
    'lats',
    ['biceps', 'rear delts'],
    [
      'Sit upright and grip the attachment slightly outside shoulders.',
      'Pull elbows down toward your sides until the bar nears your upper chest.',
      'Return smoothly to full overhead reach.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-machine-row',
    'seated machine row',
    'back',
    'machine',
    'middle back',
    ['lats', 'biceps'],
    [
      'Adjust chest pad height and grab handles neutrally.',
      'Pull handles back, keeping shoulders relaxed and down.',
      'Control the weight back without rounding your spine.',
    ]
  ),

  // Upper Legs
  makeBuiltinExercise(
    'builtin-bodyweight-squat',
    'bodyweight squat',
    'upper legs',
    'body weight',
    'quads',
    ['glutes', 'hamstrings', 'core'],
    [
      'Stand shoulder-width apart with toes slightly turned out.',
      'Sit hips back and down until thighs are at least parallel.',
      'Drive evenly through mid-foot and heels to stand tall.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-reverse-lunge',
    'alternating reverse lunge',
    'upper legs',
    'body weight',
    'glutes',
    ['quads', 'hamstrings'],
    [
      'Step one foot back and lower both knees toward 90 degrees.',
      'Keep your front knee stacked over your ankle and torso upright.',
      'Push through your front heel to return and switch sides.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-goblet-squat',
    'dumbbell goblet squat',
    'upper legs',
    'dumbbell',
    'quads',
    ['glutes', 'core'],
    [
      'Hold one dumbbell vertically at chest height with elbows tucked.',
      'Squat deep between your knees while keeping chest proud.',
      'Drive back up powerfully without knees caving inward.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-romanian-deadlift',
    'dumbbell romanian deadlift',
    'upper legs',
    'dumbbell',
    'hamstrings',
    ['glutes', 'lower back'],
    [
      'Hold dumbbells in front of thighs with a soft knee bend.',
      'Push hips straight back while keeping weights close to your shins.',
      'Squeeze glutes forward to return to standing.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-barbell-squat',
    'barbell back squat',
    'upper legs',
    'barbell',
    'quads',
    ['glutes', 'hamstrings'],
    [
      'Rest the bar comfortably across upper traps and brace your core.',
      'Descend smoothly with knees tracking over toes.',
      'Drive upward evenly keeping your chest lifted.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-kettlebell-swing',
    'kettlebell hip swing',
    'upper legs',
    'kettlebell',
    'glutes',
    ['hamstrings', 'core', 'cardio'],
    [
      'Hinge at the hips and hike the kettlebell between your legs.',
      'Snap hips forward explosively to float the bell to chest level.',
      'Let gravity guide it back into the next hip hinge.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-leg-press',
    'machine leg press',
    'upper legs',
    'machine',
    'quads',
    ['glutes', 'hamstrings'],
    [
      'Place feet shoulder-width on the sled and unlock the safeties.',
      'Lower the sled smoothly until knees reach ~90 degrees.',
      'Press through full feet without locking knees abruptly.',
    ]
  ),

  // Shoulders
  makeBuiltinExercise(
    'builtin-pike-push-up',
    'pike shoulder push-up',
    'shoulders',
    'body weight',
    'delts',
    ['triceps', 'upper chest'],
    [
      'Form an inverted V-shape with hips high and hands shoulder-width.',
      'Lower the top of your head forward between your hands.',
      'Press firmly back into the pike position.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-dumbbell-shoulder-press',
    'dumbbell overhead press',
    'shoulders',
    'dumbbell',
    'delts',
    ['triceps', 'upper traps'],
    [
      'Hold dumbbells at ear height with elbows slightly forward.',
      'Press straight overhead until biceps align near ears.',
      'Lower slowly back to shoulder height.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-lateral-raise',
    'dumbbell lateral raise',
    'shoulders',
    'dumbbell',
    'lateral delts',
    ['traps'],
    [
      'Stand tall with light dumbbells at your sides.',
      'Raise arms out to shoulder height with a gentle elbow bend.',
      'Lower slowly for 2 seconds without swinging.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-face-pull',
    'cable face pull',
    'shoulders',
    'cable',
    'rear delts',
    ['rotator cuff', 'upper back'],
    [
      'Set rope attachment at upper-chest height.',
      'Pull handles toward your forehead while separating the rope ends.',
      'Pause and squeeze rear shoulders before extending.',
    ]
  ),

  // Upper Arms & Lower Legs
  makeBuiltinExercise(
    'builtin-tricep-dip',
    'bench tricep dip',
    'upper arms',
    'body weight',
    'triceps',
    ['front delts', 'chest'],
    [
      'Place hands behind you on a sturdy chair or bench.',
      'Lower your hips down until elbows hit ~90 degrees.',
      'Press up cleanly through your palms.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-dumbbell-curl',
    'dumbbell bicep curl',
    'upper arms',
    'dumbbell',
    'biceps',
    ['forearms'],
    [
      'Hold dumbbells at your sides with palms facing forward.',
      'Curl smoothly keeping elbows pinned beside your ribs.',
      'Lower with control all the way down.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-calf-raise',
    'standing calf raise',
    'lower legs',
    'body weight',
    'calves',
    ['ankles'],
    [
      'Stand tall on flat ground or a step edge.',
      'Rise onto your toes as high as possible and pause 1 second.',
      'Lower heels slowly for a full stretch.',
    ]
  ),

  // Waist / Core / Neck / Cardio
  makeBuiltinExercise(
    'builtin-forearm-plank',
    'forearm plank hold',
    'waist',
    'body weight',
    'abs',
    ['obliques', 'lower back'],
    [
      'Rest on forearms with elbows directly beneath shoulders.',
      'Brace glutes and abs to form a straight line head to heels.',
      'Breathe steadily for 30–45 seconds per set.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-dead-bug',
    'dead bug core control',
    'waist',
    'body weight',
    'abs',
    ['deep core', 'hip flexors'],
    [
      'Lie on your back with arms straight up and knees at 90 degrees.',
      'Extend opposite arm and leg slowly without arching your lower back.',
      'Return to center and alternate cleanly.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-russian-twist',
    'kettlebell russian twist',
    'waist',
    'kettlebell',
    'obliques',
    ['abs'],
    [
      'Sit with knees bent and torso leaned slightly back.',
      'Rotate ribs calmly side to side while keeping spine long.',
      'Move with control rather than momentum.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-neck-mobility',
    'cervical mobility & chin tucks',
    'neck',
    'body weight',
    'neck',
    ['upper traps'],
    [
      'Sit or stand tall looking straight ahead.',
      'Gently glide your chin straight back to lengthen the back of your neck.',
      'Hold 3 seconds, relax, and perform slow side tilts.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-jumping-jacks',
    'jumping jacks warm-up',
    'cardio',
    'body weight',
    'cardiovascular system',
    ['shoulders', 'calves'],
    [
      'Stand with feet together and arms at sides.',
      'Hop feet wide while sweeping arms overhead rhythmically.',
      'Land softly on balls of your feet for 45 seconds.',
    ]
  ),
  makeBuiltinExercise(
    'builtin-mountain-climbers',
    'mountain climbers',
    'cardio',
    'body weight',
    'cardiovascular system',
    ['abs', 'shoulders', 'quads'],
    [
      'Start in a strong high plank with wrists under shoulders.',
      'Drive knees alternately toward your chest at a steady cadence.',
      'Keep hips low and breathing rhythmic.',
    ]
  ),
];

/**
 * Ensures the offline exercise catalog exists in IndexedDB and opportunistically enriches
 * entries with remote dataset GIFs when online.
 */
export async function seedExercises(): Promise<boolean> {
  try {
    const existing = await db.exercises.toArray();
    const existingById = new Map(existing.map((e) => [e.id, e]));

    // 1. Always guarantee offline built-in catalog is immediately available
    const missingBuiltins = BUILTIN_EXERCISES.filter(
      (b) => !existingById.has(b.id)
    );
    if (missingBuiltins.length > 0) {
      await db.exercises.bulkPut(missingBuiltins);
    }

    // 2. If already enriched with full online dataset (> 100 items), we're ready
    if (existing.length > 100) {
      return true;
    }

    // 3. Background enrichment from remote dataset when online
    const res = await fetch(JSON_URL);
    if (!res.ok) return true;
    const raw = (await res.json()) as Array<Record<string, unknown>>;

    const remoteExercises: Exercise[] = raw.map((e) => ({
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

    // Enrich built-in entries with matching GIF/image if remote dataset has same movement
    const remoteByName = new Map(
      remoteExercises.map((r) => [r.name.trim().toLowerCase(), r])
    );
    const enrichedBuiltins = BUILTIN_EXERCISES.map((b) => {
      const match = remoteByName.get(b.name.trim().toLowerCase());
      if (!match) return b;
      return {
        ...b,
        image: match.image || b.image,
        gif_url: match.gif_url || b.gif_url,
      };
    });

    await db.exercises.bulkPut([...remoteExercises, ...enrichedBuiltins]);
    return true;
  } catch (err) {
    logEvent(
      'warn',
      'health.exercisesSeed',
      err instanceof Error
        ? `Remote exercise GIF enrichment skipped (offline): ${err.message}`
        : 'Remote exercise GIF enrichment skipped (offline mode active)'
    );
    // Built-in exercises are already stored locally, so catalog is still ready
    return (await db.exercises.count()) > 0;
  }
}
