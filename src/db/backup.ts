import {
  FoodLog,
  SavedFood,
  UserTargets,
  WorkoutSession,
  WorkoutTemplate,
} from '../types';

/** Portable backup format shared by the native (SQLite) and web (localStorage) stores. */
export interface BackupData {
  app: 'gym-tracker';
  version: 1;
  exported_at: string;
  targets: UserTargets;
  templates: WorkoutTemplate[];
  sessions: WorkoutSession[];
  saved_foods: SavedFood[];
  food_logs: FoodLog[];
}

export function parseBackup(json: string): BackupData {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const d = data as Partial<BackupData>;
  if (
    !d ||
    d.app !== 'gym-tracker' ||
    !Array.isArray(d.templates) ||
    !Array.isArray(d.sessions) ||
    !Array.isArray(d.saved_foods) ||
    !Array.isArray(d.food_logs) ||
    !d.targets
  ) {
    throw new Error('This does not look like a Gym Tracker backup.');
  }
  return d as BackupData;
}
