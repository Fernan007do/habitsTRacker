import { createElement } from "react";
import { iconFor } from "@/lib/icons";

/** Ícono de lucide a partir del nombre guardado en la base. */
export function IconByName({ name, className }: { name: string | null | undefined; className?: string }) {
  return createElement(iconFor(name), { className });
}
