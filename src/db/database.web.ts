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
import {
  DEFAULT_TARGETS,
  LEGACY_FOOD_NAMES,
  LEGACY_TEMPLATE_NAMES,
  PLAN_VERSION,
  STARTER_FOODS,
  STARTER_TEMPLATES,
} from './starterData';

const STORAGE_KEY = 'gym_tracker_v1';

interface Store {
  planVersion?: number;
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

function populateStarterPlan(s: Store): void {
  for (const tpl of STARTER_TEMPLATES) {
    const tplId = newId(s);
    s.templates.push({ id: tplId, name: tpl.name, notes: tpl.notes });
    tpl.exercises.forEach((ex, i) => {
      s.templateExercises.push({
        id: newId(s),
        template_id: tplId,
        name: ex.name,
        cue: ex.cue,
        default_sets: ex.sets,
        default_reps: ex.reps,
        order_index: i,
      });
    });
  }

  const existingNames = new Set(s.savedFoods.map((f) => f.name));
  for (const f of STARTER_FOODS) {
    if (existingNames.has(f.name)) continue;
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
}

function seed(): Store {
  const s: Store = {
    planVersion: PLAN_VERSION,
    nextId: 1,
    targets: { ...DEFAULT_TARGETS },
    templates: [],
    templateExercises: [],
    sessions: [],
    sets: [],
    savedFoods: [],
    foodLogs: [],
  };
  populateStarterPlan(s);
  return s;
}

function migrateIfNeeded(s: Store): void {
  if ((s.planVersion ?? 1) >= PLAN_VERSION) return;

  // Upgrade v1 generic Push/Pull/Legs + 2200/150 defaults to personalized Recomp + Mobility plan
  s.targets = { ...DEFAULT_TARGETS };

  const legacyIds = new Set(
    s.templates.filter((t) => LEGACY_TEMPLATE_NAMES.has(t.name)).map((t) => t.id)
  );
  s.templates = s.templates.filter((t) => !legacyIds.has(t.id));
  s.templateExercises = s.templateExercises.filter((e) => !legacyIds.has(e.template_id));
  s.savedFoods = s.savedFoods.filter((f) => !LEGACY_FOOD_NAMES.has(f.name));

  populateStarterPlan(s);
  s.planVersion = PLAN_VERSION;
}

function load(): Store {
  if (store) return store;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      store = JSON.parse(raw) as Store;
      migrateIfNeeded(store);
    } else {
      store = seed();
    }
  } catch {
    store = seed();
  }
  persist();
  return store;
}

// Kept async so the API matches the native SQLite implementation.
export async function getDb(): Promise<void> {
  load();
  try {
    await navigator.storage?.persist?.();
  } catch {
    // ignore
  }
}

export async function resetToRecommendedPlan(): Promise<void> {
  const s = load();
  s.targets = { ...DEFAULT_TARGETS };
  const starterTplNames = new Set([
    ...LEGACY_TEMPLATE_NAMES,
    ...STARTER_TEMPLATES.map((t) => t.name),
  ]);
  const removeIds = new Set(
    s.templates.filter((t) => starterTplNames.has(t.name)).map((t) => t.id)
  );
  s.templates = s.templates.filter((t) => !removeIds.has(t.id));
  s.templateExercises = s.templateExercises.filter((e) => !removeIds.has(e.template_id));
  s.savedFoods = s.savedFoods.filter((f) => !LEGACY_FOOD_NAMES.has(f.name));
  populateStarterPlan(s);
  s.planVersion = PLAN_VERSION;
  persist();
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
  exercises: { name: string; cue?: string; default_sets: number; default_reps: number }[]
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
      cue: ex.cue?.trim() || '',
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

export async function getLastSetsForExercises(
  exerciseNames: string[]
): Promise<Record<string, { weight_kg: number; reps: number }[]>> {
  const s = load();
  const wanted = new Set(exerciseNames);
  const result: Record<string, { weight_kg: number; reps: number }[]> = {};
  const orderedSessions = s.sessions
    .slice()
    .sort((a, b) => b.date_str.localeCompare(a.date_str) || b.id - a.id);

  for (const sess of orderedSessions) {
    if (Object.keys(result).length >= wanted.size) break;
    const sessSets = s.sets
      .filter((st) => st.session_id === sess.id && wanted.has(st.exercise_name))
      .sort((a, b) => a.set_number - b.set_number || a.id - b.id);
    for (const st of sessSets) {
      if (result[st.exercise_name]) continue;
      const allForEx = sessSets
        .filter((x) => x.exercise_name === st.exercise_name)
        .map((x) => ({ weight_kg: x.weight_kg, reps: x.reps }));
      if (allForEx.length > 0) {
        result[st.exercise_name] = allForEx;
      }
    }
  }
  return result;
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
    planVersion: PLAN_VERSION,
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
        cue: e.cue ?? '',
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
