"use client";

import { useAchievements } from "@/components/achievements/achievements-provider";
import { useState } from "react";
import { ChevronDown, Loader2, MonitorSmartphone, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addDays } from "@/lib/dates";
import { formatMinutes, overLimit, screenHabitLog, type Entry, type PlatformLite } from "@/lib/screen-time";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/**
 * Carga diaria del tiempo de pantalla. Por defecto pide AYER (el día ya terminó).
 * Al guardar, actualiza solo el hábito automático "Pantallas bajo control".
 */
export function ScreenTimeCard({
  today,
  platforms,
  initialEntries,
  autoHabitId,
}: {
  today: string;
  platforms: PlatformLite[];
  initialEntries: Entry[];
  autoHabitId: string | null;
}) {
  const yesterday = addDays(today, -1);
  const [entries, setEntries] = useState(initialEntries);
  const { requestCheck } = useAchievements();
  const hasDay = (d: string) => entries.some((e) => e.date === d);
  const [day, setDay] = useState(hasDay(yesterday) ? today : yesterday);
  const [open, setOpen] = useState(!hasDay(yesterday));
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(() => valuesFor(day));

  function valuesFor(d: string) {
    return Object.fromEntries(
      platforms.map((p) => [p.id, entries.find((e) => e.date === d && e.platform_id === p.id)?.minutes.toString() ?? ""]),
    );
  }

  function pickDay(d: string) {
    setDay(d);
    setValues(valuesFor(d));
  }

  const dayEntries = (d: string) => entries.filter((e) => e.date === d);
  const yesterdayOver = overLimit(dayEntries(yesterday), platforms);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const rows: Entry[] = [];
    for (const p of platforms) {
      const raw = values[p.id]?.trim();
      if (!raw) continue;
      const n = Math.round(Number(raw.replace(",", ".")));
      if (!Number.isFinite(n) || n < 0) {
        toast.error(`Revisá los minutos de ${p.name}.`);
        return;
      }
      rows.push({ date: day, platform_id: p.id, minutes: n });
    }
    if (rows.length === 0) {
      toast.error("Cargá al menos una plataforma (0 también vale).");
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("screen_time")
      .upsert(rows, { onConflict: "user_id,date,platform_id" });
    if (error) {
      setSaving(false);
      toast.error("No se pudo guardar el tiempo de pantalla.");
      return;
    }

    const merged = [...entries.filter((x) => !(x.date === day && rows.some((r) => r.platform_id === x.platform_id))), ...rows];
    setEntries(merged);

    if (autoHabitId) {
      const log = screenHabitLog(merged.filter((x) => x.date === day), platforms);
      const { error: logError } = await supabase
        .from("habit_logs")
        .upsert(
          { habit_id: autoHabitId, date: day, status: log.status, value: log.value, source: "manual" },
          { onConflict: "habit_id,date" },
        );
      if (logError) toast.error("Se guardaron los minutos, pero no el hábito de pantallas.");
    }
    setSaving(false);
    requestCheck();

    const over = overLimit(merged.filter((x) => x.date === day), platforms);
    if (over.length) toast(`Te pasaste en ${over.map((p) => p.name).join(", ")}. Mañana se recupera.`);
    else toast.success("¡Bajo control! 🎉");
    if (day === yesterday) setOpen(false);
  }

  const total = (d: string) => dayEntries(d).reduce((s, x) => s + x.minutes, 0);

  return (
    <section className="rounded-2xl bg-card ring-1 ring-foreground/10">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            !hasDay(yesterday)
              ? "bg-foreground/5 text-muted-foreground"
              : yesterdayOver.length
                ? "bg-red-500/15 text-red-400"
                : "bg-emerald-500/15 text-emerald-400",
          )}
        >
          {!hasDay(yesterday) ? (
            <MonitorSmartphone className="size-5" />
          ) : yesterdayOver.length ? (
            <ShieldAlert className="size-5" />
          ) : (
            <ShieldCheck className="size-5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {hasDay(yesterday) ? "Pantallas de ayer" : "¿Cuánta pantalla usaste ayer?"}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {!hasDay(yesterday)
              ? "Mirá el tiempo de uso del celular y cargalo"
              : yesterdayOver.length
                ? `${formatMinutes(total(yesterday))} · te pasaste en ${yesterdayOver.map((p) => p.name).join(", ")}`
                : `${formatMinutes(total(yesterday))} · bajo control`}
          </span>
        </span>
        <ChevronDown className={cn("size-5 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <form onSubmit={save} className="space-y-4 border-t border-border px-4 pt-4 pb-4">
          <div role="radiogroup" aria-label="Día" className="grid grid-cols-2 gap-1 rounded-xl bg-foreground/5 p-1">
            {[
              { d: yesterday, label: "Ayer" },
              { d: today, label: "Hoy (hasta ahora)" },
            ].map(({ d, label }) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={day === d}
                onClick={() => pickDay(d)}
                className={cn(
                  "h-10 rounded-lg text-sm font-medium",
                  day === d ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {platforms.length === 0 ? (
            <p className="text-sm text-muted-foreground">Agregá plataformas en Ajustes → Plataformas.</p>
          ) : (
            <ul className="space-y-2">
              {platforms.map((p) => {
                const n = Number(values[p.id]);
                const over = p.daily_limit_minutes != null && values[p.id] !== "" && n > p.daily_limit_minutes;
                return (
                  <li key={p.id} className="flex items-center gap-3">
                    <label htmlFor={`st-${p.id}`} className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{p.name}</span>
                      <span className={cn("block text-xs", over ? "text-red-400" : "text-muted-foreground")}>
                        {p.daily_limit_minutes != null ? `Límite ${formatMinutes(p.daily_limit_minutes)}` : "Sin límite"}
                        {over && " · te pasaste"}
                      </span>
                    </label>
                    <div className="relative w-28 shrink-0">
                      <Input
                        id={`st-${p.id}`}
                        inputMode="numeric"
                        placeholder="0"
                        value={values[p.id] ?? ""}
                        onChange={(e) => setValues({ ...values, [p.id]: e.target.value })}
                        className={cn("h-11 rounded-xl pr-11 text-right text-base", over && "border-red-500/60")}
                      />
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                        min
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <Button type="submit" disabled={saving || platforms.length === 0} className="h-12 w-full rounded-xl text-base">
            {saving ? <Loader2 className="animate-spin" /> : "Guardar"}
          </Button>
        </form>
      )}
    </section>
  );
}
