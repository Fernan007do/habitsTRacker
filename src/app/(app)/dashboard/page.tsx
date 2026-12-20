import type { Metadata } from "next";
import { LayoutDashboard } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" />
      <EmptyState icon={<LayoutDashboard className="size-6" />} title="Próximamente">
        Rachas, nivel, mapa de calor y comparación con el mes pasado llegan en la fase 2.
      </EmptyState>
    </>
  );
}
