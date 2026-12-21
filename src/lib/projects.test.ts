import { describe, expect, it } from "vitest";
import { needsAttention, paceSentence, projectPace } from "./projects";

const pasto = {
  start_date: "2026-12-01",
  deadline: "2027-01-10",
  total_units: 5000,
  status: "active" as const,
};

describe("projectPace", () => {
  it("ritmo necesario: 1800 m² en 6 días → 300 m²/día", () => {
    // Del 5 al 10 de enero inclusive son 6 días.
    const p = projectPace(pasto, 3200, "2027-01-05");
    expect(p).toMatchObject({ remaining: 1800, daysLeft: 6, perDay: 300 });
    expect(paceSentence(p, "m²")).toBe("Te faltan 1.800 m² en 6 días → 300 m²/día");
  });

  it("el día de la fecha límite queda 1 día ('hoy')", () => {
    const p = projectPace(pasto, 4900, "2027-01-10");
    expect(p.daysLeft).toBe(1);
    expect(paceSentence(p, "m²")).toBe("Te faltan 100 m² hoy → 100 m²/día");
  });

  it("semáforo: en tiempo si lleva lo esperado, atrasado si no", () => {
    // 41 días en total; al 21/12 pasaron 20 → se esperan ~2439 m².
    expect(projectPace(pasto, 2500, "2026-12-21").health).toBe("on_track");
    expect(projectPace(pasto, 1000, "2026-12-21").health).toBe("behind");
  });

  it("vencido si pasó la fecha y falta", () => {
    const p = projectPace(pasto, 4000, "2027-01-12");
    expect(p).toMatchObject({ health: "overdue", daysLeft: -1 });
    expect(paceSentence(p, "m²")).toBe("Venció hace 2 días · faltan 1.000 m²");
  });

  it("cumplido al llegar al total, aunque siga 'active'", () => {
    expect(projectPace(pasto, 5000, "2026-12-30").health).toBe("done");
  });

  it("sin total (listas de territorios recién creadas)", () => {
    expect(projectPace({ ...pasto, total_units: null }, 3, "2026-12-20").health).toBe("no_total");
  });

  it("cruza fin de mes y febrero bisiesto", () => {
    const p = projectPace(
      { start_date: "2028-02-20", deadline: "2028-03-01", total_units: 100, status: "active" },
      0,
      "2028-02-28",
    );
    expect(p.daysLeft).toBe(3); // 28, 29 y 1
    expect(p.perDay).toBe(33.34);
  });

  it("banner: vence en ≤ 7 días o viene mal", () => {
    expect(needsAttention(projectPace(pasto, 4900, "2027-01-05"))).toBe(true); // 6 días
    expect(needsAttention(projectPace(pasto, 2500, "2026-12-21"))).toBe(false); // en tiempo, lejos
    expect(needsAttention(projectPace(pasto, 1000, "2026-12-21"))).toBe(true); // atrasado
    expect(needsAttention(projectPace(pasto, 5000, "2027-01-05"))).toBe(false); // cumplido
  });
});
