import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { ListSkeleton, PageHeader } from "@/components/page-header";
import { WeakSpotsLoader } from "./weak-spots";

export const metadata: Metadata = { title: "Mis puntos flacos" };

export default function PuntosFlacosPage() {
  return (
    <>
      <Link
        href="/dashboard"
        className="mb-2 -ml-1 inline-flex h-10 items-center gap-1 text-sm text-muted-foreground"
      >
        <ChevronLeft className="size-4" />
        Dashboard
      </Link>
      <PageHeader title="Mis puntos flacos" />
      <p className="-mt-3 mb-6 text-sm text-muted-foreground">
        Lo que se repite en tus notas de recaída. Conocerlo es la mitad del trabajo.
      </p>
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <WeakSpotsLoader />
      </Suspense>
    </>
  );
}
