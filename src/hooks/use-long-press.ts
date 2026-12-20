"use client";

import { useRef } from "react";

/**
 * Tocar = onTap. Mantener presionado (~450 ms) = onLongPress.
 * Funciona con dedo, mouse y teclado (Enter/Espacio = tap).
 */
export function useLongPress({
  onTap,
  onLongPress,
  delay = 450,
}: {
  onTap: (e: React.MouseEvent) => void;
  onLongPress?: (e: { clientX: number; clientY: number }) => void;
  delay?: number;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const start = useRef({ x: 0, y: 0 });

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  return {
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false;
      if (!onLongPress || e.button !== 0) return;
      start.current = { x: e.clientX, y: e.clientY };
      const point = { clientX: e.clientX, clientY: e.clientY };
      timer.current = setTimeout(() => {
        fired.current = true;
        navigator.vibrate?.(15);
        onLongPress(point);
      }, delay);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (
        Math.abs(e.clientX - start.current.x) > 10 ||
        Math.abs(e.clientY - start.current.y) > 10
      ) {
        clear(); // está scrolleando, no presionando
      }
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: React.MouseEvent) => {
      if (onLongPress) e.preventDefault();
    },
    onClick: (e: React.MouseEvent) => {
      if (fired.current) {
        fired.current = false;
        return;
      }
      onTap(e);
    },
  };
}
