// =============================================================================
// Archivio dei log (ADR137): mesi, soglie e nomi (pure)
// =============================================================================
// I mesi sono di calendario in UTC, come i timestamp nel database: un evento
// delle 00:30 del 1° aprile (ora italiana) sta nel file di marzo. Si archivia
// un mese solo quando è tutto oltre il limite del tenant: in pratica un evento
// resta nel database da "limite" a "limite + un mese".
// =============================================================================

export const GIORNO_MS = 86_400_000;

/** Chiave di un tenant nell'archivio: il suo id, oppure 'piattaforma' per i log senza tenant */
export type ChiaveTenant = number | 'piattaforma';

export const RE_CHIAVE_TENANT = /^(?:[1-9]\d{0,9}|piattaforma)$/;
export const RE_MESE = /^\d{4}-(?:0[1-9]|1[0-2])$/;

export const chiaveTenantDa = (v: string): ChiaveTenant | null => (RE_CHIAVE_TENANT.test(v) ? (v === 'piattaforma' ? 'piattaforma' : Number(v)) : null);

/** '2026-03' */
export const chiaveMese = (d: Date): string => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

/** Inizio (UTC) del mese di una data */
export const inizioMese = (d: Date): Date => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

/** Inizio del mese dopo */
export const meseDopo = (d: Date): Date => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));

/**
 * Il primo istante NON archiviabile: inizio del mese che contiene la soglia
 * (adesso - giorni). Tutto ciò che sta prima appartiene a mesi interi oltre il limite.
 */
export const confineArchivio = (adesso: Date, giorni: number): Date => inizioMese(new Date(adesso.getTime() - giorni * GIORNO_MS));

export interface MeseDaArchiviare {
  mese: string;
  dal: Date;
  /** Escluso */
  al: Date;
}

/** I mesi interi da archiviare, dal più vecchio evento fino al confine */
export function mesiDaArchiviare(piuVecchio: Date | null, adesso: Date, giorni: number): MeseDaArchiviare[] {
  if (!piuVecchio) return [];
  const confine = confineArchivio(adesso, giorni);
  const mesi: MeseDaArchiviare[] = [];
  for (let dal = inizioMese(piuVecchio); dal < confine; dal = meseDopo(dal)) mesi.push({ mese: chiaveMese(dal), dal, al: meseDopo(dal) });
  return mesi;
}

/** Scarto (minuti) di Europe/Rome rispetto a UTC in un istante: +60 o +120 */
function scartoRoma(d: Date): number {
  const parti = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', timeZoneName: 'shortOffset' }).formatToParts(d);
  const nome = parti.find(p => p.type === 'timeZoneName')?.value ?? 'GMT+1';
  const m = /GMT([+-]\d{1,2})(?::(\d{2}))?/.exec(nome);
  return m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] ?? 0) : 60;
}

/** La prossima archiviazione: il giorno 1 alle `ora` (Europe/Rome), dopo `adesso` */
export function prossimaArchiviazione(adesso: Date, ora: number): Date {
  const roma = new Date(adesso.getTime() + scartoRoma(adesso) * 60_000); // "ora italiana" nei campi UTC
  for (let i = 0; i < 3; i++) {
    const anno = roma.getUTCFullYear();
    const mese = roma.getUTCMonth() + i;
    const locale = Date.UTC(anno, mese, 1, ora, 0, 0);
    const istante = new Date(locale - scartoRoma(new Date(locale)) * 60_000);
    if (istante > adesso) return istante;
  }
  return adesso;
}
