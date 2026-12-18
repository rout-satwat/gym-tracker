export const PLAN_VERSION = 2;

export const DEFAULT_TARGETS = {
  dailyCalories: 2100,
  dailyProtein: 100,
};

export interface StarterExercise {
  name: string;
  sets: number;
  reps: number;
  cue: string;
}

export interface StarterTemplate {
  name: string;
  notes: string;
  exercises: StarterExercise[];
}

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    name: 'Upper A — Push Strength & Joints',
    notes: '40–45 min · Heavy bench + back-supported row + shoulder/elbow care',
    exercises: [
      {
        name: 'Barbell Bench Press',
        sets: 3,
        reps: 5,
        cue: 'Main strength lift · 2–3m rest · Plant feet, slight arch, controlled 2s lower',
      },
      {
        name: 'Chest-Supported or Seated Cable Row',
        sets: 3,
        reps: 8,
        cue: 'Zero lower-back strain · Pull elbows to hips, 1s squeeze between shoulder blades',
      },
      {
        name: 'Seated Dumbbell Shoulder Press',
        sets: 3,
        reps: 8,
        cue: 'Back supported on bench · Lower dumbbells to ear level with control',
      },
      {
        name: 'Cable Face Pulls',
        sets: 3,
        reps: 15,
        cue: 'Shoulder joint bulletproofing · Pull rope to forehead, rotate thumbs back 1s',
      },
      {
        name: 'Hammer Curl + Rope Pushdown (Superset)',
        sets: 3,
        reps: 12,
        cue: 'Elbow tendon health + arm size · Alternate back-to-back with 60s rest',
      },
    ],
  },
  {
    name: 'Lower A — Squat & Hamstring Care',
    notes: '40–45 min · Knee, ankle, hamstring & lower-back friendly strength',
    exercises: [
      {
        name: 'Barbell Back Squat (or Goblet Squat)',
        sets: 3,
        reps: 6,
        cue: 'Brace core 360° before descending · 2s controlled lower, only as deep as spine stays neutral',
      },
      {
        name: 'Dumbbell Romanian Deadlift (DB RDL)',
        sets: 3,
        reps: 8,
        cue: 'Strengthens weak hamstrings & lower back · Push hips back, soft knees, stop as soon as hamstrings stretch',
      },
      {
        name: 'Dumbbell Split Squat',
        sets: 3,
        reps: 8,
        cue: '8 reps per leg · Strengthens knees & stretches tight hip flexors with zero spine load',
      },
      {
        name: 'Standing Calf Raise',
        sets: 3,
        reps: 15,
        cue: 'Ankle/Achilles resilience · Pause 2 full seconds in the bottom stretch',
      },
      {
        name: 'Dead Bug (Core Bracing)',
        sets: 3,
        reps: 10,
        cue: '10 slow reps/side · Press lower back flat into floor — builds deep lumbar stability safely',
      },
    ],
  },
  {
    name: 'Upper B — Pull/Shoulders & Joints',
    notes: '40–45 min · Overhead strength, lat stretch & elbow/shoulder resilience',
    exercises: [
      {
        name: 'Seated Barbell or DB Overhead Press',
        sets: 3,
        reps: 6,
        cue: 'Main overhead strength · Keep ribs down & back supported so lower back never arches',
      },
      {
        name: 'Lat Pulldown (or Assisted Pull-Ups)',
        sets: 3,
        reps: 8,
        cue: 'Let shoulders stretch up gently at top, pull bar to upper chest',
      },
      {
        name: 'Incline Dumbbell Press (30°)',
        sets: 3,
        reps: 8,
        cue: 'Upper chest · 2s lower, 1s pause in comfortable stretch at bottom',
      },
      {
        name: 'Cable Lateral Raises',
        sets: 3,
        reps: 15,
        cue: 'Smooth constant tension · Lead with elbows, easy on shoulder joints',
      },
      {
        name: 'Overhead Cable Tricep Ext. + Incline Curl',
        sets: 3,
        reps: 12,
        cue: 'Superset · Full stretch strengthens elbow & bicep tendons',
      },
    ],
  },
  {
    name: 'Lower B — Leg Strength & Lower-Back Care',
    notes: '40–45 min · No hip thrust machine · Builds glutes, hamstrings & lumbar endurance',
    exercises: [
      {
        name: 'Leg Press',
        sets: 3,
        reps: 8,
        cue: 'Heavy leg strength with back supported · Keep lower back glued to pad (do not let hips curl up)',
      },
      {
        name: '45° Back Extension (or Floor Glute Bridge)',
        sets: 3,
        reps: 12,
        cue: 'Replaces hip thrust/deadlift · Squeeze glutes & hamstrings to straight line — do NOT hyperextend back',
      },
      {
        name: 'Seated or Lying Leg Curl',
        sets: 3,
        reps: 12,
        cue: 'Direct hamstring & knee-joint strengthening · 2s slow return on every rep',
      },
      {
        name: 'Dumbbell Farmer’s Walk',
        sets: 3,
        reps: 40,
        cue: 'Reps = 40 seconds walk · Stand tall, brace core — strengthens grip, wrists, hips & spine stability',
      },
      {
        name: 'Side Plank + Front Plank',
        sets: 3,
        reps: 30,
        cue: 'Reps = 30 seconds · Bulletproofs weak lower back without bending the spine',
      },
    ],
  },
  {
    name: 'Mobility — Lower Back & Hamstring Relax',
    notes: '10 min · Do post-workout, on rest days, or before bed (Reps = seconds/breaths)',
    exercises: [
      {
        name: 'Cat-Cow Gentle Spinal Flow',
        sets: 2,
        reps: 10,
        cue: '10 slow breaths on hands & knees · Gently loosens stiff lower back without load',
      },
      {
        name: 'Lying Towel Hamstring Stretch',
        sets: 2,
        reps: 35,
        cue: '35s per leg lying flat on back · Loop towel around foot — stretches tight hamstrings with ZERO lower-back strain',
      },
      {
        name: 'Lying Figure-4 Glute & Piriformis Stretch',
        sets: 2,
        reps: 30,
        cue: '30s per side on your back · Cross ankle over opposite knee & pull thigh gently — releases lower-back tension',
      },
      {
        name: 'Kneeling Hip Flexor Lunge Stretch',
        sets: 2,
        reps: 30,
        cue: '30s per side · Squeeze back glute slightly — tight hip flexors pull on lumbar spine!',
      },
      {
        name: 'Child’s Pose + Deep Belly Breathing',
        sets: 2,
        reps: 45,
        cue: '45s hold · Sit hips back toward heels, reach arms out, breathe into lower back to fully relax',
      },
    ],
  },
];

export const COOLDOWN_STRETCHES = [
  {
    id: 'hamstring',
    name: 'Lying Hamstring Stretch (30s / leg)',
    detail: 'Lie flat on back so spine stays supported — gently straighten one leg up.',
  },
  {
    id: 'hip_flexor',
    name: 'Kneeling Hip Flexor Stretch (30s / side)',
    detail: 'Tuck pelvis & squeeze back glute — takes anterior pull off your lower back.',
  },
  {
    id: 'figure_four',
    name: 'Lying Figure-4 Glute Stretch (30s / side)',
    detail: 'Cross ankle over knee on your back to release tight hips & glutes.',
  },
  {
    id: 'childs_pose',
    name: 'Child’s Pose / Passive Dead Hang (45s)',
    detail: 'Slow nasal breaths to decompress your spine and relax your nervous system.',
  },
];

export interface StarterFood {
  name: string;
  cal: number;
  p: number;
  c: number;
  f: number;
  isMeal: boolean;
}

/** 100% Peanut-Free starter foods tailored for 2,100 kcal / 100g protein recomp. */
export const STARTER_FOODS: StarterFood[] = [
  { name: 'Chicken Breast (200g raw, cooked)', cal: 240, p: 44, c: 0, f: 5, isMeal: false },
  { name: '3 Whole Eggs (Boiled / Omelette)', cal: 215, p: 18, c: 2, f: 15, isMeal: false },
  { name: '2 Whole Boiled Eggs', cal: 145, p: 12, c: 1, f: 10, isMeal: false },
  { name: 'Paneer (100g)', cal: 265, p: 18, c: 3, f: 20, isMeal: false },
  { name: 'Soya Chunks Sabzi (50g dry — no-chicken day)', cal: 195, p: 26, c: 17, f: 2, isMeal: false },
  { name: 'Curd / Dahi Bowl (200g)', cal: 125, p: 8, c: 9, f: 6, isMeal: false },
  { name: 'Whey Protein Shake (1 scoop)', cal: 120, p: 24, c: 3, f: 1, isMeal: false },
  { name: 'Chicken (200g) + Rice & Curd Meal', cal: 560, p: 48, c: 66, f: 9, isMeal: true },
  { name: 'Dal (1 bowl) + 2 Roti / Rice + Sabzi', cal: 430, p: 14, c: 74, f: 7, isMeal: true },
  { name: 'Oats, Milk & Banana Bowl (Peanut-Free)', cal: 385, p: 13, c: 64, f: 8, isMeal: true },
];

export const LEGACY_TEMPLATE_NAMES = new Set(['Push Day', 'Pull Day', 'Leg Day']);
export const LEGACY_FOOD_NAMES = new Set([
  'Whey Protein Shake (1 scoop)',
  'Chicken Breast (150g cooked)',
  '3 Whole Eggs',
  'Oats, Whey & Banana Bowl',
  'Chicken & Rice Bowl',
]);
