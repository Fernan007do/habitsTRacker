import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/page-header";
import { TodayLoader } from "./today-loader";

export const metadata: Metadata = { title: "Hoy" };

export default function HoyPage() {
  return (
    <Suspense
      fallback={
        <>
          <div className="mb-6 h-24 animate-pulse rounded-2xl bg-card" />
          <ListSkeleton />
        </>
      }
    >
      <TodayLoader />
    </Suspense>
  );
}
