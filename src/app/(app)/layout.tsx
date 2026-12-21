import { Suspense } from "react";
import { AchievementsProvider } from "@/components/achievements/achievements-provider";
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
        <div className="mx-auto w-full max-w-2xl px-4 pt-6 md:px-8 md:pt-10">
          <AchievementsProvider>{children}</AchievementsProvider>
        </div>
      </main>
      <BottomNav />
      <Suspense>
        <ProfileTheme />
      </Suspense>
    </div>
  );
}
