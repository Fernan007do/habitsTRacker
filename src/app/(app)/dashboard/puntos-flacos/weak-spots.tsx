import { ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/page-header";
import { getSession } from "@/lib/data";
import { shortDayLabel } from "@/lib/dates";
import { formatMinutes } from "@/lib/screen-time";
import { slipPatterns, type SlipInput } from "@/lib/stats/slips";
import { Section } from "../section";

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Barras horizontales simples (una sola serie, magnitud). */
function Bars({ items }: { items: { label: string; count: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-3 text-sm">
          <span className="w-28 shrink-0 truncate">{i.label}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-foreground/10">
            <span
              className="block h-full rounded-full bg-red-400/80"
              style={{ width: `${(i.count / max) * 100}%` }}
            />
          </span>
          <span className="w-6 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{i.count}</span>
        </li>
      ))}
    </ul>
  );
}

function Versus({
  title,
  slip,
  other,
  format,
}: {
  title: string;
  slip: number | null;
  other: number | null;
  format: (n: number) => string;
}) {
  return (
    <div className="rounded-xl bg-foreground/5 p-3">
      <p className="mb-2 text-xs text-muted-foreground">{title}</p>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">Días con recaída</p>
          <p className="font-semibold tabular-nums">{slip === null ? "—" : format(slip)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Resto de los días</p>
          <p className="font-semibold tabular-nums">{other === null ? "—" : format(other)}</p>
        </div>
      </div>
    </div>
  );
}

export async function WeakSpotsLoader() {
  const { supabase, profile } = await getSession();

  const [notesRes, checkinsRes, screenRes] = await Promise.all([
    supabase
      .from("slip_notes")
      .select("id, habit_log_id, occurred_at, trigger, situation, emotion, intensity, plan")
      .order("occurred_at", { ascending: false }),
    supabase.from("daily_checkins").select("date, sleep_hours").not("sleep_hours", "is", null),
    supabase.from("screen_time").select("date, minutes"),
  ]);
  if (notesRes.error || checkinsRes.error || screenRes.error) {
    throw new Error("No se pudieron cargar tus notas.");
  }
  const notes = notesRes.data;

  if (notes.length === 0) {
    return (
      <EmptyState icon={<ShieldCheck className="size-6" />} title="Todavía no hay notas">
        Cuando marques que pasó un hábito a evitar, la app te ofrece anotar qué lo disparó. Acá vas a ver los
        patrones.
      </EmptyState>
    );
  }

  const logIds = [...new Set(notes.map((n) => n.habit_log_id))];
  const { data: logs, error } = await supabase.from("habit_logs").select("id, date, habit_id").in("id", logIds);
  if (error) throw new Error("No se pudieron cargar tus notas.");
  const { data: habits } = await supabase
    .from("habits")
    .select("id, name")
    .in("id", [...new Set((logs ?? []).map((l) => l.habit_id))]);

  const logById = new Map((logs ?? []).map((l) => [l.id, l]));
  const habitName = new Map((habits ?? []).map((h) => [h.id, h.name]));

  const inputs: (SlipInput & { id: string; habit: string; situation: string | null; plan: string | null })[] = notes
    .filter((n) => logById.has(n.habit_log_id))
    .map((n) => {
      const log = logById.get(n.habit_log_id)!;
      return {
        id: n.id,
        date: log.date,
        habit: habitName.get(log.habit_id) ?? "",
        occurred_at: n.occurred_at,
        trigger: n.trigger,
        emotion: n.emotion,
        intensity: n.intensity,
        situation: n.situation,
        plan: n.plan,
      };
    });

  const sleep = new Map(checkinsRes.data.map((c) => [c.date, Number(c.sleep_hours)]));
  const screen = new Map<string, number>();
  for (const s of screenRes.data) screen.set(s.date, (screen.get(s.date) ?? 0) + s.minutes);

  const p = slipPatterns(inputs, profile.timezone, sleep, screen);
  const maxDay = Math.max(1, ...p.weekdays);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
          <p className="text-xs text-muted-foreground">Notas</p>
          <p className="text-2xl font-semibold tabular-nums">{p.total}</p>
        </div>
        <div className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
          <p className="text-xs text-muted-foreground">Intensidad promedio</p>
          <p className="text-2xl font-semibold tabular-nums">
            {p.avgIntensity ?? "—"}
            <span className="text-sm font-normal text-muted-foreground">/5</span>
          </p>
        </div>
      </div>

      {p.triggers.length > 0 && (
        <Section title="Disparadores más frecuentes">
          <Bars items={p.triggers} />
        </Section>
      )}

      {p.emotions.length > 0 && (
        <Section title="Lo que sentías">
          <Bars items={p.emotions} />
        </Section>
      )}

      <Section title="Cuándo pasa">
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs text-muted-foreground">Día de la semana</p>
            <div className="grid grid-cols-7 items-end gap-1.5" style={{ height: 96 }}>
              {ORDER.map((d) => (
                <div key={d} className="flex h-full flex-col items-center justify-end gap-1">
                  <span className="text-[10px] text-muted-foreground tabular-nums">{p.weekdays[d] || ""}</span>
                  <span
                    className="w-full rounded-t-md bg-red-400/80"
                    style={{ height: `${(p.weekdays[d] / maxDay) * 60}px`, minHeight: p.weekdays[d] ? 4 : 0 }}
                    title={`${WEEKDAYS[d]}: ${p.weekdays[d]}`}
                  />
                  <span className="text-[11px] text-muted-foreground">{WEEKDAYS[d]}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs text-muted-foreground">Franja horaria</p>
            <Bars items={p.bands} />
          </div>
        </div>
      </Section>

      <Section title="Sueño y pantallas" description="Promedios de los días con recaída contra el resto.">
        <div className="grid gap-2 sm:grid-cols-2">
          <Versus title="Horas de sueño" slip={p.sleep.slipDays} other={p.sleep.otherDays} format={(n) => `${n} h`} />
          <Versus
            title="Tiempo de pantalla"
            slip={p.screen.slipDays}
            other={p.screen.otherDays}
            format={(n) => formatMinutes(n)}
          />
        </div>
      </Section>

      <Section title="Tus notas">
        <ul className="divide-y divide-border">
          {inputs.map((n) => (
            <li key={n.id} className="space-y-1 py-3 text-sm">
              <p className="flex items-baseline justify-between gap-3">
                <span className="truncate font-medium">{n.habit}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{shortDayLabel(n.date)}</span>
              </p>
              {(n.trigger || n.emotion) && (
                <p className="text-muted-foreground">
                  {[n.trigger, n.emotion, n.intensity && `intensidad ${n.intensity}`].filter(Boolean).join(" · ")}
                </p>
              )}
              {n.situation && <p className="text-muted-foreground">{n.situation}</p>}
              {n.plan && (
                <p className="rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300">
                  Plan: {n.plan}
                </p>
              )}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
