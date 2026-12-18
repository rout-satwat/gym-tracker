/**
 * Web implementation of the data layer (used for the GitHub Pages build).
 * Metro picks this file over database.ts on web. It exposes the exact same
 * API, but stores everything as JSON in the browser's localStorage.
 */
import {
  DailyNutritionSummary,
  FoodLog,
  SavedFood,
  TemplateExercise,
  UserTargets,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
} from '../types';
import { BackupData, parseBackup } from './backup';

const STORAGE_KEY = 'gym_tracker_v1';

interface Store {
  nextId: number;
  targets: UserTargets;
  templates: { id: number; name: string; notes: string }[];
  templateExercises: TemplateExercise[];
  sessions: Omit<WorkoutSession, 'sets'>[];
  sets: (Required<Pick<WorkoutSet, 'id' | 'session_id'>> & WorkoutSet)[];
  savedFoods: SavedFood[];
  foodLogs: FoodLog[];
}

let store: Store | null = null;

export function getTodayDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function newId(s: Store): number {
  return s.nextId++;
}

function persist(): void {
  if (!store) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function seed(): Store {
  const s: Store = {
    nextId: 1,
    targets: { dailyCalories: 2200, dailyProtein: 150 },
    templates: [],
    templateExercises: [],
    sessions: [],
    sets: [],
    savedFoods: [],
    foodLogs: [],
  };

  const starterTemplates = [
    {
      name: 'Push Day',
      notes: 'Chest, shoulders, triceps',
      exercises: [
        { name: 'Barbell Bench Press', sets: 3, reps: 8 },
        { name: 'Incline Dumbbell Press', sets: 3, reps: 10 },
        { name: 'Overhead Press', sets: 3, reps: 8 },
        { name: 'Lateral Raises', sets: 3, reps: 15 },
        { name: 'Tricep Rope Pushdown', sets: 3, reps: 12 },
      ],
    },
    {
      name: 'Pull Day',
      notes: 'Back, rear delts, biceps',
      exercises: [
        { name: 'Pull-Ups / Lat Pulldown', sets: 3, reps: 10 },
        { name: 'Barbell Row', sets: 3, reps: 8 },
        { name: 'Seated Cable Row', sets: 3, reps: 12 },
        { name: 'Face Pulls', sets: 3, reps: 15 },
        { name: 'Dumbbell Bicep Curl', sets: 3, reps: 12 },
      ],
    },
    {
      name: 'Leg Day',
      notes: 'Quads, hamstrings, calves',
      exercises: [
        { name: 'Barbell Back Squat', sets: 3, reps: 8 },
        { name: 'Romanian Deadlift', sets: 3, reps: 10 },
        { name: 'Leg Press', sets: 3, reps: 12 },
        { name: 'Leg Curl', sets: 3, reps: 12 },
        { name: 'Standing Calf Raise', sets: 4, reps: 15 },
      ],
    },
  ];

  for (const tpl of starterTemplates) {
    const tplId = newId(s);
    s.templates.push({ id: tplId, name: tpl.name, notes: tpl.notes });
    tpl.exercises.forEach((ex, i) => {
      s.templateExercises.push({
        id: newId(s),
        template_id: tplId,
        name: ex.name,
        default_sets: ex.sets,
        default_reps: ex.reps,
        order_index: i,
      });
    });
  }

  const starterFoods = [
    { name: 'Whey Protein Shake (1 scoop)', cal: 120, p: 24, c: 3, f: 1, isMeal: false },
    { name: 'Chicken Breast (150g cooked)', cal: 248, p: 46, c: 0, f: 5, isMeal: false },
    { name: '3 Whole Eggs', cal: 210, p: 18, c: 2, f: 15, isMeal: false },
    { name: 'Oats, Whey & Banana Bowl', cal: 460, p: 32, c: 64, f: 8, isMeal: true },
    { name: 'Chicken & Rice Bowl', cal: 580, p: 50, c: 68, f: 10, isMeal: true },
  ];
  for (const f of starterFoods) {
    s.savedFoods.push({
      id: newId(s),
      name: f.name,
      calories: f.cal,
      protein_g: f.p,
      carbs_g: f.c,
      fat_g: f.f,
      is_meal: f.isMeal,
    });
  }
  return s;
}

function load(): Store {
  if (store) return store;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    store = raw ? (JSON.parse(raw) as Store) : seed();
  } catch {
    store = seed();
  }
  persist();
  return store;
}

// Kept async so the API matches the native SQLite implementation.
export async function getDb(): Promise<void> {
  load();
  // Ask the browser not to evict our data under storage pressure (best effort).
  try {
    await navigator.storage?.persist?.();
  } catch {
    // ignore
  }
}

// --- Settings / Targets ---

export async function getUserTargets(): Promise<UserTargets> {
  return { ...load().targets };
}

export async function updateUserTargets(targets: UserTargets): Promise<void> {
  const s = load();
  s.targets = {
    dailyCalories: Math.round(targets.dailyCalories),
    dailyProtein: Math.round(targets.dailyProtein),
  };
  persist();
}

// --- Workout Templates ---

export async function getWorkoutTemplates(): Promise<WorkoutTemplate[]> {
  const s = load();
  return s.templates
    .slice()
    .sort((a, b) => a.id - b.id)
    .map((t) => ({
      ...t,
      exercises: s.templateExercises
        .filter((e) => e.template_id === t.id)
        .sort((a, b) => a.order_index - b.order_index || a.id - b.id),
    }));
}

export async function createWorkoutTemplate(
  name: string,
  notes: string,
  exercises: { name: string; default_sets: number; default_reps: number }[]
): Promise<number> {
  const s = load();
  const tplId = newId(s);
  s.templates.push({ id: tplId, name: name.trim(), notes: notes.trim() });
  exercises.forEach((ex, i) => {
    if (!ex.name.trim()) return;
    s.templateExercises.push({
      id: newId(s),
      template_id: tplId,
      name: ex.name.trim(),
      default_sets: ex.default_sets || 3,
      default_reps: ex.default_reps || 10,
      order_index: i,
    });
  });
  persist();
  return tplId;
}

export async function deleteWorkoutTemplate(templateId: number): Promise<void> {
  const s = load();
  s.templates = s.templates.filter((t) => t.id !== templateId);
  s.templateExercises = s.templateExercises.filter((e) => e.template_id !== templateId);
  persist();
}

// --- Workout Sessions ---

export async function saveWorkoutSession(
  templateId: number | null,
  name: string,
  dateStr: string,
  startedAt: string,
  sets: WorkoutSet[]
): Promise<number> {
  const s = load();
  const sessionId = newId(s);
  s.sessions.push({
    id: sessionId,
    template_id: templateId,
    name,
    date_str: dateStr,
    started_at: startedAt,
    completed_at: new Date().toISOString(),
  });
  for (const st of sets) {
    if (!st.completed) continue;
    s.sets.push({
      id: newId(s),
      session_id: sessionId,
      exercise_name: st.exercise_name,
      set_number: st.set_number,
      weight_kg: st.weight_kg,
      reps: st.reps,
      completed: true,
    });
  }
  persist();
  return sessionId;
}

function withSets(s: Store, sessions: Omit<WorkoutSession, 'sets'>[]): WorkoutSession[] {
  return sessions.map((sess) => ({
    ...sess,
    sets: s.sets.filter((st) => st.session_id === sess.id).sort((a, b) => a.id - b.id),
  }));
}

export async function getWorkoutSessionsByDate(dateStr: string): Promise<WorkoutSession[]> {
  const s = load();
  const sessions = s.sessions
    .filter((x) => x.date_str === dateStr)
    .sort((a, b) => b.id - a.id);
  return withSets(s, sessions);
}

export async function getRecentWorkoutSessions(limit = 10): Promise<WorkoutSession[]> {
  const s = load();
  const sessions = s.sessions
    .slice()
    .sort((a, b) => b.date_str.localeCompare(a.date_str) || b.id - a.id)
    .slice(0, limit);
  return withSets(s, sessions);
}

export async function deleteWorkoutSession(sessionId: number): Promise<void> {
  const s = load();
  s.sessions = s.sessions.filter((x) => x.id !== sessionId);
  s.sets = s.sets.filter((x) => x.session_id !== sessionId);
  persist();
}

// --- Saved Foods & Meals ---

export async function getSavedFoods(): Promise<SavedFood[]> {
  return load()
    .savedFoods.slice()
    .sort((a, b) => Number(b.is_meal) - Number(a.is_meal) || a.name.localeCompare(b.name));
}

export async function createSavedFood(food: Omit<SavedFood, 'id'>): Promise<number> {
  const s = load();
  const id = newId(s);
  s.savedFoods.push({
    id,
    name: food.name.trim(),
    calories: food.calories || 0,
    protein_g: food.protein_g || 0,
    carbs_g: food.carbs_g || 0,
    fat_g: food.fat_g || 0,
    is_meal: !!food.is_meal,
  });
  persist();
  return id;
}

export async function deleteSavedFood(id: number): Promise<void> {
  const s = load();
  s.savedFoods = s.savedFoods.filter((f) => f.id !== id);
  persist();
}

// --- Food Logs ---

export async function logFood(
  dateStr: string,
  food: { name: string; calories: number; protein_g: number; carbs_g?: number; fat_g?: number }
): Promise<number> {
  const s = load();
  const id = newId(s);
  s.foodLogs.push({
    id,
    date_str: dateStr,
    name: food.name.trim(),
    calories: food.calories || 0,
    protein_g: food.protein_g || 0,
    carbs_g: food.carbs_g || 0,
    fat_g: food.fat_g || 0,
    logged_at: new Date().toISOString(),
  });
  persist();
  return id;
}

export async function getFoodLogsByDate(dateStr: string): Promise<FoodLog[]> {
  return load()
    .foodLogs.filter((f) => f.date_str === dateStr)
    .sort((a, b) => b.id - a.id);
}

export async function deleteFoodLog(id: number): Promise<void> {
  const s = load();
  s.foodLogs = s.foodLogs.filter((f) => f.id !== id);
  persist();
}

export async function getDailyNutritionSummary(dateStr: string): Promise<DailyNutritionSummary> {
  const logs = load().foodLogs.filter((f) => f.date_str === dateStr);
  const sum = (k: 'calories' | 'protein_g' | 'carbs_g' | 'fat_g') =>
    Math.round(logs.reduce((acc, l) => acc + (l[k] || 0), 0));
  return {
    calories: sum('calories'),
    protein_g: sum('protein_g'),
    carbs_g: sum('carbs_g'),
    fat_g: sum('fat_g'),
  };
}

// --- Backup ---

export async function exportAllData(): Promise<string> {
  const s = load();
  const data: BackupData = {
    app: 'gym-tracker',
    version: 1,
    exported_at: new Date().toISOString(),
    targets: s.targets,
    templates: await getWorkoutTemplates(),
    sessions: withSets(s, s.sessions),
    saved_foods: s.savedFoods,
    food_logs: s.foodLogs,
  };
  return JSON.stringify(data, null, 2);
}

/** Replaces ALL current data with the contents of a backup. */
export async function importAllData(json: string): Promise<void> {
  const data = parseBackup(json);
  const s: Store = {
    nextId: 1,
    targets: data.targets,
    templates: [],
    templateExercises: [],
    sessions: [],
    sets: [],
    savedFoods: [],
    foodLogs: [],
  };

  for (const t of data.templates) {
    const tplId = newId(s);
    s.templates.push({ id: tplId, name: t.name, notes: t.notes ?? '' });
    (t.exercises ?? []).forEach((e, i) =>
      s.templateExercises.push({
        id: newId(s),
        template_id: tplId,
        name: e.name,
        default_sets: e.default_sets,
        default_reps: e.default_reps,
        order_index: e.order_index ?? i,
      })
    );
  }
  for (const sess of data.sessions) {
    const sessionId = newId(s);
    s.sessions.push({
      id: sessionId,
      template_id: null,
      name: sess.name,
      date_str: sess.date_str,
      started_at: sess.started_at,
      completed_at: sess.completed_at,
    });
    for (const st of sess.sets ?? []) {
      s.sets.push({
        id: newId(s),
        session_id: sessionId,
        exercise_name: st.exercise_name,
        set_number: st.set_number,
        weight_kg: st.weight_kg,
        reps: st.reps,
        completed: true,
      });
    }
  }
  for (const f of data.saved_foods) {
    s.savedFoods.push({ ...f, id: newId(s), is_meal: !!f.is_meal });
  }
  for (const l of data.food_logs) {
    s.foodLogs.push({ ...l, id: newId(s) });
  }

  store = s;
  persist();
}
