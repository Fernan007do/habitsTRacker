"use client";

import { useState } from "react";
import { CalendarCheck, Check, Minus, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { IconByName } from "@/components/icon-by-name";
import { ProgressBar } from "@/components/progress-ring";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLongPress } from "@/hooks/use-long-press";
import { celebrate } from "@/lib/celebrate";
import {
  formatValue,
  isCompleted,
  isSessionHabit,
  quickAddOptions,
  roundValue,
  valueStatus,
  valueUnit,
  type QuickAdd,
  type TodayState,
} from "@/lib/habits";
import type { Habit } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";
import type { LogChange } from "./use-today-logs";

type RowProps = {
  habit: Habit;
  color: string;
  categoryName: string;
  /** "07:30" o nulo */
  time: string | null;
  /** Título del evento si el calendario lo planificó para hoy. */
  planned?: string | null;
  state: TodayState;
  period: { current: number; target: number } | null;
  onChange: (change: LogChange) => void;
};

/** Etiqueta chica arriba del nombre: categoría, hora y si viene del calendario. */
function RowTag({
  categoryName,
  color,
  time,
  planned,
}: {
  categoryName: string;
  color: string;
  time: string | null;
  planned?: string | null;
}) {
  return (
    <span className="flex items-center gap-1 truncate text-[11px] font-semibold tracking-wide uppercase" style={{ color }}>
      <span className="truncate">{categoryName}</span>
      {time && <span className="shrink-0 text-muted-foreground">· {time}</span>}
      {planned && (
        <span
          className="ml-0.5 inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sky-500/15 px-1.5 py-px text-[10px] text-sky-600 normal-case dark:text-sky-300"
          title={`En tu calendario: ${planned}`}
        >
          <CalendarCheck className="size-3" aria-hidden />
          Planificado
          <span className="sr-only">en tu calendario: {planned}</span>
        </span>
      )}
    </span>
  );
}

const PERIOD_LABEL = { daily: "hoy", weekly: "esta semana", monthly: "este mes" } as const;

function periodText(habit: Habit, period: RowProps["period"]) {
  if (!period) return null;
  const fmt = (n: number) => (habit.measure === "quantity" ? formatValue(n, habit.unit) : n);
  const target =
    habit.measure === "quantity" ? formatValue(period.target, habit.unit) : period.target;
  return `${fmt(period.current)} / ${target} ${PERIOD_LABEL[habit.target_period]}`;
}

/** Disparar el pulso de nuevo aunque ya se haya animado. */
function usePulse() {
  const [key, setKey] = useState(0);
  return { pulseKey: key, pulse: () => setKey((k) => k + 1) };
}

function HabitIcon({ habit, color, done }: { habit: Habit; color: string; done: boolean }) {
  return (
    <span
      className="flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors"
      style={{
        backgroundColor: done ? color : `color-mix(in oklch, ${color} 18%, transparent)`,
        color: done ? "#fff" : color,
      }}
    >
      {done ? <Check className="size-6 stroke-[3]" /> : <IconByName name={habit.icon} className="size-5" />}
    </span>
  );
}

const rowClass =
  "no-touch-callout flex min-h-16 w-full items-center gap-3 rounded-2xl bg-card px-3 py-2.5 text-left ring-1 ring-foreground/10 transition-[background-color,opacity] active:scale-[0.99] disabled:opacity-40";

// ---------------------------------------------------------------------------
// Sí/no
// ---------------------------------------------------------------------------
export function BooleanHabitRow({ habit, color, categoryName, time, planned, state, period, onChange }: RowProps) {
  const { pulseKey, pulse } = usePulse();
  const done = isCompleted(state.status);

  const markDone = (point: { clientX: number; clientY: number } | null) => {
    onChange({ status: "done", value: null });
    pulse();
    void celebrate(point, color);
  };
  const toggleMinimum = (point: { clientX: number; clientY: number } | null) => {
    if (state.status === "minimum") return onChange(null);
    onChange({ status: "minimum", value: null });
    pulse();
    void celebrate(point, color);
  };

  const press = useLongPress({
    onTap: (e) => (done ? onChange(null) : markDone(e)),
    onLongPress: toggleMinimum,
  });

  return (
    <div className="flex items-stretch gap-2">
      <button
        key={pulseKey}
        type="button"
        disabled={state.paused}
        aria-pressed={done}
        {...press}
        className={cn(rowClass, pulseKey > 0 && "animate-habit-pulse")}
        style={{ "--accent-color": color } as React.CSSProperties}
      >
        <HabitIcon habit={habit} color={color} done={done} />
        <span className="min-w-0 flex-1">
          <RowTag categoryName={categoryName} color={color} time={time} planned={state.doneToday ? null : planned} />
          <span className={cn("block truncate font-medium", done && "text-muted-foreground")}>
            {habit.name}
          </span>
          <span className="block text-xs text-muted-foreground">
            {state.paused
              ? "En pausa"
              : state.status === "minimum"
                ? "Versión mínima ✓"
                : periodText(habit, period) ?? (done ? "Hecho" : "Tocá para marcar")}
          </span>
        </span>
      </button>
      {!state.paused && (
        <MinimumButton
          active={state.status === "minimum"}
          color={color}
          onClick={(e) => toggleMinimum(e)}
        />
      )}
    </div>
  );
}

function MinimumButton({
  active,
  color,
  onClick,
}: {
  active: boolean;
  color: string;
  onClick: (e: React.MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label="Versión mínima"
      title="Versión mínima"
      className="flex w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-card text-[10px] font-medium text-muted-foreground ring-1 ring-foreground/10 transition-colors active:scale-95"
      style={active ? { color, boxShadow: `inset 0 0 0 1.5px ${color}` } : undefined}
    >
      <Minus className="size-4" />
      mín.
    </button>
  );
}

// ---------------------------------------------------------------------------
// Cantidad (horas, minutos, veces) y sesiones con meta de minutos
// ---------------------------------------------------------------------------
export function QuantityHabitRow({
  habit,
  color,
  categoryName,
  time,
  planned,
  state,
  period,
  onChange,
}: RowProps) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState("");
  const { pulseKey, pulse } = usePulse();
  const done = state.status === "done";
  const session = isSessionHabit(habit);
  const unit = valueUnit(habit);

  // Meta del día: la diaria, o la de la sesión (Estudio personal: 40 min).
  const dailyTarget = session
    ? habit.daily_target
    : habit.target_period === "daily"
      ? (habit.target_value ?? 0)
      : null;
  const barValue = dailyTarget
    ? state.value / dailyTarget
    : period && period.target
      ? period.current / period.target
      : 0;

  const setValue = (value: number, point: { clientX: number; clientY: number } | null) => {
    const v = roundValue(Math.max(0, value));
    const status = valueStatus(habit, v);
    onChange(status ? { status, value: v } : null);
    if (status === "done" && !done) {
      pulse();
      void celebrate(point, color);
    }
  };

  const press = useLongPress({
    onTap: () => setOpen((o) => !o),
    onLongPress:
      habit.minimum_value != null
        ? (point) => setValue(Math.max(state.value, habit.minimum_value ?? 0), point)
        : undefined,
  });

  const minimumMark = state.status === "minimum" ? " · mínima ✓" : "";
  const subtitle = state.paused
    ? "En pausa"
    : session
      ? `Sesión: ${formatValue(state.value, unit)} / ${formatValue(dailyTarget ?? 0, unit)}${minimumMark} · ${periodText(habit, period)}`
      : dailyTarget
        ? `${formatValue(state.value, unit)} / ${formatValue(dailyTarget, unit)} hoy${minimumMark}`
        : `Hoy: ${formatValue(state.value, unit)} · ${periodText(habit, period)}`;

  // Sesiones: +15, +30 y un botón que carga la meta justa.
  const quickAdds: (QuickAdd & { exact?: boolean })[] = session
    ? [
        { label: "+15 min", amount: 15 },
        { label: "+30 min", amount: 30 },
        { label: `${dailyTarget} min`, amount: dailyTarget ?? 0, exact: true },
      ]
    : quickAddOptions(unit);

  return (
    <div
      key={pulseKey}
      className={cn(
        "rounded-2xl bg-card ring-1 ring-foreground/10",
        pulseKey > 0 && "animate-habit-pulse",
      )}
      style={{ "--accent-color": color } as React.CSSProperties}
    >
      <button
        type="button"
        disabled={state.paused}
        aria-expanded={open}
        {...press}
        className={cn(rowClass, "bg-transparent ring-0")}
      >
        <HabitIcon habit={habit} color={color} done={done} />
        <span className="min-w-0 flex-1 space-y-1.5">
          <span className="block">
            <RowTag categoryName={categoryName} color={color} time={time} planned={state.doneToday ? null : planned} />
            <span className="block truncate font-medium">{habit.name}</span>
          </span>
          <span className="block text-xs text-muted-foreground tabular-nums">{subtitle}</span>
          <ProgressBar value={barValue} color={color} />
        </span>
      </button>

      {open && !state.paused && (
        <div className="space-y-3 border-t border-border px-3 pt-3 pb-3">
          <div className="grid grid-cols-3 gap-2">
            {quickAdds.map((q) => (
              <Button
                key={q.label}
                variant="secondary"
                className="h-12 rounded-xl text-base"
                onClick={(e) => setValue(q.exact ? q.amount : state.value + q.amount, e)}
              >
                {q.label}
              </Button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(custom.replace(",", "."));
              if (!Number.isFinite(n) || n < 0) {
                toast.error("Ingresá un número válido.");
                return;
              }
              setValue(n, null);
              setCustom("");
            }}
          >
            <Input
              inputMode="decimal"
              placeholder={session ? "Minutos de la sesión" : `Total de hoy (${unit ?? "cantidad"})`}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              className="h-12 rounded-xl text-base"
            />
            <Button type="submit" variant="outline" className="h-12 rounded-xl px-4">
              Guardar
            </Button>
          </form>
          {state.value > 0 && (
            <Button
              variant="ghost"
              className="h-10 w-full rounded-xl text-muted-foreground"
              onClick={() => onChange(null)}
            >
              Borrar lo de hoy
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hábitos a evitar
// ---------------------------------------------------------------------------
export function NegativeHabitRow({
  habit,
  state,
  onChange,
  onOccurred,
}: {
  habit: Habit;
  state: TodayState;
  onChange: (change: LogChange) => void;
  /** Se llama al marcar que pasó: abre la nota de recaída. */
  onOccurred: () => void;
}) {
  const occurred = state.status === "occurred";

  const toggle = () => {
    if (occurred) {
      onChange(null);
      return;
    }
    onChange({ status: "occurred", value: null });
    toast("Registrado. Mañana es otro día.", {
      action: { label: "Deshacer", onClick: () => onChange(null) },
    });
    onOccurred();
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={state.paused}
      aria-pressed={occurred}
      className={cn(rowClass, occurred && "ring-red-500/40")}
    >
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-xl",
          occurred ? "bg-red-500/20 text-red-400" : "bg-foreground/5 text-muted-foreground",
        )}
      >
        {occurred ? <ShieldAlert className="size-5" /> : <ShieldCheck className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{habit.name}</span>
        <span className={cn("block text-xs", occurred ? "text-red-400" : "text-muted-foreground")}>
          {state.paused ? "En pausa" : occurred ? "Pasó hoy" : "Limpio hoy · tocá si pasó"}
        </span>
      </span>
    </button>
  );
}
