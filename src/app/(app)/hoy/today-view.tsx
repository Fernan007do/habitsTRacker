"use client";

import { useMemo } from "react";
import { useOffline } from "@/components/offline/offline-provider";
import { todayInTz } from "@/lib/dates";
import { overlayCheckin, overlayLogs, overlayScreen } from "@/lib/offline/overlay";
import { TodayBoard } from "./today-board";

type BoardProps = React.ComponentProps<typeof TodayBoard>;

/**
 * Hoy, preparado para andar sin conexión:
 * - Muestra encima lo que cargaste y todavía no llegó al servidor.
 * - Si la copia guardada es de un día anterior (abriste la app sin señal
 *   a la mañana), pasa al día de hoy en tu zona horaria.
 */
export function TodayView({
  timezone,
  loadedAt,
  ...props
}: BoardProps & { timezone: string; loadedAt: number }) {
  const { ready, opsSince } = useOffline();

  const view = useMemo(() => {
    if (!ready) return { key: "server", props };
    // Recién después de montar: así el HTML del servidor y el del cliente coinciden.
    const localToday = todayInTz(timezone);
    const stale = localToday > props.today;
    const ops = opsSince(loadedAt);
    if (!stale && ops.length === 0) return { key: "server", props };

    const today = stale ? localToday : props.today;
    return {
      key: `offline:${today}`,
      props: {
        ...props,
        today,
        logs: overlayLogs(props.logs, ops),
        checkin: overlayCheckin(stale ? null : props.checkin, today, ops),
        screenEntries: overlayScreen(props.screenEntries, ops),
        // Los planes del calendario son del día de la copia.
        plans: stale ? [] : props.plans,
        staleFrom: stale ? props.today : null,
      } satisfies BoardProps,
    };
    // `props` es un objeto nuevo en cada render; lo que importa es si cambia algún dato.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, timezone, loadedAt, opsSince, props.today, props.logs, props.checkin, props.screenEntries, props.plans, props.habits]);

  return <TodayBoard key={view.key} {...view.props} />;
}
