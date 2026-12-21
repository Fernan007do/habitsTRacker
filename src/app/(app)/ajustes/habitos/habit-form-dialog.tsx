"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WEEKDAY_LABELS, WEEKDAY_ORDER } from "@/lib/dates";
import {
  emptyHabitForm,
  formToPayload,
  habitToForm,
  type HabitFormValues,
  type HabitPayload,
} from "@/lib/habit-form";
import { IconByName } from "@/components/icon-by-name";
import { ICON_NAMES } from "@/lib/icons";
import type { Category, Habit } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-foreground/5 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-10 rounded-lg text-sm font-medium transition-colors",
            value === o.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function HabitFormDialog({
  open,
  habit,
  categories,
  onClose,
  onSave,
}: {
  open: boolean;
  habit: Habit | null;
  categories: Category[];
  onClose: () => void;
  onSave: (payload: HabitPayload) => Promise<boolean>;
}) {
  const [values, setValues] = useState<HabitFormValues>(() =>
    habit ? habitToForm(habit) : emptyHabitForm(categories[0]?.id),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof HabitFormValues>(k: K, v: HabitFormValues[K]) =>
    setValues((prev) => ({ ...prev, [k]: v }));

  const color = categories.find((c) => c.id === values.category_id)?.color ?? "#888";
  const positive = values.kind === "positive";
  const quantity = positive && values.measure === "quantity";
  const sessionable = positive && values.measure === "boolean" && values.target_period !== "daily";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const result = formToPayload(values);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setSaving(true);
    await onSave(result.data);
    setSaving(false);
  }

  function toggleWeekday(d: number) {
    const current = values.scheduled_weekdays.length ? values.scheduled_weekdays : [0, 1, 2, 3, 4, 5, 6];
    const next = current.includes(d) ? current.filter((x) => x !== d) : [...current, d];
    set("scheduled_weekdays", next.length === 7 ? [] : next);
  }
  const isDayOn = (d: number) =>
    values.scheduled_weekdays.length === 0 || values.scheduled_weekdays.includes(d);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{habit ? "Editar hábito" : "Nuevo hábito"}</DialogTitle>
        </DialogHeader>

        <form id="habit-form" onSubmit={submit} className="space-y-5">
          <Field label="Nombre" htmlFor="name">
            <Input
              id="name"
              value={values.name}
              onChange={(e) => set("name", e.target.value)}
              className="h-11 rounded-xl text-base"
              autoFocus={!habit}
            />
          </Field>

          <Field label="Tipo">
            <Segmented
              label="Tipo"
              value={values.kind}
              onChange={(v) => set("kind", v)}
              options={[
                { value: "positive", label: "A cumplir" },
                { value: "negative", label: "A evitar" },
              ]}
            />
          </Field>

          <Field label="Categoría" htmlFor="category">
            <NativeSelect
              id="category"
              value={values.category_id}
              onChange={(e) => set("category_id", e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>

          <Field label="Ícono">
            <div className="grid grid-cols-8 gap-1.5">
              {ICON_NAMES.map((name) => {
                const selected = values.icon === name;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-label={name}
                    aria-pressed={selected}
                    onClick={() => set("icon", name)}
                    className="flex aspect-square items-center justify-center rounded-lg transition-colors"
                    style={
                      selected
                        ? { backgroundColor: color, color: "#fff" }
                        : { backgroundColor: "color-mix(in oklch, currentColor 6%, transparent)" }
                    }
                  >
                    <IconByName name={name} className="size-4" />
                  </button>
                );
              })}
            </div>
          </Field>

          {positive && (
            <>
              <Field label="Cómo se mide">
                <Segmented
                  label="Cómo se mide"
                  value={values.measure}
                  onChange={(v) => set("measure", v)}
                  options={[
                    { value: "boolean", label: "Sí / no" },
                    { value: "quantity", label: "Cantidad" },
                  ]}
                />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Meta" htmlFor="target">
                  <div className="flex gap-2">
                    <Input
                      id="target"
                      inputMode="decimal"
                      value={values.target_value}
                      onChange={(e) => set("target_value", e.target.value)}
                      className="h-11 rounded-xl text-base"
                    />
                    {quantity && (
                      <NativeSelect
                        aria-label="Unidad"
                        value={values.unit}
                        onChange={(e) => set("unit", e.target.value)}
                        className="w-24 shrink-0"
                      >
                        <option value="min">min</option>
                        <option value="h">h</option>
                        <option value="veces">veces</option>
                      </NativeSelect>
                    )}
                  </div>
                </Field>
                <Field label="Período" htmlFor="period">
                  <NativeSelect
                    id="period"
                    value={values.target_period}
                    onChange={(e) => set("target_period", e.target.value as HabitFormValues["target_period"])}
                  >
                    <option value="daily">por día</option>
                    <option value="weekly">por semana</option>
                    <option value="monthly">por mes</option>
                  </NativeSelect>
                </Field>
              </div>

              {quantity && (
                <Field
                  label="Versión mínima"
                  htmlFor="minimum"
                  hint="Lo mínimo que igual cuenta para la racha en un día difícil. Opcional."
                >
                  <Input
                    id="minimum"
                    inputMode="decimal"
                    value={values.minimum_value}
                    onChange={(e) => set("minimum_value", e.target.value)}
                    className="h-11 rounded-xl text-base"
                  />
                </Field>
              )}

              {sessionable && (
                <div className="grid grid-cols-2 gap-3">
                  <Field
                    label="Meta por sesión (min)"
                    htmlFor="session-target"
                    hint="Opcional. Ej.: 40. La sesión cuenta solo si llegás."
                  >
                    <Input
                      id="session-target"
                      inputMode="numeric"
                      placeholder="Sin meta"
                      value={values.daily_target}
                      onChange={(e) => set("daily_target", e.target.value)}
                      className="h-11 rounded-xl text-base"
                    />
                  </Field>
                  <Field label="Mínimo por sesión (min)" htmlFor="session-min" hint="Cuenta como versión mínima.">
                    <Input
                      id="session-min"
                      inputMode="numeric"
                      placeholder="Sin mínimo"
                      disabled={!values.daily_target.trim()}
                      value={values.minimum_value}
                      onChange={(e) => set("minimum_value", e.target.value)}
                      className="h-11 rounded-xl text-base"
                    />
                  </Field>
                </div>
              )}

              <Field label="Racha">
                <Segmented
                  label="Racha"
                  value={values.streak_mode}
                  onChange={(v) => set("streak_mode", v)}
                  options={[
                    { value: "strict", label: "Estricta" },
                    { value: "never_miss_twice", label: "Nunca 2 seguidas" },
                  ]}
                />
              </Field>
            </>
          )}

          <Field
            label="Hora sugerida"
            htmlFor="time"
            hint="Opcional. Ordena la pantalla Hoy en el orden en que lo vas a hacer."
          >
            <div className="flex gap-2">
              <Input
                id="time"
                type="time"
                value={values.time_of_day}
                onChange={(e) => set("time_of_day", e.target.value)}
                className="h-11 rounded-xl text-base"
              />
              {values.time_of_day && (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 rounded-xl"
                  onClick={() => set("time_of_day", "")}
                >
                  Quitar
                </Button>
              )}
            </div>
          </Field>

          <Field
            label="Días en que toca"
            hint="Todos encendidos = todos los días. Si un hábito semanal tiene días fijos (por ejemplo, las reuniones), esos días aparece en «Para hoy»."
          >
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAY_ORDER.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={isDayOn(d)}
                  onClick={() => toggleWeekday(d)}
                  className={cn(
                    "h-11 rounded-xl text-sm font-semibold transition-colors",
                    isDayOn(d) ? "text-white" : "bg-foreground/5 text-muted-foreground",
                  )}
                  style={isDayOn(d) ? { backgroundColor: color } : undefined}
                >
                  {WEEKDAY_LABELS[d]}
                </button>
              ))}
            </div>
          </Field>

          <Field
            label="Palabras clave en Google Calendar"
            htmlFor="keywords"
            hint="Separadas por coma. Se usan en la fase 5 para reconocer eventos."
          >
            <Input
              id="keywords"
              value={values.calendar_keywords}
              onChange={(e) => set("calendar_keywords", e.target.value)}
              className="h-11 rounded-xl text-base"
            />
          </Field>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>

        <DialogFooter>
          <Button variant="ghost" className="h-11 rounded-xl" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="habit-form" disabled={saving} className="h-11 rounded-xl px-6">
            {saving ? <Loader2 className="animate-spin" /> : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
