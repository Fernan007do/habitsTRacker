"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ShieldAlert, X } from "lucide-react";
import { formatLongDate, shortMonthLabel } from "@/lib/dates";
import type { DayDetail } from "@/lib/stats/dashboard";
import { heatLevel, type HeatCell } from "@/lib/stats/series";
import { cn } from "@/lib/utils";

// Una sola tonalidad (verde), de suave a intensa. El 0 es gris neutro.
const LEVEL_STYLE = [
  { backgroundColor: "color-mix(in oklch, var(--foreground) 7%, transparent)" },
  { backgroundColor: "color-mix(in oklch, var(--heat) 30%, transparent)" },
  { backgroundColor: "color-mix(in oklch, var(--heat) 52%, transparent)" },
  { backgroundColor: "color-mix(in oklch, var(--heat) 76%, transparent)" },
  { backgroundColor: "var(--heat)" },
] as const;

const ROW_LABELS = ["L", "", "M", "", "V", "", ""];

export function Heatmap({
  weeks,
  details,
  habits,
}: {
  weeks: HeatCell[][];
  details: Record<string, DayDetail>;
  habits: { name: string; color: string }[];
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const today = weeks.flat().filter((c) => !c.future).at(-1)?.date;
  const [selected, setSelected] = useState<string | undefined>(today);

  // Arrancar mostrando lo más reciente (a la derecha).
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  const cell = weeks.flat().find((c) => c.date === selected);
  const detail = selected ? details[selected] : undefined;

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5">
        <div className="grid shrink-0 grid-rows-[repeat(8,14px)] gap-[3px] pt-px text-[10px] leading-[14px] text-muted-foreground">
          <span />
          {ROW_LABELS.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </div>
        <div ref={scroller} className="overflow-x-auto pb-1">
          <div className="flex w-max gap-[3px]">
            {weeks.map((week, w) => {
              const monthStart = week.find((c) => c.date.endsWith("-01"));
              return (
                <div key={week[0].date} className="grid grid-rows-[repeat(8,14px)] gap-[3px]">
                  <span className="relative text-[10px] leading-[14px] text-muted-foreground">
                    {(monthStart || w === 0) && (
                      <span className="absolute left-0 whitespace-nowrap">
                        {shortMonthLabel((monthStart ?? week[0]).date)}
                      </span>
                    )}
                  </span>
                  {week.map((c) =>
                    c.future ? (
                      <span key={c.date} className="size-3.5" />
                    ) : (
                      <button
                        key={c.date}
                        type="button"
                        onClick={() => setSelected(c.date)}
                        title={`${c.date}: ${c.total ? `${c.done}/${c.total}` : "sin hábitos"}`}
                        aria-label={`${formatLongDate(c.date)}: ${c.done} de ${c.total}`}
                        aria-pressed={selected === c.date}
                        className={cn(
                          "size-3.5 rounded-[3px] transition-transform hover:scale-125",
                          selected === c.date && "ring-2 ring-foreground ring-offset-1 ring-offset-card",
                        )}
                        style={LEVEL_STYLE[heatLevel(c.ratio)]}
                      />
                    ),
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
        menos
        {LEVEL_STYLE.map((s, i) => (
          <span key={i} className="size-3 rounded-[3px]" style={s} />
        ))}
        más
      </div>

      {cell && (
        <div className="rounded-xl bg-foreground/5 p-3">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium first-letter:uppercase">{formatLongDate(cell.date)}</p>
            <p className="text-sm font-semibold tabular-nums">
              {cell.total ? `${cell.done}/${cell.total} · ${Math.round((cell.ratio ?? 0) * 100)}%` : "—"}
            </p>
          </div>
          {detail ? (
            <ul className="space-y-1 text-sm">
              {detail.done.map((i) => (
                <li key={`d${i}`} className="flex items-center gap-2">
                  <Check className="size-4 text-emerald-500" aria-label="Cumplido" />
                  <span className="truncate">{habits[i].name}</span>
                </li>
              ))}
              {detail.missed.map((i) => (
                <li key={`m${i}`} className="flex items-center gap-2 text-muted-foreground">
                  <X className="size-4" aria-label="No cumplido" />
                  <span className="truncate">{habits[i].name}</span>
                </li>
              ))}
              {detail.occurred.map((i) => (
                <li key={`o${i}`} className="flex items-center gap-2 text-red-400">
                  <ShieldAlert className="size-4" aria-label="Pasó" />
                  <span className="truncate">{habits[i].name}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Sin registros ese día.</p>
          )}
        </div>
      )}
    </div>
  );
}
