import { Suspense } from "react";
import { AchievementsProvider } from "@/components/achievements/achievements-provider";
import { CalendarAutoSync } from "@/components/calendar-auto-sync";
import { OfflineIndicator } from "@/components/offline/offline-indicator";
import { OfflineProvider } from "@/components/offline/offline-provider";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { BottomNav, SideNav } from "@/components/nav/app-nav";
import { ThemeSync } from "@/components/theme-provider";
import { getSession } from "@/lib/data";

async function ProfileTheme() {
  const { profile } = await getSession();
  return <ThemeSync theme={profile.theme} />;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <SideNav />
      <main className="pb-safe-nav min-w-0 flex-1 md:pb-10">
        <div className="pt-safe-top mx-auto w-full max-w-2xl px-4 md:px-8">
          <AchievementsProvider>
            <OfflineProvider>
              <OfflineIndicator />
              {children}
            </OfflineProvider>
          </AchievementsProvider>
        </div>
      </main>
      <BottomNav />
      <CalendarAutoSync />
      <ServiceWorkerRegister />
      <Suspense>
        <ProfileTheme />
      </Suspense>
    </div>
  );
}
