export interface UserTargets {
  dailyCalories: number;
  dailyProtein: number;
}

export interface TemplateExercise {
  id: number;
  template_id: number;
  name: string;
  cue?: string;
  default_sets: number;
  default_reps: number;
  order_index: number;
}

export interface WorkoutTemplate {
  id: number;
  name: string;
  notes: string;
  exercises: TemplateExercise[];
}

export interface WorkoutSet {
  id?: number;
  session_id?: number;
  exercise_name: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  completed: boolean;
}

export interface WorkoutSession {
  id: number;
  template_id: number | null;
  name: string;
  date_str: string;
  started_at: string;
  completed_at: string | null;
  sets: WorkoutSet[];
}

export interface SavedFood {
  id: number;
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  is_meal: boolean;
}

export interface FoodLog {
  id: number;
  date_str: string;
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  logged_at: string;
}

export interface DailyNutritionSummary {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}
