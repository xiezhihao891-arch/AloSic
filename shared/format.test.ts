import { describe, expect, it } from "vitest";
import { displayPlain, splitChemDisplay } from "./format.ts";

function subscripts(text: string): string {
  return splitChemDisplay(text)
    .map((p) => (p.sub ? `_${p.text}` : p.sup ? `^${p.text}` : p.text))
    .join("");
}

describe("splitChemDisplay", () => {
  it("subscripts common formulas", () => {
    expect(subscripts("H2O")).toBe("H_2O");
    expect(subscripts("O2")).toBe("O_2");
    expect(subscripts("CO2")).toBe("CO_2");
    expect(subscripts("H2SO4")).toBe("H_2SO_4");
    expect(subscripts("CaCO3")).toBe("CaCO_3");
    expect(subscripts("Fe3O4")).toBe("Fe_3O_4");
  });

  it("keeps surrounding exam wording intact", () => {
    expect(subscripts("A. 1 mol H2O")).toBe("A. 1 mol H_2O");
    expect(subscripts("B. 0.5 mol O2")).toBe("B. 0.5 mol O_2");
    expect(subscripts("C. 1 mol CO2")).toBe("C. 1 mol CO_2");
    expect(subscripts("D. 0.5 mol H2SO4")).toBe("D. 0.5 mol H_2SO_4");
    expect(displayPlain(splitChemDisplay("D. 0.5 mol H2SO4"))).toBe("D. 0.5 mol H2SO4");
  });

  it("does not treat question numbers or scores as formulas", () => {
    expect(subscripts("1. 下列物质")).toBe("1. 下列物质");
    expect(subscripts("每题 2 分")).toBe("每题 2 分");
    expect(subscripts("第2题")).toBe("第2题");
  });

  it("leaves unicode subscripts alone and keeps non-formula words", () => {
    expect(subscripts("H₂O 与水")).toBe("H₂O 与水");
    expect(subscripts("Hello World")).toBe("Hello World");
  });
});
