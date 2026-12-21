"use client";

import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { useEffect } from "react";
import type { Theme } from "@/lib/supabase/types";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      themes={["dark", "light"]}
      disableTransitionOnChange
    >
      <ThemeColorSync />
      {children}
    </NextThemesProvider>
  );
}

/**
 * En un dispositivo nuevo (sin tema elegido todavía) aplica el del perfil.
 * Si ya elegiste uno acá, manda ese: así una página vieja (caché, sin conexión)
 * no te pisa el tema que acabás de cambiar.
 */
export function ThemeSync({ theme }: { theme: Theme }) {
  const { setTheme } = useTheme();
  useEffect(() => {
    if (!localStorage.getItem("theme")) setTheme(theme);
  }, [theme, setTheme]);
  return null;
}

/** La barra del navegador / del sistema acompaña al tema de la app, no al del celular. */
export function ThemeColorSync() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    if (!resolvedTheme) return;
    const color = resolvedTheme === "dark" ? "#030303" : "#ffffff";
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", color));
  }, [resolvedTheme]);
  return null;
}
