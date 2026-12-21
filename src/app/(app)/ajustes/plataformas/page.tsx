import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { ListSkeleton, PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/data";
import { PlatformsManager } from "./platforms-manager";

export const metadata: Metadata = { title: "Plataformas" };

async function PlatformsLoader() {
  const { supabase } = await getSession();
  const { data, error } = await supabase.from("platforms").select("*").order("sort_order");
  if (error) throw new Error("No se pudieron cargar tus plataformas.");
  return <PlatformsManager initial={data} />;
}

export default function PlataformasPage() {
  return (
    <>
      <Link
        href="/ajustes"
        className="mb-2 -ml-1 inline-flex h-10 items-center gap-1 text-sm text-muted-foreground"
      >
        <ChevronLeft className="size-4" />
        Ajustes
      </Link>
      <PageHeader title="Plataformas" />
      <p className="-mt-3 mb-6 text-sm text-muted-foreground">
        Límite diario de cada una. Pasarte en cualquiera cuenta como falla en «Pantallas bajo control».
      </p>
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <PlatformsLoader />
      </Suspense>
    </>
  );
}
