// =============================================================================
// Demo — numeri casuali ripetibili (fase 4, ADR117)
// =============================================================================
// Stesso seme, stessa sequenza: la demo di un settore esce sempre uguale, a
// parità di giorno (decisione dell'utente: "sempre uguale tranne le date").
// Generatore mulberry32: piccolo, veloce, abbastanza vario per dati di prova.
// =============================================================================

export interface Casuale {
  /** Numero in [0, 1) */
  numero(): number;
  /** Intero fra a e b compresi */
  tra(a: number, b: number): number;
  /** n più o meno `percento` (0,16 = ±16%), arrotondato all'intero */
  circa(n: number, percento?: number): number;
  /** n più o meno `percento`, senza arrotondare */
  varia(n: number, percento: number): number;
  /** Vero con probabilità p */
  vero(p: number): boolean;
  /** Un elemento della lista */
  scegli<T>(lista: readonly T[]): T;
}

export function creaCasuale(seme: number): Casuale {
  let s = seme | 0;
  const numero = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const varia = (n: number, percento: number) => n * (1 + (numero() * 2 - 1) * percento);
  return {
    numero,
    tra: (a, b) => a + Math.floor(numero() * (b - a + 1)),
    circa: (n, percento = 0.16) => Math.round(varia(n, percento)),
    varia,
    vero: p => numero() < p,
    scegli: lista => lista[Math.floor(numero() * lista.length)],
  };
}

/**
 * Un seme per una voce (es. 'sway1|Tagliando'): ogni storia ha i suoi numeri,
 * indipendenti dall'ordine in cui il database restituisce le righe (FNV-1a)
 */
export function semeDi(base: number, voce: string): number {
  let h = (2166136261 ^ base) >>> 0;
  for (let i = 0; i < voce.length; i++) h = Math.imul(h ^ voce.charCodeAt(i), 16777619) >>> 0;
  return h | 0;
}

/** Arrotondato al centesimo */
export const centesimi = (x: number): number => Math.round(x * 100) / 100;
