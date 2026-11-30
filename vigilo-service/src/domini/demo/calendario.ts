// =============================================================================
// Demo — il calendario della demo, tutto relativo a oggi (fase 4, ADR117)
// =============================================================================
// Nessuna data fissa nelle definizioni dei settori: l'inizio è il primo del
// mese di "oggi meno N mesi" (VIGILO_DEMO_MESI), le scadenze lontane sono
// "oggi più N giorni", le immatricolazioni "N anni fa, a quel mese e giorno".
// Così la demo resta fresca ogni volta che si ricrea. Regole pure.
// =============================================================================
import { aggiungiGiorni, aggiungiMesi, differenzaGiorni, giorniNelMese, giorno, parti, type Giorno } from '../../regole';
import type { Casuale } from './casuale';

export interface Calendario {
  readonly oggi: Giorno;
  /** Primo giorno della storia della demo */
  readonly inizio: Giorno;
  /** Giorni dall'inizio a oggi */
  readonly durata: number;
  /** Oggi più n giorni (n negativo: nel passato) */
  daOggi(n: number): Giorno;
  /** L'inizio più n giorni */
  dopoInizio(n: number): Giorno;
  /** Il punto del periodo a quella frazione (0 = inizio, 1 = oggi) */
  frazione(f: number): Giorno;
  /** Il giorno g più n giorni */
  giorni(g: Giorno, n: number): Giorno;
  /** Il giorno g più n mesi (fine mese rispettata) */
  mesi(g: Giorno, n: number): Giorno;
  /** "anni fa", a quel mese e giorno (es. un'immatricolazione) */
  annoFa(anni: number, mese: number, giornoDelMese: number): Giorno;
  /** Il più presto fra due giorni */
  primo(a: Giorno, b: Giorno): Giorno;
}

export function creaCalendario(oggi: Giorno, mesiDiStoria: number): Calendario {
  const [a, m] = parti(aggiungiMesi(oggi, -mesiDiStoria));
  const inizio = giorno(a, m, 1);
  const durata = differenzaGiorni(inizio, oggi);
  const annoOggi = parti(oggi)[0];
  return {
    oggi,
    inizio,
    durata,
    daOggi: n => aggiungiGiorni(oggi, n),
    dopoInizio: n => aggiungiGiorni(inizio, n),
    frazione: f => aggiungiGiorni(inizio, Math.round(durata * Math.min(1, Math.max(0, f)))),
    giorni: aggiungiGiorni,
    mesi: (g, n) => aggiungiMesi(g, n),
    annoFa: (anni, mese, gg) => giorno(annoOggi - anni, mese, Math.min(gg, giorniNelMese(annoOggi - anni, mese))),
    primo: (x, y) => (x < y ? x : y),
  };
}

// --- uso di un mezzo nel tempo (km o ore motore) ----------------------------------

/** Tappe mensili [giorno, uso cumulato]: da un mese prima dell'inizio fino a dopo oggi */
export type CurvaUso = readonly (readonly [Giorno, number])[];

/** Pesi dei 12 mesi (gennaio…dicembre) riportati a media 1; senza: tutti 1 */
export function pesiStagione(stagione?: readonly number[]): number[] {
  if (!stagione || stagione.length !== 12) return Array(12).fill(1);
  const media = stagione.reduce((a, b) => a + b, 0) / 12;
  return media > 0 ? stagione.map(x => x / media) : Array(12).fill(1);
}

/**
 * L'uso di un mezzo mese per mese (km o ore): `iniziale` un mese prima
 * dell'inizio, poi `mensile` più o meno il 18% ogni mese, pesato dalla
 * stagione (es. un trattore lavora d'estate più che d'inverno).
 */
export function curvaUso(c: Calendario, r: Casuale, iniziale: number, mensile: number, stagione?: readonly number[]): CurvaUso {
  const pesi = pesiStagione(stagione);
  let g = c.mesi(c.inizio, -1);
  let uso = iniziale;
  const tappe: [Giorno, number][] = [[g, uso]];
  while (g <= c.oggi) {
    const dopo = c.mesi(g, 1);
    const mese = Number(g.slice(5, 7)) - 1;
    uso += Math.round(mensile * pesi[mese] * (0.82 + r.numero() * 0.36));
    tappe.push([dopo, uso]);
    g = dopo;
  }
  return tappe;
}

/** L'uso al giorno g, interpolato fra le tappe (oltre l'ultima: l'ultimo valore) */
export function usoAl(curva: CurvaUso, g: Giorno): number {
  if (g <= curva[0][0]) return curva[0][1];
  for (let i = 1; i < curva.length; i++) {
    const [g1, k1] = curva[i];
    if (g <= g1) {
      const [g0, k0] = curva[i - 1];
      return Math.round(k0 + ((k1 - k0) * differenzaGiorni(g0, g)) / differenzaGiorni(g0, g1));
    }
  }
  return curva[curva.length - 1][1];
}

/** Il primo giorno (a passi di 4) in cui il mezzo raggiunge `soglia` (km o ore); null se non entro un anno da oggi */
export function quandoUso(c: Calendario, curva: CurvaUso, soglia: number): Giorno | null {
  const limite = c.daOggi(365);
  for (let g = curva[0][0]; g <= limite; g = aggiungiGiorni(g, 4)) if (usoAl(curva, g) >= soglia) return g;
  return null;
}
