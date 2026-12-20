import type { Metadata } from "next";
import { FolderKanban } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Proyectos" };

export default function ProyectosPage() {
  return (
    <>
      <PageHeader title="Proyectos" />
      <EmptyState icon={<FolderKanban className="size-6" />} title="Próximamente">
        Tus proyectos con fecha límite y el ritmo necesario llegan en la fase 3.
      </EmptyState>
    </>
  );
}
