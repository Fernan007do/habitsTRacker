"use client";

import { useAchievements } from "@/components/achievements/achievements-provider";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const EMOTIONS = ["Aburrimiento", "Ansiedad", "Cansancio", "Estrés", "Soledad", "Tristeza", "Enojo", "Frustración"];

function Chips({ options, value, onPick }: { options: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onPick(value === o ? "" : o)}
          className={cn(
            "h-9 rounded-full px-3 text-sm transition-colors",
            value === o ? "bg-foreground text-background" : "bg-foreground/5 text-muted-foreground",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** "HH:MM" de ahora, en el reloj del dispositivo. */
function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * Nota de recaída: se abre al marcar que pasó un hábito a evitar.
 * Todo es opcional; la idea es aprender, no castigarse.
 */
export function SlipNoteDialog({
  habit,
  date,
  recentTriggers,
  onClose,
}: {
  habit: { id: string; name: string } | null;
  date: string;
  recentTriggers: string[];
  onClose: () => void;
}) {
  const [trigger, setTrigger] = useState("");
  const { requestCheck } = useAchievements();
  const [situation, setSituation] = useState("");
  const [emotion, setEmotion] = useState("");
  const [intensity, setIntensity] = useState<number | null>(null);
  const [plan, setPlan] = useState("");
  const [time, setTime] = useState(nowTime);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!habit) return;
    setSaving(true);
    const supabase = createClient();
    const { data: log } = await supabase
      .from("habit_logs")
      .select("id")
      .eq("habit_id", habit.id)
      .eq("date", date)
      .maybeSingle();
    if (!log) {
      setSaving(false);
      toast.error("No encontré el registro de hoy. Probá de nuevo en un segundo.");
      return;
    }
    // La hora se interpreta en el reloj del dispositivo (que está en tu zona).
    const [hh, mm] = time.split(":").map(Number);
    const [y, m, d] = date.split("-").map(Number);
    const occurredAt = new Date(y, m - 1, d, hh || 0, mm || 0).toISOString();

    const { error } = await supabase.from("slip_notes").insert({
      habit_log_id: log.id,
      occurred_at: occurredAt,
      trigger: trigger.trim() || null,
      situation: situation.trim() || null,
      emotion: emotion.trim() || null,
      intensity,
      plan: plan.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast.error("No se pudo guardar la nota.");
      return;
    }
    toast.success("Nota guardada. Bien por mirarlo de frente.");
    requestCheck();
    onClose();
  }

  return (
    <Dialog open={habit !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nota de recaída</DialogTitle>
          <DialogDescription>
            {habit?.name}. Todo es opcional: sirve para encontrar patrones, no para culparte.
          </DialogDescription>
        </DialogHeader>

        <form id="slip-form" onSubmit={save} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="slip-trigger">¿Qué lo disparó?</Label>
            <Input
              id="slip-trigger"
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              placeholder="Ej.: celular en la cama"
              className="h-11 rounded-xl text-base"
            />
            {recentTriggers.length > 0 && (
              <Chips options={recentTriggers.slice(0, 6)} value={trigger} onPick={setTrigger} />
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="slip-situation">Situación</Label>
            <Input
              id="slip-situation"
              value={situation}
              onChange={(e) => setSituation(e.target.value)}
              placeholder="Dónde, con quién"
              className="h-11 rounded-xl text-base"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="slip-time">¿A qué hora?</Label>
            <Input
              id="slip-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="h-11 rounded-xl text-base"
            />
          </div>

          <div className="space-y-2">
            <Label>¿Qué sentías?</Label>
            <Chips options={EMOTIONS} value={emotion} onPick={setEmotion} />
          </div>

          <div className="space-y-2">
            <Label>Intensidad de las ganas</Label>
            <div role="radiogroup" aria-label="Intensidad" className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={intensity === n}
                  onClick={() => setIntensity(intensity === n ? null : n)}
                  className={cn(
                    "h-11 rounded-xl font-semibold transition-colors",
                    intensity === n ? "bg-foreground text-background" : "bg-foreground/5 text-muted-foreground",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="slip-plan">¿Qué vas a hacer distinto la próxima vez?</Label>
            <Textarea
              id="slip-plan"
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
              placeholder="Ej.: dejar el celular cargando fuera del cuarto"
              className="min-h-20 rounded-xl text-base"
            />
          </div>
        </form>

        <DialogFooter>
          <Button variant="ghost" className="h-11 rounded-xl" onClick={onClose}>
            Ahora no
          </Button>
          <Button type="submit" form="slip-form" disabled={saving} className="h-11 rounded-xl px-6">
            {saving ? <Loader2 className="animate-spin" /> : "Guardar nota"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
