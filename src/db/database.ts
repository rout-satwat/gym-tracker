import * as SQLite from 'expo-sqlite';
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

let dbInstance: SQLite.SQLiteDatabase | null = null;

export function getTodayDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  dbInstance = await SQLite.openDatabaseAsync('gym_diet_tracker.db');
  await initDatabase(dbInstance);
  return dbInstance;
}

async function initDatabase(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workout_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS template_exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      default_sets INTEGER NOT NULL DEFAULT 3,
      default_reps INTEGER NOT NULL DEFAULT 10,
      order_index INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (template_id) REFERENCES workout_templates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workout_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_id INTEGER,
      name TEXT NOT NULL,
      date_str TEXT NOT NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS workout_sets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      exercise_name TEXT NOT NULL,
      set_number INTEGER NOT NULL,
      weight_kg REAL NOT NULL DEFAULT 0,
      reps INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (session_id) REFERENCES workout_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_foods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      calories REAL NOT NULL DEFAULT 0,
      protein_g REAL NOT NULL DEFAULT 0,
      carbs_g REAL NOT NULL DEFAULT 0,
      fat_g REAL NOT NULL DEFAULT 0,
      is_meal INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS food_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date_str TEXT NOT NULL,
      name TEXT NOT NULL,
      calories REAL NOT NULL DEFAULT 0,
      protein_g REAL NOT NULL DEFAULT 0,
      carbs_g REAL NOT NULL DEFAULT 0,
      fat_g REAL NOT NULL DEFAULT 0,
      logged_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed default targets and starter templates/foods once
  const seeded = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM settings WHERE key = 'seeded'`
  );

  if (!seeded) {
    await db.runAsync(
      `INSERT OR REPLACE INTO settings (key, value) VALUES ('daily_calories', '2200'), ('daily_protein', '150'), ('seeded', '1')`
    );

    // Starter Push/Pull/Legs templates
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
      const res = await db.runAsync(
        `INSERT INTO workout_templates (name, notes) VALUES (?, ?)`,
        [tpl.name, tpl.notes]
      );
      const tplId = res.lastInsertRowId;
      for (let i = 0; i < tpl.exercises.length; i++) {
        const ex = tpl.exercises[i];
        await db.runAsync(
          `INSERT INTO template_exercises (template_id, name, default_sets, default_reps, order_index) VALUES (?, ?, ?, ?, ?)`,
          [tplId, ex.name, ex.sets, ex.reps, i]
        );
      }
    }

    // Starter saved foods & meals
    const starterFoods = [
      { name: 'Whey Protein Shake (1 scoop)', cal: 120, p: 24, c: 3, f: 1, isMeal: 0 },
      { name: 'Chicken Breast (150g cooked)', cal: 248, p: 46, c: 0, f: 5, isMeal: 0 },
      { name: '3 Whole Eggs', cal: 210, p: 18, c: 2, f: 15, isMeal: 0 },
      { name: 'Oats, Whey & Banana Bowl', cal: 460, p: 32, c: 64, f: 8, isMeal: 1 },
      { name: 'Chicken & Rice Bowl', cal: 580, p: 50, c: 68, f: 10, isMeal: 1 },
    ];

    for (const f of starterFoods) {
      await db.runAsync(
        `INSERT INTO saved_foods (name, calories, protein_g, carbs_g, fat_g, is_meal) VALUES (?, ?, ?, ?, ?, ?)`,
        [f.name, f.cal, f.p, f.c, f.f, f.isMeal]
      );
    }
  }
}

// --- Settings / Targets ---

export async function getUserTargets(): Promise<UserTargets> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    `SELECT key, value FROM settings WHERE key IN ('daily_calories', 'daily_protein')`
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    dailyCalories: Number(map.get('daily_calories') ?? 2200),
    dailyProtein: Number(map.get('daily_protein') ?? 150),
  };
}

export async function updateUserTargets(targets: UserTargets): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO settings (key, value) VALUES ('daily_calories', ?), ('daily_protein', ?)`,
    [String(Math.round(targets.dailyCalories)), String(Math.round(targets.dailyProtein))]
  );
}

// --- Workout Templates ---

export async function getWorkoutTemplates(): Promise<WorkoutTemplate[]> {
  const db = await getDb();
  const templates = await db.getAllAsync<{ id: number; name: string; notes: string }>(
    `SELECT id, name, notes FROM workout_templates ORDER BY id ASC`
  );
  const exercises = await db.getAllAsync<TemplateExercise>(
    `SELECT id, template_id, name, default_sets, default_reps, order_index FROM template_exercises ORDER BY order_index ASC, id ASC`
  );

  return templates.map((t) => ({
    ...t,
    exercises: exercises.filter((e) => e.template_id === t.id),
  }));
}

export async function createWorkoutTemplate(
  name: string,
  notes: string,
  exercises: { name: string; default_sets: number; default_reps: number }[]
): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync(
    `INSERT INTO workout_templates (name, notes) VALUES (?, ?)`,
    [name.trim(), notes.trim()]
  );
  const tplId = res.lastInsertRowId;
  for (let i = 0; i < exercises.length; i++) {
    const ex = exercises[i];
    if (!ex.name.trim()) continue;
    await db.runAsync(
      `INSERT INTO template_exercises (template_id, name, default_sets, default_reps, order_index) VALUES (?, ?, ?, ?, ?)`,
      [tplId, ex.name.trim(), ex.default_sets || 3, ex.default_reps || 10, i]
    );
  }
  return tplId;
}

export async function deleteWorkoutTemplate(templateId: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM workout_templates WHERE id = ?`, [templateId]);
}

// --- Workout Sessions ---

export async function saveWorkoutSession(
  templateId: number | null,
  name: string,
  dateStr: string,
  startedAt: string,
  sets: WorkoutSet[]
): Promise<number> {
  const db = await getDb();
  const completedAt = new Date().toISOString();
  const res = await db.runAsync(
    `INSERT INTO workout_sessions (template_id, name, date_str, started_at, completed_at) VALUES (?, ?, ?, ?, ?)`,
    [templateId, name, dateStr, startedAt, completedAt]
  );
  const sessionId = res.lastInsertRowId;
  for (const s of sets) {
    if (!s.completed) continue;
    await db.runAsync(
      `INSERT INTO workout_sets (session_id, exercise_name, set_number, weight_kg, reps, completed) VALUES (?, ?, ?, ?, ?, 1)`,
      [sessionId, s.exercise_name, s.set_number, s.weight_kg, s.reps]
    );
  }
  return sessionId;
}

export async function getWorkoutSessionsByDate(dateStr: string): Promise<WorkoutSession[]> {
  const db = await getDb();
  const sessions = await db.getAllAsync<{
    id: number;
    template_id: number | null;
    name: string;
    date_str: string;
    started_at: string;
    completed_at: string | null;
  }>(`SELECT * FROM workout_sessions WHERE date_str = ? ORDER BY id DESC`, [dateStr]);

  const results: WorkoutSession[] = [];
  for (const s of sessions) {
    const sets = await db.getAllAsync<{
      id: number;
      session_id: number;
      exercise_name: string;
      set_number: number;
      weight_kg: number;
      reps: number;
      completed: number;
    }>(`SELECT * FROM workout_sets WHERE session_id = ? ORDER BY id ASC`, [s.id]);
    results.push({
      ...s,
      sets: sets.map((st) => ({ ...st, completed: Boolean(st.completed) })),
    });
  }
  return results;
}

export async function getRecentWorkoutSessions(limit = 10): Promise<WorkoutSession[]> {
  const db = await getDb();
  const sessions = await db.getAllAsync<{
    id: number;
    template_id: number | null;
    name: string;
    date_str: string;
    started_at: string;
    completed_at: string | null;
  }>(`SELECT * FROM workout_sessions ORDER BY date_str DESC, id DESC LIMIT ?`, [limit]);

  const results: WorkoutSession[] = [];
  for (const s of sessions) {
    const sets = await db.getAllAsync<{
      id: number;
      session_id: number;
      exercise_name: string;
      set_number: number;
      weight_kg: number;
      reps: number;
      completed: number;
    }>(`SELECT * FROM workout_sets WHERE session_id = ? ORDER BY id ASC`, [s.id]);
    results.push({
      ...s,
      sets: sets.map((st) => ({ ...st, completed: Boolean(st.completed) })),
    });
  }
  return results;
}

export async function deleteWorkoutSession(sessionId: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM workout_sessions WHERE id = ?`, [sessionId]);
}

// --- Saved Foods & Meals ---

export async function getSavedFoods(): Promise<SavedFood[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: number;
    name: string;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    is_meal: number;
  }>(`SELECT id, name, calories, protein_g, carbs_g, fat_g, is_meal FROM saved_foods ORDER BY is_meal DESC, name ASC`);

  return rows.map((r) => ({ ...r, is_meal: Boolean(r.is_meal) }));
}

export async function createSavedFood(food: Omit<SavedFood, 'id'>): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync(
    `INSERT INTO saved_foods (name, calories, protein_g, carbs_g, fat_g, is_meal) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      food.name.trim(),
      food.calories || 0,
      food.protein_g || 0,
      food.carbs_g || 0,
      food.fat_g || 0,
      food.is_meal ? 1 : 0,
    ]
  );
  return res.lastInsertRowId;
}

export async function deleteSavedFood(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM saved_foods WHERE id = ?`, [id]);
}

// --- Food Logs ---

export async function logFood(
  dateStr: string,
  food: { name: string; calories: number; protein_g: number; carbs_g?: number; fat_g?: number }
): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync(
    `INSERT INTO food_logs (date_str, name, calories, protein_g, carbs_g, fat_g) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      dateStr,
      food.name.trim(),
      food.calories || 0,
      food.protein_g || 0,
      food.carbs_g || 0,
      food.fat_g || 0,
    ]
  );
  return res.lastInsertRowId;
}

export async function getFoodLogsByDate(dateStr: string): Promise<FoodLog[]> {
  const db = await getDb();
  return db.getAllAsync<FoodLog>(
    `SELECT * FROM food_logs WHERE date_str = ? ORDER BY id DESC`,
    [dateStr]
  );
}

export async function deleteFoodLog(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM food_logs WHERE id = ?`, [id]);
}

export async function getDailyNutritionSummary(dateStr: string): Promise<DailyNutritionSummary> {
  const db = await getDb();
  const row = await db.getFirstAsync<{
    calories: number | null;
    protein_g: number | null;
    carbs_g: number | null;
    fat_g: number | null;
  }>(
    `SELECT SUM(calories) as calories, SUM(protein_g) as protein_g, SUM(carbs_g) as carbs_g, SUM(fat_g) as fat_g FROM food_logs WHERE date_str = ?`,
    [dateStr]
  );
  return {
    calories: Math.round(row?.calories ?? 0),
    protein_g: Math.round(row?.protein_g ?? 0),
    carbs_g: Math.round(row?.carbs_g ?? 0),
    fat_g: Math.round(row?.fat_g ?? 0),
  };
}

// --- Backup ---

export async function exportAllData(): Promise<string> {
  const db = await getDb();
  const sessionRows = await db.getAllAsync<{ id: number }>(`SELECT id FROM workout_sessions`);
  const sessions = await getRecentWorkoutSessions(Math.max(1, sessionRows.length));
  const foodLogs = await db.getAllAsync<FoodLog>(`SELECT * FROM food_logs ORDER BY id ASC`);

  const data: BackupData = {
    app: 'gym-tracker',
    version: 1,
    exported_at: new Date().toISOString(),
    targets: await getUserTargets(),
    templates: await getWorkoutTemplates(),
    sessions,
    saved_foods: await getSavedFoods(),
    food_logs: foodLogs,
  };
  return JSON.stringify(data, null, 2);
}

/** Replaces ALL current data with the contents of a backup. */
export async function importAllData(json: string): Promise<void> {
  const data = parseBackup(json);
  const db = await getDb();

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM workout_sets;
      DELETE FROM workout_sessions;
      DELETE FROM template_exercises;
      DELETE FROM workout_templates;
      DELETE FROM saved_foods;
      DELETE FROM food_logs;
    `);

    await db.runAsync(
      `INSERT OR REPLACE INTO settings (key, value) VALUES ('daily_calories', ?), ('daily_protein', ?), ('seeded', '1')`,
      [String(data.targets.dailyCalories), String(data.targets.dailyProtein)]
    );

    for (const t of data.templates) {
      const res = await db.runAsync(
        `INSERT INTO workout_templates (name, notes) VALUES (?, ?)`,
        [t.name, t.notes ?? '']
      );
      const exercises = t.exercises ?? [];
      for (let i = 0; i < exercises.length; i++) {
        const e = exercises[i];
        await db.runAsync(
          `INSERT INTO template_exercises (template_id, name, default_sets, default_reps, order_index) VALUES (?, ?, ?, ?, ?)`,
          [res.lastInsertRowId, e.name, e.default_sets, e.default_reps, e.order_index ?? i]
        );
      }
    }

    for (const s of data.sessions) {
      const res = await db.runAsync(
        `INSERT INTO workout_sessions (template_id, name, date_str, started_at, completed_at) VALUES (NULL, ?, ?, ?, ?)`,
        [s.name, s.date_str, s.started_at, s.completed_at]
      );
      for (const st of s.sets ?? []) {
        await db.runAsync(
          `INSERT INTO workout_sets (session_id, exercise_name, set_number, weight_kg, reps, completed) VALUES (?, ?, ?, ?, ?, 1)`,
          [res.lastInsertRowId, st.exercise_name, st.set_number, st.weight_kg, st.reps]
        );
      }
    }

    for (const f of data.saved_foods) {
      await db.runAsync(
        `INSERT INTO saved_foods (name, calories, protein_g, carbs_g, fat_g, is_meal) VALUES (?, ?, ?, ?, ?, ?)`,
        [f.name, f.calories, f.protein_g, f.carbs_g, f.fat_g, f.is_meal ? 1 : 0]
      );
    }

    for (const l of data.food_logs) {
      await db.runAsync(
        `INSERT INTO food_logs (date_str, name, calories, protein_g, carbs_g, fat_g, logged_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [l.date_str, l.name, l.calories, l.protein_g, l.carbs_g, l.fat_g, l.logged_at]
      );
    }
  });
}
