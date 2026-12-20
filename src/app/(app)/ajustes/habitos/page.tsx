import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { ListSkeleton, PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/data";
import { HabitsManager } from "./habits-manager";

export const metadata: Metadata = { title: "Hábitos" };

async function HabitsLoader() {
  const { supabase } = await getSession();
  const [habits, categories] = await Promise.all([
    supabase.from("habits").select("*").order("sort_order"),
    supabase.from("categories").select("*").order("sort_order"),
  ]);
  if (habits.error || categories.error) {
    throw new Error("No se pudieron cargar tus hábitos.");
  }
  return <HabitsManager initialHabits={habits.data} categories={categories.data} />;
}

export default function HabitosPage() {
  return (
    <>
      <Link
        href="/ajustes"
        className="mb-2 -ml-1 inline-flex h-10 items-center gap-1 text-sm text-muted-foreground"
      >
        <ChevronLeft className="size-4" />
        Ajustes
      </Link>
      <PageHeader title="Hábitos" />
      <Suspense fallback={<ListSkeleton />}>
        <HabitsLoader />
      </Suspense>
    </>
  );
}
