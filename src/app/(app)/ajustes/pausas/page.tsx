import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { ListSkeleton, PageHeader } from "@/components/page-header";
import { getSession, getToday } from "@/lib/data";
import { PausesManager } from "./pauses-manager";

export const metadata: Metadata = { title: "Pausas" };

async function PausesLoader() {
  const { supabase, profile } = await getSession();
  const [pauses, habits] = await Promise.all([
    supabase.from("pauses").select("*").order("start_date", { ascending: false }),
    supabase.from("habits").select("id, name").is("archived_at", null).order("sort_order"),
  ]);
  if (pauses.error || habits.error) throw new Error("No se pudieron cargar tus pausas.");
  return (
    <PausesManager
      initialPauses={pauses.data}
      habits={habits.data}
      today={await getToday(profile.timezone)}
    />
  );
}

export default function PausasPage() {
  return (
    <>
      <Link
        href="/ajustes"
        className="mb-2 -ml-1 inline-flex h-10 items-center gap-1 text-sm text-muted-foreground"
      >
        <ChevronLeft className="size-4" />
        Ajustes
      </Link>
      <PageHeader title="Pausas" />
      <p className="-mt-3 mb-6 text-sm text-muted-foreground">
        Vacaciones, la mudanza, una enfermedad: los días en pausa no cuentan y no cortan las rachas.
      </p>
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <PausesLoader />
      </Suspense>
    </>
  );
}
