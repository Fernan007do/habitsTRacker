import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton, PageHeader } from "@/components/page-header";
import { getSyncStatus } from "@/lib/calendar-status";
import { getSession, getToday } from "@/lib/data";
import { CalendarSettings } from "./calendar-settings";
import { InstallCard } from "./install-card";
import { ReminderSettings } from "./reminder-settings";
import { SettingsPanel } from "./settings-panel";

export const metadata: Metadata = { title: "Ajustes" };

async function SettingsLoader() {
  const { supabase, profile } = await getSession();
  const today = await getToday(profile.timezone);
  const syncStatus = await getSyncStatus(supabase, profile.timezone, today);
  return (
    <SettingsPanel profile={profile}>
      <CalendarSettings initialStatus={syncStatus} />
      <ReminderSettings />
      <InstallCard />
    </SettingsPanel>
  );
}

export default function AjustesPage() {
  return (
    <>
      <PageHeader title="Ajustes" />
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <SettingsLoader />
      </Suspense>
    </>
  );
}
