// =============================================================================
// Demo — le parti della demo che non dipendono dal database (fase 4, ADR117)
// =============================================================================
// Letture mensili (km o ore) e rifornimenti di un mezzo, calcolati dalla curva
// d'uso e dal profilo del settore. Regole pure: il generatore le scrive poi con le
// funzioni del servizio.
// =============================================================================
import type { Giorno } from '../../regole';
import { quandoUso, usoAl, type Calendario, type CurvaUso } from './calendario';
import { centesimi, type Casuale } from './casuale';
import type { ProfiloRifornimenti } from './tipi';

export interface LetturaPianificata {
  lettoIl: Giorno;
  valore: number;
}

/** Una lettura al mese, nei primi giorni del mese, dall'inizio a oggi */
export function pianoLetture(c: Calendario, r: Casuale, curva: CurvaUso): LetturaPianificata[] {
  const letture: LetturaPianificata[] = [];
  for (let g = c.inizio; g <= c.oggi; g = c.mesi(g, 1)) {
    const lettoIl = c.primo(c.giorni(g, r.tra(0, 3)), c.oggi);
    letture.push({ lettoIl, valore: usoAl(curva, lettoIl) });
  }
  return letture;
}

export interface RifornimentoPianificato {
  voce: 'carburante' | 'adblue' | 'pedaggi' | 'altro';
  fattoIl: Giorno;
  litri?: number;
  importo: number;
  /** Fatto al distributore della demo */
  alDistributore?: boolean;
  riferimento?: string;
  note?: string;
  /** Lo registra l'addetto (gli ultimi due pieni dei suoi mezzi) */
  addetto?: boolean;
}

/** L'uso di un mezzo: la sua curva e l'unità (il consumo è in l/100 km o in l/h) */
export interface UsoPianificato {
  unita: 'km' | 'ore';
  curva: CurvaUso;
}

/**
 * I rifornimenti di un mezzo nel periodo: carburante dall'uso (km o ore) e dal
 * consumo, pieni un po' meno che pieni e distribuiti come l'uso (d'estate più
 * pieni a un trattore), AdBlue ogni quattro pieni sui mezzi che lo usano,
 * pedaggi ogni N mesi, lavaggi ogni 4 mesi. Ordinati per data.
 */
export function pianoRifornimenti(
  c: Calendario,
  r: Casuale,
  p: ProfiloRifornimenti,
  uso: UsoPianificato | null,
  delAddetto: boolean
): RifornimentoPianificato[] {
  const righe: RifornimentoPianificato[] = [];
  if (p.consumo && p.pieno && p.prezzo && uso) {
    const { curva } = uso;
    const primo = usoAl(curva, c.inizio);
    const totale = usoAl(curva, c.oggi) - primo;
    const litriTot = uso.unita === 'km' ? (totale * p.consumo) / 100 : totale * p.consumo;
    const n = Math.max(2, Math.round(litriTot / (p.pieno * 0.85)));
    let adblue = 0;
    for (let i = 0; i < n; i++) {
      // il pieno quando il mezzo ha consumato la sua parte: segue l'uso, stagioni comprese
      const quando = quandoUso(c, curva, primo + ((i + 0.5) / n) * totale) ?? c.oggi;
      const spostato = c.giorni(quando, Math.round((r.numero() * 2 - 1) * 4));
      const fattoIl = c.primo(spostato < c.inizio ? c.inizio : spostato, c.oggi);
      const litri = centesimi(Math.min(p.pieno, r.varia(litriTot / n, 0.15)));
      const prezzo = Math.round(r.varia(p.prezzo, 0.035) * 1000) / 1000;
      righe.push({
        voce: 'carburante',
        fattoIl,
        litri,
        importo: centesimi(litri * prezzo),
        alDistributore: r.vero(0.6),
        riferimento: `SC ${100000 + Math.floor(r.numero() * 899999)}`,
      });
      adblue += litri * 0.05;
      if (p.adblue && i % 4 === 3) {
        const l = centesimi(adblue);
        righe.push({ voce: 'adblue', fattoIl, litri: l, importo: centesimi(l * r.varia(0.72, 0.05)), alDistributore: true });
        adblue = 0;
      }
    }
  }
  if (p.pedaggi) {
    const [min, max] = p.pedaggi;
    for (let g = c.mesi(c.inizio, 1); g <= c.oggi; g = c.mesi(g, p.pedaggiOgni ?? 1)) {
      righe.push({ voce: 'pedaggi', fattoIl: c.giorni(g, 2), importo: centesimi(r.varia((min + max) / 2, 0.3)), riferimento: 'Estratto conto Telepedaggio' });
    }
  }
  if (p.lavaggi) {
    for (let g = c.dopoInizio(40); g <= c.oggi; g = c.mesi(g, 4)) righe.push({ voce: 'altro', fattoIl: g, importo: centesimi(r.varia(85, 0.2)), note: 'Lavaggio cisterna e telaio' });
  }
  righe.sort((a, b) => (a.fattoIl < b.fattoIl ? -1 : a.fattoIl > b.fattoIl ? 1 : 0));
  // gli ultimi due pieni dei mezzi dell'addetto li registra lui (dal telefono)
  if (delAddetto) righe.filter(x => x.voce === 'carburante').slice(-2).forEach(x => (x.addetto = true));
  return righe.filter(x => x.fattoIl <= c.oggi);
}
