import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { EmptyState } from "@/components/page-header";
import { getSession } from "@/lib/data";
import { buildDashboard, checkinsFrom } from "@/lib/stats/dashboard";
import { loadStatsContext } from "@/lib/stats/load";
import { CheckinCharts } from "./checkin-charts";
import { Heatmap } from "./heatmap";
import { MonthComparisonList } from "./month-comparison";
import { MonthlyChart } from "./monthly-chart";
import { Section } from "./section";
import { StreaksList } from "./streaks-list";
import { SummaryCards } from "./summary-cards";
import { WeekGoals } from "./week-goals";

export async function DashboardLoader() {
  const ctx = await loadStatsContext();
  const { supabase } = await getSession();
  const { data: checkins, error } = await supabase
    .from("daily_checkins")
    .select("date, energy, mood, sleep_hours")
    .gte("date", checkinsFrom(ctx.today))
    .lte("date", ctx.today);
  if (error) throw new Error(`No se pudieron cargar tus check-ins: ${error.message}`);

  if (ctx.habits.length === 0) {
    return (
      <EmptyState icon={<LayoutDashboard className="size-6" />} title="Todavía no hay nada que mostrar">
        Creá tus hábitos en{" "}
        <Link href="/ajustes/habitos" className="underline underline-offset-4">
          Ajustes → Hábitos
        </Link>{" "}
        y empezá a tildar en Hoy.
      </EmptyState>
    );
  }

  const data = buildDashboard({ ...ctx, checkins: checkins ?? [] });
  const noHistory = ctx.logs.length === 0;
  const dayOfMonth = Number(ctx.today.slice(8, 10));

  return (
    <div className="space-y-6">
      {noHistory && (
        <p className="rounded-2xl bg-card px-4 py-3 text-sm text-muted-foreground ring-1 ring-foreground/10">
          Recién empezás: a medida que tildes hábitos en <strong className="text-foreground">Hoy</strong>, acá van a
          aparecer tus rachas, el mapa de calor y la comparación con el mes pasado.
        </p>
      )}

      <SummaryCards data={data} />

      <Section title="Metas de la semana">
        <WeekGoals goals={data.weekGoals} />
      </Section>

      <Section title="Rachas" description="Actual y récord. Las pausas y los días que no tocan no cortan.">
        <StreaksList habits={data.habits} />
      </Section>

      <Section
        title="Este mes contra el mes pasado"
        description={`Del 1 al ${dayOfMonth} de cada mes, para comparar parejo.`}
      >
        <MonthComparisonList habits={data.habits} />
      </Section>

      <Section title="Tu año" description="Cada cuadrito es un día: más intenso, más hábitos cumplidos. Tocá uno para ver el detalle.">
        <Heatmap
          weeks={data.heatmap}
          details={data.dayDetails}
          habits={data.habits.map((h) => ({ name: h.name, color: h.color }))}
        />
      </Section>

      {data.quantityHabits.length > 0 && (
        <Section title="Horas por mes">
          <MonthlyChart habits={data.quantityHabits} />
        </Section>
      )}

      <Section title="Energía, ánimo y cumplimiento" description="Últimos 30 días.">
        <CheckinCharts points={data.checkins} />
      </Section>
    </div>
  );
}
