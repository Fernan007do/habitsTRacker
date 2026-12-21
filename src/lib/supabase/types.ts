// Tipos de la base. Escritos a mano a partir de supabase/migrations.
// Si cambiás una migración, actualizá este archivo.

type Table<Row, Optional extends keyof Row> = {
  Row: Row;
  Insert: Omit<Row, Optional> & Partial<Pick<Row, Optional>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Theme = "dark" | "light";
export type HabitKind = "positive" | "negative";
export type HabitMeasure = "boolean" | "quantity";
export type TargetPeriod = "daily" | "weekly" | "monthly";
export type StreakMode = "strict" | "never_miss_twice";
/** partial: sesión cargada que no llegó a la meta ni al mínimo (no cuenta como hecha). */
export type LogStatus = "done" | "minimum" | "missed" | "skipped" | "occurred" | "partial";
export type LogSource = "manual" | "calendar";
export type ProjectStatus = "active" | "done" | "archived";

export type Profile = {
  id: string;
  display_name: string | null;
  theme: Theme;
  timezone: string;
  created_at: string;
};

export type Category = {
  id: string;
  user_id: string;
  name: string;
  color: string;
  icon: string | null;
  sort_order: number;
  seed_key: string | null;
  created_at: string;
};

export type Habit = {
  id: string;
  user_id: string;
  category_id: string;
  name: string;
  icon: string | null;
  sort_order: number;
  active: boolean;
  archived_at: string | null;
  kind: HabitKind;
  measure: HabitMeasure;
  unit: string | null;
  target_value: number | null;
  target_period: TargetPeriod;
  scheduled_weekdays: number[] | null;
  minimum_value: number | null;
  /** Meta por sesión, en minutos (solo sí/no semanales o mensuales). Nulo = sin meta por sesión. */
  daily_target: number | null;
  streak_mode: StreakMode;
  calendar_keywords: string[];
  /** "HH:MM:SS" o nulo. Hora sugerida para ordenar Hoy. */
  time_of_day: string | null;
  auto_source: "screen_time" | null;
  seed_key: string | null;
  created_at: string;
};

export type HabitLog = {
  id: string;
  user_id: string;
  habit_id: string;
  date: string;
  value: number | null;
  note: string | null;
  status: LogStatus;
  source: LogSource;
  created_at: string;
  updated_at: string;
};

export type SlipNote = {
  id: string;
  user_id: string;
  habit_log_id: string;
  occurred_at: string;
  trigger: string | null;
  situation: string | null;
  emotion: string | null;
  intensity: number | null;
  plan: string | null;
  created_at: string;
};

export type Platform = {
  id: string;
  user_id: string;
  name: string;
  daily_limit_minutes: number | null;
  sort_order: number;
  seed_key: string | null;
  created_at: string;
};

export type ScreenTime = {
  id: string;
  user_id: string;
  date: string;
  platform_id: string;
  minutes: number;
  created_at: string;
};

export type Project = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  start_date: string;
  deadline: string | null;
  total_units: number | null;
  unit_label: string | null;
  status: ProjectStatus;
  completed_at: string | null;
  seed_key: string | null;
  created_at: string;
};

export type ProjectProgress = {
  id: string;
  user_id: string;
  project_id: string;
  date: string;
  units_done: number;
  note: string | null;
  created_at: string;
};

export type DailyCheckin = {
  id: string;
  user_id: string;
  date: string;
  energy: number | null;
  mood: number | null;
  sleep_hours: number | null;
  note: string | null;
  created_at: string;
};

export type Pause = {
  id: string;
  user_id: string;
  habit_id: string | null;
  start_date: string;
  end_date: string;
  reason: string | null;
  created_at: string;
};

export type AchievementUnlocked = {
  user_id: string;
  achievement_key: string;
  unlocked_at: string;
};

export type CalendarPlan = {
  id: string;
  user_id: string;
  habit_id: string;
  date: string;
  event_title: string;
  /** "HH:MM:SS"; null = todo el día. */
  start_time: string | null;
  created_at: string;
};

export type SyncTrigger = "cron" | "open" | "manual";

export type CalendarSync = {
  id: number;
  user_id: string;
  date: string;
  ran_at: string;
  trigger: SyncTrigger;
  ok: boolean;
  events: number;
  matched: number;
  error: string | null;
};

export type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
};

type Common = "id" | "user_id" | "created_at";

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile, "display_name" | "theme" | "timezone" | "created_at">;
      categories: Table<Category, Common | "icon" | "sort_order" | "seed_key">;
      habits: Table<
        Habit,
        | Common
        | "icon"
        | "sort_order"
        | "active"
        | "archived_at"
        | "kind"
        | "measure"
        | "unit"
        | "target_value"
        | "target_period"
        | "scheduled_weekdays"
        | "minimum_value"
        | "daily_target"
        | "streak_mode"
        | "calendar_keywords"
        | "auto_source"
        | "time_of_day"
        | "seed_key"
      >;
      habit_logs: Table<HabitLog, Common | "value" | "note" | "source" | "updated_at">;
      slip_notes: Table<
        SlipNote,
        Common | "occurred_at" | "trigger" | "situation" | "emotion" | "intensity" | "plan"
      >;
      platforms: Table<Platform, Common | "daily_limit_minutes" | "sort_order" | "seed_key">;
      screen_time: Table<ScreenTime, Common>;
      projects: Table<
        Project,
        | Common
        | "description"
        | "start_date"
        | "deadline"
        | "total_units"
        | "unit_label"
        | "status"
        | "completed_at"
        | "seed_key"
      >;
      project_progress: Table<ProjectProgress, Common | "note">;
      daily_checkins: Table<
        DailyCheckin,
        Common | "energy" | "mood" | "sleep_hours" | "note"
      >;
      pauses: Table<Pause, Common | "habit_id" | "reason">;
      achievements_unlocked: Table<AchievementUnlocked, "user_id" | "unlocked_at">;
      calendar_plans: Table<CalendarPlan, Common | "start_time">;
      calendar_syncs: Table<CalendarSync, "id" | "user_id" | "ran_at" | "events" | "matched" | "error">;
      push_subscriptions: Table<PushSubscriptionRow, Common>;
    };
    Views: { [_ in never]: never };
    Functions: {
      apply_habit_log: {
        Args: { p_habit_id: string; p_date: string; p_status: string; p_value: number | null; p_changed_at: string };
        Returns: "applied" | "stale";
      };
      delete_habit_log: {
        Args: { p_habit_id: string; p_date: string; p_changed_at: string };
        Returns: "applied" | "stale";
      };
      apply_screen_time: {
        Args: { p_date: string; p_platform_id: string; p_minutes: number; p_changed_at: string };
        Returns: "applied" | "stale";
      };
      apply_checkin: {
        Args: {
          p_date: string;
          p_energy: number | null;
          p_mood: number | null;
          p_sleep_hours: number | null;
          p_note: string | null;
          p_changed_at: string;
        };
        Returns: "applied" | "stale";
      };
      add_slip_note: {
        Args: {
          p_id: string;
          p_habit_id: string;
          p_date: string;
          p_occurred_at: string;
          p_trigger: string | null;
          p_situation: string | null;
          p_emotion: string | null;
          p_intensity: number | null;
          p_plan: string | null;
        };
        Returns: "applied" | "stale";
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
