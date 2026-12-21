"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  CalendarOff,
  ChevronRight,
  Globe,
  MonitorSmartphone,
  ListChecks,
  LogOut,
  Moon,
} from "lucide-react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/native-select";
import { Switch } from "@/components/ui/switch";
import { TIMEZONE_OPTIONS } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import type { Profile, Theme } from "@/lib/supabase/types";

function Row({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-16 items-center gap-3 px-4 py-3">{children}</div>
  );
}

export function SettingsPanel({
  profile,
  children,
}: {
  profile: Profile;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [timezone, setTimezone] = useState(profile.timezone);
  const isDark = (resolvedTheme ?? profile.theme) === "dark";

  async function saveProfile(
    patch: Partial<Pick<Profile, "theme" | "timezone">>,
  ) {
    const { error } = await createClient()
      .from("profiles")
      .update(patch)
      .eq("id", profile.id);
    if (error) {
      toast.error("No se pudo guardar el ajuste.");
      return false;
    }
    return true;
  }

  // El cambio es instantáneo (solo cambia la clase del <html>); el guardado en
  // el perfil va de fondo y no recarga la página. Si tocás varias veces seguidas,
  // solo el último guardado puede deshacer el cambio si falla.
  const themeSave = useRef(0);
  async function onThemeChange(dark: boolean) {
    const theme: Theme = dark ? "dark" : "light";
    const previous: Theme = isDark ? "dark" : "light";
    setTheme(theme);
    const id = ++themeSave.current;
    const ok = await saveProfile({ theme });
    if (!ok && id === themeSave.current) setTheme(previous);
  }

  async function onTimezoneChange(tz: string) {
    const previous = timezone;
    setTimezone(tz);
    if (await saveProfile({ timezone: tz })) {
      toast.success("Zona horaria actualizada.");
      router.refresh();
    } else {
      setTimezone(previous);
    }
  }

  async function logout() {
    await createClient().auth.signOut();
    // Borra la copia de tus datos que quedó guardada para usar sin conexión.
    navigator.serviceWorker?.controller?.postMessage({ type: "clear" });
    router.replace("/login");
    router.refresh();
  }

  const tzOptions = TIMEZONE_OPTIONS.some((o) => o.value === timezone)
    ? TIMEZONE_OPTIONS
    : [...TIMEZONE_OPTIONS, { value: timezone, label: timezone }];

  return (
    <div className="space-y-6">
      <section className="divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
        <Link
          href="/ajustes/habitos"
          className="block transition-colors hover:bg-foreground/5"
        >
          <Row>
            <ListChecks className="size-5 text-muted-foreground" />
            <span className="flex-1 font-medium">Hábitos</span>
            <ChevronRight className="size-5 text-muted-foreground" />
          </Row>
        </Link>
        <Link
          href="/ajustes/plataformas"
          className="block transition-colors hover:bg-foreground/5"
        >
          <Row>
            <MonitorSmartphone className="size-5 text-muted-foreground" />
            <span className="flex-1 font-medium">Plataformas y límites</span>
            <ChevronRight className="size-5 text-muted-foreground" />
          </Row>
        </Link>
        <Link
          href="/ajustes/pausas"
          className="block transition-colors hover:bg-foreground/5"
        >
          <Row>
            <CalendarOff className="size-5 text-muted-foreground" />
            <span className="flex-1 font-medium">Pausas</span>
            <ChevronRight className="size-5 text-muted-foreground" />
          </Row>
        </Link>
      </section>

      <section className="divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
        <Row>
          <Moon className="size-5 text-muted-foreground" />
          <label htmlFor="theme" className="flex-1 font-medium">
            Tema oscuro
          </label>
          <Switch
            id="theme"
            checked={isDark}
            onCheckedChange={(v) => void onThemeChange(v)}
          />
        </Row>
        <Row>
          <Globe className="size-5 text-muted-foreground" />
          <label htmlFor="tz" className="flex-1">
            <span className="block font-medium">Zona horaria</span>
            <span className="block text-xs text-muted-foreground">
              Define cuándo empieza tu &quot;hoy&quot;.
            </span>
          </label>
          <NativeSelect
            id="tz"
            value={timezone}
            onChange={(e) => void onTimezoneChange(e.target.value)}
            className="max-w-44"
          >
            {tzOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </Row>
      </section>

      {children}

      <button
        type="button"
        onClick={() => void logout()}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-card font-medium text-red-400 ring-1 ring-foreground/10 transition-colors hover:bg-red-500/10"
      >
        <LogOut className="size-5" />
        Cerrar sesión
      </button>
    </div>
  );
}
