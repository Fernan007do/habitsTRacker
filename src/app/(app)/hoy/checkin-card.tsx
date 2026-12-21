"use client";

import { useAchievements } from "@/components/achievements/achievements-provider";
import { useRef, useState } from "react";
import { BatteryMedium, ChevronDown, Moon, Smile } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import type { DailyCheckin } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

type Values = Pick<DailyCheckin, "energy" | "mood" | "sleep_hours" | "note">;

const MOODS = ["😞", "😕", "😐", "🙂", "😄"];

function Scale({
  label,
  icon,
  value,
  onChange,
  faces,
}: {
  label: string;
  icon: React.ReactNode;
  value: number | null;
  onChange: (v: number | null) => void;
  faces?: string[];
}) {
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        {icon}
        {label}
      </p>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${label} ${n} de 5`}
            onClick={() => onChange(value === n ? null : n)}
            className={cn(
              "h-12 rounded-xl text-base font-semibold transition-colors",
              value === n ? "bg-foreground text-background" : "bg-foreground/5 text-muted-foreground",
            )}
          >
            {faces ? faces[n - 1] : n}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Check-in diario opcional: energía, ánimo, sueño y una nota. Guarda solo. */
export function CheckinCard({ today, initial }: { today: string; initial: Values | null }) {
  const [values, setValues] = useState<Values>(
    initial ?? { energy: null, mood: null, sleep_hours: null, note: null },
  );
  const [open, setOpen] = useState(!initial);
  const [sleepText, setSleepText] = useState(initial?.sleep_hours?.toString() ?? "");
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef(Promise.resolve());
  const { requestCheck } = useAchievements();

  const save = (next: Values) => {
    setValues(next);
    queue.current = queue.current.then(async () => {
      const { error } = await createClient()
        .from("daily_checkins")
        .upsert({ date: today, ...next }, { onConflict: "user_id,date" });
      if (error) toast.error("No se pudo guardar el check-in.");
      else requestCheck();
    });
  };

  const set = <K extends keyof Values>(k: K, v: Values[K]) => save({ ...values, [k]: v });

  const filled = values.energy !== null || values.mood !== null || values.sleep_hours !== null;
  const summary = [
    values.energy !== null && `energía ${values.energy}`,
    values.mood !== null && `ánimo ${MOODS[values.mood - 1]}`,
    values.sleep_hours !== null && `${values.sleep_hours} h de sueño`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className="rounded-2xl bg-card ring-1 ring-foreground/10">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span className="flex-1">
          <span className="block font-medium">{filled ? "Check-in de hoy ✓" : "¿Cómo estás hoy?"}</span>
          <span className="block text-xs text-muted-foreground">
            {filled ? summary : "Opcional · energía, ánimo y sueño"}
          </span>
        </span>
        <ChevronDown className={cn("size-5 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="space-y-5 border-t border-border px-4 pt-4 pb-4">
          <Scale
            label="Energía"
            icon={<BatteryMedium className="size-4 text-muted-foreground" />}
            value={values.energy}
            onChange={(v) => set("energy", v)}
          />
          <Scale
            label="Ánimo"
            icon={<Smile className="size-4 text-muted-foreground" />}
            value={values.mood}
            onChange={(v) => set("mood", v)}
            faces={MOODS}
          />
          <div className="space-y-2">
            <label htmlFor="sleep" className="flex items-center gap-1.5 text-sm font-medium">
              <Moon className="size-4 text-muted-foreground" />
              Horas de sueño
            </label>
            <Input
              id="sleep"
              inputMode="decimal"
              placeholder="Ej.: 7,5"
              value={sleepText}
              onChange={(e) => setSleepText(e.target.value)}
              onBlur={() => {
                const raw = sleepText.trim().replace(",", ".");
                if (raw === "") return set("sleep_hours", null);
                const n = Number(raw);
                if (!Number.isFinite(n) || n < 0 || n > 24) {
                  toast.error("Poné un número de horas entre 0 y 24.");
                  return;
                }
                set("sleep_hours", n);
              }}
              className="h-12 rounded-xl text-base"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="note" className="text-sm font-medium">
              Nota
            </label>
            <Textarea
              id="note"
              placeholder="Algo para acordarte de hoy (opcional)"
              defaultValue={values.note ?? ""}
              onChange={(e) => {
                const note = e.target.value;
                if (noteTimer.current) clearTimeout(noteTimer.current);
                noteTimer.current = setTimeout(() => set("note", note.trim() || null), 800);
              }}
              className="min-h-20 rounded-xl text-base"
            />
          </div>
        </div>
      )}
    </section>
  );
}
