import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton, PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/data";
import { SettingsPanel } from "./settings-panel";

export const metadata: Metadata = { title: "Ajustes" };

async function SettingsLoader() {
  const { profile } = await getSession();
  return <SettingsPanel profile={profile} />;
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
