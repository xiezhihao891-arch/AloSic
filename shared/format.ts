export interface DisplayPart {
  text: string;
  sub?: boolean;
  sup?: boolean;
}

/**
 * Split text for on-screen rendering of common chemical formulas.
 * Converts tokens like H2O, CO2, H2SO4 into parts with subscripts.
 * Does not alter the original string; callers must keep stored answers raw.
 *
 * Already-unicode-subscripted text (H₂O) is left unchanged.
 */
const FORMULA_RE =
  /(?<![A-Za-z])((?:[A-Z][a-z]?\d+)(?:[A-Z][a-z]?\d*)*|(?:[A-Z][a-z]?\d*)*(?:[A-Z][a-z]?\d+)(?:[A-Z][a-z]?\d*)*)(?![A-Za-z])/g;

const ATOM_RE = /([A-Z][a-z]?)(\d*)/g;

export function looksLikeFormula(token: string): boolean {
  return /^[A-Z][a-z]?\d/.test(token) || /[A-Z][a-z]?\d/.test(token);
}

export function splitChemDisplay(text: string): DisplayPart[] {
  if (!text) return [];
  const parts: DisplayPart[] = [];
  let last = 0;
  FORMULA_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = FORMULA_RE.exec(text))) {
    if (match.index > last) {
      parts.push({ text: text.slice(last, match.index) });
    }
    const formula = match[1] ?? match[0];
    if (!looksLikeFormula(formula)) {
      parts.push({ text: formula });
    } else {
      parts.push(...splitFormulaToken(formula));
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return mergePlain(parts);
}

function splitFormulaToken(formula: string): DisplayPart[] {
  const parts: DisplayPart[] = [];
  ATOM_RE.lastIndex = 0;
  let atom: RegExpExecArray | null;
  let consumed = 0;
  while ((atom = ATOM_RE.exec(formula))) {
    if (atom.index > consumed) parts.push({ text: formula.slice(consumed, atom.index) });
    parts.push({ text: atom[1]! });
    if (atom[2]) parts.push({ text: atom[2], sub: true });
    consumed = atom.index + atom[0].length;
  }
  if (consumed < formula.length) parts.push({ text: formula.slice(consumed) });
  return parts;
}

function mergePlain(parts: DisplayPart[]): DisplayPart[] {
  const out: DisplayPart[] = [];
  for (const part of parts) {
    const prev = out[out.length - 1];
    if (prev && !prev.sub && !prev.sup && !part.sub && !part.sup) {
      prev.text += part.text;
    } else {
      out.push({ ...part });
    }
  }
  return out;
}

/** Join parts back to a plain string (for tests). */
export function displayPlain(parts: DisplayPart[]): string {
  return parts.map((p) => p.text).join("");
}
